import { describe, expect, it } from 'vitest';
import { corporateTenant } from '../app/corporate-customer/_components/access';
const id = '12345678-1234-1234-1234-123456789abc';
describe('Corporate entitlement', () => {
  it('denies absent or ordinary roles', () => { expect(corporateTenant(null)).toBeNull(); expect(corporateTenant({role:'customer'})).toBeNull(); });
  it('requires explicit boolean approval and valid tenant', () => { expect(corporateTenant({corporate_customer_enabled:'true',corporate_customer_tenant_id:id})).toBeNull(); expect(corporateTenant({corporate_customer_enabled:true,corporate_customer_tenant_id:'bad'})).toBeNull(); });
  it('accepts explicit approved tenant', () => { expect(corporateTenant({corporate_customer_enabled:true,corporate_customer_tenant_id:id})).toBe(id); });
});
