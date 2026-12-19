// Presentation-only adapter for the existing role-scoped Action Centre response.
export type ActionCentreEvent = {
  id: string; event_type: string; entity_type: string | null; status: string;
  created_at: string; event_id: string | null; cta_href: string;
  persistent?: boolean; source?: 'operational' | 'notification';
};
export type ActionFilter = 'all' | 'open' | 'failed' | 'pending' | 'other';
export const isPendingAction = (status:string) => ['pending','queued','in_progress'].includes(status.toLowerCase());
// Same actionable status meaning as the legacy ActionCentreList: failed or pending.
export const isOpenAction = (status:string) => status.toLowerCase()==='failed'||isPendingAction(status);
export const actionPriority = (status:string) => status.toLowerCase()==='failed' ? 'high' : isPendingAction(status) ? 'medium' : 'low';
export const actionCategory = (row:ActionCentreEvent) => row.entity_type?.trim() || 'Uncategorised';
export const actionTitle = (row:ActionCentreEvent) => row.event_type.replace(/_/g,' ');
export function actionRangeRows(rows:ActionCentreEvent[], since:number) {
  return rows.filter(row=>row.persistent || Date.parse(row.created_at)>=since);
}
export function actionMatches(row:ActionCentreEvent,filter:ActionFilter,category:string,search:string) {
  const status=row.status.toLowerCase(), phrase=search.trim().toLowerCase();
  const matchesFilter=filter==='all'||(filter==='open'&&isOpenAction(status))||
    (filter==='failed'&&status==='failed')||(filter==='pending'&&isPendingAction(status))||
    (filter==='other'&&actionPriority(status)==='low');
  return matchesFilter && (category==='all'||actionCategory(row)===category) &&
    (!phrase||[actionTitle(row),actionCategory(row),status,row.event_id,row.id,row.source].some(value=>value?.toLowerCase().includes(phrase)));
}
export function actionCounts(rows:ActionCentreEvent[],available:boolean) {
  const count=(filter:ActionFilter)=>available?rows.filter(row=>actionMatches(row,filter,'all','')).length:null;
  return {all:count('all'),open:count('open'),failed:count('failed'),pending:count('pending'),other:count('other')};
}
