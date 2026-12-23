import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PartialDeliveryNotice from "@/components/partial-delivery-notice.tsx";
import { ASSUMPTIONS, BASIS_META } from "@/domain/assumptions.ts";

// R2 validation: proposals made by this lab must never read as XDrive authority.
describe("R2 decision labelling", () => {
  it("labels partial-delivery invoicing as an R2 decision, not XDrive authority", () => {
    expect(ASSUMPTIONS.partialDeliveryInvoicing.basis).toBe("r2_decision");
    expect(ASSUMPTIONS.partialDeliveryInvoicing.confirmed).toBe(false);
    render(<PartialDeliveryNotice />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("R2 decision, not XDrive authority");
    expect(note).toHaveTextContent(/agreed price/i);
    expect(note).toHaveTextContent(/No proration/i);
    expect(note).not.toHaveTextContent(/Verified/i);
  });

  it("never labels an R2 decision or unconfirmed value as verified", () => {
    for (const a of Object.values(ASSUMPTIONS)) {
      const label = BASIS_META[a.basis].label;
      if (a.basis === "verified_main") expect(a.confirmed).toBe(true);
      else expect(label).not.toMatch(/verified/i);
    }
  });
});
