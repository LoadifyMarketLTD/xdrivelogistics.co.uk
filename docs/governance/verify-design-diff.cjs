'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const literals=s=>new Set((s.match(/#[0-9a-fA-F]{3,8}(?![0-9a-fA-F\w-])/g)||[]).filter(x=>[4,5,7,9].includes(x.length)).map(x=>x.toUpperCase()));
function rgb(s){return s.length===4||s.length===5?'#'+s.slice(1,4).split('').map(c=>c+c).join(''):s.slice(0,7)}
function violations(before,after,palette){const old=literals(before);return [...literals(after)].filter(x=>!old.has(x)&&!palette.has(rgb(x)))}

// Exact owner-authorized authenticated 4179 overrides to the public 18-color set.
// Provenance is immutable reference/hercules-4179 caf48211525f2dfba0b74be4b26c6d8cf9d1dda7, 225/225 manifest.
// No general palette expansion, no exception for any other file.
const authentic4179={
  "app/components/workspace/hercules/original/components/kpi-card.tsx": {
    "source": "components/kpi-card.tsx",
    "sha256": "ebbdeb78039f591b6f5cda89bfb32b5c6d2c4d5e1accffd491120770d6eb5203",
    "colors": [
      "#8A5A00",
      "#0B746B"
    ]
  },
  "app/components/workspace/hercules/original/components/status-badge.tsx": {
    "source": "components/status-badge.tsx",
    "sha256": "dd35d58281483aa34c342733619de22b06e4c223d37f53ebc8ad50e88527ee82",
    "colors": [
      "#8A5A00",
      "#0B746B"
    ]
  },
  "app/components/workspace/hercules/original/hercules-source-scoped.css": {
    "source": "index.css",
    "sha256": "3a5961197e2bec7a822ee2e9535b5588234033b801c8915d93afee548482ed9b",
    "colors": [
      "#EEF1F4",
      "#E8EEFB",
      "#D6DAE0",
      "#C9D4E8",
      "#173A75"
    ]
  }
};
function referencePalette(file,palette){return new Set([...palette,...(authentic4179[file]?.colors??[])])}
if(process.argv[2]==='--self-test'){
 const p=new Set(['#FFFFFF','#0A234F','#F5A300']);
 const cases=[['','.a{color:#ABCDEF}',1],['','.a{color:#fff}',0],['','.a{color:#0A234F80}',0],['color:#ABCDEF','color:#ABCDEF',0],['color:#ABCDEF','color:#123456',1],['','const a="#F5A300"',0]];
 for(const [a,b,n] of cases)assert.equal(violations(a,b,p).length,n);
 assert.equal(violations('','color:#8A5A00',referencePalette('app/components/workspace/hercules/original/components/status-badge.tsx',p)).length,0);
 assert.equal(violations('','color:#8A5A00',referencePalette('app/unrelated/page.tsx',p)).length,1);
 assert.equal(violations('','color:#EEF1F4',referencePalette('app/components/workspace/hercules/original/components/status-badge.tsx',p)).length,1);
 console.log('DESIGN DIFF LITERAL TESTS PASS 9/9');process.exit(0);
}
const [root,base]=process.argv.slice(2);if(!root||!base)throw Error('Root and base required');
const git=(args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
const palette=new Set();
const spec=JSON.parse(fs.readFileSync(path.join(root,'public/brand/xdrive-colour-system-v1.json'),'utf8'));for(const x of Object.values(spec.colors))palette.add(x.toUpperCase());
const provenance=JSON.parse(fs.readFileSync(path.join(root,'docs/governance/hercules-reference-provenance-20270101.json'),'utf8'));
assert.equal(provenance.referenceCommit,'caf48211525f2dfba0b74be4b26c6d8cf9d1dda7');
assert.equal(provenance.manifestSha256,'61e8078cd80b7b0c21028abc940c5a021be782b3ccd984d183243eee8182edec');
assert.equal(provenance.verifiedMatches,225);
for(const entry of Object.values(authentic4179))assert.equal(provenance.sourceManifest.find(x=>x.path===entry.source)?.sha256,entry.sha256);
const paths=new Set([...git(['diff','--no-renames','--name-only','-z',base,'--']).split('\0'),...git(['ls-files','--others','--exclude-standard','-z']).split('\0')].filter(Boolean));
let n=0,errors=[];
for(const p of paths){if(!/^(app|lib|driver-pwa-reserve)\//.test(p)||!/\.(css|scss|tsx?|jsx?|dart)$/.test(p))continue;const file=path.join(root,p);if(!fs.existsSync(file)||!fs.statSync(file).isFile())continue;let before='';try{before=git(['show',base+':'+p])}catch(e){if(git(['ls-tree','--name-only',base,'--',p]).trim())throw e;}n++;for(const c of violations(before,fs.readFileSync(file,'utf8'),referencePalette(p,palette)))errors.push(p+': '+c);}
if(errors.length){console.error('New noncanonical hex literals require design-authority review; no automatic exception:\n'+errors.join('\n'));process.exit(1)}
console.log('DESIGN DIFF LITERAL CHECK PASS; '+n+' frontend files checked; runtime colour compliance not certified');
