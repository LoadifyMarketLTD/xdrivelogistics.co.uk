'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const literals=s=>new Set((s.match(/#[0-9a-fA-F]{3,8}(?![0-9a-fA-F\w-])/g)||[]).filter(x=>[4,5,7,9].includes(x.length)).map(x=>x.toUpperCase()));
function rgb(s){return s.length===4||s.length===5?'#'+s.slice(1,4).split('').map(c=>c+c).join(''):s.slice(0,7)}
function violations(before,after,palette){const old=literals(before);return [...literals(after)].filter(x=>!old.has(x)&&!palette.has(rgb(x)))}
if(process.argv[2]==='--self-test'){
 const p=new Set(['#FFFFFF','#0A234F','#F5A300']);
 const cases=[['','.a{color:#ABCDEF}',1],['','.a{color:#fff}',0],['','.a{color:#0A234F80}',0],['color:#ABCDEF','color:#ABCDEF',0],['color:#ABCDEF','color:#123456',1],['','const a="#F5A300"',0]];
 for(const [a,b,n] of cases)assert.equal(violations(a,b,p).length,n);
 console.log('DESIGN DIFF LITERAL TESTS PASS 6/6');process.exit(0);
}
const [root,base]=process.argv.slice(2);if(!root||!base)throw Error('Root and base required');
const git=(args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
const palette=new Set();
const spec=JSON.parse(fs.readFileSync(path.join(root,'public/brand/xdrive-colour-system-v1.json'),'utf8'));for(const x of Object.values(spec.colors))palette.add(x.toUpperCase());
const paths=new Set([...git(['diff','--no-renames','--name-only','-z',base,'--']).split('\0'),...git(['ls-files','--others','--exclude-standard','-z']).split('\0')].filter(Boolean));
let n=0,errors=[];
for(const p of paths){if(!/^(app|lib|driver-pwa-reserve)\//.test(p)||!/\.(css|scss|tsx?|jsx?|dart)$/.test(p))continue;const file=path.join(root,p);if(!fs.existsSync(file)||!fs.statSync(file).isFile())continue;let before='';try{before=git(['show',base+':'+p])}catch(e){if(git(['ls-tree','--name-only',base,'--',p]).trim())throw e;}n++;for(const c of violations(before,fs.readFileSync(file,'utf8'),palette))errors.push(p+': '+c);}
if(errors.length){console.error('New noncanonical hex literals require design-authority review; no automatic exception:\n'+errors.join('\n'));process.exit(1)}
console.log('DESIGN DIFF LITERAL CHECK PASS; '+n+' frontend files checked; runtime colour compliance not certified');
