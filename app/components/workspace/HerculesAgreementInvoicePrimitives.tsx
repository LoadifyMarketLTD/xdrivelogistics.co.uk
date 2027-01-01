'use client';
import type { ComponentProps, ReactNode, ReactElement } from 'react';
import PageContainer from './hercules/original/components/page-container';
import OriginalDataTable from './hercules/original/components/data-table';
import OriginalKpiCard from './hercules/original/components/kpi-card';
import OriginalStatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Alert, AlertDescription } from './hercules/original/components/ui/alert';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from './hercules/original/components/ui/empty';
import type { Tone } from './hercules/original/lib/status';
export { default as PageHeader } from './hercules/original/components/page-header';
export { default as Panel } from './hercules/original/components/panel';
export function PageFrame({children,className}:{children:ReactNode;className?:string}) {return <PageContainer className={className??"hercules-original-surface"}>{children}</PageContainer>;}
export function ActionButton({tone='primary', ...props}:ComponentProps<'button'> & {tone?:'primary'|'secondary'}){return <Button variant={tone==='primary'?'default':'secondary'} {...props}/>;}
export function AlertBanner({tone,children}:{tone:'danger'|'success';children:ReactNode}){return <Alert variant={tone==='danger'?'destructive':'default'}><AlertDescription className={tone==='danger'?'text-destructive':'text-xd-deep-green'}>{children}</AlertDescription></Alert>;}
type EmptyProps={title:string;description?:string;compact?:boolean};
export function EmptyState({title,description,compact}:EmptyProps){return <Empty className={compact?'py-5':'py-10'}><EmptyHeader><EmptyTitle>{title}</EmptyTitle>{description&&<EmptyDescription>{description}</EmptyDescription>}</EmptyHeader></Empty>;}
const tones:Record<string,Tone>={navy:'primary',blue:'primary',green:'success',red:'danger',orange:'warning',purple:'accent'};
export function StatusBadge({value,tone}:{value:string;tone?:string}){const status=value.toLowerCase();const displayTone=tone?tones[tone]:'paid'===status||'current'===status||'ready to pay'===status?'success':/overdue|disputed|cancelled/.test(status)?'danger':/unpaid|action required|awaiting|partial/.test(status)?'warning':'neutral';return <OriginalStatusBadge tone={displayTone??'neutral'}>{value}</OriginalStatusBadge>;}
export function KpiCard({label,value,tone,detail}:{label:string;value:ReactNode;tone:string;detail?:ReactNode}){return <OriginalKpiCard label={label} value={value} tone={tones[tone]??'neutral'} hint={detail}/>;}
export function KpiGrid({children}:{children:ReactNode}){return <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{children}</div>;}
export function TwoColumn({children}:{children:ReactNode}){return <div className="grid min-w-0 gap-6 xl:grid-cols-2">{children}</div>;}
/** Existing authorized finance projections mapped to the physical original table. */
export function DataTable({columns,rows,empty}:{columns:string[];rows:ReactNode[][];empty?:ReactElement<EmptyProps>}){return <OriginalDataTable<{cells:ReactNode[];index:number}> dense rows={rows.map((cells,index)=>({cells,index}))} columns={columns.map((header,index)=>({key:String(index),header,cell:row=>row.cells[index]}))} rowKey={row=>String(row.index)} emptyTitle={empty?.props.title} emptyDescription={empty?.props.description??''}/>;}