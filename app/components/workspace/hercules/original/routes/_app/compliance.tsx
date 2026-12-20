'use client';
import { useState, type ReactNode } from "react";

import { Building2, FileCheck2, FileWarning, IdCard, Truck } from "lucide-react";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";


import { countBy, matches } from "../../lib/collections";
import { daysToExpiry, documentState, type DocumentState, type CompanyComplianceRecord } from "../../../compliance-register-model";
import type { Tone } from "../../lib/status";
import { formatDay, formatNumber, formatPct } from "../../lib/format";





type ComplianceStatus=DocumentState;
type ComplianceEntity="company"|"driver"|"vehicle";
type Filter = "all" | ComplianceStatus;
export type ComplianceDocument={id:string;entity:ComplianceEntity;entityName:string;type:string;uploadedAt:string|null;expiresAt:string|null;rawStatus:string;rejectionReason?:string|null;action?:ReactNode};
export type OriginalComplianceProps={documents:ComplianceDocument[];available:boolean;loading:boolean;error?:string;entities:ComplianceEntity[];actions?:ReactNode;children?:ReactNode};
const COMPLIANCE_STATUS:Record<ComplianceStatus,{label:string;tone:Tone}>={approved:{label:"Valid",tone:"success"},expiring:{label:"Expiring",tone:"warning"},expired:{label:"Expired",tone:"danger"},rejected:{label:"Rejected",tone:"danger"},review:{label:"In review",tone:"warning"},other:{label:"Not verified",tone:"neutral"}};
export function complianceStatus(d:ComplianceDocument,now:Date):DocumentState{const row:CompanyComplianceRecord={id:d.id,company_id:"",doc_type:d.type,file_path:null,status:d.rawStatus,expiry_date:d.expiresAt,review_notes:d.rejectionReason??null,created_at:d.uploadedAt??"",updated_at:""};return documentState(row,now);}
const date=(v:string|null)=>v&&Number.isFinite(Date.parse(v))?formatDay(v):"Not recorded";
const ENTITY: Record<ComplianceEntity, { label: string; icon: typeof Truck }> = {
  company: { label: "Company", icon: Building2 },
  driver: { label: "Driver", icon: IdCard },
  vehicle: { label: "Vehicle", icon: Truck },
};


export default function CompliancePage({documents,available,loading,error,entities,actions,children}:OriginalComplianceProps) {
  const now=new Date();
  const data={documents:available?documents.filter(d=>entities.includes(d.entity)).map(d=>({...d,status:complianceStatus(d,now)})):[]};
  const [filter, setFilter] = useState<Filter>("all");
  const [entity, setEntity] = useState<ComplianceEntity | "all">("all");
  const [search, setSearch] = useState("");
  const visibleDocs=data.documents.filter(d=>entity==="all"||d.entity===entity);
  const counts = countBy(visibleDocs, (d) => d.status);
  const rows = data.documents.filter((d) => (filter === "all" || d.status === filter) && (entity === "all" || d.entity === entity) && matches(search, d.entityName, d.type, d.rawStatus,d.rejectionReason));
  const daysLeft = (d: ComplianceDocument) => daysToExpiry(d.expiresAt,now);
  const metric=(n:number)=>available?formatNumber(n):null;

  const columns: Column<ComplianceDocument & {status:ComplianceStatus}>[] = [
    {
      key: "entity",
      header: "Holder",
      sortValue: (d) => d.entityName,
      cell: (d) => {
        const E = ENTITY[d.entity];
        return (
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><E.icon className="size-4" /></span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{d.entityName}</span>
              <span className="truncate text-xs text-muted-foreground">{E.label}</span>
            </div>
          </div>
        );
      },
    },
    { key: "type", header: "Document", sortValue: (d) => d.type, cell: (d) => d.type },
    { key: "uploaded", header: "Uploaded", sortValue: (d) => d.uploadedAt??"", cell: (d) => date(d.uploadedAt), className: "max-lg:hidden" },
    {
      key: "expires",
      header: "Expires",
      sortValue: (d) => d.expiresAt??"9999",
      cell: (d) => {
        const n = daysLeft(d);
        return (
          <div className="flex flex-col">
            <span>{date(d.expiresAt)}</span>
            {n!==null&&<span className={n < 0 ? "text-xs text-xd-danger" : n < 30 ? "text-xs text-[#8A5A00]" : "text-xs text-muted-foreground"}>{n < 0 ? `${-n} days ago` : `in ${n} days`}</span>}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      sortValue: (d) => d.status,
      cell: (d) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge tone={COMPLIANCE_STATUS[d.status].tone}>{COMPLIANCE_STATUS[d.status].label}</StatusBadge>
          {d.rejectionReason ? <span className="max-w-52 truncate text-[11px] text-xd-danger">{d.rejectionReason}</span> : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (d) => d.action ?? <span className="text-xs text-muted-foreground">No action available</span>,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Compliance and Documents"
        description="Company, driver and vehicle document evidence. Recorded status is not a new eligibility rule. Review and upload permissions remain with XDrive." actions={actions}
      />
      {error&&<p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Recorded approval rate" value={available&&visibleDocs.length ? formatPct((((counts.approved??0)+(counts.expiring??0)) / visibleDocs.length) * 100) : null} hint="Not an eligibility assessment" icon={FileCheck2} tone="success" />
        <KpiCard label="Expiring in 30 days" value={metric(counts.expiring ?? 0)} icon={FileWarning} tone="warning" />
        <KpiCard label="Expired or rejected" value={metric((counts.expired ?? 0) + (counts.rejected ?? 0))} icon={FileWarning} tone="danger" hint="Action needed" />
        <KpiCard label="Awaiting review" value={metric(counts.review ?? 0)} icon={IdCard} tone="info" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Holder, company or document…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: available?visibleDocs.length:undefined },
            ...(Object.keys(COMPLIANCE_STATUS) as ComplianceStatus[]).map((s) => ({ value: s, label: COMPLIANCE_STATUS[s].label, count: available?(counts[s] ?? 0):undefined })),
          ]}
        >
          <div className="flex shrink-0 rounded-lg bg-muted p-0.5">
            {(["all", ...entities] as const).map((e) => (
              <button key={e} type="button" onClick={() => setEntity(e)} aria-pressed={entity===e} className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${entity === e ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                {e === "all" ? "All" : ENTITY[e].label}
              </button>
            ))}
          </div>
        </TableToolbar>
        {available?<DataTable rows={rows} columns={columns} rowKey={(d) => d.entity+":"+d.id} initialSort={{ key: "expires", dir: "asc" }} pageSize={20} />:<p role="status" className="p-6">{loading?"Loading documents...":"Document records unavailable."}</p>}
      </Panel>
      <Panel title="Document rules" description="Existing XDrive commercial and operational rules. Recorded review does not introduce a new restriction.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Document</th>
                <th className="px-4 py-2 text-left">Applies to</th>
                <th className="px-4 py-2 text-left">Basis</th>
                <th className="px-4 py-2 text-left">Effect if missing</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {["Goods in Transit","Vehicle Insurance"].map(name=><tr key={name}><td className="px-4 py-2 font-medium">{name}</td><td className="px-4 py-2 text-muted-foreground">Where applicable</td><td className="px-4 py-2 text-muted-foreground">Existing commercial insurance rule</td><td className="px-4 py-2">Existing XDrive eligibility rules; no new restriction</td></tr>)}
            </tbody>
          </table>
        </div>
      </Panel>
      {children}
    </PageContainer>
  );
}
