'use client';
import OriginalMessenger from './original/routes/_app/messenger';
import type { MessengerProps } from './original/adapters/messenger-ops';
import './original/hercules-source-scoped.css';

export default function HerculesMessenger(props: MessengerProps) {
  return <div className="hercules-original-surface"><OriginalMessenger {...props}/></div>;
}