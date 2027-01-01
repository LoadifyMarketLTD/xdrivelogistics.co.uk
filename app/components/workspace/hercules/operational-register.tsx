import { isValidElement, type ReactElement, type ReactNode } from 'react';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import Panel from './original/components/panel';
import './operational-register.css';

type Props = {
  title: ReactNode; summary?: ReactNode; controls?: ReactNode; actions?: ReactNode;
  tabs?: ReactNode; pagination?: ReactNode; subtabs?: ReactNode; className?: string;
};

/** Use the original Hercules header and panel, preserving the live register controls. */
export function HerculesRegisterHeader({title, summary, controls, actions, tabs, pagination, subtabs, className=''}: Props) {
  // Older registers pass their own h1. The Hercules PageHeader owns the single h1.
  const headingDescription = isValidElement(title) && title.type==="h1" ? (title as ReactElement<{title?:string}>).props.title : undefined;
  const heading = isValidElement(title) && (title.type==='h1'||title.type==='strong')
    ? (title as ReactElement<{children: ReactNode}>).props.children : title;
  return <Panel className="hercules-operational-register-panel" bodyClassName="hercules-operational-register-header-body">
    <PageHeader registerHeader titleAsSlot={isValidElement(heading) && typeof heading.type === "string" && /^(h[1-6]|div|section|p)$/.test(heading.type)} title={heading} description={headingDescription} meta={summary!=null?<div className="hercules-register-summary">{summary}</div>:undefined}
      actions={controls!=null||actions!=null?<>{controls}{actions}</>:undefined}
      toolbar={tabs!=null||pagination!=null||subtabs?<div className="hercules-register-toolbar">
        {(tabs!=null||pagination!=null)&&<div className="hercules-register-toolbar-row">{tabs!=null&&<div className="hercules-register-tabs">{tabs}</div>}{pagination!=null&&<div className="hercules-register-pagination">{pagination}</div>}</div>}
        {subtabs&&<div className="hercules-register-subtabs">{subtabs}</div>}
      </div>:undefined}
      className={'hercules-register-heading '+className}/>
  </Panel>;
}

/** Original console page geometry. Existing cards, data, permissions and actions remain in the caller. */
export function HerculesRegisterPage({children}: {children:ReactNode}) {
  return <PageContainer className="hercules-operational-register">{children}</PageContainer>;
}
