-- Hercules native console bridge: one-time account link codes.
-- A signed-in XDrive user generates a code; the Hercules console redeems it
-- with a verified Hercules ID token. Only the SHA-256 hash is stored, codes are
-- single use and expire after 10 minutes. Server-only table (service_role),
-- matching hercules_identity_links. Grants no role or permission by itself.
-- NOT FOR PRODUCTION until applied and validated on an isolated test project.

begin;

create table if not exists public.hercules_link_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  constraint hercules_link_codes_hash_format check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint hercules_link_codes_expiry check (expires_at > created_at and expires_at <= created_at + interval '15 minutes')
);

create unique index if not exists hercules_link_codes_user_open_idx
  on public.hercules_link_codes(user_id)
  where consumed_at is null;

alter table public.hercules_link_codes enable row level security;
revoke all on table public.hercules_link_codes from anon, authenticated;
grant select, insert, update, delete on table public.hercules_link_codes to service_role;

commit;
