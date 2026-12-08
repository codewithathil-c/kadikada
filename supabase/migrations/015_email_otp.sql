-- =====================================================================================
-- 015 · Email OTP table (server-side service_role only)
-- Run after 014_final_security_hardening.sql. Safe to run more than once.
-- =====================================================================================

create table if not exists email_otps (
  email text primary key,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table email_otps enable row level security;
revoke all on email_otps from public, anon, authenticated;
grant all on email_otps to service_role;
notify pgrst, 'reload schema';
