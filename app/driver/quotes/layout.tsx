import type { ReactNode } from 'react';

export default function DriverQuotesLayout({ children }: { children: ReactNode }) {
  return <div className="driver-quotes-exchange driver-reference-page driver-reference-quotes">{children}</div>;
}
