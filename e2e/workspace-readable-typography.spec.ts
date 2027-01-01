import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

test.use({ actionTimeout: 30000, navigationTimeout: 120000, trace:'off', video:'off', screenshot:'off' });

const roles = [
  ['customer','E2E_CUSTOMER','/customer','customer'],
  ['broker','E2E_BROKER','/broker','broker'],
  ['carrier','E2E_CARRIER_ADMIN','/admin','company_admin'],
  ['fleet-manager','E2E_FLEET_MANAGER','/admin','fleet_manager'],
  ['dispatcher','E2E_DISPATCHER','/admin','dispatcher'],
  ['owner-driver','E2E_OWNER_DRIVER','/driver','owner_driver'],
  ['company-driver','E2E_COMPANY_DRIVER','/driver','driver'],
] as const;
const shell = '[data-hercules-original-sidebar-shell="true"]';
const content = '[data-hercules-workspace-content="true"]';

function approvedOrigin(baseURL: string | undefined) {
  if (process.env.XDRIVE_E2E_APPROVED_SYNTHETIC_ROLE_ACCOUNTS !== '1' || !baseURL)
    throw new Error('Explicit approval of isolated synthetic role accounts and loopback test baseURL is required');
  const base = new URL(baseURL);
  if (!['127.0.0.1','localhost','[::1]'].includes(base.hostname) || !['http:','https:'].includes(base.protocol) || base.username || base.password)
    throw new Error('Only an approved loopback test origin is permitted');
  return base.origin;
}

async function capture(page: Page, file: string) {
  await page.screenshot({path:file,fullPage:true,mask:[
    page.locator('[data-hercules-workspace-identity]'),page.getByLabel('Account menu'),
    page.locator('input[type=password],input[type=email]'),
  ]});
}

for(const [role,prefix,home,expectedRole] of roles) test(role+' Original authenticated workspace typography',async({page,baseURL})=>{
  test.setTimeout(480000);
  const origin = approvedOrigin(baseURL);
  const email=process.env[prefix+'_EMAIL'], password=process.env[prefix+'_PASSWORD'];
  if(!email||!password) throw new Error(role+': approved synthetic credentials required');
  const output=process.env.DIARY_E2E_OUTPUT;
  const report:{role:string; pages:unknown[]; menus:unknown[]; status:string; stage:string}={role,pages:[],menus:[],status:'running',stage:'login'};
  const ensureRole=async()=>{
    expect(new URL(page.url()).origin).toBe(origin);
    await expect(page.locator(shell)).toHaveCount(1,{timeout:45000});
    await expect(page.locator(shell)).toHaveAttribute('data-workspace-role',expectedRole);
    await expect(page.locator(content)).toBeVisible();
    await expect(page.locator('#password')).toHaveCount(0);
  };
  const signIn=async()=>{
    await page.goto(new URL('/login',origin).href,{waitUntil:'domcontentloaded'});
    await page.locator('#email').waitFor({timeout:30000});
    if(new URL(page.url()).origin!==origin) throw new Error('Login origin changed');
    await page.waitForFunction(()=>{const form=document.querySelector('form');return form&&Object.keys(form).some(key=>key.startsWith('__reactProps$'));},undefined,{timeout:30000});
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.locator('button[type=submit]').first().click();
    await page.waitForFunction(()=>!location.pathname.startsWith('/login'),undefined,{timeout:90000});
    if(new URL(page.url()).origin!==origin) throw new Error('Login redirect left isolated origin');
  };
  const inspect=async()=>page.evaluate(()=>{
    const scope=document.querySelector('[data-hercules-original-sidebar-shell="true"]');
    const body=scope?.querySelector('[data-hercules-workspace-content="true"]');
    if(!scope||!body) return {count:0,small:[{kind:'missing-original-scope',size:0}],family:'',overflow:0};
    const visible=(node:Element)=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    const controls=Array.from(body.querySelectorAll('button[data-slot=button],input[data-slot=input],select[data-slot=native-select],textarea[data-slot=textarea],[role=tab],a[href]')).filter(e=>visible(e)&&(e.matches('input,select,textarea')||e.textContent?.trim()));
    // Original compact controls may be 12/13px; normal page headings and table hierarchy remain distinct.
    const headings=Array.from(body.querySelectorAll('h1,h2')).filter(visible);
    const small=[...controls.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>({kind:'control',size:parseFloat(getComputedStyle(e).fontSize)})),...headings.filter(e=>parseFloat(getComputedStyle(e).fontSize)<(e.tagName==='H1'?20:14)).map(e=>({kind:e.tagName,size:parseFloat(getComputedStyle(e).fontSize)}))];
    return {count:controls.length+headings.length,small,family:getComputedStyle(scope).fontFamily,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
  });
  try{
    await page.setViewportSize({width:1680,height:1000});
    await signIn();
    report.stage='authenticated-navigation';
    await page.goto(new URL(home,origin).href,{waitUntil:'domcontentloaded'});
    await ensureRole();
    const sidebar=page.locator('[data-hercules-original-sidebar="true"]');
    await expect(sidebar).toBeVisible();
    const routes = new Set<string>([home]);
    for(const href of await sidebar.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')!))){
      const url=new URL(href,origin);
      if(url.origin===origin&&(url.pathname===home||url.pathname.startsWith(home+'/'))) routes.add(url.pathname+url.search);
    }
    expect(routes.size).toBeGreaterThan(1);
    // The actual account menu uses a managed portal, and Escape must dismiss it.
    const account=page.getByRole('button',{name:'Account menu',exact:true});
    await account.click();
    const menu=page.locator('[data-slot="dropdown-menu-content"]').filter({has:page.getByRole('menuitem')});
    await expect(menu).toBeVisible();
    const menuCount=await menu.getByRole('menuitem').count();
    expect(menuCount).toBeGreaterThan(0);
    report.menus.push({name:'account',menuCount});
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(account).toBeFocused();
    for(const route of routes){
      report.stage='route-measurement';
      await page.setViewportSize({width:1680,height:1000});
      if(new URL(page.url()).pathname!==new URL(route,origin).pathname){
        const link=sidebar.locator('a[href='+JSON.stringify(route)+']').first();
        await expect(link).toBeVisible();
        await link.click();
        await page.waitForURL(url=>url.origin===origin&&url.pathname===new URL(route,origin).pathname,{timeout:120000});
      }
      await ensureRole();
      await page.evaluate(()=>document.fonts.ready);
      const faceWitness=await page.evaluate(async()=>{
        const loaded=await document.fonts.load('400 14px "Instrument Sans"','\u0103\u00E2\u00EE\u0219\u021B');
        return loaded.some(face=>face.family.replace(/['"]/g,'')==='Instrument Sans'&&face.status==='loaded');
      });
      expect(faceWitness).toBe(true);
      for(const width of [1680,1024,390]){
        await page.setViewportSize({width,height:1000});
        const measurement=await inspect();
        report.pages.push({route:new URL(route,origin).pathname,width,...measurement});
        expect(measurement.count).toBeGreaterThan(0);
        expect(measurement.small).toEqual([]);
        expect(measurement.family).toContain('Instrument Sans');
        expect(measurement.overflow).toBeLessThanOrEqual(1);
        await expect(page.getByRole('heading',{name:'404',exact:true})).toHaveCount(0);
      }
      if(output&&route===home){
        fs.mkdirSync(output,{recursive:true});
        await page.setViewportSize({width:1680,height:1000});
        await capture(page,path.join(output,role+'-dashboard.png'));
      }
    }
    report.status='passed';
  }catch{
    report.status='failed';
    throw new Error(role+': isolated Original verification failed at '+report.stage+'; inspect sanitized report');
  }finally{
    await page.evaluate(()=>document.querySelectorAll<HTMLInputElement>('#email,#password').forEach(input=>{input.value='';})).catch(()=>null);
    if(output){fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,role+'-typography.json'),JSON.stringify(report,null,2));}
  }
});
