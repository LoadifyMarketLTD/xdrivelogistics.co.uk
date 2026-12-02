import Link from 'next/link';
import type { ReactNode } from 'react';
import type { PlatformEntityType } from './types';

export function platformEntityHref(entityType: PlatformEntityType, entityId: string) {
  return `/super-admin/inspect/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}

export default function PlatformEntityLink({
  entityType,
  entityId,
  children,
  href,
  compact = false,
  accessibleLabel,
}: {
  entityType: PlatformEntityType;
  entityId: string;
  children: ReactNode;
  href?: string;
  compact?: boolean;
  accessibleLabel?: string;
}) {
  return (
    <Link
      href={href ?? platformEntityHref(entityType, entityId)}
      className="sa-button"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, minWidth: 96, maxWidth: '100%', padding: compact ? '0 12px' : '0 14px', border: '1px solid #0B2F6B', borderRadius: 6, background: '#0B2F6B', color: '#FFFFFF', fontSize: 14, fontWeight: 600, textDecoration: 'none', whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: 'center' }}
      aria-label={accessibleLabel ?? `Inspect ${entityType}`}
    >
      <span>{children}</span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}