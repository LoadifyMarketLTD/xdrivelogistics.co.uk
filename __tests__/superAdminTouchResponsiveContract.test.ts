import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const original = 'app/components/workspace/hercules/original/components/';

describe('Super Admin Original touch and responsive interaction contract', () => {
  const a11y = read('app/components/workspace/hercules/original-workspace-accessibility.css');
  const sidebar = read(original+'ui/sidebar.tsx');
  const topbar = read(original+'console/top-bar.tsx');
  const dropdown = read(original+'ui/dropdown-menu.tsx');
  const sheet = read(original+'ui/sheet.tsx');
  const table = read(original+'ui/table.tsx');

  it('provides the 44px Original coarse-pointer interaction floor in the declared targets', () => {
    expect(a11y).toContain('@media (pointer: coarse)');
    for (const selector of ['[data-hercules-topbar="true"]','[data-sidebar="menu-button"]','[data-slot="dropdown-menu-content"]','[data-hercules-workspace-content="true"]','[data-slot="sheet-content"]']) expect(a11y).toContain(selector);
    expect(a11y).toContain('min-block-size: 44px');
    expect(a11y).toContain('min-inline-size: 44px');
    expect(read('app/components/workspace/hercules/workspace-shell.tsx')).toContain("import './original-workspace-accessibility.css'");
  });

  it('uses the keyboard-managed Original account menu and visible focus instead of old parallel menu logic', () => {
    expect(topbar).toContain('aria-label="Account menu"');
    expect(topbar).toContain('<DropdownMenuTrigger');
    expect(topbar).toContain('<DropdownMenuContent');
    expect(topbar).toContain('onClick={p.onSignOut}');
    expect(dropdown).toContain('@base-ui/react/menu');
    for (const primitive of ['MenuPrimitive.Root','MenuPrimitive.Trigger','MenuPrimitive.Portal','MenuPrimitive.Popup','MenuPrimitive.Item']) expect(dropdown).toContain(primitive);
    expect(dropdown).toContain('className="hercules-original-surface"');
    expect(sidebar).toContain('focus-visible:ring-2');
    expect(read(original+'ui/button.tsx')).toContain('focus-visible:ring-3');
  });

  it('uses a controlled modal mobile sidebar, with accessible toggle, title and close semantics', () => {
    expect(sidebar).toContain('<Sheet open={openMobile} onOpenChange={setOpenMobile}>');
    expect(sidebar).toContain('aria-label="Toggle Sidebar"');
    expect(sidebar).toContain('<SheetTitle>Sidebar</SheetTitle>');
    expect(sidebar).toContain('data-mobile="true"');
    expect(sheet).toContain('SheetPrimitive.Root');
    expect(sheet).toContain('SheetPrimitive.Portal');
    expect(sheet).toContain('SheetPrimitive.Content');
    expect(sheet).toContain('SheetPrimitive.Close');
  });

  it('preserves dense table readability and horizontal native scrolling without fixed legacy viewport widths', () => {
    expect(table).toContain('data-slot="table-container"');
    expect(table).toContain('relative w-full overflow-x-auto');
    expect(table).toContain('w-full caption-bottom text-sm');
    expect(table).toContain('h-10 px-2 text-left align-middle font-medium whitespace-nowrap');
    expect(table).toContain('p-2 align-middle whitespace-nowrap');
    expect(table).toContain('data-slot="table-head"');
    expect(table).toContain('data-slot="table-cell"');
  });

  it('respects reduced-motion preferences for Original content and overlays', () => {
    expect(a11y).toContain('@media (prefers-reduced-motion: reduce)');
    expect(a11y).toContain('.hercules-original-surface *');
    expect(a11y).toContain('transition-duration: 0.01ms !important;');
    expect(a11y).toContain('animation-duration: 0.01ms !important;');
    expect(a11y).toContain('scroll-behavior: auto !important;');
  });
});
