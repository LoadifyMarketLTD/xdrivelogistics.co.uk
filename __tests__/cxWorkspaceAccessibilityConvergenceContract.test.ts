import fs from 'node:fs';
import path from 'node:path';

describe('CX workspace accessibility convergence', () => {
  const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

  it('makes selectable Hercules KPI cards real, labelled buttons', () => {
    const source = read('app/components/workspace/hercules/original/components/kpi-card.tsx');
    expect(source).toContain('<button');
    expect(source).toContain('type="button"');
    expect(source).toContain('aria-pressed={selected}');
    expect(source).toContain('focus-visible:');
  });

  it('keeps carrier work views as semantic tabs with selected state', () => {
    const source = read('app/admin/live-availability/page.tsx');
    expect(source).toContain('<TableToolbar search={search} onSearch={setSearch}');
    expect(source).toContain('value={tab} onChange={setTab}');
    const toolbar=read('app/components/workspace/hercules/original/components/table-toolbar.tsx');
    expect(toolbar).toContain('role="group" aria-label="Filter records"');
    expect(toolbar).toContain('type="button"');
    expect(toolbar).toContain('aria-pressed={value === f.value}');
    expect(toolbar).toContain('onClick={() => onChange?.(f.value)}');
  });

  it('keeps driver operational actions as real buttons and textual status labels', () => {
    const source = read('app/driver/page.tsx');
    expect(source).toContain('<Button size="lg"');
    expect(source).toContain('disabled={transitioningJobId===currentJob.id||decliningJobId===currentJob.id}');
    expect(source).toContain('onClick={()=>void runCurrentAction()}');
    expect(source).toContain('{currentAction.description}</span>');
    for (const file of ['driver', 'owner-driver']) {
      const dashboard = read(`app/components/workspace/hercules/original/routes/_app/-components/dashboards/${file}.tsx`);
      expect(dashboard).toMatch(/<StatusBadge tone=\{[^}]*\}>\{(workspaceJobOperationalLabel\(current\)|driverJobRow\(job\)\.statusLabel)\}<\/StatusBadge>/);
      expect(dashboard).toContain('<Button variant="outline" onClick=');
    }
  });

  it('keeps customer Action Centre controls as semantic buttons', () => {
    const source = read('app/customer/CustomerDashboardHome.tsx');
    expect(source).toContain('attentionItems.map((item) => <RecordRow');
    expect(source).toContain('onOpen={() => router.push(item.route)}');
    const row=read('app/components/workspace/hercules/original/components/record-rows.tsx');
    expect(row).toContain('type="button"');
    expect(row).toContain('onClick={onOpen}');
  });
});
