'use client';

import { Button } from './hercules/original/components/ui/button';

type OperationalExpandAllControlProps = {
  expanded: boolean;
  disabled?: boolean;
  onToggle: () => void;
  noun?: string;
};

export function OperationalExpandAllControl({
  expanded,
  disabled = false,
  onToggle,
  noun = 'entries',
}: OperationalExpandAllControlProps) {
  const action = expanded ? 'Collapse all' : 'Expand all';
  return (
    <Button
      type="button"
      variant="secondary" size="sm"
      onClick={onToggle}
      disabled={disabled}
      aria-label={`${action} visible ${noun}`}
      aria-pressed={expanded}
    >
      {action}
    </Button>
  );
}
