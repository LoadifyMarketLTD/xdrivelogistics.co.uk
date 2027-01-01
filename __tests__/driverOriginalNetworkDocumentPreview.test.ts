import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { isRoleAllowedForPath } from '../lib/authRole';
import { safeOwnerDocumentUrl } from '../app/driver/_components/ownerDocumentPresentation';
const fixture=vi.hoisted(()=>({user:null as Record<string,unknown>|null}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:fixture.user})}));
vi.mock('../app/components/ProtectedRoute',()=>({default:({children}:{children:ReactNode})=>children}));
import DriverNetworkToolsPage from '../app/driver/network/page';
const hrefs=['/driver/loads','/driver/directory','/driver/availability','/driver/returns','/driver/messages','/driver/reports'] as const;
const base={role:'driver',workspaceRole:'driver',driverId:'driver-fixture',appAccess:true,accountStatus:'active',companyStatus:'active',driverStatus:'active',canCommercialBid:false,ownerDriverWorkspace:false} as const;
const render=(user:Record<string,unknown>|null)=>{fixture.user=user;return renderToStaticMarkup(createElement(DriverNetworkToolsPage))};
describe('original Driver network and secure document preview',()=>{
 it('does not display commercial routes for an employed Driver without explicit permission',()=>{
  const markup=render(base);
  for(const href of ['/driver/loads','/driver/directory','/driver/returns'])expect(markup).not.toContain('href="'+href+'"');
  for(const href of hrefs)expect(markup.includes('href="'+href+'"')).toBe(isRoleAllowedForPath(href,'driver',base));
  expect(markup).toContain('href="/driver/availability"');
  expect(markup).toContain('href="/driver/messages"');
 });
 it('renders permitted commercial links for explicitly authorized Driver and Owner Driver',()=>{
  const commercial={...base,canCommercialBid:true};
  const owner={...base,workspaceRole:'owner_driver' as const,ownerDriverWorkspace:true,canCommercialBid:true};
  for(const context of [commercial,owner]){
   const markup=render(context);
   for(const href of hrefs)expect(markup.includes('href="'+href+'"')).toBe(isRoleAllowedForPath(href,'driver',context));
   expect(markup).toContain('href="/driver/loads"');
   expect(markup).toContain('href="/driver/directory"');
   expect(markup).toContain('href="/driver/returns"');
  }
 });
 it('renders no network tools before identity or when active access is absent',()=>{
  for(const context of [null,{...base,appAccess:false},{...base,driverId:null}]){
   const markup=render(context);
   for(const href of hrefs)expect(markup).not.toContain('href="'+href+'"');
  }
 });
 it('keeps authenticated PDF preview, no send, and object URL cleanup including late response',()=>{
  const source=readFileSync('app/driver/_components/DriverInvoicePreviewModal.tsx','utf8');
  for(const marker of ['<Dialog open={Boolean(invoiceId)}','onOpenChange={open=>{if(!open)onClose()}}','/preview','Authorization:',"cache: 'no-store'","!blob.size || !blob.type.includes('pdf')",'if (cancelled) return;','URL.createObjectURL(blob)','URL.revokeObjectURL(objectUrl)','if (!invoiceId) return null','<iframe'])expect(source).toContain(marker);
  expect(source.indexOf('if (cancelled) return;')).toBeLessThan(source.indexOf('URL.createObjectURL(blob)'));
  expect(source).not.toContain('/submit');
  expect(source).not.toContain('driver-invoice-preview-backdrop');
 });
 it('keeps job-linked documents authenticated, cancellable and URL validated',()=>{
  const source=readFileSync('app/driver/_components/OwnerJobDocuments.tsx','utf8');
  for(const marker of ['<Panel ariaLabel="Booking documents"','readRouteAuthHeader()','encodeURIComponent(jobId)','controller.abort()','!controller.signal.aborted','safeOwnerDocumentUrl(doc.url)','Secure file unavailable','Refresh document links','rel="noopener noreferrer"'])expect(source).toContain(marker);
  expect(source).not.toContain('driver-diary-document-row');
  const valid='https://fixture.supabase.co/storage/v1/object/sign/load-documents/synthetic.pdf?token=fixture-only';
  expect(safeOwnerDocumentUrl(valid)).toBe(valid);
  for(const url of ['javascript:alert(1)','data:text/html,unsafe','http://example.com/file'])expect(safeOwnerDocumentUrl(url)).toBeNull();
 });
});
