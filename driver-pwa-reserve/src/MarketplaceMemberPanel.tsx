import {useEffect,useState} from 'react';
import {readMarketplaceMember} from './liveApi';

type Data = Record<string,unknown>;
const object = (x: unknown): Data => x && typeof x === 'object' && !Array.isArray(x) ? x as Data : {};
const display = (x: unknown) => typeof x === 'string' && x.trim() ? x : typeof x === 'number' && Number.isFinite(x) ? String(x) : 'Not supplied';
function Fact({label,value}:{label:string;value:unknown}) {return <div className="xd036-detail-info"><span>{label}</span><strong>{display(value)}</strong></div>}
export default function MarketplaceMemberPanel({companyId,token}:{companyId:string;token:string}) {
  const [attempt,setAttempt]=useState(0);
  const [state,setState]=useState<{identity:string;sessionToken:string;result?:Data;failed?:boolean}|null>(null);
  useEffect(()=>{const abort=new AbortController();readMarketplaceMember(companyId,token,abort.signal).then(result=>{if(!abort.signal.aborted)setState({identity:companyId,sessionToken:token,result})}).catch(()=>{if(!abort.signal.aborted)setState({identity:companyId,sessionToken:token,failed:true})});return()=>abort.abort()},[companyId,token,attempt]);
  const current=state?.identity===companyId&&state.sessionToken===token?state:null;
  const member=object(current?.result?.member), feedback=object(member.feedbackLast90Days), feedbackSection=object(object(current?.result?.sections).feedback);
  const percent=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v+'%':undefined;
  return <section className="xd036-detail-card" aria-label="Member feedback"><h2 className="xd036-detail-caption">Feedback (Last 90 days)</h2>
    {!current?<p role="status">Loading member feedback...</p>:current.failed?<><p role="status">Member feedback could not be verified.</p><button type="button" className="xd036-detail-outline" onClick={()=>{setState(null);setAttempt(a=>a+1)}}>Retry</button></>:<>
      <Fact label="Verified feedback records" value={feedback.count}/><Fact label="Average rating" value={typeof feedback.averageRating==='number'?feedback.averageRating+' / 5':undefined}/>
      {percent(feedback.deliveredPromptlyPercent)!=null&&<Fact label="Prompt delivery" value={percent(feedback.deliveredPromptlyPercent)}/>}
      {percent(feedback.wouldUseAgainPercent)!=null&&<Fact label="Would use again" value={percent(feedback.wouldUseAgainPercent)}/>}
      <details className="xd-member-profile"><summary>View member profile</summary><Fact label="Company" value={member.name}/><Fact label="Member ID" value={member.memberId}/><Fact label="Member type" value={member.memberType}/><Fact label="Business phone" value={member.businessPhone}/><Fact label="Payment terms" value={member.paymentTerms}/><Fact label="Fleet" value={member.fleet}/>{typeof feedbackSection.message==='string'&&<p className="xd036-detail-notes">{feedbackSection.message}</p>}{Array.isArray(feedbackSection.items)&&feedbackSection.items.filter((x):x is string=>typeof x==='string').map((item,index)=><p key={index} className="xd036-detail-notes">{item}</p>)}</details>
    </>}
  </section>;
}