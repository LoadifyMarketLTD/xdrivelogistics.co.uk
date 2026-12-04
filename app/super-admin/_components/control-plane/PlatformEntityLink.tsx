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
  const shortAction = typeof children === 'string' && /^(inspect|open|view)(?: [a-z]+)?$/i.test(children.trim());
  return (
    <Link
      href={href ?? platformEntityHref(entityType, entityId)}
      className="sa-button"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, boxSizing: 'border-box', minWidth: shortAction ? 'max-content' : 0, maxWidth: '100%', padding: compact ? '0 12px' : '0 14px', border: '1px solid #0B2F6B', borderRadius: 6, background: '#0B2F6B', color: '#FFFFFF', font: 'var(--sa-type-secondary-button)', textDecoration: 'none', whiteSpace: shortAction ? 'nowrap' : 'normal', overflowWrap: shortAction ? 'normal' : 'anywhere', textAlign: 'center' }}
      aria-label={accessibleLabel ?? `Inspect ${entityType}`}
    >
      <span style={{ minWidth: 0, flexShrink: shortAction ? 0 : 1, whiteSpace: shortAction ? 'nowrap' : 'normal', overflowWrap: shortAction ? 'normal' : 'anywhere' }}>{children}</span>
      <span aria-hidden="true" style={{ flexShrink: 0 }}>→</span>
    </Link>
  );
}