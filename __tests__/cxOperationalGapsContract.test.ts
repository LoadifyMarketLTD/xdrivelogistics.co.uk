import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const freightVision = readFileSync(resolve(process.cwd(), 'app/admin/freight-vision/page.tsx'), 'utf8');
const liveAvailability = readFileSync(resolve(process.cwd(), 'app/admin/live-availability/page.tsx'), 'utf8');
const operationsDiary = readFileSync(resolve(process.cwd(), 'app/components/workspace/OperationsDiaryPage.tsx'), 'utf8');
const returnJourneys = readFileSync(resolve(process.cwd(), 'app/admin/fleet/returns/page.tsx'), 'utf8');
const nearbyApi = readFileSync(resolve(process.cwd(), 'app/api/availability/nearby/route.ts'), 'utf8');

describe('Operational gaps remain closed in the Original Hercules workspace', () => {
  it('distinguishes not-started work from execution that started but stopped tracking', () => {
    expect(freightVision).toContain("type TrackingState = 'on_time' | 'behind_eta' | 'late' | 'not_tracking' | 'not_started'");
    expect(freightVision).toContain("not_started: 'Not started'");
    expect(freightVision).toContain("label: 'Not started'");
    expect(freightVision).toContain('Object.entries(stateLabel).map');
    expect(freightVision).toContain('<NativeSelectOption key={state} value={state}>');
    expect(freightVision).toContain("if (!pickupStarted)");
    expect(freightVision).toContain("return 'not_started'");
  });

  it('exposes privacy-scoped nearby exchange vehicles without revealing other-company driver identity', () => {
    expect(liveAvailability).toContain("{value:'nearby',label:'Other drivers'");
    expect(liveAvailability).toContain("params.set('scope', 'exchange')");
    expect(liveAvailability).toContain("position.scope === 'exchange'");
    expect(liveAvailability).toContain('nearbyLoadedCompany===user.companyId');
    const nearbyRows = liveAvailability.slice(liveAvailability.indexOf('const nearbyTableRows'), liveAvailability.indexOf('const availabilityValues'));
    expect(nearbyRows).toContain('Not published');
    expect(nearbyRows).not.toMatch(/position\.(?:driver_id|driver_name|email|phone|exact_lat|exact_lng)/);
    expect(liveAvailability).toContain('/api/availability/nearby');
    expect(liveAvailability).toContain('pallets_capacity');
    expect(liveAvailability).toContain('has_tail_lift');
    expect(nearbyApi).toContain("scope: 'exchange'");
    expect(nearbyApi).toContain('lat: Number(row.exchange_lat)');
    expect(nearbyApi).toContain('lng: Number(row.exchange_lng)');
    const exchangeStart = nearbyApi.lastIndexOf('return [{', nearbyApi.indexOf("scope: 'exchange',"));
    const exchangeEnd = nearbyApi.indexOf('}];', exchangeStart);
    expect(exchangeStart).toBeGreaterThanOrEqual(0);
    expect(exchangeEnd).toBeGreaterThan(exchangeStart);
    const exchangeRow = nearbyApi.slice(exchangeStart, exchangeEnd + 3);
    expect(exchangeRow).toContain("scope: 'exchange'");
    expect(exchangeRow).not.toMatch(/\b(?:driver_id|exact_lat|exact_lng|phone|email)\s*:/);
  });

  it('keeps admin Diary scan-expand-act parity with an Expand all control', () => {
    expect(operationsDiary).toContain('allVisibleExpanded');
    expect(operationsDiary).toContain('toggleExpandAll');
    expect(operationsDiary).toContain('original/components/ui/button');
    expect(operationsDiary).toContain('disabled={!visible.length');
    expect(operationsDiary).toContain('for (const job of visible)');
    expect(operationsDiary).not.toContain('cx-expand-entries-control');
    expect(operationsDiary).toContain('onClick={toggleExpandAll}');
    expect(operationsDiary).toContain('expandedIds.has(job.id)');
  });

  it('enriches Return Journeys with existing notes/location data while retaining schema compatibility', () => {
    expect(returnJourneys).toContain('notes: string | null');
    expect(returnJourneys).toContain('const locationState = positionAge(locationTimestamp)');
    expect(returnJourneys).toContain('stale: minutes > 20');
    expect(returnJourneys).toContain('Invalid position time');
    expect(returnJourneys).toContain('locationState.stale?"Position stale":"Position fresh"');
    expect(returnJourneys).toContain('locationState.stale?"warning":"success"');
    expect(returnJourneys).toContain('locationState.label');
    expect(returnJourneys).toContain('Call driver');
    expect(returnJourneys).toContain('selectWithMissingColumnFallback');
    expect(returnJourneys).toContain("missingColumns.has('notes')");
  });

  it('does not introduce super-admin coupling in the new operational surfaces', () => {
    for (const source of [freightVision, liveAvailability, operationsDiary, returnJourneys]) {
      expect(source).not.toContain('/super-admin');
    }
  });
});
