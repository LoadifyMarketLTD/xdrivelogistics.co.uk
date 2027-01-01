import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionButton, PageFrame } from '../app/components/workspace/WorkspaceUI';
import { OriginalWorkspaceSurface } from '../app/components/workspace/hercules/original-workspace-surface';
describe('shared primitive delegation within the original Hercules shell', () => {
  it('preserves real form type/disabled/semantic action tone, using the original Button for each commercial workspace', () => {
    const html = renderToStaticMarkup(<OriginalWorkspaceSurface><PageFrame maxWidth={900}><ActionButton type="submit" tone="warning" disabled title="Submit quote">Submit</ActionButton><ActionButton tone="success">Accept</ActionButton><ActionButton tone="danger">Cancel</ActionButton><ActionButton tone="secondary">Back</ActionButton><ActionButton>Open</ActionButton></PageFrame></OriginalWorkspaceSurface>);
    expect(html).toContain('max-w-[1600px]');
    expect(html).toContain('max-width:900px');
    expect((html.match(/data-slot="button"/g) ?? []).length).toBe(5);
    for (const expected of ['bg-sidebar-primary','bg-emerald-700','bg-destructive/10','bg-secondary','bg-primary','rounded-md','font-medium','type="submit"','disabled=""','title="Submit quote"','data-action-tone="warning"']) expect(html).toContain(expected);
    expect(html).not.toContain('owner-ref-hook-action-button');
  });
  it('does not impose a commercial shell or CSS scope on unsupported standalone/PWA routes', () => {
    const html=renderToStaticMarkup(<PageFrame><ActionButton tone="secondary">Back</ActionButton></PageFrame>);
    expect(html).toContain('xdrive-page-frame');
    expect(html).toContain('owner-ref-hook-action-button');
    expect(html).not.toContain('hercules-original-surface');
  });
});
