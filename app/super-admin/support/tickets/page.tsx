'use client';

import { useMemo, useState } from 'react';
import SuperAdminLiveTablePage from '@/app/super-admin/_components/SuperAdminLiveTablePage';
import PlatformEntityLink from '@/app/super-admin/_components/control-plane/PlatformEntityLink';
import { StatusChip, formatDateTime } from '@/app/super-admin/_components/superAdminFormatters';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { ActionConfirmModal } from '@/app/super-admin/_components/ActionConfirmModal';
import { Button } from "../../../components/workspace/hercules/original/components/ui/button";

type Row = {
  id: string;
  company_id: string | null;
  company_name: string;
  type: string | null;
  severity: string | null;
  status: string;
  created_at: string | null;
};

type TicketAction = 'investigating' | 'resolve' | 'close' | 'reopen';
const actionLabels:Record<TicketAction,string>={investigating:'Investigate',resolve:'Resolve',close:'Close',reopen:'Reopen'};
const nextActions=(status:string):TicketAction[] => status==='open'?['investigating','resolve']:status==='investigating'?['resolve']:status==='resolved'?['close','reopen']:status==='closed'?['reopen']:[];

export default function Page() {
  const [reloadToken, setReloadToken] = useState(() => Date.now());
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{ticket:Row;action:TicketAction}|null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const mutateTicket = async (ticket: Row, action:TicketAction, reason: string) => {
    setBusyTicketId(ticket.id);
    setInlineError(null);
    try {
      const auth = await getAuthHeader();
      if (!auth) throw new Error('No active Platform Owner session.');
      const response = await fetch('/api/super-admin/support', {
        method:'PATCH',headers:{Authorization:auth,'Content-Type':'application/json'},
        body:JSON.stringify({section:'tickets',ticketId:ticket.id,action,note:reason}),
      });
      const payload=await response.json().catch(()=>({})) as {error?:string;ticket?:{id:string}};
      if(!response.ok || payload.ticket?.id!==ticket.id) throw new Error(payload.error??'Ticket update could not be verified. Refresh before retrying.');
      setReloadToken(Date.now());
    } catch (cause) {
      setInlineError(cause instanceof Error?cause.message:'Ticket update failed. Refresh before retrying.');
    } finally {
      setBusyTicketId(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'ticket_id',
        label: 'Ticket ID',
        render: (row: Row) => (
          <div style={{display:'grid',gap:8}}>
            <code style={{color:'#4B5563',fontSize: 14, lineHeight: "20px", fontWeight: 500,overflowWrap:'anywhere'}}>{row.id}</code>
            <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
              <PlatformEntityLink entityType="ticket" entityId={row.id} compact>Open</PlatformEntityLink>
              {nextActions(row.status).map(action=><Button key={action} type="button" size="lg" variant="secondary" disabled={busyTicketId!==null} onClick={()=>setPendingAction({ticket:row,action})}>{actionLabels[action]}</Button>)}
            </div>
          </div>
        ),
      },
      {
        key: 'company',
        label: 'Company',
        render: (row: Row) => row.company_id
          ? <PlatformEntityLink entityType="company" entityId={row.company_id} compact>{row.company_name}</PlatformEntityLink>
          : row.company_name ?? 'Unknown',
      },
      {
        key: 'type',
        label: 'Type',
        render: (row: Row) => row.type ?? '—',
      },
      {
        key: 'severity',
        label: 'Severity',
        render: (row: Row) => row.severity ?? '—',
      },
      {
        key: 'status',
        label: 'Status',
        render: (row: Row) => <StatusChip value={row.status} />,
      },
      {
        key: 'created',
        label: 'Created',
        render: (row: Row) => row.created_at ? formatDateTime(row.created_at) : '—',
      },
    ],
    [busyTicketId],
  );

  return (
    <>
      <ActionConfirmModal
        open={pendingAction !== null}
        title={pendingAction?actionLabels[pendingAction.action]+' ticket':'Ticket action'}
        description={<>{pendingAction?actionLabels[pendingAction.action]:'Update'} ticket <strong>{pendingAction?.ticket.id}</strong> for <strong>{pendingAction?.ticket.company_name}</strong>.</>}
        confirmLabel={pendingAction?actionLabels[pendingAction.action]:'Confirm'}
        reasonRequired
        reasonLabel="Reason"
        reasonPlaceholder="Explain the reason for this action (minimum 5 characters)…"
        submitting={busyTicketId !== null}
        onCancel={() => setPendingAction(null)}
        onConfirm={(reason) => {
          if (!pendingAction || busyTicketId!==null) return;
          const {ticket,action}=pendingAction;
          setPendingAction(null);
          void mutateTicket(ticket,action,reason);
        }}
      />

      {inlineError && (
        <div
          style={{
            position: 'fixed', top: '24px', right: '24px', zIndex: 999,
            backgroundColor: '#FFFFFF', border: '1px solid #C62828',
            borderRadius: '8px', padding: '24px',
            boxShadow: '0px 2px 6px rgba(0,0,0,0.08)',
            color: '#C62828', fontSize: 14, lineHeight: "20px", fontWeight: 500, maxWidth: '360px',
            cursor: 'pointer',
          }}
          onClick={() => setInlineError(null)}
          role="alert"
        >
          {inlineError}
        </div>
      )}

      <SuperAdminLiveTablePage<Row>
        icon="support"
        title="Support Tickets"
        sectionLabel="Support"
        description="Ticket queue and SLA visibility across all companies."
        endpoint={`/api/super-admin/support?section=tickets&limit=250&reload=${reloadToken}`}
        summaryField="summary"
        noteField="note"
        emptyMessage="No support tickets found."
        columns={columns}
      />
    </>
  );
}
