import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DataTable, { type Column } from "@/components/data-table.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { axeViolations } from "@/test/screen-helpers.tsx";

type Row = { id: string; name: string; amount: number };
const rows: Row[] = Array.from({ length: 15 }, (_, i) => ({ id: `r${i}`, name: `Row ${String(i).padStart(2, "0")}`, amount: (i * 37) % 11 }));
const columns: Column<Row>[] = [
  { key: "name", header: "Name", cell: (r) => r.name, sortValue: (r) => r.name },
  { key: "amount", header: "Amount", align: "right", cell: (r) => String(r.amount), sortValue: (r) => r.amount },
];
const bodyRows = () => screen.getAllByRole("row").slice(1);

describe("DataTable", () => {
  it("shows a clear empty state instead of an empty grid", async () => {
    render(<DataTable rows={[]} columns={columns} rowKey={(r) => r.id} emptyTitle="No invoices" />);
    expect(screen.getByText("No invoices")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it("pages long lists and reports the visible range", async () => {
    const user = userEvent.setup();
    render(<DataTable rows={rows} columns={columns} rowKey={(r) => r.id} pageSize={10} />);
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText("1–10 of 15")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(bodyRows()).toHaveLength(5);
    expect(screen.getByText("11–15 of 15")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("sorts descending, then ascending, then back to the original order", async () => {
    const user = userEvent.setup();
    render(<DataTable rows={rows.slice(0, 5)} columns={columns} rowKey={(r) => r.id} />);
    const firstName = () => within(bodyRows()[0]).getAllByRole("cell")[0].textContent;
    const sortBtn = screen.getByRole("button", { name: /name/i });
    await user.click(sortBtn);
    expect(firstName()).toBe("Row 04");
    await user.click(sortBtn);
    expect(firstName()).toBe("Row 00");
    await user.click(sortBtn);
    expect(firstName()).toBe("Row 00");
  });

  it("sorts numbers numerically, not as text", async () => {
    const user = userEvent.setup();
    const data: Row[] = [{ id: "a", name: "a", amount: 9 }, { id: "b", name: "b", amount: 10 }, { id: "c", name: "c", amount: 100 }];
    render(<DataTable rows={data} columns={columns} rowKey={(r) => r.id} />);
    await user.click(screen.getByRole("button", { name: /amount/i }));
    expect(bodyRows().map((r) => within(r).getAllByRole("cell")[1].textContent)).toEqual(["100", "10", "9"]);
  });

  it("opens a row on click and has no accessibility violations", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<DataTable rows={rows.slice(0, 3)} columns={columns} rowKey={(r) => r.id} onRowClick={onRowClick} />);
    await user.click(screen.getByText("Row 01"));
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
    expect(await axeViolations()).toEqual([]);
  });
});

function ToolbarHarness() {
  const [search, setSearch] = useState("");
  const [value, setValue] = useState<"all" | "open">("all");
  return (
    <>
      <TableToolbar search={search} onSearch={setSearch} placeholder="Search jobs" value={value} onChange={setValue} filters={[{ value: "all", label: "All", count: 4 }, { value: "open", label: "Open", count: 1 }]} />
      <output>{`${value}|${search}`}</output>
    </>
  );
}

describe("TableToolbar", () => {
  it("switches filters and passes search text through", async () => {
    const user = userEvent.setup();
    render(<ToolbarHarness />);
    await user.click(screen.getByRole("button", { name: /open/i }));
    await user.type(screen.getByPlaceholderText("Search jobs"), "Leeds");
    expect(screen.getByRole("status")).toHaveTextContent("open|Leeds");
  });

  it("gives the search box an accessible name and passes axe", async () => {
    render(<ToolbarHarness />);
    expect(screen.getByRole("searchbox", { name: "Search jobs" })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
