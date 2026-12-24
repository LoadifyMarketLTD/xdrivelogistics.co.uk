import fs from 'node:fs';
import path from 'node:path';

// companies.website was added to hosted production by manual repair and no
// migration created it, so a fresh replay failed with 42703 in the backfill.
// The backfill migration must create the real column first and must still run
// the backfill unconditionally (no guard that silently skips it).
const dir = path.join(process.cwd(), 'supabase', 'migrations');
const FILE = '20261003222500_backfill_existing_company_contact_from_onboarding.sql';
const sql = fs.readFileSync(path.join(dir, FILE), 'utf8').replace(/\r\n/g, '\n');
const lower = sql.toLowerCase();

describe('companies.website schema reconciliation', () => {
  it('creates the real column idempotently before the backfill reads it', () => {
    const add = lower.indexOf('alter table public.companies add column if not exists website text;');
    expect(add).toBeGreaterThan(-1);
    expect(add).toBeLessThan(lower.indexOf('with ranked_website as'));
    expect(add).toBeLessThan(lower.indexOf('set website ='));
  });

  it('keeps both backfills unconditional and unchanged', () => {
    expect(lower).not.toMatch(/to_regclass|information_schema|\$replay_guard\$/);
    expect(lower).toContain('set email = re.onboarding_email');
    expect(lower).toContain('set website = rw.onboarding_website');
    expect(lower).toContain('and rw.onboarding_website is distinct from c.website;');
  });

  it('introduces no placeholder tables, policy or grant changes', () => {
    expect(lower).not.toMatch(/create table|drop |policy|grant |revoke |security definer/);
  });

  it('is the only migration that defines companies.website (no duplicate definitions)', () => {
    const definers = fs.readdirSync(dir).filter((n) => n.endsWith('.sql') && /add column (if not exists )?website\b/i.test(fs.readFileSync(path.join(dir, n), 'utf8')));
    expect(definers).toEqual([FILE]);
  });
});

describe('companies production column reconciliation', () => {
  const RECON = '20261223140000_reconcile_companies_production_columns.sql';
  const recon = fs.readFileSync(path.join(dir, RECON), 'utf8').toLowerCase();
  const body = recon.replace(/--.*$/gm, '');

  it('adds every production-only column the application reads, idempotently and nullable', () => {
    for (const [col, type] of [['legal_name', 'text'], ['trading_name', 'text'], ['description', 'text'], ['logo_url', 'text'], ['review_notes', 'text'], ['reviewed_by', 'uuid'], ['reviewed_at', 'timestamptz']]) {
      expect(body).toMatch(new RegExp(`add column if not exists ${col} ${type}[,;]`));
    }
    expect(body).not.toMatch(/not null|default|references|check\s*\(/);
  });

  it('changes no data, policies, grants or other tables', () => {
    expect(body).not.toMatch(/update |insert |delete |drop |policy|grant |revoke |create table|function/);
    expect(body.match(/alter table/g)).toHaveLength(1);
    expect(body).toContain('alter table public.companies');
  });
});
