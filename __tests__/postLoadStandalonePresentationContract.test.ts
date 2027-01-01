import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {describe,it,expect} from 'vitest';
const p='app/components/workspace/LoadPostingForm.tsx';
const source=readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
describe('independent Fresh PWA posting presentation remains exactly unchanged',()=>{
 it('retains the previous standalone visual JSX and StopFields source, isolated from Hercules',()=>{
  const prior=ts.createSourceFile(p,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let standalone:ts.JsxElement|undefined,stop:ts.FunctionDeclaration|undefined;
  function visit(n:ts.Node){if(ts.isIfStatement(n)&&n.expression.getText(prior)==='!postingDialog'){function child(x:ts.Node){if(ts.isJsxElement(x)&&x.openingElement.getText(prior).includes('ref={postingFormRef}'))standalone=x;ts.forEachChild(x,child)}child(n.thenStatement);}if(ts.isFunctionDeclaration(n)&&n.name?.text==='StandaloneStopFields')stop=n;ts.forEachChild(n,visit)}
  visit(prior);
  expect(standalone).toBeDefined();expect(stop).toBeDefined();
  // Source blobs from MAIN 30ee4238, after deterministic standalone symbol names.
  expect(sha(standalone!.getText(prior))).toBe('db936fc67e5724bff5ea1175c983331d2a43adbe614ac4ab04c297b26060b710');
  expect(sha(stop!.getText(prior))).toBe('06425cd7c1bfb6fb229a18b5291112c84a328b6b7b59e49b0cfcf36a299e0f5e');
  const web=source.slice(source.indexOf('// Authenticated Hercules 4179 view'),source.indexOf('// Independent Fresh PWA visual primitives'));
  expect(web).not.toContain('style={');expect(web).toContain('data-hercules-post-load-stops');expect(web).toContain('<DialogFooter');
 });
});
