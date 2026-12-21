import { AuthRedirectGuard } from './components/AuthRedirectGuard';
import { buildMarketingMetadata } from '../lib/marketingMetadata';

// Nonce-based CSP requires request-time rendering so Next can attach the
// middleware nonce to its inline bootstrap scripts.
export const dynamic = 'force-dynamic';

export const metadata = buildMarketingMetadata({
  path: '/',
  title: 'XDrive Logistics | Courier & Freight Exchange Platform',
  description: 'Apply to join XDrive and connect courier, carrier, broker and transport-customer operations through one controlled UK courier and freight exchange platform.',
  kicker: 'Controlled Early Access',
});

import CommercialLayout from "./_commercial5330/CommercialLayout";
import CommercialHomepage from "./_commercial5330/CommercialHomepage";
export default function Home(){return <><AuthRedirectGuard/><CommercialLayout><CommercialHomepage/></CommercialLayout></>}
