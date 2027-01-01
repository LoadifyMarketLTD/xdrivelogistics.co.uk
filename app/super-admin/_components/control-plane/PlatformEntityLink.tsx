import Link from 'next/link';
import { buttonVariants } from '../../../components/workspace/hercules/original/components/ui/button';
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
      className={buttonVariants({variant:"secondary",size:"lg",className:(shortAction ? "min-w-max whitespace-nowrap" : "max-w-full min-w-0 whitespace-normal")+" h-auto min-h-11 py-2 text-center "+(compact ? "px-3" : "")})}
      aria-label={accessibleLabel ?? `Inspect ${entityType}`}
    >
      <span style={{ minWidth: 0, flexShrink: shortAction ? 0 : 1, whiteSpace: shortAction ? 'nowrap' : 'normal', overflowWrap: shortAction ? 'normal' : 'anywhere' }}>{children}</span>
      <span aria-hidden="true" style={{ flexShrink: 0 }}>→</span>
    </Link>
  );
}