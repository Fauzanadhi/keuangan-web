-- Jalankan sekali di Supabase SQL Editor setelah migrasi_akun_username.sql.

create table if not exists public.password_recovery_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

alter table public.password_recovery_codes enable row level security;
revoke all on public.password_recovery_codes from public, anon, authenticated;
grant all on public.password_recovery_codes to service_role;

create or replace function public.consume_password_recovery_code(p_username text, p_code_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  recovered_user_id uuid;
begin
  update public.password_recovery_codes as recovery
  set used_at = now()
  from public.profiles as profile
  where recovery.user_id = profile.user_id
    and profile.username_lower = lower(p_username)
    and recovery.code_hash = p_code_hash
    and recovery.used_at is null
  returning recovery.user_id into recovered_user_id;

  return recovered_user_id;
end;
$$;

revoke all on function public.consume_password_recovery_code(text, text) from public, anon, authenticated;
grant execute on function public.consume_password_recovery_code(text, text) to service_role;
