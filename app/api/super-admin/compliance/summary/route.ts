import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { getGlobalSettingNumber } from '../../../_lib/platformFlags';
import { verifyPlatformOwner } from '../../_lib/verifyPlatformOwner';
import { loadComplianceCounts } from './counts';

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: 'Server auth is not configured.' }, { status: 503 });
  if (!await verifyPlatformOwner(request)) return NextResponse.json({ error: 'Forbidden: active Platform Owner required.' }, { status: 403 });
  try {
    const expiryWarningDays = await getGlobalSettingNumber(supabaseAdmin, 'doc_expiry_warning_days');
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    now.setUTCDate(now.getUTCDate() + expiryWarningDays);
    const cutoff = now.toISOString().slice(0, 10);
    const summary = await loadComplianceCounts(async (source, kind) => {
      let query = supabaseAdmin!.from(source.table).select('id', { count: 'exact', head: true });
      if (kind === 'approved') query = query.in(source.status, [...source.approved]);
      if (kind === 'pending') query = query.in(source.status, [...source.pending]);
      if (kind === 'rejected') query = query.eq(source.status, 'rejected');
      if (kind === 'expired') query = query.lt('expiry_date', today);
      if (kind === 'expiring_soon') query = query.gte('expiry_date', today).lte('expiry_date', cutoff);
      const result = await query;
      return { count: result.count, error: result.error };
    });
    return NextResponse.json({ summary: { ...summary, expiry_warning_days: expiryWarningDays }, scope: 'all_documents', exact: true, refreshed_at: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error && cause.message.trim() ? cause.message : 'Compliance counts could not be loaded. Please refresh.' }, { status: 503 });
  }
}
