import type { AppUserRole } from './authRole';
import type { BusinessWorkspace } from './businessWorkspace';
import type { DriverWorkspaceMode } from './driverWorkspaceMode';
import {
  DRIVER_WORKSPACE_CAPABILITIES,
  hasWorkspaceCapability,
  resolveWorkspaceRole,
  type WorkspaceCapability,
  type WorkspaceRole,
  type WorkspaceUserLike,
} from './workspaceRole';

export type RoleCapabilities = {
  canPostLoads: boolean;
  canViewExchangeLoads: boolean;
  canQuoteLoads: boolean;
  canReceiveQuotes: boolean;
  canAwardJobs: boolean;
  canExecuteJobs: boolean;
  canAllocateDrivers: boolean;
  canManageFleet: boolean;
  canManageCompanyUsers: boolean;
  canManageOwnVehicle: boolean;
  canUploadPod: boolean;
  canViewInvoices: boolean;
  canRepostToExchange: boolean;
  canUseReturnJourneys: boolean;
};

export type RouteAccessContext = {
  canAccessDriverMode?: boolean;
  membershipId?: string | null;
  membershipRole?: string | null;
  financeAccess?: 'full' | 'limited' | 'hidden' | null;
  ownerDriverWorkspace?: boolean | null;
  ownerDriverExecutionMode?: boolean | null;
  rawRole?: string | null;
  workspaceRole?: WorkspaceRole | null;
  driverId?: string | null;
  canCommercialBid?: boolean | null;
  driverStatus?: string | null;
  appAccess?: boolean | null;
  accountStatus?: string | null;
  companyStatus?: string | null;
};

const NO_CAPABILITIES: RoleCapabilities = {
  canPostLoads: false,
  canViewExchangeLoads: false,
  canQuoteLoads: false,
  canReceiveQuotes: false,
  canAwardJobs: false,
  canExecuteJobs: false,
  canAllocateDrivers: false,
  canManageFleet: false,
  canManageCompanyUsers: false,
  canManageOwnVehicle: false,
  canUploadPod: false,
  canViewInvoices: false,
  canRepostToExchange: false,
  canUseReturnJourneys: false,
};

const resolveRole = (
  role: AppUserRole | null,
  context: RouteAccessContext = {}
): WorkspaceRole | null => {
  if (context.workspaceRole) return context.workspaceRole;
  if (!role) return null;

  const user: WorkspaceUserLike = {
    role,
    rawRole: context.rawRole ?? null,
    membershipRole: context.membershipRole ?? null,
    ownerDriverWorkspace: context.ownerDriverWorkspace === true,
    financeAccess: context.financeAccess ?? null,
  };

  return resolveWorkspaceRole(user);
};

const CUSTOMER_DISPATCHER_CAPABILITIES = new Set<WorkspaceCapability>([
  'loads.create',
  'loads.publish',
  'loads.view.own',
  'quotes.receive',
  'quotes.compare',
  'quotes.award',
  'jobs.view',
  'jobs.track',
  'jobs.review_pod',
]);

const BROKER_DISPATCHER_CAPABILITIES = new Set<WorkspaceCapability>([
  'loads.create',
  'loads.publish',
  'loads.view.own',
  'quotes.receive',
  'quotes.compare',
  'quotes.award',
  'jobs.view',
  'jobs.track',
  'jobs.review_pod',
]);

const COMPANY_POSTING_MEMBERSHIP_ROLES = new Set(['owner', 'admin', 'dispatcher']);

const CUSTOMER_BROKER_VIEWER_CAPABILITIES = new Set<WorkspaceCapability>([
  'loads.view.own',
  'quotes.receive',
  'jobs.view',
  'jobs.track',
]);

const CUSTOMER_MEMBER_CAPABILITIES = new Set<WorkspaceCapability>([
  ...CUSTOMER_BROKER_VIEWER_CAPABILITIES,
  'invoices.customer.manage',
]);

const BROKER_MEMBER_CAPABILITIES = new Set<WorkspaceCapability>([
  ...CUSTOMER_BROKER_VIEWER_CAPABILITIES,
  'invoices.customer.manage',
  'invoices.carrier.manage',
  'margins.view',
]);

export const hasWorkspaceCapabilityForContext = (
  workspaceRole: WorkspaceRole,
  capability: WorkspaceCapability,
  context: RouteAccessContext = {},
): boolean => {
  const membershipRole = context.membershipRole?.trim().toLowerCase() ?? '';

  if (
    ['platform_owner', 'company_owner', 'company_admin', 'carrier_admin', 'dispatcher'].includes(workspaceRole)
    && (capability === 'loads.create' || capability === 'loads.publish')
  ) {
    return COMPANY_POSTING_MEMBERSHIP_ROLES.has(membershipRole)
      && hasWorkspaceCapability(workspaceRole, capability);
  }

  if (workspaceRole !== 'customer' && workspaceRole !== 'broker') {
    return hasWorkspaceCapability(workspaceRole, capability);
  }
  // Legacy standalone Customer/Broker accounts have no membership role. Preserve
  // their canonical workspace until they are migrated to company membership.
  if (!membershipRole || membershipRole === 'owner' || membershipRole === 'admin') {
    return hasWorkspaceCapability(workspaceRole, capability);
  }

  if (membershipRole === 'dispatcher') {
    const allowed = workspaceRole === 'customer'
      ? CUSTOMER_DISPATCHER_CAPABILITIES
      : BROKER_DISPATCHER_CAPABILITIES;
    return allowed.has(capability) && hasWorkspaceCapability(workspaceRole, capability);
  }

  if (membershipRole === 'member') {
    const rawRole = context.rawRole?.trim().toLowerCase() ?? '';
    if (
      workspaceRole === 'broker'
      && rawRole === 'broker'
      && (capability === 'loads.create' || capability === 'loads.publish')
    ) {
      return hasWorkspaceCapability(workspaceRole, capability);
    }
    const allowed = workspaceRole === 'customer'
      ? CUSTOMER_MEMBER_CAPABILITIES
      : BROKER_MEMBER_CAPABILITIES;
    return allowed.has(capability) && hasWorkspaceCapability(workspaceRole, capability);
  }

  if (membershipRole === 'viewer') {
    return CUSTOMER_BROKER_VIEWER_CAPABILITIES.has(capability)
      && hasWorkspaceCapability(workspaceRole, capability);
  }

  // Unknown Customer/Broker company subroles fail closed.
  return false;
};

const hasAny = (
  role: WorkspaceRole,
  capabilities: WorkspaceCapability[],
  context: RouteAccessContext,
) => capabilities.some((capability) => hasWorkspaceCapabilityForContext(role, capability, context));

const hasDriverCapability = (capability: WorkspaceCapability) =>
  DRIVER_WORKSPACE_CAPABILITIES.includes(capability);

export const getCapabilitiesForRole = (
  role: AppUserRole | null,
  context: RouteAccessContext = {}
): RoleCapabilities => {
  const workspaceRole = resolveRole(role, context);
  if (!workspaceRole) return NO_CAPABILITIES;

  const driverCommercialAccess = workspaceRole !== 'driver' || context.canCommercialBid === true;

  return {
    canPostLoads: hasAny(workspaceRole, ['loads.create', 'loads.publish'], context),
    canViewExchangeLoads:
      driverCommercialAccess && hasWorkspaceCapabilityForContext(workspaceRole, 'loads.view.marketplace', context),
    canQuoteLoads:
      driverCommercialAccess && hasWorkspaceCapabilityForContext(workspaceRole, 'quotes.submit', context),
    canReceiveQuotes: hasWorkspaceCapabilityForContext(workspaceRole, 'quotes.receive', context),
    canAwardJobs: hasWorkspaceCapabilityForContext(workspaceRole, 'quotes.award', context),
    canExecuteJobs: hasWorkspaceCapabilityForContext(workspaceRole, 'jobs.execute', context),
    canAllocateDrivers: hasWorkspaceCapabilityForContext(workspaceRole, 'jobs.allocate', context),
    canManageFleet: hasAny(workspaceRole, [
      'drivers.manage',
      'vehicles.manage',
      'fleet.positions.view',
      'fleet.maintenance.manage',
    ], context),
    canManageCompanyUsers: hasWorkspaceCapabilityForContext(workspaceRole, 'company.members.manage', context),
    canManageOwnVehicle:
      workspaceRole === 'owner_driver' || hasWorkspaceCapabilityForContext(workspaceRole, 'vehicles.manage', context),
    canUploadPod: hasAny(workspaceRole, ['jobs.execute', 'jobs.review_pod'], context),
    canViewInvoices: hasAny(workspaceRole, [
      'invoices.customer.manage',
      'invoices.carrier.manage',
    ], context),
    canRepostToExchange: hasWorkspaceCapabilityForContext(workspaceRole, 'loads.publish', context),
    canUseReturnJourneys:
      driverCommercialAccess &&
      hasWorkspaceCapabilityForContext(workspaceRole, 'jobs.track', context) &&
      hasWorkspaceCapabilityForContext(workspaceRole, 'loads.view.marketplace', context),
  };
};

export const getDriverWorkspaceCapabilities = (
  mode: DriverWorkspaceMode,
  context: RouteAccessContext & { role?: AppUserRole | string | null } = {}
): RoleCapabilities => {
  if (mode === 'provider_driver') {
    return getCapabilitiesForRole('driver', {
      ...context,
      workspaceRole: 'owner_driver',
      ownerDriverWorkspace: true,
    });
  }

  if (mode === 'admin_business') {
    return getCapabilitiesForRole('company_admin', {
      ...context,
      workspaceRole: context.workspaceRole ?? 'company_admin',
    });
  }

  return getCapabilitiesForRole('driver', {
    ...context,
    workspaceRole: 'driver',
    ownerDriverWorkspace: false,
  });
};

const pathMatches = (pathname: string, prefix: string, exact = false) =>
  exact ? pathname === prefix : pathname === prefix || pathname.startsWith(`${prefix}/`);

const cleanPath = (pathname: string) => pathname.split('?')[0]?.split('#')[0] || '/';

const isActiveStatus = (value: string | null | undefined) =>
  ((value ?? 'active').trim().toLowerCase() === 'active');

const isExplicitActiveStatus = (value: string | null | undefined) =>
  typeof value === 'string' && value.trim().toLowerCase() === 'active';

const isDriverCommercialRoute = (pathname: string) => {
  const clean = cleanPathname(pathname);
  return (
    clean === '/driver/loads' ||
    clean.startsWith('/driver/loads/') ||
    clean === '/driver/quotes' ||
    clean.startsWith('/driver/quotes/') ||
    clean === '/driver/won-work' ||
    clean.startsWith('/driver/won-work/') ||
    clean === '/driver/finance' ||
    clean.startsWith('/driver/finance/') ||
    clean === '/driver/returns' ||
    clean.startsWith('/driver/returns/') ||
    clean === '/driver/nearby' ||
    clean.startsWith('/driver/nearby/') ||
    clean === '/driver/directory' ||
    clean.startsWith('/driver/directory/')
  );
};

/** Sanitised pathname (no query, no hash, no double slashes). Exported for resolvers. */
export const cleanPathname = (pathname: string): string =>
  cleanPath(pathname).replace(/\/{2,}/g, '/');

/** Route prefixes that require authentication. */
export const PROTECTED_ROUTE_PREFIXES = [
  '/admin',
  '/broker',
  '/customer',
  '/driver',
  '/super-admin',
] as const;

/** Returns true if the pathname falls under a protected prefix. */
export const isProtectedRoute = (pathname: string): boolean =>
  PROTECTED_ROUTE_PREFIXES.some((prefix) => pathMatches(cleanPathname(pathname), prefix));

export type RouteRequirement = {
  prefix: string;
  /** BusinessWorkspace that owns this route. */
  workspace: BusinessWorkspace;
  roles?: WorkspaceRole[];
  anyOf?: WorkspaceCapability[];
  /** When true, only an exact pathname match triggers this requirement. */
  exact?: boolean;
};

const ROUTE_REQUIREMENTS: RouteRequirement[] = [
  // carrier_fleet (/admin)
  { prefix: '/admin/action-centre', workspace: 'carrier_fleet' },
  { prefix: '/admin/live-availability', workspace: 'carrier_fleet', roles: ['platform_owner', 'company_owner', 'company_admin', 'carrier_admin', 'fleet_manager', 'dispatcher'] },
  { prefix: '/admin/freight-vision', workspace: 'carrier_fleet', anyOf: ['jobs.track'] },
  { prefix: '/admin/messages', workspace: 'carrier_fleet' },
  { prefix: '/admin/reports', workspace: 'carrier_fleet', anyOf: ['jobs.view'] },
  { prefix: '/admin/network-tools', workspace: 'carrier_fleet', roles: ['company_admin'], anyOf: ['jobs.view'] },
  { prefix: '/admin/event-log', workspace: 'carrier_fleet', anyOf: ['jobs.view'] },
  { prefix: '/admin/post-load', workspace: 'carrier_fleet', roles: ['platform_owner', 'company_owner', 'company_admin', 'carrier_admin', 'dispatcher'], anyOf: ['loads.create'] },
  { prefix: '/admin/bulk-import', workspace: 'carrier_fleet', roles: ['platform_owner', 'company_owner', 'company_admin', 'carrier_admin', 'dispatcher'], anyOf: ['loads.create'] },
  { prefix: '/admin/team', workspace: 'carrier_fleet', anyOf: ['company.members.manage'] },
  { prefix: '/admin/fleet/managers', workspace: 'carrier_fleet', anyOf: ['company.members.manage'] },
  { prefix: '/admin/fleet/assignments', workspace: 'carrier_fleet', anyOf: ['jobs.allocate'] },
  { prefix: '/admin/fleet/active-jobs', workspace: 'carrier_fleet', anyOf: ['jobs.track'] },
  { prefix: '/admin/collections', workspace: 'carrier_fleet', anyOf: ['jobs.dispatch', 'jobs.track'] },
  { prefix: '/admin/deliveries', workspace: 'carrier_fleet', anyOf: ['jobs.dispatch', 'jobs.track'] },
  { prefix: '/admin/fleet/future-availability', workspace: 'carrier_fleet', anyOf: ['drivers.manage'] },
  { prefix: '/admin/fleet/positions', workspace: 'carrier_fleet', anyOf: ['fleet.positions.view'] },
  { prefix: '/admin/fleet/maintenance', workspace: 'carrier_fleet', anyOf: ['fleet.maintenance.manage'] },
  { prefix: '/admin/fleet', workspace: 'carrier_fleet', anyOf: ['fleet.positions.view'] },
  { prefix: '/admin/operations-centre', workspace: 'carrier_fleet', anyOf: ['jobs.dispatch'] },
  { prefix: '/admin/coverage', workspace: 'carrier_fleet', roles: ['company_owner', 'company_admin', 'carrier_admin'], anyOf: ['company.manage'] },
  { prefix: '/admin/integrations', workspace: 'carrier_fleet', roles: ['company_owner', 'company_admin', 'carrier_admin'], anyOf: ['company.manage'] },
  { prefix: '/admin/marketplace/directory', workspace: 'carrier_fleet', roles: ['platform_owner', 'company_owner', 'company_admin', 'carrier_admin', 'fleet_manager', 'dispatcher'] },
  { prefix: '/admin/marketplace', workspace: 'carrier_fleet', anyOf: ['loads.view.marketplace'] },
  { prefix: '/admin/won-work', workspace: 'carrier_fleet', anyOf: ['jobs.view'] },
  { prefix: '/admin/exchange', workspace: 'carrier_fleet', anyOf: ['quotes.submit'] },
  { prefix: '/admin/exchange-quotes', workspace: 'carrier_fleet', anyOf: ['quotes.submit'] },
  { prefix: '/admin/pod', workspace: 'carrier_fleet', anyOf: ['jobs.review_pod'] },
  { prefix: '/admin/quotes', workspace: 'carrier_fleet', anyOf: ['quotes.submit'] },
  { prefix: '/admin/bids', workspace: 'carrier_fleet', anyOf: ['jobs.view'] },
  { prefix: '/admin/diary', workspace: 'carrier_fleet', anyOf: ['jobs.dispatch', 'jobs.execute', 'jobs.view'] },
  { prefix: '/admin/jobs', workspace: 'carrier_fleet', anyOf: ['jobs.view'] },
  { prefix: '/admin/disputes', workspace: 'carrier_fleet', anyOf: ['incidents.manage'] },
  { prefix: '/admin/incidents', workspace: 'carrier_fleet', anyOf: ['incidents.manage'] },
  { prefix: '/admin/driver-availability', workspace: 'carrier_fleet', anyOf: ['drivers.manage'] },
  { prefix: '/admin/drivers-vehicles', workspace: 'carrier_fleet', anyOf: ['drivers.manage', 'vehicles.manage'] },
  { prefix: '/admin/drivers', workspace: 'carrier_fleet', anyOf: ['drivers.manage'] },
  { prefix: '/admin/vehicles', workspace: 'carrier_fleet', anyOf: ['vehicles.manage'] },
  { prefix: '/admin/documents/expiry', workspace: 'carrier_fleet', anyOf: ['documents.company.manage', 'documents.verify'] },
  { prefix: '/admin/documents', workspace: 'carrier_fleet', anyOf: ['documents.company.manage', 'documents.verify'] },
  { prefix: '/admin/finance/payments', workspace: 'carrier_fleet', anyOf: ['payments.manage'] },
  { prefix: '/admin/finance/balances', workspace: 'carrier_fleet', anyOf: ['payments.manage', 'invoices.customer.manage', 'invoices.carrier.manage'] },
  { prefix: '/admin/finance/reports', workspace: 'carrier_fleet', anyOf: ['payments.manage', 'margins.view', 'invoices.carrier.manage'] },
  { prefix: '/admin/finance', workspace: 'carrier_fleet', anyOf: ['payments.manage', 'margins.view', 'invoices.customer.manage', 'invoices.carrier.manage'] },
  { prefix: '/admin/invoices', workspace: 'carrier_fleet', anyOf: ['invoices.customer.manage', 'invoices.carrier.manage'] },
  { prefix: '/admin/returns', workspace: 'carrier_fleet', roles: ['company_owner', 'company_admin', 'carrier_admin', 'fleet_manager'] },
  { prefix: '/admin/dispatchers', workspace: 'carrier_fleet', anyOf: ['company.members.manage'] },
  { prefix: '/admin/companies', workspace: 'carrier_fleet', anyOf: ['company.members.manage'] },
  { prefix: '/admin/broker-invitations', workspace: 'carrier_fleet', roles: ['company_owner', 'company_admin', 'carrier_admin'] },
  { prefix: '/admin/notifications', workspace: 'carrier_fleet' },
  { prefix: '/admin/support', workspace: 'carrier_fleet' },
  { prefix: '/admin/settings', workspace: 'carrier_fleet', anyOf: ['settings.manage'] },
  { prefix: '/admin', workspace: 'carrier_fleet', anyOf: ['jobs.view'], exact: true },

  // broker (/broker)
  { prefix: '/broker/action-centre', workspace: 'broker' },
  { prefix: '/broker/enquiries', workspace: 'broker', anyOf: ['quotes.receive'] },
  { prefix: '/broker/customers', workspace: 'broker', anyOf: ['company.manage'] },
  { prefix: '/broker/carrier-network/directory', workspace: 'broker', anyOf: ['quotes.receive'] },
  { prefix: '/broker/carrier-network', workspace: 'broker', anyOf: ['company.manage'] },
  { prefix: '/broker/post-load', workspace: 'broker', anyOf: ['loads.create'] },
  { prefix: '/broker/bulk-import', workspace: 'broker', anyOf: ['loads.create'] },
  { prefix: '/broker/loads', workspace: 'broker', anyOf: ['loads.view.own'] },
  { prefix: '/broker/bids', workspace: 'broker', anyOf: ['quotes.receive'] },
  { prefix: '/broker/compare-quotes', workspace: 'broker', anyOf: ['quotes.compare'] },
  { prefix: '/broker/awards', workspace: 'broker', anyOf: ['quotes.award'] },
  { prefix: '/broker/jobs', workspace: 'broker', anyOf: ['jobs.track'] },
  { prefix: '/broker/diary', workspace: 'broker', anyOf: ['jobs.track'] },
  { prefix: '/broker/messages', workspace: 'broker' },
  { prefix: '/broker/fleet', workspace: 'broker', anyOf: ['jobs.view'] },
  { prefix: '/broker/drivers', workspace: 'broker', anyOf: ['jobs.view'] },
  { prefix: '/broker/directory', workspace: 'broker', anyOf: ['quotes.receive'] },
  { prefix: '/broker/live-availability', workspace: 'broker', anyOf: ['jobs.track'] },
  { prefix: '/broker/returns', workspace: 'broker', anyOf: ['jobs.track'] },
  { prefix: '/broker/freight-vision', workspace: 'broker', anyOf: ['jobs.track'] },
  { prefix: '/broker/event-log', workspace: 'broker', anyOf: ['jobs.view'] },
  { prefix: '/broker/pod-review', workspace: 'broker', anyOf: ['jobs.review_pod'] },
  { prefix: '/broker/finance', workspace: 'broker', anyOf: ['margins.view', 'invoices.customer.manage', 'invoices.carrier.manage'] },
  { prefix: '/broker/reports', workspace: 'broker', anyOf: ['margins.view'] },
  { prefix: '/broker/margins', workspace: 'broker', anyOf: ['margins.view'] },
  { prefix: '/broker/customer-invoices', workspace: 'broker', anyOf: ['invoices.customer.manage'] },
  { prefix: '/broker/carrier-costs', workspace: 'broker', anyOf: ['invoices.carrier.manage'] },
  { prefix: '/broker/disputes', workspace: 'broker', anyOf: ['incidents.manage'] },
  { prefix: '/broker/team', workspace: 'broker', anyOf: ['settings.manage'] },
  { prefix: '/broker/account', workspace: 'broker', anyOf: ['settings.manage'] },
  { prefix: '/broker/notifications', workspace: 'broker' },
  { prefix: '/broker/support', workspace: 'broker' },
  { prefix: '/broker/settings', workspace: 'broker', anyOf: ['settings.manage'] },
  { prefix: '/broker', workspace: 'broker', anyOf: ['loads.view.own'], exact: true },

  // shipper (/customer)
  { prefix: '/customer/action-centre', workspace: 'shipper' },
  { prefix: '/customer/post-load', workspace: 'shipper', anyOf: ['loads.create'] },
  { prefix: '/customer/bulk-import', workspace: 'shipper', anyOf: ['loads.create'] },
  { prefix: '/customer/loads', workspace: 'shipper', anyOf: ['loads.view.own'] },
  { prefix: '/customer/quotes', workspace: 'shipper', anyOf: ['quotes.receive'] },
  { prefix: '/customer/bookings', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/tracking', workspace: 'shipper', anyOf: ['jobs.track'] },
  { prefix: '/customer/diary', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/network', workspace: 'shipper', anyOf: ['quotes.receive'] },
  { prefix: '/customer/fleet', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/drivers', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/directory', workspace: 'shipper', anyOf: ['loads.view.own'] },
  { prefix: '/customer/live-availability', workspace: 'shipper', anyOf: ['jobs.track'] },
  { prefix: '/customer/returns', workspace: 'shipper', anyOf: ['jobs.track'] },
  { prefix: '/customer/freight-vision', workspace: 'shipper', anyOf: ['jobs.track'] },
  { prefix: '/customer/reports', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/disputes', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/messages', workspace: 'shipper' },
  { prefix: '/customer/event-log', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/account', workspace: 'shipper', anyOf: ['settings.manage'] },
  { prefix: '/customer/awards', workspace: 'shipper', anyOf: ['quotes.award'] },
  { prefix: '/customer/deliveries', workspace: 'shipper', anyOf: ['jobs.track'] },
  { prefix: '/customer/jobs', workspace: 'shipper', anyOf: ['jobs.view'] },
  { prefix: '/customer/documents', workspace: 'shipper', anyOf: ['jobs.review_pod'] },
  { prefix: '/customer/invoices', workspace: 'shipper', anyOf: ['invoices.customer.manage'] },
  // Team is an administrative surface; Customer/Broker membership subroles are
  // narrowed by hasWorkspaceCapabilityForContext before this capability passes.
  { prefix: '/customer/team', workspace: 'shipper', anyOf: ['settings.manage'] },
  { prefix: '/customer/updates', workspace: 'shipper' },
  { prefix: '/customer/notifications', workspace: 'shipper' },
  { prefix: '/customer/support', workspace: 'shipper' },
  { prefix: '/customer/settings', workspace: 'shipper', anyOf: ['settings.manage'] },
  { prefix: '/customer', workspace: 'shipper', anyOf: ['loads.view.own'], exact: true },

  // owner_operator (/driver): the approved PWA is a protected driver entrypoint.
  // Driver identity, active status and app_access are enforced below before this route is allowed.
  { prefix: '/driver/official-pwa-live', workspace: 'owner_operator', exact: true },
  { prefix: '/driver/reserve-pwa', workspace: 'owner_operator' },
  { prefix: '/driver/official-pwa', workspace: 'owner_operator' },
  { prefix: '/driver/action-centre', workspace: 'owner_operator' },
  { prefix: '/driver/post-load', workspace: 'owner_operator', roles: ['owner_driver'] },
  { prefix: '/driver/posted-loads', workspace: 'owner_operator', roles: ['owner_driver'], anyOf: ['jobs.view'] },
  { prefix: '/driver/support', workspace: 'owner_operator' },
  { prefix: '/driver/vehicle-readiness', workspace: 'owner_operator', roles: ['driver', 'owner_driver'] },
  { prefix: '/driver/settings', workspace: 'owner_operator', roles: ['driver', 'owner_driver'] },
  { prefix: '/driver/change-password', workspace: 'owner_operator' },
  { prefix: '/driver/load-alerts', workspace: 'owner_operator', roles: ['owner_driver'] },
  { prefix: '/driver/directory', workspace: 'owner_operator', roles: ['driver', 'owner_driver'] },
  { prefix: '/driver/network', workspace: 'owner_operator' },
  { prefix: '/driver/loads/directory', workspace: 'owner_operator' },
  { prefix: '/driver/nearby', workspace: 'owner_operator' },
  { prefix: '/driver/freight-vision', workspace: 'owner_operator', anyOf: ['jobs.track'] },
  { prefix: '/driver/reports', workspace: 'owner_operator', anyOf: ['jobs.view'] },
  { prefix: '/driver/fleet', workspace: 'owner_operator', roles: ['owner_driver'] },
  { prefix: '/driver/drivers-vehicles', workspace: 'owner_operator', roles: ['owner_driver'] },
  { prefix: '/driver/drivers', workspace: 'owner_operator', roles: ['owner_driver'], anyOf: ['drivers.manage'] },
  { prefix: '/driver/loads', workspace: 'owner_operator', anyOf: ['loads.view.marketplace'] },
  { prefix: '/driver/quotes', workspace: 'owner_operator', anyOf: ['quotes.submit'] },
  { prefix: '/driver/won-work', workspace: 'owner_operator', anyOf: ['jobs.view'] },
  { prefix: '/driver/finance', workspace: 'owner_operator', anyOf: ['invoices.carrier.manage'] },
  { prefix: '/driver/returns', workspace: 'owner_operator' },
  { prefix: '/driver/jobs', workspace: 'owner_operator', anyOf: ['jobs.execute'] },
  { prefix: '/driver/history', workspace: 'owner_operator', anyOf: ['jobs.view'] },
  { prefix: '/driver/event-log', workspace: 'owner_operator', anyOf: ['jobs.view'] },
  { prefix: '/driver/availability', workspace: 'owner_operator' },
  { prefix: '/driver/vehicles', workspace: 'owner_operator' },
  { prefix: '/driver/documents', workspace: 'owner_operator', anyOf: ['documents.own.manage'] },
  { prefix: '/driver/messages', workspace: 'owner_operator' },
  { prefix: '/driver/more', workspace: 'owner_operator' },
  { prefix: '/driver/notifications', workspace: 'owner_operator' },
  { prefix: '/driver/account', workspace: 'owner_operator' },
  { prefix: '/driver/profile', workspace: 'owner_operator' },
  { prefix: '/driver', workspace: 'owner_operator', exact: true },
];

/**
 * Returns the most-specific RouteRequirement for the given pathname,
 * or null if no requirement is registered.
 * Existing protected pages are explicitly registered; unknown paths remain denied.
 */
export const getProtectedRouteRequirement = (pathname: string): RouteRequirement | null => {
  const clean = cleanPathname(pathname);
  let best: RouteRequirement | null = null;
  for (const req of ROUTE_REQUIREMENTS) {
    if (pathMatches(clean, req.prefix, req.exact)) {
      if (!best || req.prefix.length > best.prefix.length) {
        best = req;
      }
    }
  }
  return best;
};

export const isCapabilityAllowedForPath = (
  pathname: string,
  role: AppUserRole | null,
  context: RouteAccessContext = {}
): boolean => {
  const path = cleanPathname(pathname);
  const workspaceRole = resolveRole(role, context);
  if (!workspaceRole) return false;

  if (pathMatches(path, '/super-admin')) return workspaceRole === 'platform_owner';
  if (pathMatches(path, '/driver-pwa-fresh/post-load')) {
    return workspaceRole === 'owner_driver' && Boolean(context.driverId) && context.appAccess === true
      && isExplicitActiveStatus(context.accountStatus) && isExplicitActiveStatus(context.companyStatus)
      && isExplicitActiveStatus(context.driverStatus);
  }

  if (pathMatches(path, '/m')) {
    if (!pathMatches(path, '/m/driver')) return false;
    if (workspaceRole !== 'driver' && workspaceRole !== 'owner_driver') return false;
    if (!context.driverId || context.appAccess !== true) return false;
    return isExplicitActiveStatus(context.accountStatus)
      && isExplicitActiveStatus(context.companyStatus)
      && isExplicitActiveStatus(context.driverStatus);
  }

  if (!isActiveStatus(context.accountStatus) || !isActiveStatus(context.companyStatus)) {
    return false;
  }

  // Verify the role is allowed into the workspace prefix at all.
  if (pathMatches(path, '/broker')) {
    if (workspaceRole !== 'broker') return false;
  } else if (pathMatches(path, '/customer')) {
    if (workspaceRole !== 'customer') return false;
  } else if (pathMatches(path, '/driver')) {
    const isChangePasswordRoute = path === '/driver/change-password' || path.startsWith('/driver/change-password/');
    if (!isChangePasswordRoute && !context.driverId) return false;
    if (!isExplicitActiveStatus(context.accountStatus)) return false;
    if (!isExplicitActiveStatus(context.companyStatus)) return false;
    if (!isExplicitActiveStatus(context.driverStatus)) return false;
    if (context.appAccess !== true) return false;

    if (isDriverCommercialRoute(path) && workspaceRole === 'driver' && context.canCommercialBid !== true) {
      return false;
    }
  } else if (pathMatches(path, '/admin')) {
    if (
      ![
        'platform_owner',
        'company_owner',
        'company_admin',
        'carrier_admin',
        'fleet_manager',
        'dispatcher',
        'finance',
        'compliance',
        'viewer',
      ].includes(workspaceRole)
    ) {
      return false;
    }
  } else {
    // Public or unrecognised prefix ÔÇö not a protected route.
    return true;
  }

  // Use the most-specific exact-aware requirement. Unknown protected routes fail closed.
  const requirement = getProtectedRouteRequirement(path);
  if (!requirement) return false;
  if (requirement.roles && !requirement.roles.includes(workspaceRole)) return false;
  if (!requirement.anyOf?.length) return true;

  const isDriverRoute = pathMatches(path, '/driver');
  return requirement.anyOf.some((capability) =>
    isDriverRoute && workspaceRole === 'driver'
      ? hasDriverCapability(capability)
      : hasWorkspaceCapabilityForContext(workspaceRole, capability, context)
  );
};
