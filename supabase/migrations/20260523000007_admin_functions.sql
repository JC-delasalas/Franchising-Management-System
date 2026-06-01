-- ============================================================================
-- Migration: 20260523000007_admin_functions
-- Phase 2.1b — admin bootstrap: resolve users by email + assign roles/scopes.
--
-- These are SECURITY DEFINER because they must read auth.users (email →
-- user_id) which is not exposed to authenticated users via RLS. Each
-- function does its OWN authorization check before acting, and EXECUTE is
-- revoked from anon. Per CLAUDE.md: SECURITY DEFINER functions must gate
-- access explicitly — these do.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- admin_find_user(email) → matching user for the assignment UI.
-- Returns nothing if the caller isn't an admin or no user matches.
-- ---------------------------------------------------------------------------
create or replace function public.admin_find_user(p_email citext)
returns table (user_id uuid, email citext, full_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_super_admin() or public.has_role('head_office_admin')) then
    raise exception 'Not authorized';
  end if;

  return query
    select u.id, u.email::citext, p.full_name
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.email = p_email
    limit 1;
end;
$$;
revoke execute on function public.admin_find_user(citext) from anon;

-- ---------------------------------------------------------------------------
-- assign_role(email, role, franchisor_id) → grants a role to a user.
-- super_admin may grant anything; head_office_admin may grant non-super-admin
-- roles within their own franchisor.
-- ---------------------------------------------------------------------------
create or replace function public.assign_role(
  p_email citext,
  p_role public.app_role,
  p_franchisor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_caller uuid := auth.uid();
begin
  if public.is_super_admin() then
    null; -- may assign any role
  elsif public.has_role('head_office_admin')
        and p_role <> 'super_admin'
        and p_franchisor_id = any (public.current_user_franchisor_ids()) then
    null; -- may assign scoped roles within own franchisor
  else
    raise exception 'Not authorized to assign this role';
  end if;

  if p_role <> 'super_admin' and p_franchisor_id is null then
    raise exception 'A franchisor is required for this role';
  end if;

  select id into v_target from auth.users where email = p_email;
  if v_target is null then
    raise exception 'No user found with that email';
  end if;

  insert into public.user_roles (user_id, role, franchisor_id, created_by)
  values (v_target, p_role, p_franchisor_id, v_caller)
  on conflict (user_id, role, franchisor_id) do nothing;

  return v_target;
end;
$$;
revoke execute on function public.assign_role(citext, public.app_role, uuid) from anon;

-- ---------------------------------------------------------------------------
-- revoke_role(user_id, role, franchisor_id) → removes a role assignment.
-- Same authz as assign_role. Logged via user_roles audit trigger.
-- ---------------------------------------------------------------------------
create or replace function public.revoke_role(
  p_user_id uuid,
  p_role public.app_role,
  p_franchisor_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_super_admin() then
    null;
  elsif public.has_role('head_office_admin')
        and p_role <> 'super_admin'
        and p_franchisor_id = any (public.current_user_franchisor_ids()) then
    null;
  else
    raise exception 'Not authorized to revoke this role';
  end if;

  delete from public.user_roles
  where user_id = p_user_id
    and role = p_role
    and franchisor_id is not distinct from p_franchisor_id;
end;
$$;
revoke execute on function public.revoke_role(uuid, public.app_role, uuid) from anon;

-- ---------------------------------------------------------------------------
-- assign_user_to_branch(email, branch_id) → grants a Branch Manager scope.
-- head_office_admin (within franchisor) or super_admin.
-- ---------------------------------------------------------------------------
create or replace function public.assign_user_to_branch(p_email citext, p_branch_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_franchisor uuid;
  v_caller uuid := auth.uid();
begin
  select franchisor_id into v_franchisor from public.branches where id = p_branch_id;
  if v_franchisor is null then
    raise exception 'Branch not found';
  end if;

  if not (public.is_super_admin()
          or (public.has_role('head_office_admin')
              and v_franchisor = any (public.current_user_franchisor_ids()))) then
    raise exception 'Not authorized';
  end if;

  select id into v_target from auth.users where email = p_email;
  if v_target is null then
    raise exception 'No user found with that email';
  end if;

  insert into public.location_assignments (user_id, branch_id, assigned_by)
  values (v_target, p_branch_id, v_caller)
  on conflict (user_id, branch_id, assigned_at) do nothing;

  return v_target;
end;
$$;
revoke execute on function public.assign_user_to_branch(citext, uuid) from anon;

-- ---------------------------------------------------------------------------
-- assign_user_to_franchisee(email, franchisee_id) → grants Franchisee Owner scope.
-- ---------------------------------------------------------------------------
create or replace function public.assign_user_to_franchisee(p_email citext, p_franchisee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_franchisor uuid;
  v_caller uuid := auth.uid();
begin
  select franchisor_id into v_franchisor from public.franchisees where id = p_franchisee_id;
  if v_franchisor is null then
    raise exception 'Franchisee not found';
  end if;

  if not (public.is_super_admin()
          or (public.has_role('head_office_admin')
              and v_franchisor = any (public.current_user_franchisor_ids()))) then
    raise exception 'Not authorized';
  end if;

  select id into v_target from auth.users where email = p_email;
  if v_target is null then
    raise exception 'No user found with that email';
  end if;

  insert into public.franchisee_owners (user_id, franchisee_id, assigned_by)
  values (v_target, p_franchisee_id, v_caller)
  on conflict (user_id, franchisee_id, assigned_at) do nothing;

  return v_target;
end;
$$;
revoke execute on function public.assign_user_to_franchisee(citext, uuid) from anon;
