const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const spec=JSON.parse(read('public/brand/xdrive-typography-v1.json')),col=JSON.parse(read('public/brand/xdrive-colour-system-v1.json'));
const css=read('public/brand/xdrive-typography-v1.css'),t=spec.typography;
const k=s=>s.replace(/[A-Z]/g,x=>'-'+x.toLowerCase());
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
assert.equal(Object.keys(col.colors).length,18);assert.equal(Object.keys(t.tokens).length,17);assert.deepEqual(t.weights,[400,500,600,700]);assert.deepEqual(spec.spacing,[4,8,12,16,20,24,32,40,48]);
for(const [name,token] of Object.entries(t.tokens)){assert.ok(token.size>=12);assert.ok(t.weights.includes(token.weight));for(const [prop,value] of [['size',token.size/16+'rem'],['line',String(token.lineHeight/token.size)],['weight',String(token.weight)]])assert.ok(css.includes('--xd-type-'+k(name)+'-'+prop+':'+value+';'),name+' '+prop)}
for(const n of spec.spacing)assert.ok(css.includes('--xd-space-'+n+':'+n/16+'rem;'));
for(const [name,[bg,fg]] of Object.entries(spec.components.actionPairs)){assert.ok(col.colors[bg]&&col.colors[fg]);assert.ok(css.includes('--xd-action-'+name+'-bg:var(--xd-color-'+k(bg)+');'));assert.ok(css.includes('--xd-action-'+name+'-fg:var(--xd-color-'+k(fg)+');'));const lum=x=>{const s=x.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*s[0]+.7152*s[1]+.0722*s[2]};const a=lum(col.colors[bg]),b=lum(col.colors[fg]);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,name+' contrast')}
const flutter=process.argv[2];assert.ok(flutter,'Pass Flutter checkout path for cross-platform verification');assert.deepEqual(JSON.parse(fs.readFileSync(path.join(flutter,'assets/design/xdrive-typography-v1.json'),'utf8')),spec);
for(const [name,h] of Object.entries(t.fontSource.hashes)){const p=name.endsWith('.ttf')?path.join(flutter,'assets/design/fonts',name):path.join(root,'public/brand/fonts',name);assert.equal(hash(p),h,name);}
assert.ok(fs.existsSync(path.join(root,'public/brand/fonts/OFL-LICENSE.txt')));assert.ok(fs.existsSync(path.join(flutter,'assets/design/fonts/OFL-LICENSE.txt')));
const dart=fs.readFileSync(path.join(flutter,'lib/xdrive_typography.dart'),'utf8');for(const [name,v] of Object.entries(t.tokens)){const m=dart.match(new RegExp('static const '+name+' = TextStyle\\(([\\s\\S]*?)\\);'));assert.ok(m,name);assert.ok(new RegExp('fontSize: '+v.size+'\\b').test(m[1]),name);assert.ok(m[1].includes('FontWeight.w'+v.weight),name);assert.ok(new RegExp('height: '+v.lineHeight+'\\s*/\\s*'+v.size).test(m[1]),name);}
console.log('DESIGN_AUTHORITY_PASS: 18 colours, 17 semantic tokens, 9 spacing tokens, 5 contrast pairs, 16 font hashes, CSS/Dart parity');
