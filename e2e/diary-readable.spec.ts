import { expect, test } from '@playwright/test';

// Run against a local dev server with E2E_VISUAL_FIXTURE=true.
// This tests shared rendering, not authenticated role data or permissions.
for (const width of [1680, 1024, 390]) {
  test(`shared Diary remains readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/visual-fixture/diary');
    const booking = page.locator('[data-hercules-diary-booking]').first();
    if (!(await booking.isVisible())) await page.getByRole('button', { name: 'List view' }).first().click();
    await expect(booking).toBeVisible();
    const bounds = await booking.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    const sizes = await booking.locator('p, dt, dd').evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14);
    await booking.getByRole('button', { name: 'Expand booking', exact: true }).click();
    await expect(booking.getByRole('button', { name: 'Collapse booking', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await booking.getByRole('button', { name: 'Collapse booking', exact: true }).click();
    await expect(booking.getByRole('button', { name: 'Expand booking', exact: true })).toHaveAttribute('aria-expanded', 'false');
  });
}
