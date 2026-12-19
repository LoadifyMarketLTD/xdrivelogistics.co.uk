'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import HerculesCommandCentre from '../../components/workspace/hercules/command-centre';

/** The previously retired entry is restored solely for authorized Company Admin. */
export default function OperationsCentrePage(){
 const {user}=useAuth();const router=useRouter();
 const companyAdmin=!!user&&resolveWorkspaceRole(user)==='company_admin';
 useEffect(()=>{if(user&&!companyAdmin)router.replace('/admin');},[user,companyAdmin,router]);
 return companyAdmin?<HerculesCommandCentre/>:null;
}
