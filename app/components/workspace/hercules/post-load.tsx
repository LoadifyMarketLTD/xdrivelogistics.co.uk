'use client';
import { createContext, useContext, useRef, type ReactNode,type CSSProperties } from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './original/components/ui/dialog';
import {FieldGroup} from './original/components/ui/field';
import Panel from './original/components/panel';
import './original/hercules-source-scoped.css';

const PostingDialogContext=createContext<{close:()=>void;setBusy:(value:boolean)=>void;complete:()=>void}|null>(null);
export function useHerculesPostLoadDialog(){return useContext(PostingDialogContext);}

/** 4179 original post-load dialog; XDrive's existing form owns every real field and submission. */
export default function HerculesPostLoad({children,onDismiss}:{children:ReactNode;onDismiss?:()=>void}){
 const pathname=usePathname();const router=useRouter();const busy=useRef(false);
 const returnHref=pathname.startsWith('/driver/')?'/driver/posted-loads':pathname.startsWith('/broker/')?'/broker/loads':pathname.startsWith('/customer/')?'/customer/loads':'/admin/jobs?view=my-loads';
 const close=()=>{if(!busy.current){if(onDismiss)onDismiss();else router.replace(returnHref);}};
 return <div className="hercules-original-surface" data-hercules-post-load>
 <PostingDialogContext.Provider value={{close,setBusy:value=>{busy.current=value;},complete:()=>{busy.current=false;onDismiss?.();}}}>
  <Dialog open onOpenChange={open=>{if(!open)close();}}>
   <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl" onEscapeKeyDown={event=>{const target=event.target instanceof HTMLElement?event.target:document.activeElement instanceof HTMLElement?document.activeElement:null;const id=target?.getAttribute("aria-controls");const list=id?document.getElementById(id):null;if(busy.current||(list?.getAttribute("role")==="listbox"&&list.getClientRects().length>0))event.preventDefault();}} onPointerDownOutside={event=>{if(busy.current)event.preventDefault();}}>
     <DialogHeader><DialogTitle>Post a load</DialogTitle><DialogDescription>Publish work to the XDrive network. Only authorised parties can view private load details.</DialogDescription></DialogHeader>
     {children}
   </DialogContent>
  </Dialog>
 </PostingDialogContext.Provider></div>;
}
/** The original form groups fields, not legacy operational register cards. */
export function HerculesPostLoadPanel({title,description,actions,children}:{title?:string;description?:string;actions?:ReactNode;children:ReactNode}){
 return <section className="min-w-0 space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0">{title&&<p className="text-sm font-medium">{title}</p>}{description&&<p className="text-xs text-muted-foreground">{description}</p>}</div>{actions}</div><FieldGroup className="gap-4">{children}</FieldGroup></section>;
}

/** Independent PWA: previous standalone panel, not a workspace visual authority. */
export function StandalonePostLoadPanel({title,description,actions,children,style,flush=false}:{title?:string;description?:string;actions?:ReactNode;children:ReactNode;style?:CSSProperties;flush?:boolean}){
 return <div className="min-w-0" style={style}><Panel title={title} description={description} actions={actions} bodyClassName={flush?'':'p-4'}><FieldGroup className="gap-4">{children}</FieldGroup></Panel></div>;
}
