'use client';
import { useState } from "react";
import { FileDown, FileSpreadsheet, FileText, Sheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Spinner } from "./ui/spinner";
import { exportTable, type ExportFormat, type ExportTable } from "../adapters/diary-export";

const FORMATS: Array<{ format: ExportFormat; label: string; icon: typeof FileText }> = [
  { format: "csv", label: "CSV", icon: Sheet },
  { format: "xlsx", label: "Excel (XLSX)", icon: FileSpreadsheet },
  { format: "pdf", label: "PDF", icon: FileText },
];

type Props = {
  /** Built lazily so large tables are only assembled when the user exports. */
  table: () => ExportTable;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
};

/** Shared export control: one table definition, three file formats. */
export default function ExportMenu({ table, disabled, label = "Export", ariaLabel = "Export diary" }: Props) {
  const [busy, setBusy] = useState(false);

  const run = async (format: ExportFormat) => {
    setBusy(true);
    try {
      await exportTable(format, table());
    } catch {
      toast.error(format==="pdf"?"PDF export failed. CSV or Excel preserves the original text.":"Export failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled || busy}
        render={<Button variant="secondary" aria-label={ariaLabel}>
          {busy ? <Spinner /> : <FileDown className="size-4" />} {label}
        </Button>}
      />
      <DropdownMenuContent align="end">
        {FORMATS.map((f) => (
          <DropdownMenuItem key={f.format} className="cursor-pointer" onClick={() => void run(f.format)}>
            <f.icon className="size-4" /> {f.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
