-- Painel de administrador do Ajude e Ganhe.

create table if not exists private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

-- Administrador definido pelo dono do projeto: cotidianasolucoes@gmail.com.
insert into private.admins(user_id)
select id from auth.users where lower(email) = 'cotidianasolucoes@gmail.com'
on conflict do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- O administrador enxerga também campanhas pausadas ou em rascunho.
drop policy if exists campaigns_admin_read on public.campaigns;
create policy campaigns_admin_read on public.campaigns
  for select to authenticated using ((select public.is_admin()));
drop policy if exists campaign_numbers_admin_read on public.campaign_numbers;
create policy campaign_numbers_admin_read on public.campaign_numbers
  for select to authenticated using ((select public.is_admin()));
drop policy if exists prizes_admin_read on public.campaign_prizes;
create policy prizes_admin_read on public.campaign_prizes
  for select to authenticated using ((select public.is_admin()));
drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated using ((select public.is_admin()));

-- Resumo geral.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;
  return jsonb_build_object(
    'campaigns_active', (select count(*) from public.campaigns where status = 'active'),
    'campaigns_paused', (select count(*) from public.campaigns where status = 'paused'),
    'campaigns_archived', (select count(*) from public.campaigns where status = 'archived'),
    'campaigns_total', (select count(*) from public.campaigns),
    'users', (select count(*) from auth.users),
    'users_last_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'paid_amount', (select coalesce(sum(amount), 0) from public.participations where status = 'paid'),
    'paid_numbers', (select count(*) from public.campaign_numbers where status = 'paid'),
    'open_reservations', (select count(*) from public.participations
                          where status in ('pending_payment', 'proof_review') and expires_at > now()),
    'proofs_waiting', (select count(*) from public.participations
                       where status = 'proof_review' and expires_at > now())
  );
end;
$$;

-- Lista de campanhas com organizador e números.
create or replace function public.admin_campaigns()
returns table (
  id uuid, slug text, title text, status text, verified boolean, category text,
  city text, state text, quantity integer, price numeric, draw_date date,
  created_at timestamptz, owner_id uuid, owner_name text, owner_email text, owner_phone text,
  paid_numbers integer, reserved_numbers integer, paid_amount numeric, open_reservations integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;
  return query
  select c.id, c.slug, c.title, c.status, c.verified, c.category, c.city, c.state,
         c.quantity, c.price, c.draw_date, c.created_at, c.owner_id,
         coalesce(p.full_name, '')::text, coalesce(u.email, '')::text, coalesce(r.phone, '')::text,
         (select count(*) from public.campaign_numbers n
            where n.campaign_id = c.id and n.status = 'paid')::integer,
         (select count(*) from public.campaign_numbers n
            where n.campaign_id = c.id and n.status = 'reserved' and n.reserved_until > now())::integer,
         (select coalesce(sum(x.amount), 0) from public.participations x
            where x.campaign_id = c.id and x.status = 'paid'),
         (select count(*) from public.participations x
            where x.campaign_id = c.id and x.status in ('pending_payment', 'proof_review')
              and x.expires_at > now())::integer
  from public.campaigns c
  left join public.profiles p on p.id = c.owner_id
  left join auth.users u on u.id = c.owner_id
  left join private.user_registration r on r.user_id = c.owner_id
  order by c.created_at desc;
end;
$$;

-- Lista de cadastros (sem CPF).
create or replace function public.admin_users()
returns table (
  id uuid, full_name text, email text, phone text, created_at timestamptz,
  last_sign_in_at timestamptz, campaigns integer, participations integer, is_admin boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;
  return query
  select u.id, coalesce(p.full_name, '')::text, coalesce(u.email, '')::text, coalesce(r.phone, '')::text,
         u.created_at, u.last_sign_in_at,
         (select count(*) from public.campaigns c where c.owner_id = u.id)::integer,
         (select count(*) from public.participations x where x.user_id = u.id)::integer,
         exists (select 1 from private.admins a where a.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join private.user_registration r on r.user_id = u.id
  order by u.created_at desc;
end;
$$;

-- Ações do administrador sobre uma campanha.
create or replace function public.admin_campaign_action(p_campaign_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_status text;
begin
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;
  select status into v_status from public.campaigns where id = p_campaign_id for update;
  if not found then raise exception 'CAMPAIGN_NOT_FOUND'; end if;

  if p_action = 'verify' then
    update public.campaigns set verified = true, updated_at = now() where id = p_campaign_id;
  elsif p_action = 'unverify' then
    update public.campaigns set verified = false, updated_at = now() where id = p_campaign_id;
  elsif p_action = 'pause' then
    if v_status <> 'active' then raise exception 'ONLY_ACTIVE_CAN_PAUSE'; end if;
    update public.campaigns set status = 'paused', updated_at = now() where id = p_campaign_id;
  elsif p_action = 'resume' then
    if v_status <> 'paused' then raise exception 'ONLY_PAUSED_CAN_RESUME'; end if;
    update public.campaigns set status = 'active', updated_at = now() where id = p_campaign_id;
  else
    raise exception 'INVALID_ACTION';
  end if;
  return p_action;
end;
$$;

revoke all on function public.admin_overview() from public, anon;
revoke all on function public.admin_campaigns() from public, anon;
revoke all on function public.admin_users() from public, anon;
revoke all on function public.admin_campaign_action(uuid, text) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_campaigns() to authenticated;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_campaign_action(uuid, text) to authenticated;

-- O administrador também pode gerenciar os números de qualquer campanha.
CREATE OR REPLACE FUNCTION public.owner_campaign_participations(p_campaign_id uuid)
 RETURNS TABLE(participation_id uuid, status text, raw_status text, origin text, amount numeric, created_at timestamp with time zone, expires_at timestamp with time zone, paid_at timestamp with time zone, proof_submitted_at timestamp with time zone, full_name text, ddd text, phone text, email text, numbers integer[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from public.campaigns c
                 where c.id = p_campaign_id and (c.owner_id = (select auth.uid()) or (select public.is_admin()))) then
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
end $function$;

CREATE OR REPLACE FUNCTION public.owner_update_participation(p_participation_id uuid, p_action text, p_hours integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_part record; v_numbers integer[]; v_taken integer[]; v_until timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('paid','release','extend') then raise exception 'INVALID_ACTION'; end if;

  select p.id, p.campaign_id, p.status, p.expires_at, c.status as campaign_status
    into v_part
  from public.participations p join public.campaigns c on c.id = p.campaign_id
  where p.id = p_participation_id and (c.owner_id = (select auth.uid()) or (select public.is_admin()))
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

  if p_hours is null or p_hours < 1 or p_hours > 72 then raise exception 'INVALID_HOURS'; end if;
  v_until := greatest(coalesce(v_part.expires_at, now()), now()) + make_interval(hours => p_hours);
  update public.participations set expires_at = v_until where id = p_participation_id;
  update public.campaign_numbers cn set status = 'reserved', reserved_until = v_until
    where cn.campaign_id = v_part.campaign_id and cn.number = any(v_numbers);
  return jsonb_build_object('status', v_part.status, 'expiresAt', v_until);
end $function$;

CREATE OR REPLACE FUNCTION public.owner_register_sale(p_campaign_id uuid, p_numbers integer[], p_full_name text, p_ddd text DEFAULT ''::text, p_phone text DEFAULT ''::text, p_email text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := trim(regexp_replace(coalesce(p_full_name,''), '[[:space:]]+', ' ', 'g'));
  v_ddd text := regexp_replace(coalesce(p_ddd,''), '[^0-9]', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  v_email text := lower(trim(coalesce(p_email,'')));
  v_campaign record; v_count integer; v_taken integer[]; v_participation uuid;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED'; end if;
  select c.id, c.price, c.quantity, c.status into v_campaign
  from public.campaigns c where c.id = p_campaign_id and (c.owner_id = (select auth.uid()) or (select public.is_admin()));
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
end $function$;

