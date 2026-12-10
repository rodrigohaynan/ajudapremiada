-- Reserva feita com a conta do próprio organizador (para um terceiro) não fica
-- ligada à conta dele: pertence a quem foi informado no formulário.
-- (Aplicada no Supabase em 10/12/2026.)
create or replace function public.reserve_manual_numbers_v2(p_campaign_id uuid, p_numbers integer[], p_full_name text, p_ddd text, p_phone text, p_email text, p_token_hash text, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(participation_id uuid, amount numeric, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row record; v_expires timestamptz; v_user uuid := p_user_id;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_TOKEN'; end if;
  if v_user is not null and exists (select 1 from public.campaigns c
      where c.id = p_campaign_id and c.owner_id = v_user) then
    v_user := null;
  end if;
  select * into v_row from public.reserve_guest_campaign_numbers(
    p_campaign_id,p_numbers,p_full_name,p_ddd,p_phone,p_email,v_user
  );
  if v_row.participation_id is null then raise exception 'INVALID_RESERVATION'; end if;
  v_expires := now() + interval '30 minutes';
  update public.participations p set expires_at=v_expires
   where p.id=v_row.participation_id;
  update public.campaign_numbers cn set reserved_until=v_expires
   where cn.campaign_id=p_campaign_id and cn.number=any(p_numbers) and cn.status='reserved';
  insert into private.manual_reservation_access(participation_id,token_hash)
   values(v_row.participation_id,p_token_hash);
  return query select v_row.participation_id,v_row.amount,v_expires;
end;$function$;
