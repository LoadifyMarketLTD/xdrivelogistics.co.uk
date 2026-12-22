import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import JobList from "@/components/job-list.tsx";
import ReasonDialog, { type ReasonRequest } from "@/components/reason-dialog.tsx";
import SignaturePad from "@/components/signature-pad.tsx";
import { Button } from "@/components/ui/button.tsx";
import { axeViolations, opsValue, renderWithOps } from "@/test/screen-helpers.tsx";

describe("JobList", () => {
  const ops = opsValue("company_driver");
  const jobs = ops.data.jobs.slice(0, 2);

  it("never nests the trailing action inside the open button (hydration regression N7)", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const accept = vi.fn();
    const { container } = renderWithOps(
      <JobList jobs={jobs} onOpen={onOpen} empty="None" trailing={(j) => <Button size="sm" onClick={() => accept(j.id)}>Accept</Button>} />,
      ops,
    );
    expect(container.querySelector("button button")).toBeNull();
    const acceptButtons = screen.getAllByRole("button", { name: "Accept" });
    await user.click(acceptButtons[0]);
    expect(accept).toHaveBeenCalledWith(jobs[0].id);
    // The action must not also open the job.
    expect(onOpen).not.toHaveBeenCalled();
    await user.click(screen.getByText(jobs[1].reference));
    expect(onOpen).toHaveBeenCalledWith(jobs[1].id);
    expect(await axeViolations()).toEqual([]);
  });

  it("shows the empty message when there are no jobs", () => {
    renderWithOps(<JobList jobs={[]} onOpen={vi.fn()} empty="No new assignments." />, ops);
    expect(screen.getByText("No new assignments.")).toBeInTheDocument();
  });
});

describe("ReasonDialog", () => {
  const request = (onConfirm: (r: string) => boolean): ReasonRequest => ({
    title: "Mark stop failed",
    description: "A reason is required.",
    confirm: "Record failure",
    options: ["Refused by recipient", "Site closed"],
    onConfirm,
  });

  it("records the chosen reason with optional detail", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(() => true);
    const onClose = vi.fn();
    render(<ReasonDialog request={request(onConfirm)} onClose={onClose} />);
    await user.type(screen.getByLabelText("Detail (optional)"), "Gate locked");
    await user.click(screen.getByRole("button", { name: "Record failure" }));
    expect(onConfirm).toHaveBeenCalledWith("Refused by recipient: Gate locked");
    expect(onClose).toHaveBeenCalled();
  });

  it("blocks confirmation for 'Other' until a description is written", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(() => true);
    render(<ReasonDialog request={request(onConfirm)} onClose={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText("Reason"), "Other");
    const confirm = screen.getByRole("button", { name: "Record failure" });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByLabelText("Describe what happened"), "Wrong address on note");
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith("Wrong address on note");
  });

  it("stays open when the store rejects the command", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ReasonDialog request={request(() => false)} onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Record failure" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("is a labelled dialog with no accessibility violations", async () => {
    render(<ReasonDialog request={request(() => true)} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Mark stop failed" })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe("axe check (negative control)", () => {
  it("does report real violations, so passing results are meaningful", async () => {
    render(<div><input type="text" /><button type="button" /><img src="/x.png" /></div>);
    const found = (await axeViolations()).map((v) => v.split(":")[0]);
    expect(found).toEqual(expect.arrayContaining(["label", "button-name", "image-alt"]));
  });
});

describe("SignaturePad", () => {
  it("starts empty with clear disabled and an accessible name", async () => {
    render(<SignaturePad label="Recipient signature" onChange={vi.fn()} />);
    expect(screen.getByRole("img", { name: "Recipient signature" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear signature/i })).toBeDisabled();
    expect(await axeViolations()).toEqual([]);
  });
});
