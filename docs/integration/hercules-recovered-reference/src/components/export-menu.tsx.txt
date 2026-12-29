import { useState } from "react";
import { FileDown, FileSpreadsheet, FileText, Sheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { exportTable, type ExportFormat, type ExportTable } from "@/lib/export.ts";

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
};

/** Shared export control: one table definition, three file formats. */
export default function ExportMenu({ table, disabled, label = "Export" }: Props) {
  const [busy, setBusy] = useState(false);

  const run = async (format: ExportFormat) => {
    setBusy(true);
    try {
      await exportTable(format, table());
    } catch {
      toast.error("Export failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="secondary" disabled={disabled || busy} />}>
        {busy ? <Spinner /> : <FileDown className="size-4" />} {label}
      </DropdownMenuTrigger>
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
