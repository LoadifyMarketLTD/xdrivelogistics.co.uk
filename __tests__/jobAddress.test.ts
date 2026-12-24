import { describe, expect, it } from 'vitest';
import { ownerJobAddress, ownerJobArea } from '../app/driver/_components/job-address';

describe('Job address formatting', () => {
  it('deduplicates only the exact trailing postcode in displayed addresses', () => {
    expect(ownerJobAddress('Accrington Town Hall, Broadway, BB5 1EZ', 'BB5 1EZ')).toBe('Accrington Town Hall, Broadway, BB5 1EZ');
    expect(ownerJobAddress('Accrington Town Hall, BB5 1EZ, bb51ez', 'BB5 1EZ')).toBe('Accrington Town Hall, BB5 1EZ');
    expect(ownerJobAddress('Manchester Town Hall', 'M2 5DB')).toBe('Manchester Town Hall, M2 5DB');
    expect(ownerJobAddress(' ', 'M2 5DB')).toBe('M2 5DB');
    expect(ownerJobAddress(undefined, undefined)).toBe('Not supplied');
    expect(ownerJobAddress('Unit 7, High Street', null)).toBe('Unit 7, High Street');
    expect(ownerJobAddress('14 Sandcliff Road, Erith, DA8 1NY, GB, DA8 1NY','DA8 1NY')).toBe('14 Sandcliff Road, Erith, DA8 1NY, GB');
    expect(ownerJobArea('14 Sandcliff Road, Erith, DA8 1NY, GB','DA8 1NY')).toBe('ERITH DA8');
    expect(ownerJobArea('BLACKBURN, BB1 9QD','BB1 9QD')).toBe('BLACKBURN BB1');
  });
});
