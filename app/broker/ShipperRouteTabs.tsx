'use client';
import type { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/workspace/hercules/original/components/ui/tabs';
import '../components/workspace/hercules/original/hercules-source-scoped.css';

/** Route-level original Hercules tabs. Existing role layout still enforces the route. */
export default function ShipperRouteTabs({ariaLabel,items,note,children}:{ariaLabel:string;items:readonly {href:string;label:string}[];note?:ReactNode;children:ReactNode}) {
  const path=usePathname()??'';
  const router=useRouter();
  const active=items.filter(item=>path===item.href||path.startsWith(item.href+'/')).sort((a,b)=>b.href.length-a.href.length)[0]?.href??'';
  return <div className="hercules-original-surface">
    <Tabs value={active} onValueChange={href=>{if(items.some(item=>item.href===href)&&href!==active)router.push(href);}} activationMode="manual">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 pt-3 md:px-8">
        <TabsList aria-label={ariaLabel}>{items.map(item=><TabsTrigger key={item.href} value={item.href} aria-current={active===item.href?'page':undefined}>{item.label}</TabsTrigger>)}</TabsList>
        {note&&<p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {active?<TabsContent value={active}>{children}</TabsContent>:children}
    </Tabs>
  </div>;
}