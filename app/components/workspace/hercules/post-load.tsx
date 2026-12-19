'use client';
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import './post-load.css';

// Hercules post-load-dialog.tsx uses a single title, grouped fields and a
// single action sequence. The live XDrive form provides its complete field
// schema, private addresses, validation, document uploads and save actions.
const PresentationContext = createContext(false);
export function useHerculesPostLoadPresentation(){return useContext(PresentationContext);}
export default function HerculesPostLoad({children}:{children:ReactNode}){
 return <PageContainer className="hercules-postload-page"><PageHeader title="Post Load" description="Publish transport work to your XDrive network."/><div data-hercules-post-load><PresentationContext.Provider value={true}>{children}</PresentationContext.Provider></div></PageContainer>;
}

export function HerculesPostLoadPanel({title,description,actions,children,style,flush=false}:{title?:string;description?:string;actions?:ReactNode;children:ReactNode;style?:CSSProperties;flush?:boolean}){
 return <div className="hercules-postload-section" style={style}><Panel title={title} description={description} actions={actions} bodyClassName={flush?'':'hercules-postload-fields'}>{children}</Panel></div>;
}
