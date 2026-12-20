'use client';
import OriginalTracking, { type OriginalTrackingProps } from './original/routes/_app/tracking';
import './original/hercules-source-scoped.css';
export default function HerculesTracking(props:OriginalTrackingProps) {
  return <div className="hercules-original-surface"><OriginalTracking {...props}/></div>;
}
