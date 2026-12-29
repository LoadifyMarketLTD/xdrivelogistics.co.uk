import fs from 'node:fs';
import path from 'node:path';

// Hosted XDrive databases carry legacy tables (company_members, invites,
// capability tables, workspace_switch_audit) that no repository migration
// creates. Migrations that reference them must be guarded so a fresh replay
// (Preview/branch databases) succeeds, and must never create placeholders.
const dir = path.join(process.cwd(), 'supabase', 'migrations');
const read = (name: string) => fs.readFileSync(path.join(dir, name), 'utf8').replace(/\r\n/g, '\n');
const all = fs.readdirSync(dir).filter((n) => n.endsWith('.sql'));

const LEGACY_TABLES = ['company_members', 'invites', 'company_role_capabilities', 'member_capability_overrides', 'workspace_switch_audit'] as const;

type Guarded = { tables: string[]; statements: string[]; perStatement?: Record<string, string[]> };
const GUARDED: Record<string, Guarded> = {
  '20260927131500_harden_reviewer_and_member_management_scope.sql': {
    tables: ['company_members'],
    statements: ['CREATE OR REPLACE FUNCTION public.can_manage_company_members'],
  },
  '20260927145000_harden_company_capability_actor_state.sql': {
    tables: ['company_members', 'company_role_capabilities', 'member_capability_overrides'],
    statements: ['CREATE OR REPLACE FUNCTION public.has_capability'],
  },
  '20260927162500_harden_membership_role_and_driver_invite.sql': {
    tables: ['invites', 'company_members'],
    statements: ['CREATE OR REPLACE FUNCTION public.accept_driver_invite'],
  },
  '20260929195813_canonicalize_company_membership_authority.sql': {
    tables: [],
    statements: [],
    perStatement: {
      'CREATE POLICY invites_insert_company_admin': ['invites'],
      'CREATE POLICY invites_select_owner_or_company_admin': ['invites'],
      'CREATE POLICY invites_update_owner_or_company_admin': ['invites'],
      'CREATE POLICY workspace_audit_select_company_member': ['workspace_switch_audit'],
    },
  },
  '20261120144701_reconcile_legacy_company_authority.sql': {
    tables: ['company_members', 'company_role_capabilities', 'member_capability_overrides'],
    statements: ['CREATE OR REPLACE FUNCTION public.has_capability'],
  },
};

/** Returns the guard condition text of the DO block enclosing `index`, or null. */
function enclosingGuard(sql: string, index: number): string | null {
  const open = sql.lastIndexOf('DO $replay_guard$', index);
  if (open === -1) return null;
  const close = sql.indexOf('$replay_guard$;', open);
  if (close === -1 || close < index) return null;
  return sql.slice(open, sql.indexOf(' THEN', open));
}

describe('legacy table replay guards', () => {
  it('never creates a legacy table as a placeholder', () => {
    for (const name of all) {
      const sql = read(name).toLowerCase();
      for (const table of LEGACY_TABLES) {
        expect(sql, `${name} creates ${table}`).not.toMatch(new RegExp(`create\\s+table\\s+(if\\s+not\\s+exists\\s+)?(public\\.)?"?${table}"?\\s*\\(`));
      }
    }
  });

  for (const [name, { tables, statements, perStatement = {} }] of Object.entries(GUARDED)) {
    it(`${name} applies legacy-dependent statements only when the tables exist`, () => {
      const sql = read(name);
      const checks: Array<[string, string[]]> = [...statements.map((s): [string, string[]] => [s, tables]), ...Object.entries(perStatement)];
      for (const [statement, required] of checks) {
        const at = sql.indexOf(statement);
        expect(at, statement).toBeGreaterThan(-1);
        const guard = enclosingGuard(sql, at);
        expect(guard, `${statement} is not guarded`).not.toBeNull();
        for (const table of required) expect(guard).toContain(`to_regclass('public.${table}') IS NOT NULL`);
      }
      // Dollar-quote tags must be balanced so the guarded DDL parses.
      for (const tag of ['$replay_guard$', '$ddl$', '$function$']) {
        expect(sql.split(tag).length % 2, `${tag} unbalanced`).toBe(1);
      }
    });
  }

  it('keeps canonical authority unconditional on fresh databases', () => {
    const canonical = read('20260929195813_canonicalize_company_membership_authority.sql');
    const fn = canonical.indexOf('CREATE OR REPLACE FUNCTION public.can_manage_company_members');
    const policy = canonical.indexOf('CREATE POLICY companies_update_owner_or_admin_or_creator');
    expect(enclosingGuard(canonical, fn)).toBeNull();
    expect(enclosingGuard(canonical, policy)).toBeNull();
    expect(canonical).toContain('public.active_company_membership_role(_company_id, auth.uid())');

    const role = read('20260927162500_harden_membership_role_and_driver_invite.sql');
    expect(enclosingGuard(role, role.indexOf('CREATE OR REPLACE FUNCTION public.active_company_membership_role'))).toBeNull();
  });

  it('keeps the original security semantics inside each guard', () => {
    const reviewer = read('20260927131500_harden_reviewer_and_member_management_scope.sql');
    expect(reviewer).toContain("AND COALESCE(cm.is_active, true) = true");
    expect(reviewer).toContain('REVOKE ALL ON FUNCTION public.can_manage_company_members(uuid)\nFROM PUBLIC, anon;');
    const reconcile = read('20261120144701_reconcile_legacy_company_authority.sql');
    expect(reconcile).toContain('bool_or(mco.is_allowed IS FALSE) AS denied');
    expect(reconcile).toContain('REVOKE ALL ON FUNCTION public.has_capability(uuid, text) FROM PUBLIC, anon;');
  });
});
