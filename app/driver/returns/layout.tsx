import type { ReactNode } from 'react';

export default function DriverReturnsLayout({ children }: { children: ReactNode }) {
  return <div className="driver-returns-exchange driver-reference-page driver-reference-returns">{children}</div>;
}
