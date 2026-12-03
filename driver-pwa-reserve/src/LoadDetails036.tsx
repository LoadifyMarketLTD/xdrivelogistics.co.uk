import {useState,type ReactNode} from 'react';
import './LoadDetails036.css';

type Props = {
  reference: string;
  title?: string;
  commercialFooter?: ReactNode;
  memberPanel?: ReactNode;
  companyProfile?: ReactNode;
  memberSince?: string;
  memberType?: string;
  guideAmount?: number;
  guideCurrency?: string;
  fixedPrice?: boolean;
  preferencePanel?: ReactNode;
  notificationReason?: string;
  memberCode?: string;
  memberPhone?: string;
  sold?: boolean;
  travelMinutes?: number;
  company: string;
  service: string;
  vehicle: string;
  postedAt?: string | null;
  route: ReactNode;
  weightKg: number;
  cargo?: string | null;
  items?: string | number | null;
  packaging?: string | null;
  terms?: string | null;
  distanceMiles?: number | null;
  pickupRoadMiles?: number | null;
  notes?: string | null;
  customerReference?: string | null;
  quoted: boolean;
  existingQuote?: number | null;
  onBack: () => void;
  onMap: () => void;
  onQuote: () => void;
  onSubmittedQuote: () => void;
};

const price = (n: number) => new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
const normalise = (v: string) => v.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bLwb\b/g,'LWB');

function Info({label,value}:{label:string;value:string|number}) {
  return <div className="xd036-detail-info"><span>{label}</span><strong>{value}</strong></div>;
}

export default function LoadDetails036(props: Props) {
  const [profileOpen,setProfileOpen]=useState(false);
  const loadMaster=!props.title;
  const memberDate=props.memberSince&&Number.isFinite(Date.parse(props.memberSince))?new Date(props.memberSince).toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'}):'';
  const posted = props.postedAt && Number.isFinite(Date.parse(props.postedAt))
    ? new Date(props.postedAt).toLocaleString('en-GB',{
        day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
      })
    : null;
  const vehicle = normalise(props.vehicle);
  if(profileOpen&&props.companyProfile)return <div className="xd036-detail xd-load-details-master"><header className="xd036-detail-heading"><div className="xd-mobile-title"><h1>Company Details</h1><button type="button" aria-label="Back" onClick={()=>setProfileOpen(false)}>&#8592;</button></div></header>{props.companyProfile}</div>;
  return <div className={'xd036-detail'+(loadMaster?' xd-load-details-master':'')}>
    <header className="xd036-detail-heading">
      <div className="xd-mobile-title"><button type="button" aria-label="Back" onClick={props.onBack}>←</button><h1>{props.title||('Load ID: '+(props.reference||'Not supplied'))}</h1></div>
    </header>
    {props.notificationReason&&<section className="xd036-detail-card xd-notification-reason"><Info label="Notification Reason" value={props.notificationReason}/></section>}
    <section className="xd036-detail-card xd-detail-identity">
      <div className="xd036-detail-company">{props.company}{!loadMaster&&props.memberCode&&' ('+props.memberCode+')'}{props.sold&&<span className="rv-chip rv-sold" style={{marginLeft:8}}>SOLD</span>}</div>
      <div className="xd036-detail-pills">
        <span className="xd036-detail-hot">{props.service}</span>
        <span>{vehicle}</span>
        {posted&&<span>Posted {posted}</span>}
      </div>
    </section>
    <section className="xd036-detail-card xd-detail-transport">
      <div className="xd036-detail-route">{props.route}</div>
      <Info label="Vehicle" value={vehicle}/>
      {props.cargo&&<Info label="Cargo" value={loadMaster?normalise(props.cargo):props.cargo}/>}
      {props.weightKg>0&&<Info label="Weight" value={props.weightKg+' kg'}/>}
      {(!loadMaster||props.distanceMiles!=null||props.travelMinutes!=null)&&<Info label="Distance" value={props.distanceMiles==null?'Not supplied':props.distanceMiles.toFixed(2)+' miles'+(props.travelMinutes!=null?' ('+props.travelMinutes+' min)':'')}/>}
      {props.items!=null&&<Info label="Items" value={props.items}/>}
      {props.packaging&&<Info label="Packaging" value={props.packaging}/>}
      {props.pickupRoadMiles!=null&&<Info label="To collection" value={props.pickupRoadMiles+' miles'}/>}
      <button className="xd036-detail-outline" type="button" onClick={props.onMap}>View on Map</button>
    </section>
    <section className="xd036-detail-card">
      <h2 className="xd036-detail-caption">Customer & payment</h2>
      {props.companyProfile?<button type="button" className="xd-company-link xd036-detail-info" onClick={()=>setProfileOpen(true)} aria-label={'Company Details for '+props.company}><span>Customer</span><strong>{props.company}{props.memberCode&&<><br/>({props.memberCode})</>}</strong><i aria-hidden="true">&#8250;</i></button>:<Info label="Customer" value={props.company+(props.memberCode?' ('+props.memberCode+')':' ')}/> }{props.title&&<Info label="Reference" value={props.reference}/>}
      <Info label="Payment terms" value={props.terms||'Not provided'}/>{props.memberPhone&&/^\+?[0-9 ()-]{7,25}$/.test(props.memberPhone)&&<div className="xd036-detail-info"><span>Telephone</span><a className="xd036-member-call" href={'tel:'+props.memberPhone.replace(/[ ()-]/g,'')}>{props.memberPhone} · Call</a></div>}
      {loadMaster&&memberDate&&<Info label="Member since" value={memberDate}/>}{loadMaster&&props.memberType&&<Info label="Type" value={normalise(props.memberType)}/>}
      {props.commercialFooter==null&&props.quoted&&props.existingQuote!=null&&<Info label="Your quotation" value={price(props.existingQuote)}/>}
      {props.customerReference&&<Info label="Customer reference" value={props.customerReference}/>}
    </section>
    <section className="xd036-detail-card">
      <h2 className="xd036-detail-caption">Full load instructions</h2>
      <p className="xd036-detail-notes">{props.notes?.trim()||'No additional handling instructions supplied.'}</p>
    </section>
    {loadMaster&&(props.guideAmount!=null||props.fixedPrice)&&<section className="xd036-detail-card">{props.guideAmount!=null&&<Info label="Guide" value={new Intl.NumberFormat('en-GB',{style:'currency',currency:/^[A-Z]{3}$/.test(props.guideCurrency||'')?props.guideCurrency!:'GBP'}).format(props.guideAmount)}/>}{props.fixedPrice&&<Info label="Pricing" value="Fixed price"/>}</section>}
    {props.memberPanel}
    {props.commercialFooter??<div className="xd036-detail-cta">
      {props.quoted
        ? <><p>Your quotation is recorded for this load.</p><button type="button" onClick={props.onSubmittedQuote}>View Submitted Quote</button></>
        : <button type="button" onClick={props.onQuote}>Quote Now</button>}
    </div>}
    {props.preferencePanel}
  </div>;
}
