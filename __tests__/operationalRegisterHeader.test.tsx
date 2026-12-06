import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OperationalRegisterHeader, RegisterHeaderClock } from '../app/components/workspace/OperationalRegisterHeader';

describe('Diary-derived operational register header', () => {
  it('preserves existing controls in the canonical two-band order', () => {
    const markup = renderToStaticMarkup(<OperationalRegisterHeader title={<h1>Loads</h1>} summary={<span>12 live results</span>} controls={<button type="button">List View</button>} actions={<button disabled>Refresh</button>} tabs={<div role="tablist"><button role="tab" aria-selected>All Live <span>12</span></button></div>} pagination={<button aria-label="Next page">Next</button>} />);
    expect(markup).toContain('data-xd-register-header');
    expect(markup.indexOf('Loads')).toBeLessThan(markup.indexOf('12 live results'));
    expect(markup.indexOf('List View')).toBeLessThan(markup.indexOf('Refresh'));
    expect(markup.indexOf('Refresh')).toBeLessThan(markup.indexOf('All Live'));
    expect(markup.indexOf('All Live')).toBeLessThan(markup.indexOf('Next page'));
    expect(markup).toContain('disabled=""');
    expect(markup).toContain('aria-selected="true"');
  });
  it('renders a deterministic clock placeholder before client hydration', () => {
    const markup = renderToStaticMarkup(<RegisterHeaderClock showZone />);
    expect(markup).toBe('<small></small>');
  });
  it('does not create a blank lower band for pages without tabs', () => {
    const markup = renderToStaticMarkup(<OperationalRegisterHeader title={<h1>Dashboard</h1>} subtabs={false} />);
    expect(markup).not.toContain('bottom');
    expect(markup).not.toContain('role="tablist"');
  });
});
