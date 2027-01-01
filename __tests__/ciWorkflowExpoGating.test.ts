import { existsSync, readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const readRepoFile = (relativePath: string) =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf-8');

const extractJob = (workflow: string, jobName: string, nextJobName: string) => {
  const start = workflow.indexOf(`  ${jobName}:`);
  const end = workflow.indexOf(`\n  ${nextJobName}:`, start);

  if (start === -1 || end === -1) return '';
  return workflow.slice(start, end);
};

describe('CI workflow Expo gating', () => {
  it('preserves Expo scope-gating in the archived workflow without re-enabling paid CI', () => {
    expect(existsSync(new URL('../.github/workflows/ci.yml', import.meta.url))).toBe(false);
    const workflow = readRepoFile('docs/disabled-github-actions/ci.yml');
    const expoJob = extractJob(workflow, 'expo-driver-typecheck', 'codeql-web');

    expect(expoJob).toContain("needs.detect-expo-driver-changes.outputs.driver_changed == 'true'");
    expect(expoJob).toContain('scope:expo');
    expect(expoJob).toContain('scope:android');
    expect(expoJob).toContain('scope:cross');
    expect(expoJob).not.toContain('scope:web');
    expect(expoJob).not.toContain('scope:supabase');
  });
});
