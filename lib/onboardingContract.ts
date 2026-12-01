export const BROKER_DOCUMENT_TYPES = [
  'company_registration',
  'public_liability',
  'vat_registration',
] as const;

export const FLEET_DOCUMENT_TYPES = [
  'company_registration',
  'public_liability',
  'goods_in_transit',
  'vehicle_insurance',
  'employers_liability',
  'operator_licence',
  'vat_registration',
] as const;

export const OWNER_DRIVER_DOCUMENT_TYPES = [
  'driving_licence',
  'proof_of_address',
  'right_to_work',
  'insurance',
  'cpc',
  'visa_document',
] as const;

export const COMPANY_DRIVER_DOCUMENT_TYPES = [
  'driving_licence',
  'proof_of_address',
  'right_to_work',
  'cpc',
  'visa_document',
] as const;

export type CanonicalOnboardingAccountType =
  | 'customer_shipper'
  | 'broker_shipper'
  | 'fleet_courier'
  | 'owner_driver'
  | 'company_driver';

export type PersistedOnboardingAccountType =
  | 'customer_shipper'
  | 'broker_shipper'
  | 'fleet_courier'
  | 'owner_driver'
  | 'individual_driver';

export type OnboardingDocumentFamily = 'company' | 'identity';
export type OnboardingDocumentRequirement = 'required' | 'conditional';

export type OnboardingDocumentDefinition = {
  type: string;
  label: string;
  family: OnboardingDocumentFamily;
  requirement: OnboardingDocumentRequirement;
  condition?: string;
};

export type OnboardingContractDefinition = {
  label: string;
  description: string;
  persistedAccountType: PersistedOnboardingAccountType;
  routeSegment: 'customer' | 'broker' | 'fleet' | 'owner-driver' | 'individual-driver';
  publicRegistration: boolean;
  createsCompanyWorkspace: boolean;
  requiresPlatformReview: boolean;
  documents: readonly OnboardingDocumentDefinition[];
};

const document = (
  type: string,
  label: string,
  family: OnboardingDocumentFamily,
  requirement: OnboardingDocumentRequirement,
  condition?: string,
): OnboardingDocumentDefinition => ({ type, label, family, requirement, condition });

export const ONBOARDING_CONTRACT: Record<CanonicalOnboardingAccountType, OnboardingContractDefinition> = {
  customer_shipper: {
    label: 'Customer / Shipper',
    description: 'A customer posting or managing freight without carrier permissions.',
    persistedAccountType: 'customer_shipper',
    routeSegment: 'customer',
    publicRegistration: true,
    createsCompanyWorkspace: true,
    requiresPlatformReview: false,
    documents: [],
  },
  broker_shipper: {
    label: 'Transport Broker / Shipper',
    description: 'A verified business arranging or posting transport work.',
    persistedAccountType: 'broker_shipper',
    routeSegment: 'broker',
    publicRegistration: true,
    createsCompanyWorkspace: true,
    requiresPlatformReview: true,
    documents: [
      document('company_registration', 'Company registration evidence', 'company', 'required'),
      document('public_liability', 'Public liability insurance', 'company', 'conditional', 'Commercial/platform due-diligence cover; not a universal statutory requirement.'),
      document(
        'vat_registration',
        'VAT registration certificate',
        'company',
        'conditional',
        'Required only when the business is VAT registered.',
      ),
    ],
  },
  fleet_courier: {
    label: 'Fleet / Courier Company',
    description: 'A carrier company operating a fleet and inviting its own company drivers.',
    persistedAccountType: 'fleet_courier',
    routeSegment: 'fleet',
    publicRegistration: true,
    createsCompanyWorkspace: true,
    requiresPlatformReview: true,
    documents: [
      document('company_registration', 'Company registration evidence', 'company', 'required'),
      document('public_liability', 'Public liability insurance', 'company', 'conditional', 'Commercial/platform due-diligence cover; not a universal statutory requirement.'),
      document('goods_in_transit', 'Goods in Transit insurance', 'company', 'conditional', 'Commercial cargo-cover requirement; not a universal statutory requirement.'),
      document('vehicle_insurance', 'Company vehicle / motor fleet insurance', 'company', 'conditional', 'A separate company fleet policy is not required for a driver-owned vehicle with suitable motor insurance. Each vehicle must have its own verified current cover for the driver and intended transport activity before operational use.'),
      document('employers_liability', 'Employers’ Liability insurance', 'company', 'conditional', 'Required when the business is an employer, subject to statutory exemptions.'),
      document(
        'operator_licence',
        'Operator licence',
        'company',
        'conditional',
        'Required only when the vehicles or operations legally require an operator licence.',
      ),
      document(
        'vat_registration',
        'VAT registration certificate',
        'company',
        'conditional',
        'Required only when the company is VAT registered.',
      ),
    ],
  },
  owner_driver: {
    label: 'Owner Operator',
    description: 'A verified carrier owner who operates in the driver workspace for the same business.',
    persistedAccountType: 'owner_driver',
    routeSegment: 'owner-driver',
    publicRegistration: true,
    createsCompanyWorkspace: true,
    requiresPlatformReview: true,
    documents: [
      document('driving_licence', 'Driving licence', 'identity', 'required'),
      document('proof_of_address', 'Proof of address', 'identity', 'conditional', 'Platform identity evidence; not a transport-specific statutory requirement.'),
      document('right_to_work', 'Right-to-work evidence', 'identity', 'required'),
      document(
        'insurance',
        'Personal / Driver Insurance (optional)',
        'identity',
        'conditional',
        'Optional personal insurance evidence. It never blocks onboarding; Vehicle Insurance is enforced separately for the canonical vehicle.',
      ),
      document(
        'cpc',
        'Driver CPC',
        'identity',
        'conditional',
        'Required only when the vehicle or work legally requires Driver CPC.',
      ),
      document(
        'visa_document',
        'Visa or immigration document',
        'identity',
        'conditional',
        'Required only when the right-to-work route needs this evidence.',
      ),
    ],
  },
  company_driver: {
    label: 'Company Driver',
    description: 'A driver invited by one fleet company and operating only for that company.',
    persistedAccountType: 'individual_driver',
    routeSegment: 'individual-driver',
    publicRegistration: false,
    createsCompanyWorkspace: false,
    requiresPlatformReview: true,
    documents: [
      document('driving_licence', 'Driving licence', 'identity', 'required'),
      document('proof_of_address', 'Proof of address', 'identity', 'conditional', 'Platform identity evidence; not a transport-specific statutory requirement.'),
      document('right_to_work', 'Right-to-work evidence', 'identity', 'required'),
      document(
        'cpc',
        'Driver CPC',
        'identity',
        'conditional',
        'Required only when the vehicle or work legally requires Driver CPC.',
      ),
      document(
        'visa_document',
        'Visa or immigration document',
        'identity',
        'conditional',
        'Required only when the right-to-work route needs this evidence.',
      ),
    ],
  },
};

const ACCOUNT_TYPE_ALIASES: Readonly<Record<string, CanonicalOnboardingAccountType>> = {
  customer_shipper: 'customer_shipper',
  customer: 'customer_shipper',
  shipper: 'customer_shipper',
  client: 'customer_shipper',

  broker_shipper: 'broker_shipper',
  transport_broker: 'broker_shipper',
  freight_broker: 'broker_shipper',
  broker: 'broker_shipper',

  fleet_courier: 'fleet_courier',
  fleet_operator: 'fleet_courier',
  company_admin: 'fleet_courier',
  'fleet/courier': 'fleet_courier',

  owner_driver: 'owner_driver',
  'owner-driver': 'owner_driver',
  owner_operator: 'owner_driver',
  'owner-operator': 'owner_driver',
  sole_trader: 'owner_driver',

  company_driver: 'company_driver',
  fleet_driver: 'company_driver',
  individual_driver: 'company_driver',
  'individual-driver': 'company_driver',
  driver_only: 'company_driver',
  'driver-only': 'company_driver',
  solo_driver: 'company_driver',
};

export const normalizeCanonicalOnboardingAccountType = (
  raw: string | null | undefined,
): CanonicalOnboardingAccountType | null => {
  const value = (raw ?? '').trim().toLowerCase();
  if (!value) return null;
  return ACCOUNT_TYPE_ALIASES[value] ?? null;
};

export const getOnboardingContract = (
  raw: string | null | undefined,
): OnboardingContractDefinition | null => {
  const canonical = normalizeCanonicalOnboardingAccountType(raw);
  return canonical ? ONBOARDING_CONTRACT[canonical] : null;
};

export const toPersistedOnboardingAccountType = (
  raw: string | null | undefined,
): PersistedOnboardingAccountType | null => {
  const contract = getOnboardingContract(raw);
  return contract?.persistedAccountType ?? null;
};

export const isCompanyDriverOnboardingApplication = (application: {
  account_type?: unknown;
  company_id?: unknown;
  payload?: unknown;
}): boolean => {
  const canonical = normalizeCanonicalOnboardingAccountType(
    typeof application.account_type === 'string' ? application.account_type : null,
  );
  if (canonical !== 'company_driver') return false;

  const payload =
    application.payload && typeof application.payload === 'object' && !Array.isArray(application.payload)
      ? (application.payload as Record<string, unknown>)
      : {};
  const payloadCanonical = normalizeCanonicalOnboardingAccountType(
    typeof payload.canonical_account_type === 'string' ? payload.canonical_account_type : null,
  );

  return Boolean(application.company_id) || payloadCanonical === 'company_driver' || Boolean(payload.invited_by_company_id);
};

export const getRequiredOnboardingDocuments = (raw: string | null | undefined) =>
  getOnboardingContract(raw)?.documents.filter((item) => item.requirement === 'required') ?? [];
