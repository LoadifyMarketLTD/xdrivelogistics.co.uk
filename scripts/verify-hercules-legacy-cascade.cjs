'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),postcss=require('postcss');
const [root,base]=process.argv.slice(2);if(!root||!base)throw Error('Root and exact base required');
const file='app/globals.css';
const raw=cp.execFileSync('git',['-C',root,'show',base+':'+file],{encoding:'utf8'});
const old=postcss.parse(raw),actual=postcss.parse(fs.readFileSync(path.join(root,file),'utf8'));
const gate=':where(html:not(:has([data-hercules-workspace-shell="true"])))';
const rootGate=':where(:not(:has([data-hercules-workspace-shell="true"])))';
let count=0;
old.walkRules(rule=>{
 let parent=rule.parent,keyframe=false,printing=false;while(parent){if(parent.type==='atrule'&&/keyframes$/i.test(parent.name))keyframe=true;if(parent.type==='atrule'&&parent.name==='media'&&/^print\b/.test(parent.params))printing=true;parent=parent.parent;}
 if(keyframe)return;
 if(printing){rule.selectors=rule.selectors.map(s=>s.trim()==='body *'?'body:has(#invoice-print-area) *':s);return;}
 rule.selectors=rule.selectors.map(s=>{s=s.trim();return /^(?:html|:root)(?=$|[\s.:#\[])/.test(s)?s.replace(/^(html|:root)/,'$1'+rootGate):gate+' '+s;});count++;
});
const canonical=node=>{
 if(node.type==='comment')return null;
 const out={type:node.type};for(const k of ['selector','name','params','prop','value','important'])if(node[k]!==undefined)out[k]=typeof node[k]==='string'?node[k].replace(/\r\n/g,'\n'):node[k];
 if(node.nodes)out.nodes=node.nodes.map(canonical).filter(Boolean);
 return out;
};
assert.deepEqual(canonical(actual),canonical(old),'Only the exact non-Hercules selector isolation and invoice-print scoping are authorized; no declaration/utility/directive changes.');
assert(count>50);console.log('Exact legacy global cascade isolation PASS: '+count+' rules; public declarations and Tailwind directives identical');
