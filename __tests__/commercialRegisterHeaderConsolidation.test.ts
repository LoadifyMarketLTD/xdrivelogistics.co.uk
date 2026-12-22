
import fs from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const pages = [
  ['app/broker/enquiries/BrokerPublicEnquiries.tsx', 1, true],
  ['app/broker/disputes/page.tsx', 1, false],
  ['app/broker/margins/page.tsx', 1, false],
  ['app/broker/reports/page.tsx', 1, false],
  ['app/customer/disputes/page.tsx', 1, false, true],
  ['app/customer/network/page.tsx', 1, false, true],
] as const;

describe('commercial register header consolidation', () => {
  for (const [path, expected, hasTabs, original] of pages) {
    it(path + ' uses one canonical register header, with view tabs in its own band', () => {
      const source = ts.createSourceFile(path, fs.readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      let headers = 0;
      let legacy = 0;
      let tabs = 0;
      const walk = (node: ts.Node) => {
        if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
          const name = node.tagName.getText(source);
          if (name === 'PageHeader') {
            if (original) headers++;
            else legacy++;
          }
          if (name === 'OperationalRegisterHeader') {
            headers++;
            if (node.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(source) === 'tabs')) tabs++;
          }
        }
        ts.forEachChild(node, walk);
      };
      walk(source);
      if (original) {
        expect(source.text).toContain('hercules/original/components/page-header');
        expect(source.text).not.toContain('OperationalRegisterHeader');
      }
      expect(legacy).toBe(0);
      expect(headers).toBe(expected);
      if (hasTabs) expect(tabs).toBe(expected);
    });
  }

  it('gives every Hercules booking, load and tracking register one header and one labelled view filter', () => {
    const registers = {
      'app/components/workspace/hercules/booking-register.tsx': 'filters={filters.map(',
      'app/components/workspace/hercules/original/routes/_app/loads.tsx': 'filters={filters.map(',
      'app/components/workspace/hercules/original/routes/_app/tracking.tsx': '{controls}',
    };
    for (const [path, viewFilter] of Object.entries(registers)) {
      const source = fs.readFileSync(path, 'utf8');
      expect(source.match(/<PageHeader\b/g), path).toHaveLength(1);
      expect(source.match(/<TableToolbar\b/g), path).toHaveLength(1);
      expect(source, path).toContain(viewFilter);
    }
    const brokerJobs = fs.readFileSync('app/broker/jobs/page.tsx', 'utf8');
    expect(brokerJobs).toContain('<HerculesBookingRegister role="broker" />');
    const customer = fs.readFileSync('app/customer/CustomerOperationalPages.tsx', 'utf8');
    expect(customer).toContain('<HerculesMyLoads role="customer" />');
    expect(customer).toContain('<HerculesBookingRegister role="customer" />');
    expect(customer).toContain('role="tablist" aria-label="Tracking states"');
  });
});
