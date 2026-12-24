import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CollectionPhotos from "@/components/collection-photos.tsx";
import type { OpsCommand } from "@/domain/ops-store.ts";
import type { Job } from "@/domain/types.ts";
import { axeViolations, opsValue, renderWithOps } from "@/test/screen-helpers.tsx";

beforeEach(() => {
  let n = 0;
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => `blob:test/${++n}`, revokeObjectURL: () => undefined }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(patch: Partial<Job>) {
  const run = vi.fn((_cmd: OpsCommand, _msg?: string) => true);
  const ops = opsValue("owner_driver", run);
  const job: Job = { ...ops.data.jobs[0], ...patch };
  renderWithOps(<CollectionPhotos job={job} />, ops);
  return { run, job };
}

describe("CollectionPhotos", () => {
  it("shows nothing before the driver reaches collection", () => {
    setup({ status: "to_collection", collectionPhotos: [] });
    expect(screen.queryByText("Collection photos")).not.toBeInTheDocument();
  });

  it("states the requirement and sends a session-only photo to the store", async () => {
    const user = userEvent.setup();
    const { run, job } = setup({ status: "at_collection", collectionPhotos: [] });
    expect(screen.getByText("0 taken · 1 required")).toBeInTheDocument();
    await user.upload(screen.getByLabelText(/Take collection photo/), new File(["x"], "load.jpg", { type: "image/jpeg" }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toMatchObject({ type: "addCollectionPhoto", jobId: job.id, photo: { kind: "photo", persisted: false, mimeType: "image/jpeg" } });
  });

  it("rejects a non-image file without calling the store", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { run } = setup({ status: "at_collection", collectionPhotos: [] });
    await user.upload(screen.getByLabelText(/Take collection photo/), new File(["x"], "note.pdf", { type: "application/pdf" }));
    expect(screen.getByRole("alert")).toHaveTextContent("note.pdf");
    expect(run).not.toHaveBeenCalled();
  });

  it("has no accessibility violations", async () => {
    setup({ status: "at_collection", collectionPhotos: [] });
    expect(await axeViolations()).toEqual([]);
  });
});
