'use client';
import {useAuth} from '../../components/AuthContext';
import HerculesPostLoad from '../../components/workspace/hercules/post-load';
import LoadPostingForm from '../../components/workspace/LoadPostingForm';
export default function AdminPostLoadPage() {
  const {user}=useAuth();
  return <HerculesPostLoad><LoadPostingForm key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')} mode="admin"/></HerculesPostLoad>;
}