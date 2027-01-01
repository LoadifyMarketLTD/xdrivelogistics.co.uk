import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const form = fs.readFileSync(path.join(root, 'app/components/workspace/LoadPostingForm.tsx'), 'utf8');
const createApi = fs.readFileSync(path.join(root, 'app/api/jobs/create/route.ts'), 'utf8');
const addressField = fs.readFileSync(path.join(root, 'app/components/workspace/PostcodeAddressField.tsx'), 'utf8');
const publishComplianceRepair = fs.readFileSync(
  path.join(root, 'supabase/migrations/20260829221052_repair_job_publish_compliance_and_idempotency.sql'),
  'utf8',
);
const source = `${form}\n${createApi}`;

const requiredOperationalConcepts = [
  ['pickup', ['pickupAddress', 'pickupPostcode', 'pickupDateTime']],
  ['delivery', ['deliveryAddress', 'deliveryPostcode', 'deliveryDateTime']],
  ['collection contact', ['collectionContact', 'collectionPhone', 'collection_contact_name', 'collection_contact_phone']],
  ['delivery contact', ['deliveryContact', 'deliveryPhone', 'delivery_contact_name', 'delivery_contact_phone']],
  ['additional stops', ['Additional stops', 'additionalStops', 'job_stops']],
  ['customer reference', ['customerReference', 'customer_reference']],
  ['purchase order', ['purchaseOrder', 'purchase_order_number']],
  ['customer booking reference', ['bookingReference', 'booking_reference']],
  ['vehicle', ['vehicleLabel', 'vehicle_type']],
  ['cargo', ['cargoLabel', 'cargo_type']],
  ['weight', ['weightKg', 'weight_kg']],
  ['pallets', ['pallets']],
  ['tail lift', ['tailLift', 'collection_tail_lift_required']],
  ['forklift', ['forklift', 'collection_forklift_available']],
  ['handball', ['handball', 'collection_handball_required']],
  ['public quote notes', ['publicQuoteNotes']],
  ['private execution instructions', ['executionInstructions']],
] as const;

describe('load posting operational contract', () => {
  it.each(requiredOperationalConcepts)('keeps %s represented by the Post Load form/API contract', (_label, tokens) => {
    for (const token of tokens) expect(source).toContain(token);
  });

  it('keeps platform identity automatic and customer references explicit', () => {
    expect(form).toContain('Posting identity & XDrive references');
    expect(form).not.toContain('{Boolean(directCarrierId) && <Panel');
    expect(form).toContain('Member ID');
    expect(form).toContain('Generated automatically after save / publish');
    expect(form).toContain('Your reference');
    expect(form).toContain('Customer reference');
    expect(form).toContain('bookingReference: form.bookingReference || null');
    expect(form).toContain('XDL-');
  });

  it('surfaces the server diagnostic reference without exposing database details', () => {
    expect(form).toContain('referenceId?: string');
    expect(form).toContain('Error reference:');
    expect(createApi).toContain('operationalError');
  });

  it('uses centimetres end-to-end for load dimensions', () => {
    expect(form).toContain('Length (cm)');
    expect(form).toContain('Width (cm)');
    expect(form).toContain('Height (cm)');
    expect(form).toContain('Enter dimensions in centimetres (cm)');
    expect(form).toContain("convertPostLoadMeasurement(event.target.value, dimensionUnit, 'cm')");
    expect(form).toContain('lengthCm: numberOrNull(form.length)');
    expect(form).toContain('widthCm: numberOrNull(form.width)');
    expect(form).toContain('heightCm: numberOrNull(form.height)');
    expect(form).not.toContain('metresToCm');
    expect(form).not.toContain('Length (m)');
  });

  it('highlights invalid required fields and focuses the first invalid field after submit', () => {
    expect(form).toContain('setShowValidation(true)');
    expect(form).toContain('Complete the fields highlighted in red.');
    expect(form).toContain('aria-invalid={Boolean(errors?.postcode)}');
    expect(addressField).toContain("aria-invalid={error ? 'true' : undefined}");
    expect(form).toContain('const postingFormRef = useRef<HTMLDivElement | null>(null)');
    expect(form).toContain('<FieldGroup ref={postingFormRef}');
    expect(form).toContain("postingFormRef.current?.querySelector<HTMLElement>('[aria-invalid=\"true\"]:not(:disabled)')");
    expect(form).toContain('field?.focus()');
    expect(form).toContain("field?.scrollIntoView({ behavior: 'smooth', block: 'center' })");
    expect(form).not.toContain('.xdrive-post-load-form [aria-invalid');
    const web=form.slice(form.indexOf('// Authenticated Hercules 4179 view'),form.indexOf('// Independent Fresh PWA visual primitives'));
    expect(web).not.toContain("'#dc2626'");
    expect(fs.readFileSync(path.join(root,'app/components/workspace/hercules/original/components/ui/input.tsx'),'utf8')).toContain('aria-invalid:border-destructive');
    expect(fs.readFileSync(path.join(root,'app/components/workspace/hercules/original/components/ui/native-select.tsx'),'utf8')).toContain('aria-invalid:border-destructive');
  });

  it('uses only future 15-minute booking slots instead of arbitrary native time input', () => {
    expect(form).toContain('const QUARTER_HOUR_SLOTS = Array.from({ length: 96 }');
    expect(form).toContain("/^(\\d{2}):(00|15|30|45)$/");
    expect(form).toContain('minutes * 60 > currentSeconds');
    expect(form).toContain('Choose a future 15-minute slot');
    expect(form).toContain('No future slots today — choose tomorrow.');
    expect(form).toContain('min={minDate}');
    expect(form).not.toContain('type="time"');
  });

  it('keeps publish separate from carrier execution compliance and restores create idempotency', () => {
    expect(publishComplianceRepair).toContain("if lower(coalesce(p_context, '')) = 'publish' then");
    expect(publishComplianceRepair).toContain('return v_issues;');
    expect(publishComplianceRepair).toContain('add column if not exists creation_idempotency_key text');
    expect(publishComplianceRepair).toContain('jobs_company_creation_idempotency_uidx');
    expect(createApi).toContain(".eq('creation_idempotency_key', input.idempotencyKey)");
  });

  it('keeps capability-labelled vehicle choices consistent with stored requirements', () => {
    expect(form).toContain("value === 'Luton Tail Lift' ? true");
    expect(form).toContain("value === 'ADR Vehicle' ? true");
    expect(form).toContain("value === 'Refrigerated Vehicle' || value === 'Artic 44T Refrigerated'");
    expect(form).toContain("['tailLift', 'Tail Lift']");
    expect(form).toContain("['forklift', 'Forklift at collection']");
    expect(form).toContain("['handball', 'Handball']");
    expect(createApi).toContain("input.forklift && 'Forklift available at collection'");
    expect(createApi).not.toContain("input.forklift && 'Forklift required'");
  });

  it('keeps public quote notes distinct from private execution instructions', () => {
    expect(source).toContain('publicQuoteNotes');
    expect(source).toContain('executionInstructions');
    expect(source.indexOf('publicQuoteNotes')).not.toBe(source.indexOf('executionInstructions'));
  });

  it('persists canonical service mode for driver HOTSHOT / BACKLOAD posting', () => {
    expect(createApi).toContain("serviceMode: z.enum(['asap_direct', 'timed_direct', 'coload_permitted', 'flexible', 'multi_drop'])");
    expect(createApi).toContain('if (input.serviceMode) row.service_mode = input.serviceMode');
    expect(createApi).toContain("input.serviceMode === 'coload_permitted'");
  });

  it('keeps exact multi-drop stop details private while exposing only a safe stop count to pricing context', () => {
    expect(form).toContain('Exact stop details stay private before award.');
    expect(createApi).toContain('additionalStopCount: input.additionalStops.length');
    expect(createApi).toContain(".from('job_stops')");
    expect(createApi).not.toContain('additionalStops: input.additionalStops');
  });

  it('persists real customer job attachments through private storage and server-authorised metadata', () => {
    expect(form).toContain('Upload Document (maximum 20 MiB)');
    expect(form).toContain('Only authorised parties to the job may access these private documents.');
    expect(form).toContain('type="file"');
    expect(form).toContain('multiple');
    expect(form).toContain("storage.from('load-documents').upload");
    expect(form).toContain('/documents');
    expect(form).toContain('MAX_DOCUMENT_FILES = 12');
    expect(form).toContain('MAX_DOCUMENT_BYTES = 20 * 1024 * 1024');
  });

  it('gates publication on company Stripe readiness and exposes recovery setup', () => {
    expect(createApi).toContain('getStripeCommercialReadiness');
    expect(createApi).toContain('stripeCommercialReadinessPayload');
    expect(form).toContain('StripeSetupAction');
  });

  it('records an idempotent schema-valid creation event for Customer Event Log history', () => {
    expect(createApi).toContain("from('job_tracking_events')");
    expect(createApi).toContain("const eventType = 'created'");
    expect(createApi).toContain("'load_draft_saved'");
    expect(createApi).toContain("'load_published'");
    expect(createApi).toContain("'direct_booking_sent'");
    expect(createApi).toContain('creation_action: creationAction');
    expect(createApi).toContain('load_id: null');
    expect(createApi).toContain('ensureCreationEvent(existingResult.data)');
    expect(createApi).toContain('ensureCreationEvent(createdJob)');
  });

  it('keeps draft saves independent from publish-only compliance and direct booking independent from exchange availability', () => {
    expect(createApi).toContain('if (input.publish && !requestedDirectTarget)');
    expect(createApi).toContain('const complianceBlockPosting = input.publish');
    expect(createApi).toContain("? await getGlobalSettingBoolean(supabaseAdmin, 'compliance_block_posting')");
  });

  it('does not claim unsupported POD-entry controls are part of the current Post Load form contract', () => {
    expect(form).not.toMatch(/name=["']pod|set\(['"]pod/i);
  });
});
