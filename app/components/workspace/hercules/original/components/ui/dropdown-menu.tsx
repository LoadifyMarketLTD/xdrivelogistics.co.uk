"use client";
import * as React from "react";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import {cn} from "../../lib/utils";
export const DropdownMenu=MenuPrimitive.Root;
export const DropdownMenuTrigger=MenuPrimitive.Trigger;
export function DropdownMenuContent({className,...props}:React.ComponentProps<typeof MenuPrimitive.Content>){
  return <MenuPrimitive.Content sideOffset={4} data-slot="dropdown-menu-content" className={cn("z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:overflow-hidden data-closed:fade-out-0 data-closed:zoom-out-95",className)} {...props}/>;
}
export function DropdownMenuItem({className,...props}:React.ComponentProps<typeof MenuPrimitive.Item>){
  return <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn("group/dropdown-menu-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive","data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",className)} {...props}/>;
}
/** Popup outside the page flow, still inside the scoped original stylesheet. */
export function DropdownMenuPortal({children}:{children:React.ReactNode}){
  return <MenuPrimitive.Portal><div className="hercules-original-surface">{children}</div></MenuPrimitive.Portal>;
}
export function DropdownMenuGroup(props:React.ComponentProps<typeof MenuPrimitive.Group>){return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props}/>;}
export function DropdownMenuLabel({className,...props}:React.ComponentProps<typeof MenuPrimitive.Label>){
  return <MenuPrimitive.Label data-slot="dropdown-menu-label" className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground data-inset:pl-8",className)} {...props}/>;
}
export function DropdownMenuSeparator({className,...props}:React.ComponentProps<typeof MenuPrimitive.Separator>){
  return <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className={cn("-mx-1 my-1 h-px bg-border",className)} {...props}/>;
}
