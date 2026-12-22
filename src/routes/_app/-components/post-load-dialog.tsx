import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Copy, Paperclip, Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { QUARTER_HOUR } from "@/domain/booking.ts";
import { paymentTermLabel } from "@/domain/commercial.ts";
import { PAYLOAD, VEHICLE_TYPES } from "@/lib/demo/generate.ts";
import { roadMiles, UK_PLACES } from "@/lib/demo/places.ts";
import type { Load, LoadVisibility, PalletType, PaymentTermDays, Stop, TimingMode, VehicleType } from "@/domain/types.ts";

const CITIES = UK_PLACES.map((p) => p.city);
const MAX_STOPS = 8;
const PALLETS: PalletType[] = ["UK standard", "Euro", "Half", "Quarter", "None"];
const TIMING: Record<TimingMode, string> = { by: "By time", on_time: "On time", asap: "ASAP" };

const stopSchema = z.object({
  city: z.string().min(1, "Choose a city"),
  at: z
    .string()
    .min(1, "Choose a date and time")
    .refine((v) => new Date(v).getMinutes() % ASSUMPTIONS.slotMinutes.value === 0, `Use a ${ASSUMPTIONS.slotMinutes.value}-minute slot`),
  timing: z.enum(["by", "on_time", "asap"]),
  contactName: z.string().trim().min(2, "Enter a contact"),
  contactPhone: z.string().trim().regex(/^(\+44|0)[0-9 ]{9,13}$/, "Enter a UK phone number"),
  reference: z.string().trim().max(30),
});

const schema = z
  .object({
    customer: z.string().trim().min(2, "Enter the customer"),
    stops: z.array(stopSchema).min(2).max(MAX_STOPS),
    vehicleType: z.enum(VEHICLE_TYPES as [VehicleType, ...VehicleType[]]),
    cargo: z.string().trim().min(2, "Describe the goods"),
    weightKg: z.coerce.number().int().positive("Enter a weight").max(ASSUMPTIONS.maxGrossWeightKg.value, `Above the ${ASSUMPTIONS.maxGrossWeightKg.value.toLocaleString("en-GB")} kg posting limit`),
    dimensions: z.string().trim().max(60),
    pallets: z.coerce.number().int().min(0).max(33),
    palletType: z.enum(PALLETS as [PalletType, ...PalletType[]]),
    stackable: z.boolean(),
    tailLift: z.boolean(),
    forklift: z.boolean(),
    handball: z.boolean(),
    budget: z.coerce.number().positive("Enter a budget").max(ASSUMPTIONS.quoteRange.value.max / 100),
    paymentTerms: z.enum(["0", "7", "14", "30"]),
    visibility: z.enum(["public", "private_group", "direct"]),
    audience: z.string(),
    urgent: z.boolean(),
    notes: z.string().max(500),
    attachment: z.string().max(80),
  })
  .superRefine((v, ctx) => {
    if (v.weightKg > PAYLOAD[v.vehicleType]) ctx.addIssue({ code: "custom", path: ["weightKg"], message: `Exceeds ${v.vehicleType} payload (${PAYLOAD[v.vehicleType]} kg)` });
    v.stops.forEach((s, i) => {
      if (i > 0 && s.city === v.stops[i - 1].city) ctx.addIssue({ code: "custom", path: ["stops", i, "city"], message: "Same as previous stop" });
      if (i > 0 && new Date(s.at) <= new Date(v.stops[i - 1].at)) ctx.addIssue({ code: "custom", path: ["stops", i, "at"], message: "Must be after the previous stop" });
    });
    if (v.visibility !== "public" && !v.audience) ctx.addIssue({ code: "custom", path: ["audience"], message: v.visibility === "direct" ? "Choose a carrier" : "Choose a private group" });
  });

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

const TERM_VALUES = { 0: "0", 7: "7", 14: "14", 30: "30" } as const satisfies Record<PaymentTermDays, FormInput["paymentTerms"]>;
const TERM_DAYS = { "0": 0, "7": 7, "14": 14, "30": 30 } as const satisfies Record<FormInput["paymentTerms"], PaymentTermDays>;
const termValue = (d: PaymentTermDays) => TERM_VALUES[d];

/** Next quarter hour from now, plus an offset, as a datetime-local value. */
function slot(hoursAhead: number) {
  const d = new Date(Math.ceil((Date.now() + hoursAhead * 3_600_000) / QUARTER_HOUR) * QUARTER_HOUR);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const blankStop = (city: string, hours: number) => ({ city, at: slot(hours), timing: "by" as const, contactName: "", contactPhone: "", reference: "" });

function defaultsFrom(customer: string, source?: Load): FormInput {
  if (!source) {
    return {
      customer,
      stops: [blankStop("Blackburn", 4), blankStop("London", 9)],
      vehicleType: "LWB van",
      cargo: "",
      weightKg: 800,
      dimensions: "",
      pallets: 2,
      palletType: "UK standard",
      stackable: false,
      tailLift: false,
      forklift: false,
      handball: false,
      budget: 450,
      paymentTerms: termValue(ASSUMPTIONS.paymentTermsDays.value),
      visibility: "public",
      audience: "",
      urgent: false,
      notes: "",
      attachment: "",
    };
  }
  // Repeat load: same route and goods, times moved to the next free slots.
  return {
    customer: source.customer,
    stops: source.stops.map((s, i) => ({ city: s.place.city, at: slot(4 + i * 5), timing: s.timing, contactName: s.contactName, contactPhone: s.contactPhone, reference: "" })),
    vehicleType: source.vehicleType,
    cargo: source.cargo,
    weightKg: source.weightKg,
    dimensions: source.dimensions,
    pallets: source.pallets,
    palletType: source.palletType,
    stackable: source.stackable,
    tailLift: source.requirements.tailLift,
    forklift: source.requirements.forklift,
    handball: source.requirements.handball,
    budget: source.budgetPence / 100,
    paymentTerms: termValue(source.paymentTermsDays ?? ASSUMPTIONS.paymentTermsDays.value),
    visibility: source.visibility,
    audience: source.audience ?? "",
    urgent: false,
    notes: source.notes,
    attachment: "",
  };
}

export default function PostLoadDialog({ open, onOpenChange, repeatOf }: { open: boolean; onOpenChange: (open: boolean) => void; repeatOf?: Load }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        {open ? <PostLoadForm repeatOf={repeatOf} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PostLoadForm({ repeatOf, onDone }: { repeatOf?: Load; onDone: () => void }) {
  const { run, actor, data } = useOps();
  const [submitting, setSubmitting] = useState(false);
  // One idempotency key per opened form: a double submit cannot post twice.
  const [requestId] = useState(() => crypto.randomUUID());
  const broker = actor.role === "broker";
  const form = useForm<FormInput, unknown, FormOutput>({ resolver: zodResolver(schema), defaultValues: defaultsFrom(broker ? "" : actor.party, repeatOf) });
  const { register, handleSubmit, formState, control, setValue } = form;
  const stops = useFieldArray({ control, name: "stops" });
  const visibility = useWatch({ control, name: "visibility" });
  const err = formState.errors;

  const build = (v: FormOutput, status: Load["status"], now: number): Load | null => {
    const places = v.stops.map((s) => UK_PLACES.find((p) => p.city === s.city));
    if (places.some((p) => !p)) return null;
    const resolved = places.filter((p): p is NonNullable<typeof p> => !!p);
    // The reference is allocated by the store (server-side in production), not here.
    const id = `load_new_${requestId}`;
    const builtStops: Stop[] = v.stops.map((s, i) => ({
      id: `${id}_s${i}`,
      kind: i === 0 ? "collection" : "delivery",
      place: resolved[i],
      at: new Date(s.at).toISOString(),
      timing: s.timing,
      contactName: s.contactName,
      contactPhone: s.contactPhone,
      reference: s.reference,
      status: "pending",
      outcomeAt: null,
      outcomeReason: null,
    }));
    const miles = resolved.slice(1).reduce((m, p, i) => m + roadMiles(resolved[i], p), 0);
    return {
      id,
      reference: "pending",
      requestId,
      postedBy: actor.party,
      customer: broker ? v.customer : actor.party,
      origin: resolved[0],
      destination: resolved[resolved.length - 1],
      stops: builtStops,
      collectionAt: builtStops[0].at,
      deliveryAt: builtStops[builtStops.length - 1].at,
      vehicleType: v.vehicleType,
      cargo: v.cargo,
      weightKg: v.weightKg,
      dimensions: v.dimensions,
      pallets: v.pallets,
      palletType: v.palletType,
      stackable: v.stackable,
      requirements: { tailLift: v.tailLift, forklift: v.forklift, handball: v.handball },
      distanceMiles: Math.round(miles),
      budgetPence: Math.round(v.budget * 100),
      paymentTermsDays: TERM_DAYS[v.paymentTerms],
      status,
      visibility: v.visibility as LoadVisibility,
      audience: v.visibility === "public" ? null : v.audience,
      urgent: v.urgent,
      postedAt: new Date(now).toISOString(),
      notes: v.notes || "No special requirements",
      attachments: v.attachment ? [v.attachment] : [],
    };
  };

  const submit = (status: "open" | "draft") =>
    handleSubmit((v) => {
      if (submitting) return; // guard against double submission
      setSubmitting(true);
      const load = build(v, status, Date.now());
      const ok = load ? run({ type: "postLoad", load }, status === "draft" ? "Draft saved" : "Load published") : false;
      setSubmitting(false);
      if (ok) onDone();
    });

  const carriers = data.companies.filter((c) => c.type === "carrier" || c.type === "owner_driver").filter((c) => c.name !== actor.party);

  return (
    <form onSubmit={submit("open")} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{repeatOf ? `Repeat load ${repeatOf.reference}` : "Post a load"}</DialogTitle>
        <DialogDescription>Publish work to the XDrive network. Demonstration only: kept in this session and never sent to XDrive.</DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-4">
        {broker ? (
          <Field data-invalid={!!err.customer}>
            <FieldLabel htmlFor="customer">Customer (shipper)</FieldLabel>
            <Input id="customer" placeholder="Northcote Manufacturing" {...register("customer")} />
            <FieldError errors={[err.customer]} />
          </Field>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Stops ({stops.fields.length}/{MAX_STOPS})</p>
            <Button type="button" size="sm" variant="secondary" disabled={stops.fields.length >= MAX_STOPS} onClick={() => stops.append(blankStop("Leeds", 4 + stops.fields.length * 5))}>
              <Plus className="size-3.5" /> Add drop
            </Button>
          </div>
          {stops.fields.map((f, i) => (
            <StopRow key={f.id} index={i} register={register} control={control} errors={err.stops?.[i]} onRemove={stops.fields.length > 2 ? () => stops.remove(i) : undefined} />
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="vehicleType">Vehicle category</FieldLabel>
            <NativeSelect id="vehicleType" className="w-full" {...register("vehicleType")}>
              {VEHICLE_TYPES.map((v) => (
                <NativeSelectOption key={v} value={v}>{v} · up to {PAYLOAD[v].toLocaleString("en-GB")} kg</NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field className="sm:col-span-2" data-invalid={!!err.cargo}>
            <FieldLabel htmlFor="cargo">Cargo description</FieldLabel>
            <Input id="cargo" placeholder="Boxed retail stock" {...register("cargo")} />
            <FieldError errors={[err.cargo]} />
          </Field>
          <Field data-invalid={!!err.weightKg}>
            <FieldLabel htmlFor="weightKg">Weight (kg)</FieldLabel>
            <Input id="weightKg" type="number" {...register("weightKg")} />
            <FieldError errors={[err.weightKg]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="dimensions">Dimensions</FieldLabel>
            <Input id="dimensions" placeholder="240 x 120 x 140 cm" {...register("dimensions")} />
          </Field>
          <Field data-invalid={!!err.pallets}>
            <FieldLabel htmlFor="pallets">Pallets</FieldLabel>
            <Input id="pallets" type="number" {...register("pallets")} />
            <FieldError errors={[err.pallets]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="palletType">Pallet type</FieldLabel>
            <NativeSelect id="palletType" className="w-full" {...register("palletType")}>
              {PALLETS.map((p) => <NativeSelectOption key={p} value={p}>{p}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field data-invalid={!!err.budget}>
            <FieldLabel htmlFor="budget">Budget (£, ex VAT)</FieldLabel>
            <Input id="budget" type="number" step="1" {...register("budget")} />
            <FieldError errors={[err.budget]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="paymentTerms">Payment terms</FieldLabel>
            <NativeSelect id="paymentTerms" className="w-full" {...register("paymentTerms")}>
              {ASSUMPTIONS.paymentTermOptions.value.map((d) => <NativeSelectOption key={d} value={termValue(d)}>{paymentTermLabel(d)}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="attachment">Attachment</FieldLabel>
            <div className="relative">
              <Paperclip className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input id="attachment" className="pl-8" placeholder="Collection note.pdf" {...register("attachment")} />
            </div>
          </Field>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg border bg-muted/30 p-3">
          {(
            [
              ["stackable", "Stackable pallets"],
              ["tailLift", "Tail lift"],
              ["forklift", "Forklift on site"],
              ["handball", "Handball"],
              ["urgent", "Urgent same-day"],
            ] as const
          ).map(([name, label]) => (
            <CheckboxField key={name} control={control} name={name} label={label} onChange={(v) => setValue(name, v)} />
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="visibility">Visibility</FieldLabel>
            <NativeSelect id="visibility" className="w-full" {...register("visibility")}>
              <NativeSelectOption value="public">Public marketplace</NativeSelectOption>
              <NativeSelectOption value="private_group">Private group</NativeSelectOption>
              <NativeSelectOption value="direct">Direct booking (one carrier)</NativeSelectOption>
            </NativeSelect>
          </Field>
          {visibility !== "public" ? (
            <Field data-invalid={!!err.audience}>
              <FieldLabel htmlFor="audience">{visibility === "direct" ? "Carrier" : "Private group"}</FieldLabel>
              <NativeSelect id="audience" className="w-full" {...register("audience")}>
                <NativeSelectOption value="">Choose…</NativeSelectOption>
                {visibility === "direct"
                  ? carriers.map((c) => <NativeSelectOption key={c.id} value={c.name}>{c.name}</NativeSelectOption>)
                  : data.groups.map((g) => <NativeSelectOption key={g.id} value={g.name}>{g.name} ({g.members.length} members)</NativeSelectOption>)}
              </NativeSelect>
              <FieldError errors={[err.audience]} />
            </Field>
          ) : null}
        </div>

        <Field>
          <FieldLabel htmlFor="notes">Special instructions</FieldLabel>
          <Textarea id="notes" rows={2} placeholder="Booking-in reference needed, call 30 minutes before arrival…" {...register("notes")} />
        </Field>
      </FieldGroup>

      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="button" variant="secondary" disabled={submitting} onClick={() => void submit("draft")()}>Save draft</Button>
        <Button type="submit" disabled={submitting}>Publish load</Button>
      </DialogFooter>
    </form>
  );
}

function CheckboxField({ control, name, label, onChange }: { control: Control<FormInput>; name: "stackable" | "tailLift" | "forklift" | "handball" | "urgent"; label: string; onChange: (v: boolean) => void }) {
  const checked = useWatch({ control, name });
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      {label}
    </label>
  );
}

function StopRow({
  index,
  register,
  control,
  errors,
  onRemove,
}: {
  index: number;
  register: UseFormRegister<FormInput>;
  control: Control<FormInput>;
  errors: { city?: { message?: string }; at?: { message?: string }; contactName?: { message?: string }; contactPhone?: { message?: string } } | undefined;
  onRemove?: () => void;
}) {
  const kind = index === 0 ? "Collection" : "Delivery";
  const city = useWatch({ control, name: `stops.${index}.city` });
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between pb-2">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Stop {index + 1} · {kind} {city ? `· ${city}` : ""}
        </p>
        {onRemove ? (
          <Button type="button" size="icon-xs" variant="ghost" onClick={onRemove} aria-label="Remove stop">
            <Trash2 />
          </Button>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <NativeSelect className="w-full" aria-label={`${kind} city`} {...register(`stops.${index}.city`)}>
            {CITIES.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
          </NativeSelect>
          {errors?.city?.message ? <p className="pt-1 text-xs text-destructive">{errors.city.message}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <Input type="datetime-local" step={900} aria-label={`${kind} time`} {...register(`stops.${index}.at`)} />
          {errors?.at?.message ? <p className="pt-1 text-xs text-destructive">{errors.at.message}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <NativeSelect className="w-full" aria-label="Timing" {...register(`stops.${index}.timing`)}>
            {(Object.keys(TIMING) as TimingMode[]).map((t) => <NativeSelectOption key={t} value={t}>{TIMING[t]}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="sm:col-span-2">
          <Input placeholder="Contact name" aria-label="Contact name" {...register(`stops.${index}.contactName`)} />
          {errors?.contactName?.message ? <p className="pt-1 text-xs text-destructive">{errors.contactName.message}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <Input placeholder="07700 900123" aria-label="Contact phone" {...register(`stops.${index}.contactPhone`)} />
          {errors?.contactPhone?.message ? <p className="pt-1 text-xs text-destructive">{errors.contactPhone.message}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <Input placeholder="Reference" aria-label="Reference" {...register(`stops.${index}.reference`)} />
        </div>
      </div>
    </div>
  );
}

export function RepeatLoadButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="secondary" onClick={onClick}>
      <Copy className="size-3.5" /> Repeat load
    </Button>
  );
}
