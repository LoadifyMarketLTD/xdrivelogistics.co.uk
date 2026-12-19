'use client';

// Hercules routes/_app/diary.tsx: page header, view toolbar, day/week/month
// grids and booking cards. XDrive supplies authorised records and its actual
// job-sheet opener; no Hercules providers, sample jobs or simulated actions.
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import PageHeader from './page-header';
import Panel from './panel';
import { diaryConflicts, diaryCsv, diaryDays, diarySchedule, londonDay, matchesDiary, moveDiary, type DiaryBooking, type DiaryStatus, type DiaryView } from './diary-model';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import './diary.css';

const dayLabel = (day: string, options: Intl.DateTimeFormatOptions) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
const time = (value: string) => new Date(value).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
const reference = (job: DiaryBooking) => job.booking_reference || job.customer_reference || job.id;
const route = (job: DiaryBooking) => (job.pickup_location || 'Collection not supplied') + ' → ' + (job.delivery_location || 'Delivery not supplied');
type Event = { job: DiaryBooking; kind: 'Collection' | 'Delivery'; at: string };

export default function HerculesDiary({ jobs, onOpen, initialDay, conflictJobs, allowDriverFilter = false, registerControls, onList, onRefresh }: {
  jobs: DiaryBooking[]; onOpen: (id: string) => void; initialDay?: string;
  conflictJobs?: DiaryBooking[]; allowDriverFilter?: boolean; registerControls?: ReactNode; onList?: () => void; onRefresh?: () => void;
}) {
  const today = londonDay(new Date());
  const [day, setDay] = useState(initialDay && /^\d{4}-\d{2}-\d{2}$/.test(initialDay) && Number.isFinite(Date.parse(initialDay)) ? initialDay : today);
  const [view, setView] = useState<DiaryView>('week');
  const [status, setStatus] = useState<DiaryStatus>('all');
  const [driver, setDriver] = useState('all');
  const [search, setSearch] = useState('');
  const conflicts = useMemo(() => diaryConflicts(conflictJobs ?? jobs), [conflictJobs, jobs]);
  const filtered = useMemo(() => jobs.filter(job => matchesDiary(job, status, driver, search, conflicts)), [jobs, status, driver, search, conflicts]);
  const days = diaryDays(day, view);
  const { byDay, visible, bookingCount, unscheduled } = diarySchedule(filtered, days);
  const conflictCount = new Set(visible.filter(event => conflicts.has(event.job.id)).map(event => event.job.id)).size;
  const drivers = useMemo(() => Array.from(new Map(jobs.filter(job => job.assigned_driver_id && job.driverName).map(job => [job.assigned_driver_id!, job.driverName!]))), [jobs]);
  const range = view === 'month' ? dayLabel(day, { month: 'long', year: 'numeric' }) : view === 'day' ? dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : dayLabel(days[0], { day: 'numeric', month: 'short' }) + ' – ' + dayLabel(days[6], { day: 'numeric', month: 'short', year: 'numeric' });
  const exportSchedule = () => {
    if (!visible.length) return;
    const url = URL.createObjectURL(new Blob([diaryCsv(visible)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'xdrive-diary-' + day + '.csv'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const card = ({ job, kind, at }: Event, compact = false) => {
    const reasons = Array.from(conflicts.get(job.id) ?? []);
    return <button type="button" key={job.id + kind} className="hercules-diary-card" data-stage={classifyWorkspaceJobStage(job)} data-conflict={reasons.length > 0} onClick={() => onOpen(job.id)} aria-label={kind + ' ' + reference(job) + ', ' + route(job)} title={reasons.join(', ') || undefined}>
      <span className="hercules-diary-card-time"><span>{time(at)} · {kind}</span>{!!reasons.length && <AlertTriangle size={14} aria-label={reasons.join(', ')} />}</span>
      <strong>{route(job)}</strong>
      {!compact && <><span>{reference(job)} · {workspaceJobOperationalLabel(job)}</span>{allowDriverFilter && <span>{job.driverName || (job.assigned_driver_id ? 'Assigned driver' : 'Driver not assigned')}</span>}{!!reasons.length && <span className="hercules-diary-conflict">{reasons.join(' · ')}</span>}</>}
    </button>;
  };
  return <div className="hercules-diary" data-hercules-diary>
    <PageHeader eyebrow="Operations" title="Diary" meta={<><span className="hercules-diary-count">{bookingCount} {bookingCount === 1 ? 'booking' : 'bookings'}</span>{conflictCount > 0 && <span className="hercules-diary-conflict">{conflictCount} in conflict</span>}</>} description="Collections and deliveries by day, week or month. Overlapping active bookings are flagged where assignment and timing data are available." actions={<>{onList && <button type="button" className="hercules-diary-export" onClick={onList}>List view</button>}{onRefresh && <button type="button" className="hercules-diary-export" onClick={onRefresh}>Refresh</button>}<button type="button" className="hercules-diary-export" disabled={!visible.length} onClick={exportSchedule}>Export CSV</button></>} toolbar={<>
      <div className="hercules-diary-switch" role="group" aria-label="Calendar view">{(['day', 'week', 'month'] as const).map(mode => <button type="button" key={mode} aria-pressed={mode === view} onClick={() => setView(mode)}>{mode}</button>)}</div>
      <div className="hercules-diary-navigation"><button type="button" aria-label={'Previous ' + view} onClick={() => setDay(moveDiary(day, view, -1))}><ChevronLeft size={16}/></button><button type="button" onClick={() => setDay(today)}>Today</button><button type="button" aria-label={'Next ' + view} onClick={() => setDay(moveDiary(day, view, 1))}><ChevronRight size={16}/></button><strong aria-live="polite">{range}</strong></div>
      <div className="hercules-diary-filters"><select aria-label="Calendar status" value={status} onChange={event => setStatus(event.target.value as DiaryStatus)}><option value="all">All bookings</option>{allowDriverFilter && <option value="unassigned">Unassigned</option>}<option value="live">On the road</option><option value="done">Delivered</option><option value="conflicts">Conflicts ({conflicts.size})</option></select>{allowDriverFilter && drivers.length > 0 && <select aria-label="Calendar driver" value={driver} onChange={event => setDriver(event.target.value)}><option value="all">All drivers</option>{drivers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}<input type="search" aria-label="Search calendar" placeholder="Search job, city, customer…" value={search} onChange={event => setSearch(event.target.value)}/></div>
    </>}/>
    {registerControls && <details className="hercules-diary-supplement-panel"><summary>Additional XDrive controls and filters</summary>{registerControls}</details>}
    <Panel bodyClassName="hercules-diary-calendar">
      {view === 'day' ? <div className="hercules-diary-day">{visible.length === 0 ? <p role="status">No bookings on this day.</p> : visible.map(event => <div className="hercules-diary-day-row" key={event.job.id + event.kind}><div><strong>{time(event.at)}</strong><small>{event.kind}</small></div>{card(event)}</div>)}</div> : view === 'week' ? <div className="hercules-diary-week">{days.map(key => { const list = byDay.get(key) ?? []; return <section key={key}><header data-today={key === today}><strong>{dayLabel(key, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><small>{new Set(list.map(event => event.job.id)).size} bookings</small></header><div>{list.map(event => card(event))}{!list.length && <p>Nothing booked</p>}</div></section>; })}</div> : <>
      <div className="hercules-diary-month-labels">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label => <span key={label}>{label}</span>)}</div>
      <div className="hercules-diary-month">{days.map(key => { const list = byDay.get(key) ?? []; return <section key={key} data-outside={!key.startsWith(day.slice(0,7))}><button type="button" className="hercules-diary-date" data-today={key === today} aria-label={dayLabel(key, { dateStyle: 'full' })} onClick={() => { setDay(key); setView('day'); }}>{Number(key.slice(-2))}</button>{list.slice(0, 3).map(event => card(event, true))}{list.length > 3 && <button type="button" className="hercules-diary-more" onClick={() => { setDay(key); setView('day'); }}>+{list.length - 3} more</button>}</section>; })}</div>
    </>}
    </Panel>
    {unscheduled.length > 0 && <details className="hercules-diary-unscheduled"><summary>Bookings without a valid collection or delivery date ({unscheduled.length})</summary>{unscheduled.map(job => <button key={job.id} type="button" onClick={() => onOpen(job.id)}>{reference(job)} · {route(job)}</button>)}</details>}
  </div>;
}
