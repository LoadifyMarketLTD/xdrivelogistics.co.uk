
import fs from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const pages = [
  ['app/broker/jobs/page.tsx', 1, true],
  ['app/broker/enquiries/BrokerPublicEnquiries.tsx', 1, true],
  ['app/broker/disputes/page.tsx', 1, false],
  ['app/broker/margins/page.tsx', 1, false],
  ['app/broker/reports/page.tsx', 1, false],
  ['app/customer/CustomerOperationalPages.tsx', 3, true],
  ['app/customer/disputes/page.tsx', 1, false],
  ['app/customer/network/page.tsx', 1, false],
] as const;

describe('commercial register header consolidation', () => {
  for (const [path, expected, hasTabs] of pages) {
    it(path + ' uses only the Diary-derived header, with view tabs in its own band', () => {
      const source = ts.createSourceFile(path, fs.readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      let headers = 0;
      let legacy = 0;
      let tabs = 0;
      const walk = (node: ts.Node) => {
        if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
          const name = node.tagName.getText(source);
          if (name === 'PageHeader') legacy++;
          if (name === 'OperationalRegisterHeader') {
            headers++;
            if (node.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(source) === 'tabs')) tabs++;
          }
        }
        ts.forEachChild(node, walk);
      };
      walk(source);
      expect(legacy).toBe(0);
      expect(headers).toBe(expected);
      if (hasTabs) expect(tabs).toBe(expected);
    });
  }
});

