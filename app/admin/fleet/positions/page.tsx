'use client';
import { FleetPositionsPage } from '../../AdminWorkspaceModules';
import { useAuth } from '../../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../../lib/workspaceRole';
import HerculesLiveMap from '../../../components/workspace/hercules/live-map';
export default function Page(){
 const {user}=useAuth();
 return resolveWorkspaceRole(user)==='company_admin'?<HerculesLiveMap/>:<FleetPositionsPage/>;
}
