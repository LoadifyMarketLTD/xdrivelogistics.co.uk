'use client';

import LoadPostingForm from '../../components/workspace/LoadPostingForm';
import HerculesPostLoad from '../../components/workspace/hercules/post-load';

export default function BrokerPostLoadPage() {
  return <HerculesPostLoad><LoadPostingForm mode="broker" /></HerculesPostLoad>;
}