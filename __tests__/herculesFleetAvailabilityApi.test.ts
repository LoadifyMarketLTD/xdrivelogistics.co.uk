import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const m = vi.hoisted(() => ({ access: vi.fn(), from: vi.fn(), eq: vi.fn(), upsert: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(), range: vi.fn(), select: vi.fn(), order: vi.fn() }));
vi.mock('../app/api/admin/_lib/requireCompanyCapability', () => ({
  requireCompanyCapability: m.access,
  isCompanyCapabilityContext: (value: unknown) => !(value instanceof Response),
}));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: {from: m.from} }));
import { GET, PATCH } from '../app/api/admin/fleet/availability-slots/route';

const companyId = '11111111-1111-4111-8111-111111111111';
const driverId = '22222222-2222-4222-8222-222222222222';
const base = { companyId, driverId, day_of_week: 0, slot: 'AM', available: true };
const req = (body: unknown) => new NextRequest('http://localhost/api/admin/fleet/availability-slots', {
  method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
});

describe('Hercules fleet recurring schedule API', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const chain = {select: m.select, eq: m.eq, maybeSingle: m.maybeSingle, upsert: m.upsert, single: m.single, order: m.order, range: m.range};
    m.from.mockReturnValue(chain); m.select.mockReturnValue(chain); m.eq.mockReturnValue(chain);
    m.order.mockReturnValue(chain); m.upsert.mockReturnValue(chain);
    m.access.mockResolvedValue({companyId});
    m.maybeSingle.mockResolvedValue({data: {id:driverId,status:'active'},error:null});
    m.single.mockResolvedValue({data:{driver_id:driverId,day_of_week:0,slot:'AM',available:true},error:null});
    m.range.mockResolvedValue({data:[{driver_id:driverId,day_of_week:0,slot:'AM',available:true}],error:null});
  });
  it('rejects invalid slots before using admin access', async () => {
    expect((await PATCH(req({...base,slot:'INVALID'}))).status).toBe(400);
    expect(m.access).not.toHaveBeenCalled(); expect(m.from).not.toHaveBeenCalled();
  });
  it('does not query or write when company capability is denied', async () => {
    m.access.mockResolvedValue(NextResponse.json({error:'Forbidden'},{status:403}));
    expect((await PATCH(req(base))).status).toBe(403);
    expect(m.from).not.toHaveBeenCalled();
  });
  it('refuses a driver not belonging to the authorized company', async () => {
    m.maybeSingle.mockResolvedValue({data:null,error:null});
    expect((await PATCH(req(base))).status).toBe(404);
    expect(m.eq).toHaveBeenCalledWith('company_id',companyId);
    expect(m.upsert).not.toHaveBeenCalled();
  });
  it('refuses inactive drivers', async () => {
    m.maybeSingle.mockResolvedValue({data:{id:driverId,status:'suspended'},error:null});
    expect((await PATCH(req(base))).status).toBe(409);
    expect(m.upsert).not.toHaveBeenCalled();
  });
  it('saves only the selected recurring slot using the existing uniqueness contract', async () => {
    const result = await PATCH(req(base));
    expect(result.status).toBe(200);
    expect(m.access).toHaveBeenCalledWith(expect.anything(),companyId,'drivers.manage');
    expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({driver_id:driverId,day_of_week:0,slot:'AM',available:true}),{onConflict:'driver_id,day_of_week,slot'});
    expect((await result.json()).slot.available).toBe(true);
  });
  it('atomically saves all three existing slot types for an original Hercules day toggle', async () => {
    const rows=['AM','PM','EVENING'].map(slot=>({driver_id:driverId,day_of_week:0,slot,available:true}));
    m.select.mockReturnValueOnce({eq:m.eq}).mockResolvedValueOnce({data:rows,error:null});
    const result=await PATCH(req({...base,slot:'DAY'}));
    expect(result.status).toBe(200);
    expect(m.eq).toHaveBeenCalledWith('company_id',companyId);
    expect(m.upsert).toHaveBeenCalledTimes(1);
    expect(m.upsert).toHaveBeenCalledWith(rows.map(r=>expect.objectContaining(r)),{onConflict:'driver_id,day_of_week,slot'});
    expect((await result.json()).slots).toEqual(rows);
  });
  it('denies cross-company whole-day updates without writing anything', async () => {
    m.maybeSingle.mockResolvedValue({data:null,error:null});
    expect((await PATCH(req({...base,slot:'DAY'}))).status).toBe(404);
    expect(m.upsert).not.toHaveBeenCalled();
  });
  it('scopes reads to the authorized company and returns recorded slots', async () => {
    const result = await GET(new NextRequest('http://localhost/api/admin/fleet/availability-slots?companyId='+companyId));
    expect(result.status).toBe(200);
    expect(m.eq).toHaveBeenCalledWith('drivers.company_id',companyId);
    expect((await result.json()).slots).toEqual([{driver_id:driverId,day_of_week:0,slot:'AM',available:true}]);
  });
});
