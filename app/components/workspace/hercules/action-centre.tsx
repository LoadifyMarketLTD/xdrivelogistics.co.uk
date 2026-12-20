'use client';
import OriginalAlerts, { type OriginalAlertsProps } from './original/routes/_app/alerts';
import './original/hercules-source-scoped.css';
export default function HerculesActionCentre(props:OriginalAlertsProps) {
  return <div className="hercules-original-surface"><OriginalAlerts {...props}/></div>;
}
