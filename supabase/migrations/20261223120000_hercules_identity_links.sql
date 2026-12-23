-- Hercules native console bridge: explicit, revocable links between a Hercules
-- Auth identity (token_identifier = "<issuer>|<subject>") and an XDrive user.
-- Server-only table: no anon/authenticated access, service_role only, matching
-- network_groups (20261009160000). Grants no role or permission by itself.
-- NOT FOR PRODUCTION until applied and validated on an isolated test project.

begin;

create table if not exists public.hercules_identity_links (
  token_identifier text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  hercules_email text,
  linked_at timestamptz not null default now(),
  last_exchanged_at timestamptz,
  revoked_at timestamptz,
  constraint hercules_identity_links_token_identifier_format check (token_identifier ~ '^https://[^|]+\|.+$')
);

create index if not exists hercules_identity_links_user_idx
  on public.hercules_identity_links(user_id)
  where revoked_at is null;

alter table public.hercules_identity_links enable row level security;
revoke all on table public.hercules_identity_links from anon, authenticated;
grant select, insert, update, delete on table public.hercules_identity_links to service_role;

commit;
