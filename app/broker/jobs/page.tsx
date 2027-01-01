'use client';

import { CustomerDeliveriesOperationalPage } from '../../customer/CustomerOperationalPages';
import { useSearchParams } from 'next/navigation';
import ShipperBookingRegister from '../ShipperBookingRegister';

export default function BrokerJobsPage() {
  const view=useSearchParams().get("view");
  if(view==="tracking"||view==="map")return <CustomerDeliveriesOperationalPage role="broker" forceView={view}/>;
  return <ShipperBookingRegister role="broker" />;
}