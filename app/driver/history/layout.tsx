import type { ReactNode } from 'react';

export default function DriverDiaryLayout({ children }: { children: ReactNode }) {
  return <div className="driver-diary-route driver-reference-page driver-reference-diary">{children}</div>;
}
