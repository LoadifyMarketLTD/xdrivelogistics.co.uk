import { NextRequest, NextResponse } from 'next/server';

import { isSupabaseAdminConfigured, supabaseAdmin } from '../../_lib/supabaseAdmin';
import { verifyPlatformOwner } from '../_lib/verifyPlatformOwner';
import { isOpenJobStatus, COMPLETED_JOB_STATUSES } from '../_lib/jobMetricStatuses';

const respond = (status: number, payload: Record<string, unknown>) => NextResponse.json(payload, { status });

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return respond(503, { error: 'Server auth is not configured.' });
  const owner = await verifyPlatformOwner(request);
  if (!owner) return respond(403, { error: 'Forbidden: active Platform Owner required.' });

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') ?? '50') || 50));
  const offset = (page - 1) * limit;

  // The approved, explicitly company-bound broker onboarding contract is
  // authoritative even when a migrated company retains company_type=standard.
  // Do not infer company ownership from user metadata or company names.
  const columns='id, name, legal_name, trading_name, company_number, email, status, created_at';
  const brokerIds=new Set<string>();
  for(let from=0;;from+=500){
    const applications=await supabaseAdmin.from('onboarding_applications').select('id, company_id').eq('account_type','broker_shipper').eq('status','approved').not('company_id','is',null).order('id').range(from,from+499);
    if(applications.error)return respond(500,{error:'Broker onboarding source unavailable.'});
    for(const application of applications.data??[])if(application.company_id)brokerIds.add(String(application.company_id));
    if((applications.data??[]).length<500)break;
  }
  type Company={id:string;name:string|null;legal_name:string|null;trading_name:string|null;company_number:string|null;email:string|null;status:string|null;created_at:string|null};
  const byId=new Map<string,Company>();
  for(let from=0;;from+=500){
    const legacy=await supabaseAdmin.from('companies').select(columns).eq('company_type','broker').order('id').range(from,from+499);
    if(legacy.error)return respond(500,{error:'Broker company source unavailable.'});
    for(const company of (legacy.data??[]) as Company[])byId.set(company.id,company);
    if((legacy.data??[]).length<500)break;
  }
  const boundIds=[...brokerIds].filter(id=>!byId.has(id));
  for(let from=0;from<boundIds.length;from+=100){
    const expected=boundIds.slice(from,from+100);
    const result=await supabaseAdmin.from('companies').select(columns).in('id',expected);
    if(result.error)return respond(500,{error:'Bound broker company source unavailable.'});
    if((result.data??[]).length!==expected.length)return respond(500,{error:'Approved broker company binding is incomplete.'});
    for(const company of (result.data??[]) as Company[])byId.set(company.id,company);
  }
  const total=byId.size;
  const companies=[...byId.values()].sort((a,b)=>(b.created_at??'').localeCompare(a.created_at??'')||a.id.localeCompare(b.id)).slice(offset,offset+limit);
  const companyIds = companies.map((company) => String(company.id));
  const [membershipsResult, jobsResult] = companyIds.length
    ? await Promise.all([
        supabaseAdmin.from('company_memberships').select('company_id, status').in('company_id', companyIds),
        supabaseAdmin.from('jobs').select('company_id, status').in('company_id', companyIds),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  if (membershipsResult.error) return respond(500, { error: membershipsResult.error.message });
  if (jobsResult.error) return respond(500, { error: jobsResult.error.message });

  const membershipCounts = new Map<string, { total: number; active: number }>();
  for (const row of membershipsResult.data ?? []) {
    const companyId = String(row.company_id);
    const current = membershipCounts.get(companyId) ?? { total: 0, active: 0 };
    current.total += 1;
    if (String(row.status ?? '').toLowerCase() === 'active') current.active += 1;
    membershipCounts.set(companyId, current);
  }

  const jobCounts = new Map<string, { total: number; open: number; delivered: number }>();
  for (const row of jobsResult.data ?? []) {
    const companyId = String(row.company_id);
    const current = jobCounts.get(companyId) ?? { total: 0, open: 0, delivered: 0 };
    current.total += 1;
    const status = String(row.status ?? '').toLowerCase();
    if (isOpenJobStatus(status)) current.open += 1;
    if (COMPLETED_JOB_STATUSES.includes(status)) current.delivered += 1;
    jobCounts.set(companyId, current);
  }

  return respond(200, {
    rows: companies.map((company) => ({
      id: company.id,
      name: company.trading_name ?? company.name ?? company.legal_name ?? 'Broker company',
      company_number: company.company_number,
      email: company.email,
      status: company.status,
      created_at: company.created_at,
      memberships_total: membershipCounts.get(String(company.id))?.total ?? 0,
      memberships_active: membershipCounts.get(String(company.id))?.active ?? 0,
      jobs_total: jobCounts.get(String(company.id))?.total ?? 0,
      jobs_open: jobCounts.get(String(company.id))?.open ?? 0,
      jobs_delivered: jobCounts.get(String(company.id))?.delivered ?? 0,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
  });
}
