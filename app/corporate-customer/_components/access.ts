export function corporateTenant(metadata: Record<string, unknown> | null | undefined): string | null {
  if (metadata?.corporate_customer_enabled !== true) return null;
  const id = metadata.corporate_customer_tenant_id;
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}
