import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SidebarProvider, readSidebarOpenPreference, useSidebar } from '../app/components/workspace/hercules/original/components/ui/sidebar';
function Probe() { const { open, openMobile } = useSidebar(); return <output data-open={String(open)} data-mobile={String(openMobile)}/>; }
describe('original sidebar preference', () => {
  it('reads only a unique exact boolean preference, never unrelated keys or malformed values', () => {
    expect(readSidebarOpenPreference('session=opaque; sidebar_state=false; theme=dark')).toBe(false);
    expect(readSidebarOpenPreference('sidebar_state=true')).toBe(true);
    for(const malformed of ['', 'unrelated_sidebar_state=false', 'sidebar_state=FALSE', 'sidebar_state=', 'sidebar_state=1', 'sidebar_state=false;sidebar_state=true']) expect(readSidebarOpenPreference(malformed)).toBeUndefined();
  });
  it('keeps server markup deterministic and respects the controlled value and initially closed mobile drawer', () => {
    expect(renderToStaticMarkup(<SidebarProvider defaultOpen={false}><Probe/></SidebarProvider>)).toContain('data-open="false" data-mobile="false"');
    expect(renderToStaticMarkup(<SidebarProvider defaultOpen={false} open={true}><Probe/></SidebarProvider>)).toContain('data-open="true" data-mobile="false"');
  });
});
