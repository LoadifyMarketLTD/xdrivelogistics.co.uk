import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BellRing } from "lucide-react";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { formatDateTime, formatMoney, plural } from "@/lib/format.ts";
import { roadMiles } from "@/lib/demo/places.ts";
import { LOAD_ALERT_LIMITS, matchLoadAlerts, REASON_LABEL, validateLoadAlertPrefs } from "@/domain/load-alerts.ts";
import type { Driver, LoadAlertPreferences } from "@/domain/types.ts";

type BoolKey = { [K in keyof LoadAlertPreferences]: LoadAlertPreferences[K] extends boolean ? K : never }[keyof LoadAlertPreferences];

const SOURCES: Array<{ key: BoolKey; label: string; hint: string }> = [
  { key: "currentRadiusEnabled", label: "Current location", hint: "Collections within your radius, while your GPS position is fresh" },
  { key: "homeOutcodeEnabled", label: "Home outcode", hint: "Collections in your home postcode district" },
  { key: "futurePositionEnabled", label: "Future position", hint: "Collections where you will be, within 48 hours of pickup" },
];
const CHANNELS: Array<{ key: BoolKey; label: string }> = [
  { key: "inAppEnabled", label: "In-app" },
  { key: "emailEnabled", label: "Email" },
  { key: "pushEnabled", label: "Push" },
];

/** Driver Load Alerts, to XDrive main's driver_load_alert_preferences contract. */
export default function LoadAlertSettings({ driver }: { driver: Driver }) {
  const { data, index, run, anchor } = useOps();
  const [draft, setDraft] = useState<LoadAlertPreferences>(driver.loadAlertPrefs);
  const [error, setError] = useState<string | null>(null);
  const vehicle = index.vehicleById.get(driver.vehicleId);
  const set = <K extends keyof LoadAlertPreferences>(key: K, value: LoadAlertPreferences[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setError(null);
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(driver.loadAlertPrefs);
  // Preview what the saved preferences match right now (the store copy, not the unsaved draft).
  const matches = useMemo(
    () => matchLoadAlerts({ driver, vehicle, loads: data.loads, now: anchor, miles: roadMiles }),
    [driver, vehicle, data.loads, anchor],
  );

  const save = () => {
    const v = validateLoadAlertPrefs(draft);
    if (!v.ok) {
      setError(v.error);
      return;
    }
    if (run({ type: "saveLoadAlertPrefs", driverId: driver.id, prefs: v.prefs })) setDraft(v.prefs);
  };

  return (
    <Panel
      title="Load alerts"
      description="Get notified when a posted load matches where you are, your home outcode or where you will be. Alerts carry outcodes only, never your coordinates."
      actions={<StatusBadge tone="success" dot={false}>Verified in XDrive main</StatusBadge>}
      bodyClassName="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="space-y-5 border-b p-4 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2.5">
          <Label htmlFor="la-enabled" className="cursor-pointer text-sm font-medium">Load alerts {draft.enabled ? "on" : "off"}</Label>
          <Switch id="la-enabled" checked={draft.enabled} onCheckedChange={(v) => set("enabled", v)} />
        </div>

        <fieldset className="space-y-3" disabled={!draft.enabled}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Match on</legend>
          {SOURCES.map((s) => (
            <div key={s.key} className="flex items-start justify-between gap-3">
              <Label htmlFor={`la-${s.key}`} className="cursor-pointer flex-col items-start gap-0.5">
                <span className="text-sm font-medium">{s.label}</span>
                <span className="text-xs font-normal text-muted-foreground">{s.hint}</span>
              </Label>
              <Switch id={`la-${s.key}`} checked={draft[s.key]} onCheckedChange={(v) => set(s.key, v)} disabled={!draft.enabled} />
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField id="la-radius" label="Radius (miles)" value={draft.radiusMiles} min={LOAD_ALERT_LIMITS.radiusMiles.min} max={LOAD_ALERT_LIMITS.radiusMiles.max} disabled={!draft.enabled || !draft.currentRadiusEnabled} onChange={(n) => set("radiusMiles", n ?? 0)} />
            <NumberField id="la-age" label="Location fresh for (min)" value={draft.currentLocationMaxAgeMinutes} min={LOAD_ALERT_LIMITS.currentLocationMaxAgeMinutes.min} max={LOAD_ALERT_LIMITS.currentLocationMaxAgeMinutes.max} disabled={!draft.enabled || !draft.currentRadiusEnabled} onChange={(n) => set("currentLocationMaxAgeMinutes", n ?? 0)} />
            <div className="space-y-1.5">
              <Label htmlFor="la-outcode" className="text-xs">Home outcode</Label>
              <Input id="la-outcode" value={draft.homeOutcode ?? ""} placeholder="BB1" maxLength={8} disabled={!draft.enabled || !draft.homeOutcodeEnabled} onChange={(e) => set("homeOutcode", e.target.value.toUpperCase())} />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-3" disabled={!draft.enabled}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Filters</legend>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="la-vehicle" className="cursor-pointer text-sm">Only my vehicle category{vehicle ? ` (${vehicle.type})` : ""}</Label>
            <Switch id="la-vehicle" checked={draft.requireVehicleMatch} onCheckedChange={(v) => set("requireVehicleMatch", v)} disabled={!draft.enabled} />
          </div>
          <NumberField id="la-budget" label="Minimum budget (£, optional)" value={draft.minimumBudgetGbp} min={0} max={LOAD_ALERT_LIMITS.minimumBudgetGbpMax} placeholder="No minimum" disabled={!draft.enabled} onChange={(n) => set("minimumBudgetGbp", n)} />
        </fieldset>

        <fieldset className="space-y-2" disabled={!draft.enabled}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Notify by</legend>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => (
              <Label key={c.key} htmlFor={`la-${c.key}`} className="cursor-pointer gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                <Switch id={`la-${c.key}`} size="sm" checked={draft[c.key]} onCheckedChange={(v) => set(c.key, v)} disabled={!draft.enabled} />
                {c.label}
              </Label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Demonstration: nothing is sent from this console.</p>
        </fieldset>

        {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={!dirty} onClick={() => { setDraft(driver.loadAlertPrefs); setError(null); }}>Reset</Button>
          <Button disabled={!dirty} onClick={save}>Save preferences</Button>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between gap-2 pb-3">
          <h3 className="text-sm font-semibold">Matching now</h3>
          <span className="text-xs text-muted-foreground">{driver.loadAlertPrefs.enabled ? plural(matches.length, "load") : "Alerts off"}</span>
        </div>
        {matches.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            <BellRing className="size-5" />
            {!driver.loadAlertPrefs.enabled
              ? "Turn load alerts on and save to see matching loads."
              : driver.status !== "available"
                ? "You are not marked available, so no alerts are raised. They resume when your status is Available."
                : "No posted load matches your saved preferences right now."}
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {matches.slice(0, 8).map((m) => {
              const load = index.loadById.get(m.loadId);
              if (!load) return null;
              return (
                <li key={m.loadId}>
                  <Link to="/marketplace" search={{ load: load.id }} className="block cursor-pointer space-y-1 px-3 py-2.5 hover:bg-muted/50">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{load.origin.city} → {load.destination.city}</span>
                      <span className="shrink-0 tabular-nums">{formatMoney(load.budgetPence)}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">{load.reference} · {load.vehicleType} · collect {formatDateTime(load.collectionAt)}{m.deadheadMiles !== null ? ` · ${m.deadheadMiles} mi away` : ""}</div>
                    <div className="flex flex-wrap gap-1">
                      {m.reasons.map((r) => <StatusBadge key={r} tone="info" dot={false}>{REASON_LABEL[r]}</StatusBadge>)}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function NumberField({ id, label, value, min, max, disabled, placeholder, onChange }: { id: string; label: string; value: number | null; min: number; max: number; disabled?: boolean; placeholder?: string; onChange: (n: number | null) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value ?? ""} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
    </div>
  );
}
