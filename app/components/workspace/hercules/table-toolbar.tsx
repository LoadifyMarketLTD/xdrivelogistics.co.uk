'use client';
import type {ReactNode} from 'react';
import {Search} from 'lucide-react';
import './table-toolbar.css';
export type FilterOption<V extends string>={value:V;label:string;count?:number|null};
/** Adapted from Hercules src/components/table-toolbar.tsx; real filter state is supplied by the route. */
export default function TableToolbar<V extends string>({search,onSearch,placeholder='Search...',filters,value,onChange,children,stacked=false}:{search:string;onSearch:(value:string)=>void;placeholder?:string;filters?:FilterOption<V>[];value?:V;onChange?:(value:V)=>void;children?:ReactNode;stacked?:boolean}){
 return <div className={'hercules-table-toolbar'+(stacked?' is-stacked':'')}><div role="group" aria-label="Filter records" className="hercules-table-filter-chips">{filters?.map(f=><button key={f.value} type="button" aria-pressed={value===f.value} onClick={()=>onChange?.(f.value)}>{f.label}{f.count!=null&&<span>{f.count}</span>}</button>)}</div><div className="hercules-table-tools">{children}<label className="hercules-table-search"><Search size={16} aria-hidden="true"/><input type="search" aria-label={placeholder.replace(/\.+$/,'')} value={search} onChange={e=>onSearch(e.target.value)} placeholder={placeholder}/></label></div></div>;
}
