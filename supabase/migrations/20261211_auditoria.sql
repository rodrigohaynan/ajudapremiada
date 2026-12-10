-- Correções da auditoria de 10/12/2026.

-- 1. Campos que o organizador não pode alterar diretamente pela API.
--    Ações de ciclo de vida continuam passando pelas funções do sistema
--    (SECURITY DEFINER), que rodam como dono do banco e não são afetadas.
create or replace function public.campaign_owner_fields_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verified := false;
    new.archived_at := null;
    if new.status not in ('draft', 'active') then
      raise exception 'INVALID_CAMPAIGN_STATUS';
    end if;
    return new;
  end if;

  if new.verified is distinct from old.verified then
    raise exception 'VERIFIED_IS_ADMIN_ONLY';
  end if;
  if new.quantity is distinct from old.quantity then
    raise exception 'QUANTITY_LOCKED';
  end if;
  if new.slug is distinct from old.slug
     or new.created_at is distinct from old.created_at
     or new.archived_at is distinct from old.archived_at then
    raise exception 'FIELD_LOCKED';
  end if;
  if new.status is distinct from old.status then
    raise exception 'USE_CAMPAIGN_ACTIONS';
  end if;
  if new.price is distinct from old.price and exists (
    select 1 from public.participations p
    where p.campaign_id = old.id and p.status <> 'cancelled'
  ) then
    raise exception 'PRICE_LOCKED_AFTER_SALES';
  end if;
  return new;
end;
$$;

revoke all on function public.campaign_owner_fields_guard() from public, anon, authenticated;

drop trigger if exists campaign_owner_fields_guard on public.campaigns;
create trigger campaign_owner_fields_guard
  before insert or update on public.campaigns
  for each row execute function public.campaign_owner_fields_guard();

-- 2. Rota antiga de reserva (5 minutos, sem limite de uso) não é mais usada pelo site.
revoke execute on function public.reserve_campaign_numbers(uuid, integer[]) from public, anon, authenticated;
revoke execute on function public.get_payment_instructions(uuid) from public, anon, authenticated;

-- 3. Perfis: só o próprio usuário e organizadores de campanhas publicadas ficam visíveis.
drop policy if exists profiles_public_read on public.profiles;
create policy profiles_public_read on public.profiles
  for select to anon, authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.campaigns c
      where c.owner_id = profiles.id
        and c.status in ('active', 'archived')
    )
  );
create index if not exists campaigns_owner_status_idx on public.campaigns (owner_id, status);

-- 4. Restos da integração com Mercado Pago (vazios e sem uso).
drop function if exists public.mp_begin_oauth(uuid);
drop function if exists public.mp_state_valid(uuid);
drop function if exists public.mp_complete_oauth(uuid, text, text, text, timestamptz);
drop table if exists private.mp_oauth_states;
drop table if exists private.mp_oauth_tokens;
drop table if exists public.payment_connections;
drop table if exists public.payments;

-- 5. Limite de reservas agora é contado só pela conexão (sem o navegador).
--    Como várias pessoas podem sair pela mesma conexão da operadora,
--    o teto sobe de 8 para 20 tentativas a cada 15 minutos.
create or replace function public.guest_reservation_rate_limit(p_fingerprint text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_attempts integer;
begin
 if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$' then return false; end if;
 insert into private.guest_reservation_limits as l(fingerprint,window_started_at,attempts)
 values(p_fingerprint, now(), 1)
 on conflict (fingerprint) do update
 set attempts = case when l.window_started_at < now() - interval '15 minutes' then 1 else l.attempts+1 end,
     window_started_at = case when l.window_started_at < now() - interval '15 minutes' then now() else l.window_started_at end
 returning attempts into v_attempts;
 return v_attempts <= 20;
end;
$$;
revoke all on function public.guest_reservation_rate_limit(text) from public, anon, authenticated;
