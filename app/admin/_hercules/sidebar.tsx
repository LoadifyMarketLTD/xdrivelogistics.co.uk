'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { PanelLeft } from 'lucide-react';

/** DOM primitives adapted from Hercules src/components/ui/sidebar.tsx.
 * The original data-slot/data-sidebar hierarchy and sizes are retained.
 * Next Link and the existing XDrive shell replace TanStack, Base UI and Sheet.
 */
export function Sidebar(props: ComponentProps<'aside'>) {
  return <aside data-slot="sidebar" data-sidebar="sidebar" data-hercules-original-sidebar="true" {...props}/>;
}
export function SidebarHeader(props: ComponentProps<'div'>) {
  return <div data-slot="sidebar-header" data-sidebar="header" {...props}/>;
}
export function SidebarContent(props: ComponentProps<'nav'>) {
  return <nav data-slot="sidebar-content" data-sidebar="content" {...props}/>;
}
export function SidebarGroup(props: ComponentProps<'section'>) {
  return <section data-slot="sidebar-group" data-sidebar="group" {...props}/>;
}
export function SidebarGroupLabel(props: ComponentProps<'h2'>) {
  return <h2 data-slot="sidebar-group-label" data-sidebar="group-label" {...props}/>;
}
export function SidebarGroupContent(props: ComponentProps<'div'>) {
  return <div data-slot="sidebar-group-content" data-sidebar="group-content" {...props}/>;
}
export function SidebarMenu(props: ComponentProps<'ul'>) {
  return <ul data-slot="sidebar-menu" data-sidebar="menu" {...props}/>;
}
export function SidebarMenuItem(props: ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" data-sidebar="menu-item" {...props}/>;
}
export function SidebarMenuButton({ isActive, tooltip, ...props }: ComponentProps<typeof Link> & { isActive: boolean; tooltip: string }) {
  return <Link data-slot="sidebar-menu-button" data-sidebar="menu-button" data-active={isActive} aria-current={isActive?'page':undefined} title={tooltip} aria-label={tooltip} {...props}/>;
}
export function SidebarMenuBadge(props: ComponentProps<'span'>) {
  return <span data-slot="sidebar-menu-badge" data-sidebar="menu-badge" {...props}/>;
}
export function SidebarTrigger({ mobile = false, expanded, onClick }: { mobile?: boolean; expanded: boolean; onClick: () => void }) {
  return <button type="button" data-slot="sidebar-trigger" className={mobile?'hercules-sidebar-trigger-mobile':'hercules-sidebar-trigger-desktop'}
    aria-label={mobile?'Toggle workspace navigation':expanded?'Collapse sidebar':'Expand sidebar'}
    aria-controls="hercules-company-sidebar" aria-expanded={expanded} onClick={onClick}><PanelLeft size={19} aria-hidden="true"/></button>;
}
