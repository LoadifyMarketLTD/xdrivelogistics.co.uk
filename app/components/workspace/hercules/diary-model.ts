import { calendarDays, calendarEvents, londonDay, shiftCalendarMonth, type CalendarBooking } from '../companyAdminDiaryCalendarModel';
import { classifyWorkspaceJobStage } from '../../../../lib/jobs/workspaceJobStage';

export type DiaryView = 'day' | 'week' | 'month';
export type DiaryBooking = CalendarBooking & {
  current_status?: string | null; assigned_driver_id?: string | null; vehicle_id?: string | null;
  awarded_carrier_company_id?: string | null; driverName?: string | null; client_name?: string | null;
};
export type DiaryStatus = 'all' | 'unassigned' | 'live' | 'done' | 'conflicts';
export const shiftDay = (day: string, delta: number) => {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};
export function diaryDays(day: string, mode: DiaryView): string[] {
  if (mode === 'day') return [day];
  if (mode === 'month') return calendarDays(day.slice(0, 7));
  const start = shiftDay(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
}
export function moveDiary(day: string, mode: DiaryView, delta: number) {
  return mode === 'month' ? shiftCalendarMonth(day.slice(0, 7), delta) + '-01' : shiftDay(day, delta * (mode === 'week' ? 7 : 1));
}
export function diaryConflicts(jobs: DiaryBooking[]) {
  const result = new Map<string, Set<string>>();
  const groups = new Map<string, Array<{ id: string; start: number; end: number }>>();
  for (const job of jobs) {
    const stage = classifyWorkspaceJobStage(job);
    if (!['awarded', 'allocated', 'in_progress'].includes(stage)) continue;
    const start = Date.parse(job.pickup_datetime ?? ''), end = Date.parse(job.delivery_datetime ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    for (const [kind, value] of [['driver', job.assigned_driver_id], ['vehicle', job.vehicle_id]] as const) {
      if (!value) continue;
      const key = kind + ':' + value;
      const rows = groups.get(key) ?? []; rows.push({ id: job.id, start, end }); groups.set(key, rows);
    }
  }
  for (const [key, rows] of groups) {
    rows.sort((a, b) => a.start - b.start);
    const kind = key.startsWith('driver:') ? 'Driver overlap' : 'Vehicle overlap';
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length && rows[j].start < rows[i].end; j++) {
      if (rows[i].id === rows[j].id) continue;
      for (const id of [rows[i].id, rows[j].id]) { const reasons = result.get(id) ?? new Set<string>(); reasons.add(kind); result.set(id, reasons); }
    }
  }
  return result;
}
export function matchesDiary(job: DiaryBooking, status: DiaryStatus, driver: string, search: string, conflicts: ReadonlyMap<string, unknown>) {
  if (driver !== 'all' && job.assigned_driver_id !== driver) return false;
  const stage = classifyWorkspaceJobStage(job);
  if (status === 'unassigned' && (job.assigned_driver_id || stage !== 'awarded')) return false;
  if (status === 'live' && stage !== 'in_progress') return false;
  if (status === 'done' && stage !== 'completed') return false;
  if (status === 'conflicts' && !conflicts.has(job.id)) return false;
  const needle = search.trim().toLowerCase();
  return !needle || [job.id, job.booking_reference, job.customer_reference, job.pickup_location, job.delivery_location, job.client_name, job.driverName].some(value => value?.toLowerCase().includes(needle));
}
export function diarySchedule<T extends DiaryBooking>(jobs: T[], days: string[]) {
  const { days: byDay, unscheduled } = calendarEvents(jobs);
  const visible = days.flatMap(day => byDay.get(day) ?? []);
  return { byDay, unscheduled, visible, bookingCount: new Set(visible.map(event => event.job.id)).size };
}
export { londonDay };

/** Only visible authorised schedule fields; CSV cells cannot execute formulas. */
export function diaryCsv(events: ReturnType<typeof diarySchedule>['visible']) {
  const cell = (value: string) => '"' + (/^[\s]*[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
  return [
    ['Booking', 'Event', 'Scheduled time (UTC)', 'Collection', 'Delivery', 'Status'],
    ...events.map(({job, kind, at}) => [job.booking_reference || job.customer_reference || job.id, kind, new Date(at).toISOString(), job.pickup_location || '', job.delivery_location || '', job.current_status || job.status])
  ].map(row => row.map(cell).join(',')).join('\r\n');
}
