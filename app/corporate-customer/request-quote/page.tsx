import WorkspaceRetired from '../../components/workspace/WorkspaceRetired';
import {corporateSession} from '../_components/session';
export const dynamic='force-dynamic';
export default async function Page(){ await corporateSession('/corporate-customer/request-quote'); return <WorkspaceRetired/>; }
