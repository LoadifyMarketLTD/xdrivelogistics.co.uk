import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import WorkspaceRetired from '../app/components/workspace/WorkspaceRetired';
const roots={admin:73,broker:34,customer:30,driver:43,'super-admin':76,'corporate-customer':10};
const keep=new Set(['app/driver/change-password/page.tsx','app/driver/official-pwa-live/page.tsx']);
const walk=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(dir+'/'+x.name):[dir+'/'+x.name]);
describe('Owner-authorised temporary complete web workspace retirement',()=>{
 it('retire every authenticated commercial/governance page, not just dashboards',()=>{
   for(const [root,count] of Object.entries(roots)){
     const pages=walk('app/'+root).filter(f=>f.endsWith('/page.tsx')&&!keep.has(f));
     expect(pages.length,root).toBe(count);
     for(const p of pages){const s=readFileSync(p,'utf8');expect(s,p).toContain('WorkspaceRetired');expect(s,p).not.toMatch(/HerculesWorkspaceShell|AdminPlatformShell|CorporateShell|DriverJobExecutionPage|WorkspaceRouteTabs|useSupabase/);if(root==='corporate-customer')expect(s,p).toContain('await corporateSession(');else expect(s.trim(),p).toMatch(/^export \{ default \} from '[^']+WorkspaceRetired';$/);}
   }
 });
 it('remove the old layout mounting chain and keep route authentication',()=>{
   for(const root of Object.keys(roots).filter(x=>x!=='corporate-customer')){
     const layouts=walk('app/'+root).filter(f=>/\/(layout|template)\.tsx$/.test(f));
     for(const p of layouts){const s=readFileSync(p,'utf8');expect(s,p).not.toMatch(/WorkspaceShell|AdminPlatformShell|DriverMasterLayoutGate|WorkspaceRouteTabs|driver-reference/);}
     expect(readFileSync('app/'+root+'/layout.tsx','utf8')).toContain('ProtectedRoute');
   }
   expect(readFileSync('app/driver/layout.tsx','utf8')).toContain('MobileDriverWorkspaceRedirect');
   expect(readFileSync('app/driver/change-password/page.tsx','utf8')).toContain('/api/driver/password');
   expect(readFileSync('app/driver/official-pwa-live/page.tsx','utf8')).toContain('/driver/reserve-pwa/index.html?live=1');
 });
 it('renders a single minimal unavailable notice without any old shell navigation or data',()=>{
    const markup=renderToStaticMarkup(<WorkspaceRetired/>);
    expect(markup).toContain('data-xdrive-workspaces-retired');
    expect(markup).toContain('Workspace temporarily unavailable');
    expect(markup).not.toMatch(/<nav|<aside|<table|<form|data-hercules|Dashboard/);
 });
});
