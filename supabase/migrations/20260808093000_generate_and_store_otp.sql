create or replace function public.generate_and_store_otp(
    p_ticket_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_otp text;
begin
    v_otp := lpad((floor(random() * 1000000))::int::text, 6, '0');

    update public.tickets
    set
        otp = v_otp,
        otp_verified = false
    where id = p_ticket_id;

    return v_otp;
end;
$$;