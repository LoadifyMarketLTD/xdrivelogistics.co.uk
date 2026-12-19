import type { ReactNode } from 'react';
import { Activity, Truck, PoundSterling } from 'lucide-react';
import KpiCard from './kpi-card';
import type { WorkspaceCardTone } from '../WorkspaceUI';
const tones = {blue:'primary',green:'success',orange:'accent',red:'danger',purple:'info',navy:'primary'} as const;
export default function DashboardKpi({label,value,detail,tone='blue',onClick}: {label:string;value:ReactNode;detail?:string;tone?:WorkspaceCardTone;onClick?:()=>void}) {
  const Icon = /margin|invoice|revenue|payment/i.test(label) ? PoundSterling : /load|deliver|job/i.test(label) ? Truck : Activity;
  return <KpiCard label={label} value={value} hint={detail} tone={tones[tone]} icon={<Icon size={14}/>} onSelect={onClick}/>;
}