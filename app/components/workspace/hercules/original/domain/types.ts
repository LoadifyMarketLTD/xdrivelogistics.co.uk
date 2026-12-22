/**
 * Portable domain types for XDrive. Pure TypeScript: no framework, backend or
 * runtime imports (enforced by `portability.test.ts`). Demo data and a future
 * Supabase adapter both produce these shapes.
 */

/** Where a record came from. Generated demo history is never presented as recorded. */
export type RecordSource = "recorded" | "demo_generated";

/** `outcode` is the first half of a UK postcode; alert payloads carry outcodes only, never coordinates. */
export type Place = { city: string; region: string; outcode?: string; lat: number; lng: number };

export type VehicleType =
  | "Small van"
  | "SWB van"
  | "LWB van"
  | "Luton"
  | "7.5t rigid"
  | "18t rigid"
  | "Artic";

export type CompanyType = "carrier" | "owner_driver" | "broker" | "customer";
export type VerificationStatus = "verified" | "pending" | "restricted" | "rejected";

export type Company = {
  id: string;
  name: string;
  type: CompanyType;
  verification: VerificationStatus;
  rejectionReason: string | null;
  region: string;
  joinedAt: string;
  rating: number;
  /** Monthly rolling membership, no commission. */
  plan: "Membership" | "Trial";
  contactEmail: string;
  companyNumber: string;
  /** Super Admin override of the buyer risk mode; null means derived from payment history. */
  riskOverride: RiskOverride | null;
};

/** Buyer risk modes, as in XDrive main (migration 20260926181245). */
export type BuyerRiskMode = "restricted" | "cleared" | "blocked";
export type RiskOverride = { mode: BuyerRiskMode; reason: string; at: string; by: string };

export type DriverStatus = "on_job" | "available" | "on_break" | "off_duty";
export type GpsStatus = "live" | "stale" | "unavailable";

export type DriverPreferences = {
  lanes: string[];
  maxRadiusMiles: number;
  notifyBy: Array<"Push" | "Email" | "SMS">;
};

/**
 * Driver Load Alert preferences, mirroring XDrive main table
 * driver_load_alert_preferences (migration 20260829193038). One row per driver.
 */
export type LoadAlertPreferences = {
  enabled: boolean;
  currentRadiusEnabled: boolean;
  homeOutcodeEnabled: boolean;
  homeOutcode: string | null;
  futurePositionEnabled: boolean;
  radiusMiles: number;
  currentLocationMaxAgeMinutes: number;
  requireVehicleMatch: boolean;
  minimumBudgetGbp: number | null;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
};

/** Where a driver expects to be (e.g. after a drop), used by the future_position match. */
export type FuturePosition = { id: string; outcode: string; at: string };

export type Driver = {
  id: string;
  name: string;
  company: string;
  /** Employed by a company, or an independent owner driver. */
  kind: "employed" | "owner";
  email: string;
  phone: string;
  vehicleId: string;
  status: DriverStatus;
  location: Place;
  gps: { status: GpsStatus; updatedAt: string; lat: number; lng: number };
  rating: number;
  hoursToday: number;
  jobsThisMonth: number;
  /** Seven entries, Monday first: whether the driver is available that day. */
  weekAvailability: boolean[];
  homeBase: string;
  preferences: DriverPreferences;
  loadAlertPrefs: LoadAlertPreferences;
  futurePositions: FuturePosition[];
};

export type VehicleStatus = "active" | "maintenance" | "idle";

export type Vehicle = {
  id: string;
  registration: string;
  type: VehicleType;
  make: string;
  payloadKg: number;
  status: VehicleStatus;
  motDue: string;
  serviceDue: string;
  mileage: number;
  /** Company that owns or operates the vehicle (insurance holder). */
  operator: string;
};

export type StopKind = "collection" | "delivery";
/**
 * Each stop carries its own outcome. Failed, skipped and cancelled stops are
 * resolved but never count as delivered.
 */
export type StopStatus = "pending" | "arrived" | "completed" | "failed" | "skipped" | "cancelled";
export type TimingMode = "asap" | "on_time" | "by";

export type Stop = {
  id: string;
  kind: StopKind;
  place: Place;
  /** Scheduled time, always on a 15-minute boundary. */
  at: string;
  timing: TimingMode;
  contactName: string;
  contactPhone: string;
  reference: string;
  status: StopStatus;
  /** When the outcome (arrived, completed, failed, skipped, cancelled) was recorded. */
  outcomeAt: string | null;
  /** Mandatory for failed, skipped and cancelled stops. */
  outcomeReason: string | null;
};

export type LoadStatus = "draft" | "open" | "quoted" | "awarded" | "expired";
export type LoadVisibility = "public" | "private_group" | "direct";
export type PalletType = "UK standard" | "Euro" | "Half" | "Quarter" | "None";

export type LoadRequirements = {
  tailLift: boolean;
  forklift: boolean;
  handball: boolean;
};

export type Load = {
  id: string;
  reference: string;
  postedBy: string;
  /** End customer, when a broker posts on someone's behalf. */
  customer: string;
  origin: Place;
  destination: Place;
  stops: Stop[];
  collectionAt: string;
  deliveryAt: string;
  vehicleType: VehicleType;
  cargo: string;
  weightKg: number;
  dimensions: string;
  pallets: number;
  palletType: PalletType;
  stackable: boolean;
  requirements: LoadRequirements;
  distanceMiles: number;
  budgetPence: number;
  status: LoadStatus;
  visibility: LoadVisibility;
  /** Display label: private group name or direct-booking recipient. Access is decided by the ids below, never this label. */
  audience: string | null;
  /** jobs.visibility_group_id in main: the Private Group a private_group load is published to. */
  visibilityGroupId?: string | null;
  /** Direct booking target (main direct_booking_target_type, migration 20261009104500). */
  directTarget?: DirectBookingTarget | null;
  urgent: boolean;
  postedAt: string;
  notes: string;
  attachments: string[];
  /** Client idempotency key: the same submission is never posted twice. */
  requestId?: string;
  /** Payment terms offered with the load (days, 0 = pay now). Defaults to the platform default. */
  paymentTermsDays?: PaymentTermDays;
};

export type PaymentTermDays = 0 | 7 | 14 | 30;

export type DirectBookingTarget =
  | { type: "exchange_member"; company: string }
  | { type: "external_subcontractor"; name: string; company: string; email: string; phone: string; paymentTermsDays: PaymentTermDays }
  | { type: "internal_resource"; driverId: string; vehicleId: string };

export type QuoteStatus = "pending" | "accepted" | "declined" | "withdrawn";

export type Quote = {
  id: string;
  loadId: string;
  carrier: string;
  amountPence: number;
  submittedAt: string;
  status: QuoteStatus;
  /** Carrier's company rating at submission; null when no rating exists. */
  carrierRating: number | null;
  note: string;
};

/**
 * Operational job states. Quote, award, POD, invoice and payment stages live
 * on their own records; `lifecycle.ts` stitches them into one timeline.
 */
export type JobStatus =
  /** Awarded by the buyer; the carrier has not yet accepted the booking offer. */
  | "offer_pending"
  | "awaiting_driver"
  | "assigned"
  | "accepted"
  | "to_collection"
  | "at_collection"
  | "collected"
  | "in_transit"
  | "at_delivery"
  | "delayed"
  /** Every drop completed; proof of delivery still outstanding on at least one. */
  | "pod_pending"
  /** Every drop completed and evidenced by a captured POD. */
  | "delivered"
  /** All drops resolved, some completed and some failed or skipped. */
  | "partially_delivered"
  | "failed_collection"
  | "failed_delivery"
  | "cancelled";

export type JobEventKind =
  | "quote_accepted"
  | "awarded"
  | "booking_created"
  | "offer_accepted"
  | "offer_declined"
  | "driver_assigned"
  | "driver_accepted"
  | "driver_declined"
  | "to_collection"
  | "at_collection"
  | "collected"
  | "failed_collection"
  | "in_transit"
  | "delayed"
  | "stop_arrived"
  | "stop_completed"
  | "stop_failed"
  | "stop_skipped"
  | "job_outcome"
  | "pod_captured"
  | "invoice_created"
  | "charge_set"
  | "cancelled";

/** Append-only job history. `source` separates recorded actions from generated demo history. */
export type JobEvent = {
  at: string;
  kind: JobEventKind;
  label: string;
  detail: string;
  /** Display name at the time of the event. */
  by: string;
  /** Stable id of the acting user or system ("system"). */
  actorId: string;
  source: RecordSource;
  stopId?: string;
};

export type Job = {
  id: string;
  reference: string;
  loadId: string | null;
  /** Shipper whose goods move. */
  customer: string;
  /** Party that booked the carrier: the customer or a broker. */
  bookedBy: string;
  carrier: string;
  driverId: string | null;
  vehicleId: string | null;
  origin: Place;
  destination: Place;
  stops: Stop[];
  collectionAt: string;
  deliveryAt: string;
  etaAt: string;
  status: JobStatus;
  /** Price agreed with the carrier. */
  valuePence: number;
  /**
   * Price charged to the shipper. Equal to the carrier price when the shipper
   * booked directly. For brokered jobs it is entered by the broker; null until
   * then. XDrive has not confirmed any broker pricing rule, so none is derived.
   */
  chargePence: number | null;
  chargeSource: "direct" | "entered" | "demo_generated" | null;
  distanceMiles: number;
  /** 0 to 1 along the route, for map position and progress bars. */
  progress: number;
  vehicleType: VehicleType;
  events: JobEvent[];
  /** Payment terms agreed on the booking (days, 0 = pay now). */
  paymentTermsDays: PaymentTermDays;
  /** Photos taken at collection; at least one is required before Loaded. */
  collectionPhotos: EvidenceItem[];
};

export type PodStatus = "captured" | "awaiting" | "disputed";
/** Exceptions on a completed drop. A refused drop is a failed stop, not a POD. */
export type PodException = "none" | "partial" | "damaged";

/**
 * Evidence metadata. Binary evidence (signature image, photos) lives in an
 * `EvidenceStore`; this prototype keeps it in browser memory only, so
 * `persisted` is always false here.
 */
export type EvidenceItem = {
  kind: "signature" | "photo";
  /** Session object URL, or a storage key once persisted. */
  ref: string | null;
  mimeType: string;
  bytes: number;
  capturedAt: string;
  persisted: boolean;
};

export type GeoFix = { lat: number; lng: number; accuracyM: number; at: string };

export type PodLocation =
  | { status: "captured"; fix: GeoFix }
  | { status: "denied" | "unavailable" | "not_requested" | "demo_generated" };

export type ProofOfDelivery = {
  id: string;
  jobId: string;
  stopId: string;
  status: PodStatus;
  recipientName: string | null;
  capturedAt: string | null;
  /** Stable id of whoever captured it. */
  capturedBy: string | null;
  signature: EvidenceItem | null;
  photos: EvidenceItem[];
  geo: PodLocation;
  source: RecordSource;
  /** Scheduled stop place (not a device position). */
  location: Place;
  exception: PodException;
  note: string;
};

export type InvoiceStatus = "ready" | "sent" | "processing" | "paid" | "overdue" | "credited";

export type Invoice = {
  id: string;
  number: string;
  jobId: string;
  issuer: string;
  customer: string;
  currency: "GBP";
  netPence: number;
  vatPence: number;
  /** Tax code applied, from the configurable (unconfirmed) tax table. */
  taxCode: string;
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  status: InvoiceStatus;
  /** When the buyer approved the invoice. Payment is impossible until then. */
  approvedAt: string | null;
  /** The one-off due date extension has been granted. */
  extended: boolean;
  /** Raised on a partially delivered job: agreed price, flagged for the buyer's review. */
  partial: boolean;
};

export type ComplianceEntity = "company" | "driver" | "vehicle";
export type ComplianceStatus = "valid" | "expiring" | "expired" | "in_review" | "rejected";

export type ComplianceDocument = {
  id: string;
  entity: ComplianceEntity;
  entityId: string;
  entityName: string;
  /** Company accountable for the document (operator, employer or owner). */
  ownerParty: string;
  type: string;
  expiresAt: string;
  status: ComplianceStatus;
  uploadedAt: string;
  rejectionReason: string | null;
};

export type AlertSeverity = "critical" | "warning" | "info";
export type AlertCategory = "Delay" | "Compliance" | "Finance" | "Marketplace" | "Fleet" | "POD";

export type OpsAlert = {
  id: string;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  detail: string;
  at: string;
  jobId: string | null;
  /** Company the alert belongs to, for tenant scoping. */
  party: string | null;
  acknowledged: boolean;
};

export type ConversationKind = "load" | "quote" | "booking" | "direct";

export type Message = { id: string; at: string; from: string; body: string };

export type Conversation = {
  id: string;
  kind: ConversationKind;
  refId: string | null;
  subject: string;
  participants: string[];
  messages: Message[];
  /** Parties who have not read the latest message. */
  unreadBy: string[];
};

export type UserStatus = "active" | "suspended" | "pending";

export type PlatformUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  party: string;
  driverId: string | null;
  status: UserStatus;
  mfa: boolean;
  lastActiveAt: string;
};

/**
 * Audit identity keeps three things apart: the demo persona being played, the
 * signed-in account that played it, and the role a server authorised. This
 * prototype has no authorising server, so `authorisedBy` is "client_demo".
 */
export type AuditEntry = {
  id: string;
  at: string;
  source: RecordSource;
  /** Stable id of the acting persona or user. Filter on this, never on names. */
  actorId: string;
  actorName: string;
  /** Workspace role id and label at the time of the action. */
  role: string;
  roleLabel: string;
  /** Tenant the action was taken for. */
  party: string;
  /** Signed-in account behind the action; null for generated history. */
  authUserId: string | null;
  authEmail: string | null;
  authorisedBy: "client_demo" | "server" | "demo_generated";
  action: string;
  entity: string;
  detail: string;
  outcome: "success" | "denied";
};

/** Private Group, mirroring XDrive main network_groups + network_group_members (migration 20261009160000). */
export type PrivateGroup = {
  id: string;
  name: string;
  /** Owning company (owner_company_id). */
  owner: string;
  /** Member companies (network_group_members). */
  members: string[];
  description: string;
  allowLoadVisibility: boolean;
  allowAvailabilityVisibility: boolean;
  createdBy: string;
};

export type OpsData = {
  companies: Company[];
  groups: PrivateGroup[];
  users: PlatformUser[];
  drivers: Driver[];
  vehicles: Vehicle[];
  loads: Load[];
  quotes: Quote[];
  jobs: Job[];
  pods: ProofOfDelivery[];
  invoices: Invoice[];
  documents: ComplianceDocument[];
  alerts: OpsAlert[];
  conversations: Conversation[];
  audit: AuditEntry[];
};
