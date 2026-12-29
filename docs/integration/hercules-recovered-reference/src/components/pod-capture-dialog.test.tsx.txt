import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PodCaptureDialog from "@/components/pod-capture-dialog.tsx";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import type { OpsCommand } from "@/domain/ops-store.ts";
import { axeViolations, opsValue, renderWithOps } from "@/test/screen-helpers.tsx";

// jsdom has no object URLs; the session evidence store needs one per file.
beforeEach(() => {
  let n = 0;
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => `blob:test/${++n}`, revokeObjectURL: () => undefined }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const run = vi.fn((_cmd: OpsCommand, _msg?: string) => true);
  const ops = opsValue("company_admin", run);
  const pod = ops.data.pods.find((p) => p.status === "awaiting") ?? ops.data.pods[0];
  const onClose = vi.fn();
  renderWithOps(<PodCaptureDialog pod={pod} onClose={onClose} />, ops);
  return { run, pod, onClose };
}

describe("PodCaptureDialog", () => {
  it("says evidence stays in the browser session and is not stored", () => {
    setup();
    expect(screen.getByText(/kept in this browser session only and is not uploaded or stored/i)).toBeInTheDocument();
  });

  it("submits a capture command with session-only evidence and no invented location", async () => {
    const user = userEvent.setup();
    const { run, pod, onClose } = setup();
    await user.type(screen.getByLabelText("Recipient name"), "Sarah Collins");
    await user.upload(screen.getByLabelText(/^Photos/), new File(["x"], "bay3.jpg", { type: "image/jpeg" }));
    expect(screen.getByText("bay3.jpg")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save proof of delivery" }));
    expect(run).toHaveBeenCalledTimes(1);
    const cmd = run.mock.calls[0][0];
    expect(cmd).toMatchObject({ type: "capturePod", podId: pod.id, recipientName: "Sarah Collins", exception: "none", signature: null, geo: { status: "not_requested" } });
    if (cmd.type !== "capturePod") throw new Error("wrong command");
    expect(cmd.photos).toHaveLength(1);
    expect(cmd.photos[0]).toMatchObject({ kind: "photo", persisted: false, mimeType: "image/jpeg" });
    expect(onClose).toHaveBeenCalled();
  });

  it("rejects non-image files with a visible alert", async () => {
    const user = userEvent.setup({ applyAccept: false });
    setup();
    await user.upload(screen.getByLabelText(/^Photos/), new File(["x"], "notes.pdf", { type: "application/pdf" }));
    expect(screen.getByRole("alert")).toHaveTextContent("notes.pdf");
    expect(screen.queryByText(/Remove notes.pdf/)).not.toBeInTheDocument();
  });

  it(`caps photos at the configured limit (${ASSUMPTIONS.podMaxPhotos.value})`, async () => {
    const user = userEvent.setup();
    setup();
    const max = ASSUMPTIONS.podMaxPhotos.value;
    const files = Array.from({ length: max + 2 }, (_, i) => new File(["x"], `p${i}.jpg`, { type: "image/jpeg" }));
    await user.upload(screen.getByLabelText(/^Photos/), files);
    expect(screen.getAllByRole("button", { name: /^Remove p/ })).toHaveLength(max);
  });

  it("reports unavailable location honestly when the device has none", async () => {
    const user = userEvent.setup();
    setup();
    // jsdom exposes no navigator.geolocation.
    await user.click(screen.getByRole("button", { name: /record position/i }));
    expect(screen.getByText("Location unavailable on this device.")).toBeInTheDocument();
  });

  it("stays open when the store rejects the capture", async () => {
    const user = userEvent.setup();
    const run = vi.fn(() => false);
    const ops = opsValue("company_admin", run);
    const onClose = vi.fn();
    renderWithOps(<PodCaptureDialog pod={ops.data.pods[0]} onClose={onClose} />, ops);
    await user.click(screen.getByRole("button", { name: "Save proof of delivery" }));
    expect(run).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("has no accessibility violations", async () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Capture proof of delivery" })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
