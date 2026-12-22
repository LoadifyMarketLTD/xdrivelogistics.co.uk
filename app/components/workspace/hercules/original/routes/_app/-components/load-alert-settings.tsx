"use client";
import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import Panel from "../../../components/panel";
import StatusBadge from "../../../components/status-badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Switch } from "../../../components/ui/switch";
import { formatDateTime, plural } from "../../../lib/format";
import { readRouteAuthAccessToken } from "../../../../../../../../lib/routeAuthCookie";

type LoadAlertPreferences = {
  enabled: boolean;
  currentRadiusEnabled: boolean;
  homeOutcodeEnabled: boolean;
  homeOutcode: string;
  futurePositionEnabled: boolean;
  radiusMiles: number;
  currentLocationMaxAgeMinutes: number;
  requireVehicleMatch: boolean;
  minimumBudgetGbp: number | null;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
};
type Context = { futurePosition: string | null; futurePositionDate: string | null; availabilityStatus: string | null; vehicleType: string | null; vehicleRegistration: string | null };
type Payload = { preference?: LoadAlertPreferences; context?: Context; matchedRecent?: number; warning?: string; error?: string; code?: string };
type BoolKey = { [K in keyof LoadAlertPreferences]: LoadAlertPreferences[K] extends boolean ? K : never }[keyof LoadAlertPreferences];

/** The same bounds the API validates. */
const LIMITS = { radiusMiles: { min: 5, max: 300 }, currentLocationMaxAgeMinutes: { min: 15, max: 360 }, minimumBudgetGbpMax: 1_000_000 };
const SOURCES: Array<{ key: BoolKey; label: string; hint: string }> = [
  { key: "currentRadiusEnabled", label: "Current location", hint: "Collections within your radius, while your GPS position is fresh" },
  { key: "homeOutcodeEnabled", label: "Home outcode", hint: "Collections in your home postcode district" },
  { key: "futurePositionEnabled", label: "Future position", hint: "Collections where you will be when they are due" },
];
const CHANNELS: Array<{ key: BoolKey; label: string }> = [
  { key: "inAppEnabled", label: "In-app" },
  { key: "emailEnabled", label: "Email" },
  { key: "pushEnabled", label: "Push" },
];

async function call(init: RequestInit = {}): Promise<{ ok: boolean; payload: Payload }> {
  const token = readRouteAuthAccessToken();
  if (!token) return { ok: false, payload: { error: "Your session has expired. Sign in again to manage Load Alerts." } };
  try {
    const response = await fetch("/api/driver/load-alert-preferences", { ...init, cache: "no-store", headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    return { ok: response.ok, payload: (await response.json().catch(() => ({}))) as Payload };
  } catch {
    return { ok: false, payload: { error: "The Load Alert service could not be reached." } };
  }
}

/** Driver Load Alerts on XDrive's driver_load_alert_preferences contract. */
export default function LoadAlertSettings() {
  const [saved, setSaved] = useState<LoadAlertPreferences | null>(null);
  const [draft, setDraft] = useState<LoadAlertPreferences | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [matched, setMatched] = useState<number | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    const { ok, payload } = await call();
    if (ok && payload.preference) {
      setSaved(payload.preference);
      setDraft(payload.preference);
      setContext(payload.context ?? null);
    } else if (payload.code === "LOAD_ALERT_SCHEMA_UNAVAILABLE") {
      setError("Load Alerts are not active in this environment yet. No alert settings have been applied here.");
    } else {
      setError(payload.error ?? "Load Alert settings could not be loaded.");
    }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = <K extends keyof LoadAlertPreferences>(key: K, value: LoadAlertPreferences[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    setError(null);
    setNotice(null);
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { ok, payload } = await call({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    if (ok) {
      const next = payload.preference ?? draft;
      setSaved(next);
      setDraft(next);
      if (payload.context) setContext(payload.context);
      setMatched(next.enabled ? Number(payload.matchedRecent ?? 0) : null);
      setNotice(payload.warning || (next.enabled ? "Load Alerts saved." : "Load Alerts switched off."));
    } else {
      setError(payload.error ?? "Load Alert settings could not be saved.");
    }
    setBusy(false);
  };

  const description = "Get notified when a posted load matches where you are, your home outcode or where you will be. XDrive uses your exact tracking coordinates only while checking whether a load is nearby. Alerts carry public areas only, never your live coordinates.";
  if (!draft || !saved) {
    return (
      <Panel title="Load alerts" description={description} bodyClassName="p-6 text-center text-sm text-muted-foreground">
        <p role={error ? "alert" : "status"}>{error ?? "Loading your Load Alert settings…"}</p>
        {error ? <Button className="mt-3" variant="secondary" size="sm" disabled={busy} onClick={() => void load()}>Try again</Button> : null}
      </Panel>
    );
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const locked = !draft.enabled || busy;
  const vehicle = context?.vehicleType?.replaceAll("_", " ");
  return (
    <Panel
      title="Load alerts"
      description={description}
      actions={<StatusBadge tone={saved.enabled ? "success" : "neutral"}>{saved.enabled ? "Alerts on" : "Alerts off"}</StatusBadge>}
      bodyClassName="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="space-y-5 border-b p-4 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2.5">
          <Label htmlFor="la-enabled" className="cursor-pointer text-sm font-medium">Load alerts {draft.enabled ? "on" : "off"}</Label>
          <Switch id="la-enabled" checked={draft.enabled} disabled={busy} onCheckedChange={(v) => set("enabled", v)} />
        </div>

        <fieldset className="space-y-3" disabled={locked}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Match on</legend>
          {SOURCES.map((s) => (
            <div key={s.key} className="flex items-start justify-between gap-3">
              <Label htmlFor={`la-${s.key}`} className="cursor-pointer flex-col items-start gap-0.5">
                <span className="text-sm font-medium">{s.label}</span>
                <span className="text-xs font-normal text-muted-foreground">{s.hint}</span>
              </Label>
              <Switch id={`la-${s.key}`} checked={draft[s.key]} onCheckedChange={(v) => set(s.key, v)} disabled={locked} />
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField id="la-radius" label="Radius (miles)" value={draft.radiusMiles} {...LIMITS.radiusMiles} disabled={locked || !draft.currentRadiusEnabled} onChange={(n) => set("radiusMiles", n ?? 0)} />
            <NumberField id="la-age" label="Location fresh for (min)" value={draft.currentLocationMaxAgeMinutes} {...LIMITS.currentLocationMaxAgeMinutes} disabled={locked || !draft.currentRadiusEnabled} onChange={(n) => set("currentLocationMaxAgeMinutes", n ?? 0)} />
            <div className="space-y-1.5">
              <Label htmlFor="la-outcode" className="text-xs">Home outcode</Label>
              <Input id="la-outcode" value={draft.homeOutcode ?? ""} placeholder="BB1" maxLength={8} disabled={locked || !draft.homeOutcodeEnabled} onChange={(e) => set("homeOutcode", e.target.value.toUpperCase())} />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-3" disabled={locked}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Filters</legend>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="la-vehicle" className="cursor-pointer text-sm">Only my vehicle category{vehicle ? ` (${vehicle})` : ""}</Label>
            <Switch id="la-vehicle" checked={draft.requireVehicleMatch} onCheckedChange={(v) => set("requireVehicleMatch", v)} disabled={locked} />
          </div>
          <NumberField id="la-budget" label="Minimum budget (£, optional)" value={draft.minimumBudgetGbp} min={0} max={LIMITS.minimumBudgetGbpMax} placeholder="No minimum" disabled={locked} onChange={(n) => set("minimumBudgetGbp", n)} />
        </fieldset>

        <fieldset className="space-y-2" disabled={locked}>
          <legend className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Notify by</legend>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => (
              <Label key={c.key} htmlFor={`la-${c.key}`} className="cursor-pointer gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                <Switch id={`la-${c.key}`} size="sm" checked={draft[c.key]} onCheckedChange={(v) => set(c.key, v)} disabled={locked} />
                {c.label}
              </Label>
            ))}
          </div>
        </fieldset>

        {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        {notice ? <p role="status" className="rounded-lg bg-muted/60 px-3 py-2 text-sm">{notice}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={!dirty || busy} onClick={() => { setDraft(saved); setError(null); }}>Reset</Button>
          <Button disabled={!dirty || busy} onClick={() => void save()}>Save preferences</Button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <h3 className="text-sm font-semibold">Used for matching</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Info label="Future position" value={context?.futurePosition ?? "Not set"} />
          <Info label="Available from" value={context?.futurePositionDate && Number.isFinite(Date.parse(context.futurePositionDate)) ? formatDateTime(context.futurePositionDate) : "Not set"} />
          <Info label="Vehicle" value={vehicle ?? "Not recorded"} />
          <Info label="Registration" value={context?.vehicleRegistration ?? "Not recorded"} />
        </dl>
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          <BellRing className="size-5" />
          {!saved.enabled
            ? "Turn load alerts on and save to receive matching loads."
            : matched === null
              ? "New matching loads are sent to your chosen channels."
              : matched === 0
                ? "No recent load matched your saved preferences."
                : `${plural(matched, "recent matching load")} added to your alerts.`}
        </div>
      </div>
    </Panel>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate pt-0.5 font-medium">{value}</dd>
    </div>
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
