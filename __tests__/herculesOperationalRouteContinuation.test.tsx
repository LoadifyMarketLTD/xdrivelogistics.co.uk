import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { HerculesRegisterHeader, HerculesRegisterPage } from '../app/components/workspace/hercules/operational-register';
import { HerculesPostLoadPanel, useHerculesPostLoadDialog } from '../app/components/workspace/hercules/post-load';

const read=(path:string)=>readFileSync(path,'utf8');
describe('Hercules operational route continuation',()=>{
  it('renders one title with original page, panel and register control slots',()=>{
    const html=renderToStaticMarkup(<HerculesRegisterPage><HerculesRegisterHeader title={<h1 title="Existing job description">Jobs</h1>}
      summary={<span>5 jobs in this view</span>} controls={<input aria-label="Search jobs"/>}
      actions={<button>Refresh</button>} tabs={<div role="tablist"><button role="tab" aria-selected="true">Active</button></div>}
      pagination={<label>Per page<select aria-label="Page size"><option>25</option></select></label>}
      subtabs={<button>Exceptions</button>}/><div>Existing booking actions</div></HerculesRegisterPage>);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    for(const label of ['Jobs','Existing job description','5 jobs in this view','Search jobs','Refresh','Active','Page size','Exceptions','Existing booking actions','data-hercules-page-header'])expect(html).toContain(label);
  });
  it('provides no workspace dialog on independently mounted native forms',()=>{
    function Probe(){return <span>{useHerculesPostLoadDialog()?'Dialog':'Standalone'}</span>;}
    expect(renderToStaticMarkup(<Probe/>)).toContain('Standalone');
  });
  it('uses 4179 modal structure and original field groups, not an old page wrapper',()=>{
    const source=read('app/components/workspace/hercules/post-load.tsx');
    for(const marker of ['<Dialog open','<DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"','<DialogHeader>','<DialogTitle>Post a load','onEscapeKeyDown','onPointerDownOutside'])expect(source).toContain(marker);
    expect(source).not.toContain('<PageContainer>');
    const html=renderToStaticMarkup(<HerculesPostLoadPanel title="Pickup"><input aria-label="Pickup postcode"/><button>Save Draft</button></HerculesPostLoadPanel>);
    for(const label of ['Pickup postcode','Save Draft','data-slot="field-group"'])expect(html).toContain(label);
  });
  it.each([
    ['app/broker/post-load/page.tsx','broker'],
    ['app/customer/CustomerWorkspaceModules.tsx','customer'],
    ['app/driver/post-load/page.tsx','owner'],
  ])('mounts the original Post Load wrapper in %s', (path,mode)=>{
    const source=read(path);
    expect(source).toContain('<HerculesPostLoad>');
    expect(source).toContain('mode="'+mode+'"');
  });
  it('does not use the presentation flag to change role-specific schedule validation or submission mode',()=>{
    const source=read('app/components/workspace/LoadPostingForm.tsx');
    expect(source).toContain('const postingDialog=useHerculesPostLoadDialog();');
    expect(source).toContain('postingDialog?.setBusy(true)');
    const web=source.slice(source.indexOf('// Authenticated Hercules 4179 view'),source.indexOf('// Independent Fresh PWA visual primitives'));
    expect(web).not.toContain('style={{ order:');
    expect(source).toContain('companyScheduleError=companyAdmin?companyAdminRouteScheduleError');
    expect(source).toContain("mode: mode === 'owner' ? 'admin' : mode");
  });
  it('mounts original full booking and quote registers in actual routes',()=>{
    expect(read('app/broker/jobs/page.tsx')).toContain('<ShipperBookingRegister role="broker"');
    expect(read('app/customer/CustomerOperationalPages.tsx')).toContain('<ShipperBookingRegister role="customer"');
    for(const route of ['app/broker/bids/page.tsx','app/customer/quotes/page.tsx','app/driver/quotes/page.tsx']) {
      const source=read(route);
      expect(source).toContain('<HerculesQuoteRegister');
      expect(source).not.toContain('<CxQuoteCard');
    }
    const driverJobs=read('app/driver/jobs/page.tsx');
    expect(driverJobs).toContain('hercules/original/components/page-header');
    expect(driverJobs).toContain('<PageHeader eyebrow="Operations" title="My Jobs"');
    expect(driverJobs).toContain('hercules/original/components/data-table');
    expect(driverJobs).toContain('rowKey={job=>job.id}');
    expect(driverJobs).toContain('onRowClick={openBooking}');
    expect(driverJobs).toContain('renderExpandedRow={job=>expandedJobIds.has(job.id)');
    expect(driverJobs).toContain('onClick={toggleExpandAll}');
    const shipper=read('app/broker/ShipperBookingRegister.tsx');
    for(const element of ['<PageHeader','<KpiCard','<Panel','<TableToolbar','<DataTable','<BookingSheet'])expect(shipper).toContain(element);
    expect(shipper).toContain('rowKey={j=>j.id} onRowClick={j=>setSelectedId(j.id)}');
    for(const component of ['booking-register','quote-register']) {
      const source=read('app/components/workspace/hercules/'+component+'.tsx');
      for(const element of ['<PageHeader','<KpiCard','<Panel','<TableToolbar','<DataTable'])expect(source).toContain(element);
    }
  });
  it('mounts the original full My Loads register, rather than the transitional header wrapper',()=>{
    expect(read('app/broker/loads/page.tsx')).toContain('<HerculesMyLoads role="broker"');
    expect(read('app/customer/CustomerOperationalPages.tsx')).toContain('<HerculesMyLoads role="customer"');
    const source=read('app/components/workspace/hercules/original/routes/_app/loads.tsx');
    for(const element of ['<PageHeader','<KpiCard','<Panel','<TableToolbar','<DataTable','<LoadDetailSheet'])expect(source).toContain(element);
    expect(source).not.toContain('CxLoadCard');
  });

  it('preserves the approved driver wrapper guard and individual commercial role',()=>{
    const source=read('app/driver/quotes/page.tsx');
    expect(source).toContain("<ProtectedRoute allowedRoles={['driver']}>");
    expect(source).toContain('<HerculesQuoteRegister');
    expect(read('app/driver/post-load/page.tsx')).toContain("<ProtectedRoute allowedRoles={['driver']}>");
  });
});
