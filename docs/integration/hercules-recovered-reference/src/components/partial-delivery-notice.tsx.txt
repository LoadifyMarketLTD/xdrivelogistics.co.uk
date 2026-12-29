import { Scale } from "lucide-react";
import { ASSUMPTIONS, BASIS_META } from "@/domain/assumptions.ts";
import { cn } from "@/lib/utils.ts";

/**
 * States how a partially delivered job is invoiced and that the rule is an R2
 * engineering decision, not verified XDrive authority (XDrive main has no rule).
 */
export default function PartialDeliveryNotice({ className }: { className?: string }) {
  const rule = ASSUMPTIONS.partialDeliveryInvoicing;
  return (
    <div className={cn("flex gap-2 rounded-md border border-xd-gold/40 bg-xd-gold/10 px-3 py-2 text-xs text-xd-deep-navy", className)} role="note">
      <Scale className="mt-0.5 size-3.5 shrink-0" />
      <p>
        <span className="font-semibold">{BASIS_META[rule.basis].label}:</span> a partial delivery is invoiced at the agreed price, flagged partial. The buyer must approve before paying and can dispute. No proration is applied. Awaiting sign-off by {rule.owner}.
      </p>
    </div>
  );
}
