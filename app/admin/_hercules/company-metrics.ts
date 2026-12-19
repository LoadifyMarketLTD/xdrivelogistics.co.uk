import { classifyWorkspaceJobStage, isCompanyExecutionJob, normalizedJobStatus } from '../../../lib/jobs/workspaceJobStage';
import type { WorkspaceJob, WorkspaceVehicle, WorkspaceDocument } from '../../components/workspace/useCompanyWorkspaceData';

const WEEK = 7 * 86_400_000;
const weekStart = (ms: number) => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * 86_400_000;
};

export type Agreement = { id: string; job_id: string; supplier_company_id: string; agreed_amount: number | null; currency: string | null; agreement_status: string };
export function companyPipeline(jobs: WorkspaceJob[], companyId: string | null) {
  const own = [...new Map(jobs.filter(j => isCompanyExecutionJob(j, companyId)).map(j => [j.id, j])).values()];
  const waiting = own.filter(j => classifyWorkspaceJobStage(j) === 'awarded' || (classifyWorkspaceJobStage(j) === 'allocated' && !j.assigned_driver_id));
  const pendingAcceptance = own.filter(j => classifyWorkspaceJobStage(j) === 'allocated' && !!j.assigned_driver_id && normalizedJobStatus(j) !== 'accepted');
  const confirmed = own.filter(j => classifyWorkspaceJobStage(j) === 'allocated' && !!j.assigned_driver_id && normalizedJobStatus(j) === 'accepted');
  const live = own.filter(j => classifyWorkspaceJobStage(j) === 'in_progress');
  const active = own.filter(j => ['awarded', 'allocated', 'in_progress'].includes(classifyWorkspaceJobStage(j)));
  return { waiting, pendingAcceptance, confirmed, live, active };
}

/** Hercules: twelve Monday-UTC collection weeks, one accepted effective net agreement per completed carrier job. */
export function revenueWindow(jobs: WorkspaceJob[], companyId: string | null, now = new Date()) {
  const first = weekStart(now.getTime()) - 11 * WEEK;
  const end = first + 12 * WEEK;
  const completed = [...new Map(jobs.filter(j => isCompanyExecutionJob(j, companyId) && classifyWorkspaceJobStage(j) === 'completed').map(j => [j.id, j])).values()];
  const undated = completed.some(j => !j.pickup_datetime || !Number.isFinite(Date.parse(j.pickup_datetime)));
  return { first, undated, jobs: completed.filter(j => { const t = Date.parse(j.pickup_datetime ?? ''); return t >= first && t < end; }) };
}
export function revenueTrend(jobs: WorkspaceJob[], companyId: string | null, agreements: Agreement[] | null, now = new Date()) {
  if (!companyId || agreements === null) return null;
  const { first, jobs: completed, undated } = revenueWindow(jobs, companyId, now);
  if (undated) return null;
  const weeks = Array.from({ length: 12 }, (_, index) => ({ week: new Date(first + index * WEEK).toISOString().slice(0, 10), revenue: 0, jobs: 0 }));
  const cents = new Array<number>(12).fill(0);
  for (const job of completed) {
    const matches = agreements.filter(a => a.job_id === job.id && a.supplier_company_id === companyId && a.agreement_status === 'accepted');
    const row = matches[0];
    if (!row || matches.some(a => a.id !== row.id || a.agreed_amount !== row.agreed_amount || a.currency !== row.currency) ||
        row.currency !== 'GBP' || typeof row.agreed_amount !== 'number' || !Number.isFinite(row.agreed_amount) || row.agreed_amount < 0) return null;
    const i = Math.floor((Date.parse(job.pickup_datetime!) - first) / WEEK);
    cents[i] += Math.round(row.agreed_amount * 100);
    weeks[i].jobs += 1;
  }
  return weeks.map((w, i) => ({ ...w, revenue: cents[i] / 100 }));
}

export type CompanyInsuranceDocument = WorkspaceDocument & { company_id: string };
const type = (d: WorkspaceDocument) => String(d.doc_type ?? '').trim().toLowerCase();
const isMotor = (d: WorkspaceDocument) => ['insurance', 'vehicle_insurance'].includes(type(d));
const isCargo = (d: WorkspaceDocument) => type(d) === 'goods_in_transit';
function currentCover(documents: WorkspaceDocument[], now: Date) {
  const threshold = now.getTime() + 30 * 86_400_000;
  return documents.some(d => String(d.status ?? '').toLowerCase() === 'approved' && !!d.expiry_date &&
    Number.isFinite(Date.parse(d.expiry_date)) && Date.parse(d.expiry_date) > threshold);
}
/** Operational reminders only; this never grants or withdraws eligibility.
 * A valid replacement supersedes expired historical documents. Missing conditional cargo applicability remains unknown. */
export function insuranceActions(companyId: string | null, vehicles: WorkspaceVehicle[], vehicleDocs: WorkspaceDocument[],
  companyDocs: CompanyInsuranceDocument[] | null, now = new Date()) {
  if (!companyId || companyDocs === null) return null;
  const scopedCompany = companyDocs.filter(d => d.company_id === companyId);
  const actions: Array<{ key: string; label: string; href: string }> = [];
  const ownCargo = scopedCompany.filter(isCargo);
  let cargoRecorded = ownCargo.length > 0;
  if (ownCargo.length && !currentCover(ownCargo, now)) actions.push({ key: 'company-cargo', label: 'Goods in transit cover requires review', href: '/admin/documents/company' });
  for (const vehicle of new Map(vehicles.map(v => [v.id, v])).values()) {
    const docs = vehicleDocs.filter(d => d.vehicle_id === vehicle.id);
    const name = vehicle.reg_plate || 'Vehicle';
    if (!currentCover(docs.filter(isMotor), now)) actions.push({ key: vehicle.id + '-motor', label: name + ': motor cover requires review', href: '/admin/documents?type=vehicle&subject=' + encodeURIComponent(vehicle.id) });
    const cargo = docs.filter(isCargo);
    cargoRecorded ||= cargo.length > 0;
    if (!ownCargo.length && cargo.length && !currentCover(cargo, now)) actions.push({ key: vehicle.id + '-cargo', label: name + ': goods in transit cover requires review', href: '/admin/documents?type=vehicle&subject=' + encodeURIComponent(vehicle.id) });
  }
  return { actions, cargoRecorded };
}
