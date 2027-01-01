import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import ts from 'typescript';

const roles = {'Company Admin':'app/admin/','Fleet Manager':'app/admin/','Dispatcher':'app/admin/','Broker':'app/broker/','Customer':'app/customer/','Company Driver':'app/driver/','Owner Driver':'app/driver/','Super Admin':'app/super-admin/','Corporate Customer':'app/corporate-customer/'};
const corporateReference = Object.freeze({'app/corporate-customer/page.tsx':'routes/_app/dashboard.tsx','app/corporate-customer/bookings/page.tsx':'routes/_app/jobs.tsx','app/corporate-customer/documents/page.tsx':'routes/_app/compliance.tsx','app/corporate-customer/invoices/page.tsx':'routes/_app/finance.tsx','app/corporate-customer/messages/page.tsx':'routes/_app/messenger.tsx','app/corporate-customer/quotes/page.tsx':'routes/_app/quotes.tsx','app/corporate-customer/request-quote/page.tsx':'routes/_app/quotes.tsx','app/corporate-customer/settings/page.tsx':'routes/_app/settings.tsx','app/corporate-customer/shipments/page.tsx':'routes/_app/loads.tsx','app/corporate-customer/tracking/page.tsx':'routes/_app/tracking.tsx'});
const gates = ['G01','G02','G03','G04','G05','G06','G07','G08'];
const maxEvidenceAgeMs = 7*24*60*60*1000;
const manifestPath = 'docs/governance/hercules-execution-evidence-v4.json';
const evidenceDir = 'docs/governance/hercules-evidence/';
const sourceRoot = 'D:/XDrive-Hercules-Recovery-Lab/r2-validation-candidate/src';
const adaptationTypes = new Set(['imports','routing','data','api','auth','permissions','types','validation','operational-state','commercial-requirement']);
const legacy = /\b(?:CxLoadCard|CxQuoteCard|JobsOperationalTable|demoData|useOps|readDemoRole)\b/;
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const canonical = value => Array.isArray(value) ? '['+value.map(canonical).join(',')+']' : value && typeof value==='object' ? '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}' : JSON.stringify(value);
const unsigned = m => { const {signature,...rest}=m; return rest; };
const evidenceOnly = p => p===manifestPath || p.startsWith(evidenceDir);
const moduleFile = /\.(?:tsx?|jsx?|mjs|cjs|css|json)$/i;
function readWithin(root, name) {
  if(!root || typeof name!=='string' || !name || name.includes('\\') || path.posix.isAbsolute(name) || name.split('/').some(s=>!s||s==='.'||s==='..')) return null;
  try {
    const realRoot=fs.realpathSync(root);
    const real=fs.realpathSync(path.join(realRoot,name));
    if(!real.startsWith(realRoot+path.sep) || !fs.statSync(real).isFile()) return null;
    return fs.readFileSync(real);
  } catch { return null; }
}
function imports(name, bytes) {
  if(!bytes) return [];
  if(/\.css$/i.test(name)) return [...bytes.toString('utf8').matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]|url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g)].map(m=>m[1]||m[2]).filter(x=>x.startsWith('.')||x.startsWith('@/'));
  if(!/\.[cm]?[jt]sx?$/.test(name)) return [];
  const ast=ts.createSourceFile(name,bytes.toString('utf8'),ts.ScriptTarget.Latest,true);
  const result=[];
  const visit=n=>{
    if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)) result.push(n.moduleSpecifier.text);
    if(ts.isCallExpression(n) && (n.expression.kind===ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression)&&n.expression.text==='require')) && n.arguments.length && ts.isStringLiteral(n.arguments[0])) result.push(n.arguments[0].text);
    ts.forEachChild(n,visit);
  };
  visit(ast);
  return result;
}
function activeImports(name,bytes) {
  if(!bytes || !/\.[cm]?[jt]sx?$/.test(name)) return imports(name,bytes);
  const ast=ts.createSourceFile(name,bytes.toString('utf8'),ts.ScriptTarget.Latest,true);
  const references=new Set();
  const scan=n=>{if(ts.isImportDeclaration(n))return;if(ts.isIdentifier(n))references.add(n.text);ts.forEachChild(n,scan);};scan(ast);
  const out=[];
  const scanModules=n=>{
    if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)) {
      const c=n.importClause;
      if(!c)out.push(n.moduleSpecifier.text);
      else if(!c.isTypeOnly){const names=[];if(c.name)names.push(c.name.text);if(c.namedBindings){if(ts.isNamespaceImport(c.namedBindings))names.push(c.namedBindings.name.text);else for(const e of c.namedBindings.elements)if(!e.isTypeOnly)names.push(e.name.text);}if(names.some(x=>references.has(x)))out.push(n.moduleSpecifier.text);}
    }else if(ts.isExportDeclaration(n)&&!n.isTypeOnly&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier))out.push(n.moduleSpecifier.text);
    else if(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(n.expression)&&n.expression.text==='require'))&&n.arguments.length&&ts.isStringLiteral(n.arguments[0]))out.push(n.arguments[0].text);
    ts.forEachChild(n,scanModules);
  };scanModules(ast);return out;
}
function resolveLocal(from,spec,known,alias='') {
  let base;
  if(spec.startsWith('@/')) base=alias+spec.slice(2);
  else if(spec.startsWith('.')) base=path.posix.normalize(path.posix.join(path.posix.dirname(from),spec));
  else return undefined;
  return [base,...['.ts','.tsx','.js','.jsx','.mjs','.css','.json'].map(e=>base+e),...['.ts','.tsx','.js','.jsx'].map(e=>base+'/index'+e)].find(p=>known.has(p)) || null;
}
function sourcePages(root) {
  if(!root) return null;
  try {
    const list = relative => fs.readdirSync(path.join(root,relative),{withFileTypes:true}).filter(x=>x.isFile()&&/\.(tsx|jsx)$/.test(x.name)).map(x=>relative+'/'+x.name);
    const pages = list('routes/_app');
    if(fs.existsSync(path.join(root,'routes/_app/admin'))) pages.push(...list('routes/_app/admin'));
    return pages.sort();
  } catch {return null;}
}
function readOriginal(root,name) {
  if(name.startsWith('convex/'))return readWithin(path.join(root,'..','convex'),name.slice(7));
  return readWithin(root,name);
}
function originalDependency(root,from,spec) {
  if(!spec.startsWith('@/')&&!spec.startsWith('.')) return undefined;
  const base=spec.startsWith('@/')?spec.slice(2):path.posix.normalize(path.posix.join(path.posix.dirname(from),spec));
  return [base,...['.ts','.tsx','.js','.jsx','.mjs','.css','.json'].map(e=>base+e),...['.ts','.tsx','.js','.jsx'].map(e=>base+'/index'+e)].find(x=>readOriginal(root,x))||null;
}
function requiredOriginalPages(root,pages) {
  const names={'Company Admin':'company_admin','Fleet Manager':'fleet_manager','Dispatcher':'dispatcher','Broker':'broker','Customer':'customer','Company Driver':'company_driver','Owner Driver':'owner_driver','Super Admin':'super_admin'};
  const site=readOriginal(root,'lib/site.ts');
  if(!site)return Object.fromEntries(Object.keys(roles).map(r=>[r,[...pages].sort()]));
  const ast=ts.createSourceFile('site.ts',site.toString('utf8'),ts.ScriptTarget.Latest,true);
  const constants=new Map();
  const get=n=>{if(!n)return undefined;if(ts.isStringLiteral(n))return n.text;if(ts.isIdentifier(n))return constants.get(n.text);if(ts.isArrayLiteralExpression(n))return n.elements.flatMap(e=>ts.isSpreadElement(e)?(get(e.expression)||[]):[get(e)]);return undefined;};
  const groups=[];
  const visit=n=>{
    if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)){const v=get(n.initializer);if(v!==undefined&&!(Array.isArray(v)&&v.includes(undefined)))constants.set(n.name.text,v);}
    if(ts.isObjectLiteralExpression(n)){
      const prop=k=>n.properties.find(p=>ts.isPropertyAssignment(p)&&(ts.isIdentifier(p.name)||ts.isStringLiteral(p.name))&&p.name.text===k)?.initializer;
      const to=get(prop('to')),roles=get(prop('roles'));
      if(typeof to==='string'&&(Array.isArray(roles)||roles==='all'))groups.push({to,roles});
    }
    ts.forEachChild(n,visit);
  };visit(ast);
  const result={};
  for(const [role,code] of Object.entries(names))result[role]=groups.filter(x=>x.roles==='all'||x.roles.includes(code)).map(x=>'routes/_app'+x.to+(x.to==='/admin'?'/index':'')+'.tsx').filter(x=>pages.includes(x)).sort();
  // Corporate Customer is an XDrive tenant role, not an original Hercules role.
  result['Corporate Customer']=[...new Set(Object.values(corporateReference))].sort();
  if(result['Corporate Customer'].some(p=>!pages.includes(p)))throw Error('Corporate reference inventory incomplete');
  if(Object.values(result).some(x=>!x.length)||pages.some(p=>!Object.values(result).some(x=>x.includes(p))))throw Error('Original navigation role inventory incomplete');
  return result;
}
function originalBaseline(root) {
  const pages=sourcePages(root);if(!pages)throw Error('Original source unavailable');
  const required=requiredOriginalPages(root,pages);
  const queue=[...pages,'routes/_app.tsx',...['index.css','shadcn.css'].filter(p=>readOriginal(root,p))],seen=new Set(),files=[],packages=new Set(),unresolved=[];
  while(queue.length){
    const file=queue.pop();if(seen.has(file))continue;seen.add(file);
    const bytes=readOriginal(root,file);if(!bytes)throw Error('Missing original root '+file);
    const dependencies=[];
    const runtimeBoundary=file==='router.tsx'; // Next.js replaces the generated TanStack graph; governance pages are inventoried from explicit source routes.
    if(!runtimeBoundary)for(const spec of [...new Set(imports(file,bytes))].sort()){
      const target=originalDependency(root,file,spec);
      if(target===undefined){packages.add(spec);dependencies.push({specifier:spec,kind:'package'});}
      else if(target===null){unresolved.push({file,specifier:spec});dependencies.push({specifier:spec,kind:'unresolved'});}
      else{dependencies.push({specifier:spec,kind:'source',target});queue.push(target);}
    }
    files.push({source:file,sourceSha256:sha(bytes),dependencies,...(runtimeBoundary?{functionalBoundary:'routing'}:{})});
  }
  files.sort((a,b)=>a.source.localeCompare(b.source,'en'));
  unresolved.sort((a,b)=>(a.file+a.specifier).localeCompare(b.file+b.specifier,'en'));
  return {pages,required,files,packages:[...packages].sort(),unresolved};
}
function freshEvidence(v,now) {
  const start=Date.parse(v.observedAt),end=Date.parse(v.expiresAt);
  return Number.isFinite(start)&&Number.isFinite(end)&&start<=now&&end>now&&end>start&&end-start<=maxEvidenceAgeMs;
}
function captureFormat(bytes) {
  return !!bytes&&(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||(bytes[0]===0xff&&bytes[1]===0xd8&&bytes.at(-2)===0xff&&bytes.at(-1)===0xd9));
}
function verify({root,source,m,ctx,key}) {
  const errors=[]; const fail=(code,detail)=>errors.push(code+' '+detail);
  const list=Array.isArray(m.pages)?m.pages:[];
  const mapping=new Map(); const integrated=new Map();
  const inventory=new Set(Array.isArray(m.originalPages)?m.originalPages:[]);
  const originalInventory=sourcePages(source);
  if(m.schemaVersion!==4) fail('E00','invalid evidence schema; nine-workspace v4 required');
  const now=ctx.now??Date.now();
  const sourceFiles=new Map((Array.isArray(m.originalFiles)?m.originalFiles:[]).map(f=>[f.source,f]));
  if(!sourceFiles.size||sourceFiles.size!==m.originalFiles?.length||m.originalBaselineSha256!==sha(canonical(m.originalFiles)))fail('E01','original baseline digest mismatch');
  if(source)try{const b=originalBaseline(source);if(canonical(b.files)!==canonical(m.originalFiles)||canonical(b.required)!==canonical(m.requiredOriginalPagesByRole)||canonical(b.packages)!==canonical(m.detectedOriginalPackages)||canonical(b.unresolved)!==canonical(m.unresolvedOriginalDependencies))fail('E01','frozen original dependency/role baseline mismatch');}catch(e){fail('E01',e.message);}
  if(!Array.isArray(m.unresolvedOriginalDependencies)||m.unresolvedOriginalDependencies.length)fail('E03','unresolved original source dependencies');
  if(!ctx.identity) fail('E00','repository or checkout identity not verified');
  if(!ctx.clean) fail('E08','working tree is not clean');
  if(!ctx.candidateValid || m.candidateCommit!==ctx.candidate || m.candidateTree!==ctx.tree) fail('E08','candidate commit/tree mismatch or non-evidence changes after candidate');
  try { if(!key || !m.signature || !crypto.verify(null,Buffer.from(canonical(unsigned(m))),key,Buffer.from(m.signature,'base64'))) fail('E08','independent signature missing or invalid'); } catch { fail('E08','independent signature invalid'); }
  if(!inventory.size || (originalInventory && canonical([...inventory].sort())!==canonical(originalInventory))) fail('E01','original page inventory mismatch');
  if(source && !originalInventory) fail('E01','authorized local source unavailable');
  const artifact = (p,digest,code) => {
    const data=readWithin(root,p);
    if(!data || !ctx.tracked.has(p) || !/^[a-f0-9]{64}$/.test(digest||'') || sha(data)!==digest) {fail(code,'missing/untracked/changed artifact '+String(p)); return null;}
    return data;
  };
  for(const f of Array.isArray(m.files)?m.files:[]) {
    if(!f.source || mapping.has(f.source) || !f.integrated || integrated.has(f.integrated)) {fail('E02','duplicate/invalid source mapping');continue;}
    const pinned=sourceFiles.get(f.source);
    if(!pinned||pinned.sourceSha256!==f.sourceSha256)fail('E01','source mapping not bound to original baseline '+f.source);
    if(f.snapshotSha256!==f.sourceSha256)fail('E01','transferred snapshot differs from original '+f.source);
    const snapshot=artifact(f.snapshot,f.snapshotSha256,'E01');
    if(source) {
      const orig=readOriginal(source,f.source);
      if(!orig || sha(orig)!==f.sourceSha256) fail('E01','original missing/hash mismatch '+f.source);
    }
    const target=artifact(f.integrated,f.integratedSha256,'E02');
    if(snapshot&&target&&sha(snapshot)!==sha(target)) {
      if(!Array.isArray(f.adaptations)||!f.adaptations.length||f.adaptations.some(a=>!adaptationTypes.has(a.type)||typeof a.reason!=='string'||a.reason.trim().length<12)) fail('E02','undocumented adaptation '+f.source);
      if(f.adaptationBindingSha256!==sha(canonical({sourceSha256:f.sourceSha256,snapshotSha256:f.snapshotSha256,integratedSha256:f.integratedSha256,adaptations:f.adaptations})))fail('E02','adaptation not bound to exact file revisions '+f.source);
    }
    mapping.set(f.source,{...f,snapshotBytes:snapshot,targetBytes:target});
    integrated.set(f.integrated,f.source);
  }
  const knownSource=new Set(mapping.keys());
  const approvedPackages=new Set(Array.isArray(m.originalPackages)?m.originalPackages:[]);
  for(const f of mapping.values()) for(const spec of (sourceFiles.get(f.source)?.functionalBoundary==='routing'?[]:imports(f.source,f.snapshotBytes))) {
    const dep=resolveLocal(f.source,spec,knownSource);
    if(dep===null) fail('E03','original dependency missing '+f.source+' -> '+spec);
    else if(dep===undefined && !approvedPackages.has(spec)) fail('E03','unreviewed external dependency '+f.source+' -> '+spec);
  }
  for(const name of inventory) if(!mapping.has(name)) fail('E01','original page not transferred '+name);
  for(const name of sourceFiles.keys())if(!mapping.has(name))fail('E03','original transitive dependency not transferred/adapted '+name);
  for(const packageName of m.detectedOriginalPackages??[])if(!approvedPackages.has(packageName))fail('E03','external dependency review missing '+packageName);
  const covered=new Set(), roleCovered=new Set(), seen=new Set();
  const routeSet=new Set(ctx.routes);
  const knownActive=new Set(ctx.tracked);
  const reachable=(start,id)=>{
    const visited=new Set(), todo=[start];
    while(todo.length) {
      const current=todo.pop(); if(visited.has(current)) continue; visited.add(current);
      const bytes=readWithin(root,current);
      if(!bytes) {fail('E06',id+' missing active file '+current);continue;}
      if(/\.[cm]?[jt]sx?$/.test(current)) {
        const ast=ts.createSourceFile(current,bytes.toString('utf8'),ts.ScriptTarget.Latest,true);
        let bad=false; const visit=n=>{if(ts.isIdentifier(n)&&legacy.test(n.text))bad=true;ts.forEachChild(n,visit);};visit(ast);
        if(bad) fail('E04',id+' legacy/demo identifier in active dependency '+current);
      }
      for(const spec of activeImports(current,bytes)) {
        const d=resolveLocal(current,spec,knownActive);
        if(d===null) fail('E03',id+' unresolved active dependency '+current+' -> '+spec);
        else if(d) todo.push(d);
      }
    }
    return visited;
  };
  for(const p of list) {
    const id=p.role+' '+p.route;
    if(!roles[p.role]||typeof p.route!=='string'||!p.route.startsWith(roles[p.role])||!routeSet.has(p.route)||seen.has(id)) {fail('E06','invalid/duplicate route-role '+id);continue;}
    seen.add(id);
    artifact(p.route,p.routeSha256,'E06');
    if(p.kind==='page') {
      if(p.role==='Corporate Customer' && corporateReference[p.route]!==p.source)fail('E06',id+' unmapped or incorrect Corporate Customer reference module');
      const f=mapping.get(p.source);
      if(!f||!inventory.has(p.source)||f.integrated!==p.component) fail('E06',id+' no original component mapping');
      else {
        covered.add(p.source);roleCovered.add(p.role+' '+p.source);
        const graph=reachable(p.route,id);
        if(!graph.has(p.component)) fail('E06',id+' component not in actual import graph');
        const shell=mapping.get('routes/_app.tsx');
        if(!shell||!Array.isArray(p.layouts)||!p.layouts.length) fail('E06',id+' original shell/layout mapping missing');
        else {
          const layoutGraphs=p.layouts.map(l=>{if(!ctx.tracked.has(l)||!l.endsWith('/layout.tsx')||!p.route.startsWith(path.posix.dirname(l)+'/')) fail('E06',id+' invalid layout '+l); return reachable(l,id);});
          if(!layoutGraphs.some(g=>g.has(shell.integrated))) fail('E06',id+' original shell not linked by layout');
        }
      }
    } else if(!['denied','redirect'].includes(p.kind)||!p.reason) fail('E06',id+' missing route disposition');
    for(const gate of gates) {
      const e=p.evidence?.[gate];
      const bytes=artifact(e?.file,e?.sha256,gate);
      if(!bytes) continue;
      if(!e.file.startsWith(evidenceDir)) {fail(gate,id+' invalid evidence directory');continue;}
      let v;try{v=JSON.parse(bytes);}catch{fail(gate,id+' invalid JSON');continue;}
      if(v.gate!==gate||v.role!==p.role||v.route!==p.route||v.candidateCommit!==m.candidateCommit||v.candidateTree!==m.candidateTree||v.status!=='PASS'||!Array.isArray(v.checks)||!v.checks.length||v.checks.some(c=>c.status!=='PASS'||!c.name)) fail(gate,id+' stale or incomplete evidence');
      if(!freshEvidence(v,now)) fail(gate,id+' expired, future-dated or missing evidence validity');
      if(['G01','G04','G05','G06'].includes(gate)&&(v.authenticated!==true||v.mocked!==false)) fail(gate,id+' authenticated non-mock evidence required');
      if(gate==='G05'&&v.crossTenantDenied!==true) fail(gate,id+' cross-tenant denial not proven');
      if(gate==='G02'&&(p.kind==='page')&&(v.unauthorizedDifferences!==0||!v.originalCapture||!v.integratedCapture)) fail(gate,id+' visual parity not demonstrated');
      if(!Array.isArray(v.artifacts)||!v.artifacts.length) fail(gate,id+' raw test artifacts missing');
      else {
        for(const a of v.artifacts) { if(!a.file?.startsWith(evidenceDir))fail(gate,id+' artifact outside evidence scope'); artifact(a.file,a.sha256,gate); }
        if(gate==='G02'&&p.kind==='page'){
          const refs=[v.originalCapture,v.integratedCapture,v.domComparison,v.computedStylesComparison,v.geometryComparison];
          if(new Set(refs).size!==5||!refs.every(c=>c&&v.artifacts.some(a=>a.file===c)))fail(gate,id+' missing independent screenshot/DOM/style/geometry artifacts');
          for(const c of refs.slice(0,2))if(!captureFormat(readWithin(root,c)))fail(gate,id+' invalid screenshot bytes');
          for(const c of refs.slice(2))try{const record=JSON.parse(readWithin(root,c));if(!Array.isArray(record.comparisons)||!record.comparisons.length||record.comparisons.some(x=>x.authorized!==true&&x.equal!==true))fail(gate,id+' unapproved structural difference '+c);}catch{fail(gate,id+' invalid comparison '+c);}
        }
      }
    }
  }
  for(const [role,prefix] of Object.entries(roles)) for(const route of ctx.routes.filter(r=>r.startsWith(prefix))) if(!seen.has(role+' '+route)) fail('E06','unregistered '+role+' '+route);
  for(const role of Object.keys(roles)) if(!list.some(p=>p.role===role&&p.kind==='page')) fail('E06','no active original page for '+role);
  for(const name of inventory) if(!covered.has(name)) fail('E06','original page not activated '+name);
  for(const role of Object.keys(roles)){const required=m.requiredOriginalPagesByRole?.[role];if(!Array.isArray(required)||!required.length)fail('E06','missing original role inventory '+role);else for(const name of required)if(!roleCovered.has(role+' '+name))fail('E06','original page not activated for role '+role+' '+name);}
  return {release:errors.length?'BLOCKED':'PASS',registered:list.length,trackedRoutes:ctx.routes.length,roles:Object.keys(roles).length,errors};
}
function git(root,...args){return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function independentPath(p) {
  return /^(?:app\/driver-pwa-fresh\/|driver-pwa-reserve\/|app\/page\.tsx$|app\/\(marketing\)\/|public\/homepage\/)/.test(p);
}
function changedScope(root,base,head) {
  if(!/^[a-f0-9]{40}$/.test(base||''))throw Error('Verified published/base SHA required');
  git(root,'merge-base','--is-ancestor',base,head);
  const changed=git(root,'diff','--no-renames','--name-only',base,head).split(/\r?\n/).filter(Boolean);
  return {changed,required:changed.some(p=>!independentPath(p))};
}
function release() {
  const root=process.cwd();
  const head=git(root,'rev-parse','HEAD');
  const scopeArg=process.argv.indexOf('--changed-since');
  if(scopeArg!==-1) {
    const scope=changedScope(root,process.argv[scopeArg+1],head);
    if(!scope.required){
      if(git(root,'status','--porcelain'))throw Error('Independent-only scope requires a clean checkout');
      if(!/github\.com[:/]LoadifyMarketLTD\/xdrivelogistics\.co\.uk(?:\.git)?$/i.test(git(root,'remote','get-url','origin')))throw Error('Wrong remote');
      console.log('HERCULES_GATE_NOT_APPLICABLE verified independent-only diff paths='+scope.changed.length);return;
    }
  }
  const m=JSON.parse(fs.readFileSync(path.join(root,manifestPath),'utf8'));
  const tracked=new Set(git(root,'ls-tree','-r','--name-only',head).split(/\r?\n/).filter(Boolean));
  const routes=[...tracked].filter(p=>Object.values(roles).some(prefix=>p.startsWith(prefix))&&/\/page\.(tsx|jsx|ts|js)$/.test(p));
  let candidateValid=false,tree='';
  if(/^[a-f0-9]{40}$/.test(m.candidateCommit||'')) try {
    git(root,'merge-base','--is-ancestor',m.candidateCommit,head);
    tree=git(root,'rev-parse',m.candidateCommit+'^{tree}');
    const delta=git(root,'diff','--name-only',m.candidateCommit,head).split(/\r?\n/).filter(Boolean);
    candidateValid=delta.every(evidenceOnly);
  } catch {}
  let identity=false;
  try {identity=path.resolve(git(root,'rev-parse','--show-toplevel')).toLowerCase()===path.resolve(root).toLowerCase() && /github\.com[:/]LoadifyMarketLTD\/xdrivelogistics\.co\.uk(?:\.git)?$/i.test(git(root,'remote','get-url','origin'));}catch{}
  const clean=!git(root,'status','--porcelain');
  const ctx={identity,clean,candidateValid,candidate:m.candidateCommit,tree,tracked,routes};
  const key=process.env.HERCULES_GUARDIAN_PUBLIC_KEY?.replaceAll('\\n','\n');
  const result=verify({root,source:process.platform==='win32'?sourceRoot:null,m,ctx,key});
  console.log(JSON.stringify({head,...result},null,2));process.exitCode=result.release==='PASS'?0:1;
}
function selfTest() {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hercules-gate-test-'));
  const root=path.join(temp,'repo'),source=path.join(temp,'src');
  const tracked=new Set();
  const put=(base,p,data)=>{const file=path.join(base,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);if(base===root)tracked.add(p);return sha(fs.readFileSync(file));};
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
  const candidate='a'.repeat(40),tree='b'.repeat(40);
  try {
    const originals={'routes/_app/jobs.tsx':"import { Panel } from '@/components/panel'; export default function Jobs(){ return <Panel/>; }",'components/panel.tsx':'export function Panel(){return <section/>;}','routes/_app.tsx':'export default function Shell(){return <main/>;}'};
    const names={'routes/_app/jobs.tsx':'ui/jobs.tsx','components/panel.tsx':'ui/panel.tsx','routes/_app.tsx':'ui/shell.tsx'};
    const m={schemaVersion:4,candidateCommit:candidate,candidateTree:tree,originalPages:['routes/_app/jobs.tsx'],originalPackages:[],files:[],pages:[]};
    for(const [p,body] of Object.entries(originals)){
      const snapshot='hercules-reference/'+p;
      const sourceSha256=put(source,p,body);put(root,snapshot,body);
      const integrated=names[p],integratedSha256=put(root,integrated,body.replace('@/components/panel','./panel'));
      const adaptations=[{type:'imports',reason:'Adapt original module path for integration'}],snapshotSha256=sourceSha256;
      m.files.push({source:p,snapshot,sourceSha256,snapshotSha256,integrated,integratedSha256,adaptations,adaptationBindingSha256:sha(canonical({sourceSha256,snapshotSha256,integratedSha256,adaptations}))});
    }
    const baselineSource=originalBaseline(source);Object.assign(m,{originalFiles:baselineSource.files,originalBaselineSha256:sha(canonical(baselineSource.files)),requiredOriginalPagesByRole:baselineSource.required,detectedOriginalPackages:baselineSource.packages,unresolvedOriginalDependencies:baselineSource.unresolved});
    const fixtureRoute=prefix=>prefix+(prefix==='app/corporate-customer/'?'bookings/':'jobs/')+'page.tsx';
    const routes=[...new Set(Object.values(roles))].map(fixtureRoute);
    for(const [role,prefix] of Object.entries(roles)){
      const route=fixtureRoute(prefix),layout=prefix+'layout.tsx';
      const routeSha256=put(root,route,"import Jobs from '../../../ui/jobs'; export default Jobs;");
      put(root,layout,"import Shell from '../../ui/shell'; export default Shell;");
      const p={role,route,routeSha256,kind:'page',source:'routes/_app/jobs.tsx',component:'ui/jobs.tsx',layouts:[layout],evidence:{}};
      for(const gate of gates){
        const dir=evidenceDir+role.replaceAll(' ','-')+'/'+gate+'/';
        const a=dir+'original.png',b=dir+'integrated.png',file=dir+'result.json';
        const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jYqkAAAAASUVORK5CYII=','base64');
        const dom=dir+'dom.json',styles=dir+'styles.json',geometry=dir+'geometry.json';
        const artifacts=[{file:a,sha256:put(root,a,img)},{file:b,sha256:put(root,b,img)},...[dom,styles,geometry].map(file=>({file,sha256:put(root,file,JSON.stringify({comparisons:[{equal:true}]}))}))];
        const v={gate,role,route,candidateCommit:candidate,candidateTree:tree,status:'PASS',checks:[{name:'fixture assertion',status:'PASS'}],authenticated:true,mocked:false,crossTenantDenied:true,unauthorizedDifferences:0,originalCapture:a,integratedCapture:b,domComparison:dom,computedStylesComparison:styles,geometryComparison:geometry,observedAt:new Date(Date.now()-1000).toISOString(),expiresAt:new Date(Date.now()+86400000).toISOString(),artifacts};
        p.evidence[gate]={file,sha256:put(root,file,JSON.stringify(v))};
      }m.pages.push(p);
    }
    const ctx={identity:true,clean:true,candidateValid:true,candidate,tree,tracked,routes};
    const sign=x=>{x.signature=crypto.sign(null,Buffer.from(canonical(unsigned(x))),privateKey).toString('base64');return x;};
    const run=x=>verify({root,source,m:sign(x),ctx,key:publicKey});
    const baseline=run(m); if(baseline.release!=='PASS')throw Error('positive failed '+JSON.stringify(baseline.errors));
    console.log('PASS positive conforming synthetic fixture');
    const cases=[
      ['missing original','E01',x=>{const p='routes/_app/jobs.tsx';fs.unlinkSync(path.join(source,p));return()=>put(source,p,originals[p]);}],
      ['wrong hash','E01',x=>{x.files[0].sourceSha256='0'.repeat(64);}],
      ['missing dependency','E03',x=>{x.files=x.files.filter(f=>f.source!=='components/panel.tsx');}],
      ['unregistered route','E06',x=>{x.pages.pop();}],
      ['unused original import','E06',x=>{const p=x.pages[0].route,old=fs.readFileSync(path.join(root,p));x.pages[0].routeSha256=put(root,p,"import Jobs from '../../../ui/jobs'; export default function Other(){ return <div/>; }");return()=>put(root,p,old);}],
      ['legacy reachable','E04',x=>{const p='ui/jobs.tsx',old=fs.readFileSync(path.join(root,p));put(root,p,'export const demoData = 1;');return()=>put(root,p,old);}],
      ['missing evidence','G01',x=>{delete x.pages[0].evidence.G01;}],
      ['changed evidence','G02',x=>{const f=x.pages[0].evidence.G02.file,old=fs.readFileSync(path.join(root,f));put(root,f,'modified');return()=>put(root,f,old);}],
      ['unauthenticated','G06',x=>alter(x,'G06',v=>v.authenticated=false)],
      ['other commit','G08',x=>alter(x,'G08',v=>v.candidateCommit='c'.repeat(40))],
      ['visual difference','G02',x=>alter(x,'G02',v=>v.unauthorizedDifferences=1)],
      ['expired evidence','G06',x=>alter(x,'G06',v=>{v.observedAt=new Date(Date.now()-86400000).toISOString();v.expiresAt=new Date(Date.now()-1000).toISOString();})],
      ['snapshot hash mismatch','E01',x=>{x.files[0].snapshotSha256='0'.repeat(64);}],
      ['unbound adaptation','E02',x=>{x.files[0].adaptationBindingSha256='0'.repeat(64);}],
      ['missing DOM comparison','G02',x=>alter(x,'G02',v=>delete v.domComparison)],
      ['role coverage incomplete','E06',x=>{x.requiredOriginalPagesByRole['Fleet Manager'].push('routes/_app/no-such-page.tsx');}],
      ['omitted Super Admin','E06',x=>{x.pages=x.pages.filter(p=>p.role!=='Super Admin');}],
      ['omitted Corporate Customer','E06',x=>{x.pages=x.pages.filter(p=>p.role!=='Corporate Customer');}],
      ['obsolete seven-role schema','E00',x=>{x.schemaVersion=3;}],
      ['mocked commercial evidence','G04',x=>alter(x,'G04',v=>v.mocked=true)],
      ['no cross-tenant denial','G05',x=>alter(x,'G05',v=>v.crossTenantDenied=false)],
      ['wrong corporate reference','E06',x=>{x.pages.find(p=>p.role==='Corporate Customer').source='routes/_app/quotes.tsx';}]
    ];
    function alter(x,g,change){const e=x.pages[0].evidence[g],old=fs.readFileSync(path.join(root,e.file)),v=JSON.parse(old);change(v);e.sha256=put(root,e.file,JSON.stringify(v));return()=>put(root,e.file,old);}
    for(const [name,expected,mutate] of cases){
      const x=JSON.parse(JSON.stringify(m));const cleanup=mutate(x);try{const r=run(x);if(r.release!=='BLOCKED'||!r.errors.some(e=>e.startsWith(expected+' ')))throw Error(name+' not rejected by '+expected);console.log('PASS negative '+name);}finally{if(typeof cleanup==='function')cleanup();}
    }
    const unsignedFixture=JSON.parse(JSON.stringify(m));unsignedFixture.signature='invalid';
    const sig=verify({root,source,m:unsignedFixture,ctx,key:publicKey});if(!sig.errors.some(e=>e.startsWith('E08 independent signature')))throw Error('invalid signature accepted');console.log('PASS negative invalid signature');
    if(independentPath('app/super-admin/page.tsx')||independentPath('app/api/super-admin/users/route.ts')||independentPath('app/corporate-customer/page.tsx')||!independentPath('app/page.tsx')||independentPath('app/admin/jobs/page.tsx')||independentPath('lib/auth.ts')||independentPath('scripts/netlify-release-gate.mjs'))throw Error('scope classification failed');console.log('PASS expanded workspace scope isolation');
    console.log('HERCULES_GATE_SELF_TEST_PASS 25/25 (synthetic only)');
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
try { if(process.argv.includes('--self-test'))selfTest();else if(process.argv.includes('--preview-original-v4')) {
  if(process.platform!=='win32')throw Error('Original source preview is restricted to authorized local source');
  const b=originalBaseline(sourceRoot);
  console.log(JSON.stringify({schemaVersion:4,candidateCommit:null,candidateTree:null,originalPages:b.pages,originalFiles:b.files,originalBaselineSha256:sha(canonical(b.files)),requiredOriginalPagesByRole:b.required,detectedOriginalPackages:b.packages,unresolvedOriginalDependencies:b.unresolved,originalPackages:[],files:[],pages:[],signature:null},null,2));
}else if(process.argv.includes('--freeze-original'))throw Error('v4 original baseline requires explicit independent reconciliation; use --preview-original-v4');else release(); }catch(e){console.error('HERCULES_GATE_BLOCKED '+e.message);process.exitCode=1;}
