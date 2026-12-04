import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire('C:/Users/xdriv/.agents/dev-toolkit/package.json')('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../dist'),base='/driver/reserve-pwa/';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname===base+'api/private.json'||u.pathname===base+'api/private.js'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end('{"secret":"fixture-only"}');return}
 if(!u.pathname.startsWith(base)){res.writeHead(404).end();return}
 const file=resolve(root,decodeURIComponent(u.pathname.slice(base.length)||'index.html'));
 if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
 try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'public, max-age=60'}).end(await readFile(file))}catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const ctx=await browser.newContext({serviceWorkers:'allow'});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const page=await ctx.newPage();
 await page.goto(origin+base+'index.html');
 await page.evaluate(async base=>{await navigator.serviceWorker.register(base+'sw.js');await navigator.serviceWorker.ready},base);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const keys=await page.evaluate(async()=>{const name=(await caches.keys()).find(x=>x.startsWith('xdrive-reserve-public-shell-'));return (await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname)});
 const fonts=keys.filter(k=>k.endsWith('.woff2'));
 assert.equal(fonts.length,8,JSON.stringify(keys));
 await page.evaluate(async base=>{await fetch(base+'api/private.json');await fetch(base+'api/private.js')},base);
 assert.equal(await page.evaluate(async()=>{for(const k of await caches.keys()){if((await (await caches.open(k)).keys()).some(r=>r.url.includes('/api/')))return false}return true}),true);
 await ctx.setOffline(true);
 await page.reload({waitUntil:'domcontentloaded'});
 const offline=await page.evaluate(async fonts=>{const list=[];for(const url of fonts){const r=await fetch(url);list.push({ok:r.ok,size:(await r.arrayBuffer()).byteLength})}for(const w of [400,500,600,700])await document.fonts.load(w+' 16px Inter','XDrive \u0218\u021A');return {list,loaded:[...document.fonts].filter(f=>f.family==='Inter'&&f.status==='loaded').map(f=>f.weight)}},fonts);
 assert.ok(offline.list.every(x=>x.ok&&x.size>10000));assert.ok([400,500,600,700].every(w=>offline.loaded.includes(String(w))));
 assert.equal(await page.evaluate(async base=>{try{await fetch(base+'api/private.js');return false}catch{return true}},base),true);
 console.log('OFFLINE_FONT_PASS',fonts.length,JSON.stringify(offline.loaded),'private API excluded');
 await ctx.close();
}finally{await browser?.close();server.close()}
