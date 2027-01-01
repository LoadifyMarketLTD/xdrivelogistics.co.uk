import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import { MessagesSquare } from 'lucide-react';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../../components/workspace/hercules/original/components/ui/empty';
export default function MessengerView(){
return <PageContainer className="max-w-none"><PageHeader eyebrow="Communication" title="Messenger" description="Load, quote and booking conversations keep their operational context."/><div className="grid min-h-[620px] grid-cols-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-[360px_minmax(0,1fr)]"><div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0"><p className="border-b px-4 py-3 text-sm font-semibold">Conversations</p><p className="p-8 text-center text-sm text-muted-foreground">Messaging service not connected.</p></div>      <Empty className="py-20">
        <EmptyHeader>
          <EmptyMedia variant="icon"><MessagesSquare /></EmptyMedia>
          <EmptyTitle>Select a conversation</EmptyTitle>
          <EmptyDescription>Or open one from a load, quote or booking.</EmptyDescription>
        </EmptyHeader>
      </Empty>
</div></PageContainer>;
}