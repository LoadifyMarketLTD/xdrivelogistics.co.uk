import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { isCompanyCapabilityContext, requireCompanyCapability } from '../../_lib/requireCompanyCapability';

const uuid = z.string().uuid();
const schema = z.object({
  companyId: uuid, driverId: uuid, day_of_week: z.number().int().min(0).max(6),
  slot: z.enum(['AM', 'PM', 'EVENING', 'DAY']), available: z.boolean(),
});
const respond = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return respond(503, { error: 'Schedule service unavailable.' });
  const company = uuid.safeParse(request.nextUrl.searchParams.get('companyId'));
  if (!company.success) return respond(400, { error: 'Invalid company.' });
  const operator = await requireCompanyCapability(request, company.data, 'drivers.manage');
  if (!isCompanyCapabilityContext(operator)) return operator;
  const rows: { driver_id: string; day_of_week: number; slot: string; available: boolean }[] = [];
  // Filter the relation at the database, never trust client-provided driver IDs.
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabaseAdmin.from('driver_availability_slots')
      .select('driver_id,day_of_week,slot,available,drivers!inner(company_id)')
      .eq('drivers.company_id', operator.companyId)
      .order('driver_id').order('day_of_week').order('slot')
      .range(offset, offset + 499);
    if (error) return respond(503, { error: 'Weekly schedule unavailable.' });
    for (const row of data ?? []) rows.push({ driver_id: row.driver_id, day_of_week: row.day_of_week, slot: row.slot, available: row.available });
    if (!data || data.length < 500) break;
  }
  return respond(200, { slots: rows });
}

export async function PATCH(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return respond(503, { error: 'Schedule service unavailable.' });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond(400, { error: 'Invalid weekly schedule update.' });
  const { companyId, driverId, day_of_week, slot, available } = parsed.data;
  const operator = await requireCompanyCapability(request, companyId, 'drivers.manage');
  if (!isCompanyCapabilityContext(operator)) return operator;
  const { data: driver, error: verifyError } = await supabaseAdmin.from('drivers').select('id,status')
    .eq('id', driverId).eq('company_id', operator.companyId).maybeSingle();
  if (verifyError) return respond(503, { error: 'Driver verification unavailable.' });
  if (!driver) return respond(404, { error: 'Driver not found in this company.' });
  if (driver.status !== 'active') return respond(409, { error: 'Active driver required.' });
  if (slot === 'DAY') {
    const changes = ['AM', 'PM', 'EVENING'].map(period => ({driver_id: driverId, day_of_week, slot: period, available, updated_at: new Date().toISOString()}));
    const { data, error } = await supabaseAdmin.from('driver_availability_slots')
      .upsert(changes, { onConflict: 'driver_id,day_of_week,slot' })
      .select('driver_id,day_of_week,slot,available');
    if (error || data?.length !== 3) return respond(503, { error: 'Daily schedule could not be saved.' });
    return respond(200, { slots: data });
  }
  const { data, error } = await supabaseAdmin.from('driver_availability_slots')
    .upsert({ driver_id: driverId, day_of_week, slot, available, updated_at: new Date().toISOString() }, { onConflict: 'driver_id,day_of_week,slot' })
    .select('driver_id,day_of_week,slot,available').single();
  if (error) return respond(503, { error: 'Schedule could not be saved.' });
  return respond(200, { slot: data });
}
