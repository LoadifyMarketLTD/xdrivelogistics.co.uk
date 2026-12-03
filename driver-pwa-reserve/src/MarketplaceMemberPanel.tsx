import {useEffect,useState} from 'react';
import {readMarketplaceMember} from './liveApi';
type Data = Record<string,unknown>;
const object = (x: unknown): Data => x && typeof x === 'object' && !Array.isArray(x) ? x as Data : {};
const display = (x: unknown) => typeof x === 'string' && x.trim() ? x : typeof x === 'number' && Number.isFinite(x) ? String(x) : 'Not supplied';
const present = (x:unknown) => display(x)!=='Not supplied';
const fleetLabel=(v:string)=>({van_large:'Large Van',van_small:'Small Van',motorbike:'Motorcycle',mwb_van:'MWB Van'} as Record<string,string>)[v.trim().toLowerCase()]||v.trim().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
function Fact({label,value}:{label:string;value:unknown}) {return <div className="xd036-detail-info"><span>{label}</span><strong>{display(value)}</strong></div>}
function Review({item}:{item:string}){
 const parts=item.split(' · ');
 if(parts.length<3||!/^(?:[1-5](?:\.\d+)?\/5|Feedback)$/.test(parts[0]))return <p className="xd036-detail-notes">{item}</p>;
 let i=2;const signals:string[]=[];
 while(i<parts.length-1&&/^(Would use again|Prompt delivery|Courteous): (Yes|No)$/.test(parts[i]))signals.push(parts[i++]);
 return <div className="xd-member-review"><strong>{parts[0]} | {parts[1]}</strong>{signals.map((signal,index)=><div key={index}>{signal}</div>)}<p className="xd036-detail-notes">{parts.slice(i).join(' · ')}</p></div>;
}
export default function MarketplaceMemberPanel({companyId,token,fullProfile=false}:{companyId:string;token:string;fullProfile?:boolean}) {
  const [attempt,setAttempt]=useState(0);
  const [state,setState]=useState<{identity:string;sessionToken:string;result?:Data;failed?:boolean}|null>(null);
  useEffect(()=>{const abort=new AbortController();readMarketplaceMember(companyId,token,abort.signal).then(result=>{if(!abort.signal.aborted)setState({identity:companyId,sessionToken:token,result})}).catch(()=>{if(!abort.signal.aborted)setState({identity:companyId,sessionToken:token,failed:true})});return()=>abort.abort()},[companyId,token,attempt]);
  const current=state?.identity===companyId&&state.sessionToken===token?state:null;
  const member=object(current?.result?.member), feedback=object(member.feedbackLast90Days), feedbackSection=object(object(current?.result?.sections).feedback);
  const percent=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v+'%':undefined;
  const fleet=typeof member.fleet==='string'?[...new Set(member.fleet.split(',').map(fleetLabel).filter(Boolean))].join(', '):'';
  const since=typeof member.memberSince==='string'&&Number.isFinite(Date.parse(member.memberSince))?new Date(member.memberSince).toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'}):'';
  const reviews=Array.isArray(feedbackSection.items)?feedbackSection.items.filter((x):x is string=>typeof x==='string'):[];
  return <section className="xd036-detail-card" aria-label={fullProfile?'Company profile':'Member feedback'}>
    {!current?<p role="status">Loading member feedback...</p>:current.failed?<><p role="status">Member feedback could not be verified.</p><button type="button" className="xd036-detail-outline" onClick={()=>{setState(null);setAttempt(a=>a+1)}}>Retry</button></>:<>
      {fullProfile&&<>{([['Customer','name'],['Member ID','memberId'],['Phone','businessPhone'],['Phone 2','phone2'],['Contact','contactName'],['Email','email'],['Email 2','email2'],['Postcode','postcode'],['Operator licence','operatorLicence'],['Default payment terms','paymentTerms']] as const).filter(([,key])=>present(member[key])).map(([label,key])=><Fact key={key} label={label} value={member[key]}/>)}{fleet&&<Fact label="Fleet" value={fleet}/>} {since&&<Fact label="Member since" value={since}/>}</>}
      <h2 className="xd036-detail-caption">Feedback (Last 90 days)</h2>
      <Fact label="Verified feedback records" value={feedback.count}/><Fact label="Average rating" value={typeof feedback.averageRating==='number'?feedback.averageRating+' / 5':undefined}/>
      {percent(feedback.deliveredPromptlyPercent)!=null&&<Fact label="Prompt delivery" value={percent(feedback.deliveredPromptlyPercent)}/>}
      {percent(feedback.wouldUseAgainPercent)!=null&&<Fact label="Would use again" value={percent(feedback.wouldUseAgainPercent)}/>}
      <details className="xd-member-profile"><summary>{fullProfile?'Recent feedback':'View member profile'}</summary>{!fullProfile&&present(member.paymentTerms)&&<Fact label="Default payment terms" value={member.paymentTerms}/>} {!fullProfile&&fleet&&<Fact label="Fleet" value={fleet}/>} {reviews.map((item,index)=><Review key={index} item={item}/>)}{!reviews.length&&<p className="xd036-detail-notes">No verified feedback records.</p>}</details>
    </>}
  </section>;
}
