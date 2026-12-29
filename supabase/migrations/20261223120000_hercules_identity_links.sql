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

create table public.hercules_bridge_sessions (
  session_id uuid primary key,
  token_identifier text not null references public.hercules_identity_links(token_identifier),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.hercules_bridge_sessions enable row level security;
revoke all on public.hercules_bridge_sessions from public, anon, authenticated;
grant select, insert, delete on public.hercules_bridge_sessions to service_role;

create function public.register_hercules_bridge_session(p_session_id uuid, p_token_identifier text, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.hercules_identity_links
    where token_identifier = p_token_identifier and user_id = p_user_id and revoked_at is null for update;
  if not found then raise exception 'Inactive Hercules link'; end if;
  if not exists (select 1 from auth.sessions where id = p_session_id and user_id = p_user_id) then
    raise exception 'Invalid session ownership';
  end if;
  insert into public.hercules_bridge_sessions(session_id, token_identifier, user_id)
    values (p_session_id, p_token_identifier, p_user_id);
end;
$$;
revoke all on function public.register_hercules_bridge_session(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.register_hercules_bridge_session(uuid,text,uuid) to service_role;

create function public.revoke_hercules_bridge_sessions(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hercules_identity_links set revoked_at = now()
    where user_id = p_user_id and revoked_at is null;
  delete from auth.sessions s using public.hercules_bridge_sessions b
    where s.id = b.session_id and s.user_id = b.user_id and b.user_id = p_user_id;
  update public.hercules_bridge_sessions set revoked_at = now() where user_id = p_user_id and revoked_at is null;
end;
$$;
revoke all on function public.revoke_hercules_bridge_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_hercules_bridge_sessions(uuid) to service_role;

create function public.hercules_session_is_revoked(p_session_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.hercules_bridge_sessions
    where session_id = p_session_id and revoked_at is not null);
$$;
revoke all on function public.hercules_session_is_revoked(uuid) from public, anon, authenticated;
grant execute on function public.hercules_session_is_revoked(uuid) to service_role;

commit;
