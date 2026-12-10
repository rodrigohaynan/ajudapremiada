-- Controle do organizador: listar reservas, dar baixa pelo extrato, liberar,
-- dar mais prazo e registrar vendas feitas fora do site.
-- Todas as funções exigem login e conferem que quem chama é o dono da campanha.

alter table public.participations
  add column if not exists origin text not null default 'site';
do $$ begin
  alter table public.participations
    add constraint participations_origin_check check (origin in ('site','organizer'));
exception when duplicate_object then null; end $$;

-- Comprador de venda registrada pelo organizador (telefone e e-mail opcionais).
create table if not exists private.owner_sale_contacts (
  participation_id uuid primary key references public.participations(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  ddd text not null default '',
  phone text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);
revoke all on private.owner_sale_contacts from public, anon, authenticated;

-- Números desta lista que estão com outra pessoa (pagos ou reserva ainda válida).
create or replace function private.numbers_held_by_others(
  p_campaign_id uuid, p_numbers integer[], p_participation_id uuid)
returns integer[]
language sql stable security definer set search_path to ''
as $$
  select coalesce(array_agg(distinct pn.number order by pn.number), '{}')
  from public.participation_numbers pn
  join public.participations p on p.id = pn.participation_id
  where pn.campaign_id = p_campaign_id
    and pn.number = any(p_numbers)
    and p.id is distinct from p_participation_id
    and (p.status = 'paid'
         or (p.status in ('pending_payment','proof_review') and p.expires_at > now()));
$$;
revoke all on function private.numbers_held_by_others(uuid, integer[], uuid) from public, anon, authenticated;

-- 1. Lista completa de reservas de uma campanha, para o organizador.
create or replace function public.owner_campaign_participations(p_campaign_id uuid)
returns table(
  participation_id uuid, status text, raw_status text, origin text,
  amount numeric, created_at timestamptz, expires_at timestamptz, paid_at timestamptz,
  proof_submitted_at timestamptz, full_name text, ddd text, phone text, email text,
  numbers integer[])
language plpgsql stable security definer set search_path to ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from public.campaigns c
                 where c.id = p_campaign_id and c.owner_id = (select auth.uid())) then
    raise exception 'ONLY_OWNER_CAN_MANAGE';
  end if;
  return query
  select p.id,
    case when p.status in ('pending_payment','proof_review') and p.expires_at <= now()
         then 'expired' else p.status end,
    p.status, p.origin, p.amount, p.created_at, p.expires_at, p.paid_at, p.proof_submitted_at,
    coalesce(g.full_name, os.full_name, pr.full_name, 'Participante'),
    coalesce(g.ddd, os.ddd, left(coalesce(ur.phone, lp.phone), 2), ''),
    coalesce(g.phone, os.phone, substr(coalesce(ur.phone, lp.phone), 3), ''),
    coalesce(g.email, os.email, u.email::text, ''),
    array(select pn.number from public.participation_numbers pn
          where pn.participation_id = p.id order by pn.number)
  from public.participations p
  left join private.guest_contacts g on g.participation_id = p.id
  left join private.owner_sale_contacts os on os.participation_id = p.id
  left join public.profiles pr on pr.id = p.user_id
  left join private.user_registration ur on ur.user_id = p.user_id
  left join private.legacy_participation_phones lp on lp.user_id = p.user_id
  left join auth.users u on u.id = p.user_id
  where p.campaign_id = p_campaign_id
  order by p.created_at desc;
end $$;

-- 2. Ações sobre uma reserva: 'paid' (dar baixa), 'release' (liberar números)
--    ou 'extend' (mais prazo, em horas, até 72).
create or replace function public.owner_update_participation(
  p_participation_id uuid, p_action text, p_hours integer default 24)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_part record; v_numbers integer[]; v_taken integer[]; v_until timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('paid','release','extend') then raise exception 'INVALID_ACTION'; end if;

  select p.id, p.campaign_id, p.status, p.expires_at, c.status as campaign_status
    into v_part
  from public.participations p join public.campaigns c on c.id = p.campaign_id
  where p.id = p_participation_id and c.owner_id = (select auth.uid())
  for update of p;
  if not found then raise exception 'ONLY_OWNER_CAN_MANAGE'; end if;
  if v_part.campaign_status = 'archived' then raise exception 'CAMPAIGN_ARCHIVED'; end if;

  select array_agg(number order by number) into v_numbers
  from public.participation_numbers where participation_id = p_participation_id;
  perform 1 from public.campaign_numbers cn
  where cn.campaign_id = v_part.campaign_id and cn.number = any(v_numbers)
  order by cn.number for update;

  if p_action = 'release' then
    if v_part.status not in ('pending_payment','proof_review','paid') then
      raise exception 'NOT_RELEASABLE';
    end if;
    update public.participations
      set status = 'cancelled', paid_at = null, reviewed_at = now()
      where id = p_participation_id;
    -- Só devolve os números que não estão com outra pessoa.
    v_taken := private.numbers_held_by_others(v_part.campaign_id, v_numbers, p_participation_id);
    update public.campaign_numbers cn set status = 'available', reserved_until = null
      where cn.campaign_id = v_part.campaign_id and cn.number = any(v_numbers)
        and not (cn.number = any(v_taken));
    update private.manual_payment_proofs set reviewed_at = now(), decision = 'rejected'
      where participation_id = p_participation_id and decision is null;
    return jsonb_build_object('status','cancelled');
  end if;

  if v_part.status not in ('pending_payment','proof_review') then
    raise exception 'NOT_PENDING';
  end if;
  -- Reserva vencida: os números podem ter sido pegos por outra pessoa.
  v_taken := private.numbers_held_by_others(v_part.campaign_id, v_numbers, p_participation_id);
  if cardinality(v_taken) > 0 then
    raise exception 'NUMBER_TAKEN:%', array_to_string(v_taken, ',');
  end if;

  if p_action = 'paid' then
    update public.participations
      set status = 'paid', paid_at = now(), reviewed_at = now()
      where id = p_participation_id;
    update public.campaign_numbers cn set status = 'paid', reserved_until = null
      where cn.campaign_id = v_part.campaign_id and cn.number = any(v_numbers);
    update private.manual_payment_proofs set reviewed_at = now(), decision = 'confirmed'
      where participation_id = p_participation_id and decision is null;
    return jsonb_build_object('status','paid');
  end if;

  -- extend
  if p_hours is null or p_hours < 1 or p_hours > 72 then raise exception 'INVALID_HOURS'; end if;
  v_until := greatest(coalesce(v_part.expires_at, now()), now()) + make_interval(hours => p_hours);
  update public.participations set expires_at = v_until where id = p_participation_id;
  update public.campaign_numbers cn set status = 'reserved', reserved_until = v_until
    where cn.campaign_id = v_part.campaign_id and cn.number = any(v_numbers);
  return jsonb_build_object('status', v_part.status, 'expiresAt', v_until);
end $$;

-- 3. Venda feita fora do site (dinheiro, Pix combinado no WhatsApp etc.),
--    registrada já como paga.
create or replace function public.owner_register_sale(
  p_campaign_id uuid, p_numbers integer[], p_full_name text,
  p_ddd text default '', p_phone text default '', p_email text default '')
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_name text := trim(regexp_replace(coalesce(p_full_name,''), '[[:space:]]+', ' ', 'g'));
  v_ddd text := regexp_replace(coalesce(p_ddd,''), '[^0-9]', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  v_email text := lower(trim(coalesce(p_email,'')));
  v_campaign record; v_count integer; v_taken integer[]; v_participation uuid;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  select c.id, c.price, c.quantity, c.status into v_campaign
  from public.campaigns c where c.id = p_campaign_id and c.owner_id = (select auth.uid());
  if not found then raise exception 'ONLY_OWNER_CAN_MANAGE'; end if;
  if v_campaign.status <> 'active' then raise exception 'CAMPAIGN_UNAVAILABLE'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then raise exception 'INVALID_FULL_NAME'; end if;
  if v_phone <> '' and (v_ddd !~ '^[1-9][0-9]$' or v_phone !~ '^[0-9]{8,9}$') then
    raise exception 'INVALID_PHONE';
  end if;
  if v_phone = '' then v_ddd := ''; end if;
  if v_email <> '' and v_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  if p_numbers is null or cardinality(p_numbers) < 1 or cardinality(p_numbers) > 500 or
     cardinality(p_numbers) <> (select count(distinct n) from unnest(p_numbers) n) then
    raise exception 'INVALID_NUMBER_COUNT';
  end if;
  if exists (select 1 from unnest(p_numbers) n where n < 1 or n > v_campaign.quantity) then
    raise exception 'NUMBER_OUT_OF_RANGE';
  end if;

  perform 1 from public.campaign_numbers cn
  where cn.campaign_id = p_campaign_id and cn.number = any(p_numbers)
  order by cn.number for update;
  select coalesce(array_agg(cn.number order by cn.number), '{}') into v_taken
  from public.campaign_numbers cn
  where cn.campaign_id = p_campaign_id and cn.number = any(p_numbers)
    and (cn.status = 'paid' or (cn.status = 'reserved' and cn.reserved_until > now()));
  if cardinality(v_taken) > 0 then
    raise exception 'NUMBER_TAKEN:%', array_to_string(v_taken, ',');
  end if;

  insert into public.participations(campaign_id, user_id, amount, status, expires_at, paid_at, reviewed_at, origin)
  values (p_campaign_id, null, v_campaign.price * cardinality(p_numbers), 'paid', null, now(), now(), 'organizer')
  returning id into v_participation;
  insert into private.owner_sale_contacts(participation_id, full_name, ddd, phone, email)
  values (v_participation, v_name, v_ddd, v_phone, v_email);
  insert into public.participation_numbers(participation_id, campaign_id, number)
  select v_participation, p_campaign_id, n from unnest(p_numbers) n;
  update public.campaign_numbers set status = 'paid', reserved_until = null
  where campaign_id = p_campaign_id and number = any(p_numbers);
  get diagnostics v_count = row_count;
  return jsonb_build_object('participationId', v_participation, 'numbers', v_count,
                            'amount', v_campaign.price * cardinality(p_numbers));
end $$;

revoke all on function public.owner_campaign_participations(uuid) from public, anon;
revoke all on function public.owner_update_participation(uuid, text, integer) from public, anon;
revoke all on function public.owner_register_sale(uuid, integer[], text, text, text, text) from public, anon;
grant execute on function public.owner_campaign_participations(uuid) to authenticated;
grant execute on function public.owner_update_participation(uuid, text, integer) to authenticated;
grant execute on function public.owner_register_sale(uuid, integer[], text, text, text, text) to authenticated;

alter table private.owner_sale_contacts enable row level security;
