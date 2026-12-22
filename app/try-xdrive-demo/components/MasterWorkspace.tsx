"use client";
import dynamic from "next/dynamic";
const OperationsDemo=dynamic(()=>import("./OperationsDemo"),{ssr:false});
import type {MasterWorkspaceRole} from "./MasterWorkspacePolicy";
import type {ReactNode} from "react";
import {MasterPreviewIsolation} from "./MasterPreviewIsolation";
import ConnectedHerculesWorkspace from '../../components/workspace/hercules/connected-workspace';

/**
 * Canonical entry point. Authenticated route content must never pass through
 * preview/demo data providers or local demo navigation.
 */
export default function MasterWorkspace({role,authenticated=false,dashboard,initialTab=0}:{
 role:MasterWorkspaceRole;authenticated?:boolean;dashboard?:ReactNode;initialTab?:number;
}){
 if(authenticated){
  return <ConnectedHerculesWorkspace>
   {dashboard}
  </ConnectedHerculesWorkspace>;
 }
 return <MasterPreviewIsolation><OperationsDemo role={role} authenticated={false} dashboard={dashboard} initialTab={initialTab}/></MasterPreviewIsolation>;
}
