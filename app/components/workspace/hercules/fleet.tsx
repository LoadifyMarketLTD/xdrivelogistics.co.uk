'use client';
import OriginalFleet from './original/routes/_app/fleet';
import type { FleetProps } from './original/adapters/fleet-ops';
import './original/hercules-source-scoped.css';
import './fleet.css';
import './role-dashboards.css';
export default function HerculesFleet(props:FleetProps){
  return <div className="hercules-original-surface"><OriginalFleet {...props}/></div>;
}