import { describe, expect, it } from 'vitest';
import { vehicleRegistrationLabel, driverIdentityLabel } from '../app/super-admin/_lib/fleetIdentity';

describe('Super Admin vehicle registration identity', () => {
  it('uses canonical registration before alternative fields', () => {
    expect(vehicleRegistrationLabel({ registration: ' kn71fdy ', reg: 'OTHER' })).toBe('KN71FDY');
  });
  it('falls back when canonical fields are empty, not only null', () => {
    expect(vehicleRegistrationLabel({ registration: ' ', reg_plate: '', reg: ' km57cxl ' })).toBe('KM57CXL');
    expect(vehicleRegistrationLabel({ registration: null, reg_plate: ' bn21apx ' })).toBe('BN21APX');
  });
  it('does not invent a registration when identity fields are absent', () => {
    expect(vehicleRegistrationLabel({})).toBe('Not recorded');
  });
});
it('resolves driver names through nonempty canonical identity fields', () => {
  expect(driverIdentityLabel({ display_name: ' ', full_name: ' Alex Driver ', name: 'Legacy' })).toBe('Alex Driver');
  expect(driverIdentityLabel({ name: '', email: 'driver@example.test' })).toBe('driver@example.test');
  expect(driverIdentityLabel({})).toBe('Unknown Driver');
});