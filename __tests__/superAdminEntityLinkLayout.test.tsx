import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import PlatformEntityLink from '../app/super-admin/_components/control-plane/PlatformEntityLink';
describe('Platform entity navigation geometry',()=>{
 it.each(['Inspect','Open','View','Open company','Inspect job','View profile'])('keeps action %s intact',label=>{
  const html=renderToStaticMarkup(<PlatformEntityLink entityType="company" entityId="test-id" compact>{label}</PlatformEntityLink>);
  expect(html).toContain('white-space:nowrap');
  expect(html).toContain('min-w-max');
  expect(html).toContain('flex-shrink:0');
  expect(html).toContain('min-h-11');
  expect(html).toContain('h-auto');
  expect(html).toContain('rounded-full');
  expect(html).toContain('href="/super-admin/inspect/company/test-id"');
 });
 it('allows long entity names to wrap without losing the navigation arrow',()=>{
  const html=renderToStaticMarkup(<PlatformEntityLink entityType="company" entityId="test-id" compact>Long company legal name with operational reference</PlatformEntityLink>);
  expect(html).toContain('white-space:normal');
  expect(html).toContain('overflow-wrap:anywhere');
  expect(html).toContain('flex-shrink:1');
  expect(html).toContain('flex-shrink:0');
 });
});