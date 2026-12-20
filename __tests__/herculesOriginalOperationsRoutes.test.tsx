import React from 'react';
import {readFileSync} from 'node:fs';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import OriginalCompliance,{complianceStatus,type ComplianceDocument} from '../app/components/workspace/hercules/original/routes/_app/compliance';
import OriginalAlerts,{actionHref} from '../app/components/workspace/hercules/original/routes/_app/alerts';
import type {ActionCentreEvent} from '../app/components/workspace/hercules/action-centre-model';
const event:ActionCentreEvent={id:'event',event_type:'document_expiry',entity_type:'vehicle',status:'failed',created_at:'2026-12-20T12:00:00Z',event_id:'reference',cta_href:'/admin/documents'};
const doc:ComplianceDocument={id:'doc',entity:'vehicle',entityName:'Test vehicle',type:'Insurance',rawStatus:'approved',uploadedAt:null,expiresAt:null,action:<button>Review real record</button>};
describe('Actual original Hercules operational pages on XDrive adapters',()=>{
  it('keeps a same-role link and rejects foreign, traversed or external action destinations',()=>{
    expect(actionHref(event,'admin')).toBe('/admin/documents');
    expect(actionHref(event,'driver')).toBe('/driver/notifications');
    expect(actionHref({...event,cta_href:'/admin/../super-admin/users'},'admin')).toBe('/admin/notifications');
    expect(actionHref({...event,cta_href:'https://example.com/admin/documents'},'admin')).toBe('/admin/notifications');
  });
  it('does not render alerts or zero metrics when the authenticated dataset is unavailable',()=>{
    const html=renderToStaticMarkup(<OriginalAlerts rows={[event]} role="admin" available={false} loading error="" dateRange="7d" since={0} onDateRange={vi.fn()} onRefresh={vi.fn()}/>);
    expect(html).toContain('Loading alerts');
    expect(html).toContain('Unavailable');
    expect(html).not.toContain('document expiry');
    expect(html).not.toContain('Acknowledge all');
  });
  it('retains the actual document state, does not invent upload or expiry dates, and exposes the real review action',()=>{
    const html=renderToStaticMarkup(<OriginalCompliance documents={[doc]} available loading={false} entities={['vehicle']}/>);
    expect(html).toContain('Compliance and Documents');
    expect(html).toContain('Review real record');
    expect(html).toContain('Not recorded');
    expect(html).toContain('Test vehicle');
    expect(html).toContain('Document rules');
    expect(complianceStatus({...doc,rawStatus:'rejected'},new Date())).toBe('rejected');
    expect(complianceStatus({...doc,rawStatus:'unknown'},new Date())).toBe('other');
  });
  it('hides unscoped documents and does not claim review data is available',()=>{
    const html=renderToStaticMarkup(<OriginalCompliance documents={[doc]} available={false} loading={false} entities={['driver']}/>);
    expect(html).toContain('Document records unavailable');
    expect(html).not.toContain('Test vehicle');
    expect(html).toContain('Unavailable');
    const scoped=renderToStaticMarkup(<OriginalCompliance documents={[doc]} available loading={false} entities={['driver']}/>);
    expect(scoped).not.toContain('Test vehicle');
  });
  it('uses original source imports on every affected operational route',()=>{
    for(const file of ['app/components/workspace/hercules/tracking.tsx','app/components/workspace/hercules/action-centre.tsx','app/admin/fleet/compliance/page.tsx','app/components/workspace/CompanyDocumentsPage.tsx'])expect(readFileSync(file,'utf8')).toContain('original/routes/_app/');
    for(const role of ['admin','broker','customer','driver'])expect(readFileSync('app/'+role+'/action-centre/page.tsx','utf8')).toContain('ActionCentrePage');
  });
});