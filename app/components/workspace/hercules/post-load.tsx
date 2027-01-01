'use client';
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import Panel from './original/components/panel';
import {FieldGroup} from './original/components/ui/field';
import './original/hercules-source-scoped.css';
const PresentationContext = createContext(false);
export function useHerculesPostLoadPresentation(){return useContext(PresentationContext);}
export default function HerculesPostLoad({children}:{children:ReactNode}){
 return <div className="hercules-original-surface" data-hercules-post-load><PageContainer><PageHeader eyebrow="Freight exchange" title="Post Load" description="Publish transport work to your XDrive network."/><PresentationContext.Provider value={true}>{children}</PresentationContext.Provider></PageContainer></div>;
}
export function HerculesPostLoadPanel({title,description,actions,children,style,flush=false}:{title?:string;description?:string;actions?:ReactNode;children:ReactNode;style?:CSSProperties;flush?:boolean}){
 return <div className="min-w-0" style={style}><Panel title={title} description={description} actions={actions} bodyClassName={flush?'':'p-4'}><FieldGroup className="gap-4">{children}</FieldGroup></Panel></div>;
}