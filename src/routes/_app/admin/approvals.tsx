import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { formatDay } from "@/lib/format.ts";
import { VERIFICATION_STATUS } from "@/lib/status.ts";
import type { Company } from "@/domain/types.ts";
import ReviewDocumentButtons from "../-components/review-document-buttons.tsx";

export const Route = createFileRoute("/_app/admin/approvals")({
  head: () => ({ meta: [{ title: "Approvals | XDrive Governance" }] }),
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const { data: all } = useOps();
  const docs = all.documents.filter((d) => d.status === "in_review").sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
  const companies = all.companies.filter((c) => c.verification === "pending");
  const rejected = all.documents.filter((d) => d.status === "rejected");

  return (
    <PageContainer>
      <PageHeader eyebrow="Platform governance" title="Onboarding and Document Approvals" description="Oldest first. Every rejection needs a reason, which the holder sees when resubmitting." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Company onboarding" description={`${companies.length} awaiting verification`}>
          <ul className="divide-y">
            {companies.map((c) => <CompanyRow key={c.id} company={c} />)}
            {companies.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No companies waiting.</li> : null}
          </ul>
        </Panel>
        <Panel title="Documents in review" description={`${docs.length} awaiting a decision`}>
          <ul className="divide-y">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{d.type}</span>
                  <span className="block truncate text-xs text-muted-foreground">{d.entityName} · {d.ownerParty} · uploaded {formatDay(d.uploadedAt)} · expires {formatDay(d.expiresAt)}</span>
                </span>
                <ReviewDocumentButtons doc={d} />
              </li>
            ))}
            {docs.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">Review queue is clear.</li> : null}
          </ul>
        </Panel>
      </div>
      <Panel title="Rejected, awaiting resubmission" description="The holder has been told why">
        <ul className="divide-y">
          {rejected.map((d) => (
            <li key={d.id} className="flex flex-col gap-1 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span>{d.type} · <span className="text-muted-foreground">{d.entityName}, {d.ownerParty}</span></span>
              <span className="text-xs text-xd-danger">{d.rejectionReason}</span>
            </li>
          ))}
          {rejected.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No rejected documents.</li> : null}
        </ul>
      </Panel>
    </PageContainer>
  );
}

function CompanyRow({ company }: { company: Company }) {
  const { run } = useOps();
  const [reason, setReason] = useState("");
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <Link to="/admin/companies" search={{ id: company.id }} className="cursor-pointer text-sm font-medium hover:text-primary">{company.name}</Link>
        <StatusBadge tone={VERIFICATION_STATUS[company.verification].tone}>{VERIFICATION_STATUS[company.verification].label}</StatusBadge>
      </div>
      <p className="text-xs text-muted-foreground">Co. no. {company.companyNumber} · {company.region} · applied {formatDay(company.joinedAt)}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Rejection reason" className="h-8" />
        <div className="flex gap-2">
          <Button size="sm" onClick={() => run({ type: "setCompanyVerification", companyId: company.id, status: "verified" }, `${company.name} verified`)}>Verify</Button>
          <Button size="sm" variant="ghost" disabled={!reason.trim()} onClick={() => run({ type: "setCompanyVerification", companyId: company.id, status: "rejected", reason: reason.trim() }, `${company.name} rejected`)}>Reject</Button>
        </div>
      </div>
    </li>
  );
}
