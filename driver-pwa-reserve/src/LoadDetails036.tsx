import type { ReactNode } from 'react';
import './LoadDetails036.css';

type Props = {
  reference: string;
  title?: string;
  commercialFooter?: ReactNode;
  memberPanel?: ReactNode;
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
  const posted = props.postedAt && Number.isFinite(Date.parse(props.postedAt))
    ? new Date(props.postedAt).toLocaleString('en-GB',{
        day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
      })
    : null;
  const vehicle = normalise(props.vehicle);
  return <div className="xd036-detail">
    <header className="xd036-detail-heading">
      <div className="xd-mobile-title"><button type="button" aria-label="Back" onClick={props.onBack}>←</button><h1>{props.title||('Load ID: '+(props.reference||'Not supplied'))}</h1></div>
    </header>
    {props.notificationReason&&<section className="xd036-detail-card"><Info label="Notification Reason" value={props.notificationReason}/></section>}
    <section className="xd036-detail-card">

      <div className="xd036-detail-company">{props.company}{props.memberCode&&' ('+props.memberCode+')'}{props.sold&&<span className="rv-chip rv-sold" style={{marginLeft:8}}>SOLD</span>}</div>
      <div className="xd036-detail-pills">
        <span className="xd036-detail-hot">{props.service}</span>
        <span>{vehicle}</span>
        {posted&&<span>Posted {posted}</span>}
      </div>
    </section>
    <section className="xd036-detail-card">

      <div className="xd036-detail-route">{props.route}</div>
      <Info label="Vehicle" value={vehicle}/>
      {props.cargo&&<Info label="Cargo" value={props.cargo}/>}
      {props.weightKg>0&&<Info label="Weight" value={props.weightKg+' kg'}/>}
      <Info label="Distance" value={props.distanceMiles==null?'Not supplied':props.distanceMiles.toFixed(2)+' miles'+(props.travelMinutes!=null?' ('+props.travelMinutes+' min)':'')}/>
      {props.items!=null&&<Info label="Items" value={props.items}/>}
      {props.packaging&&<Info label="Packaging" value={props.packaging}/>}
      {props.pickupRoadMiles!=null&&<Info label="To collection" value={props.pickupRoadMiles+' miles'}/>}
      <button className="xd036-detail-outline" type="button" onClick={props.onMap}>View on Map</button>
    </section>
    <section className="xd036-detail-card">
      <h2 className="xd036-detail-caption">Customer & payment</h2>
      <Info label="Customer" value={props.company+(props.memberCode?' ('+props.memberCode+')':' ')}/>{props.title&&<Info label="Reference" value={props.reference}/>}
      <Info label="Payment terms" value={props.terms||'Not provided'}/>{props.memberPhone&&/^\+?[0-9 ()-]{7,25}$/.test(props.memberPhone)&&<div className="xd036-detail-info"><span>Telephone</span><a className="xd036-member-call" href={'tel:'+props.memberPhone.replace(/[ ()-]/g,'')}>{props.memberPhone} · Call</a></div>}
      {props.commercialFooter==null&&props.quoted&&props.existingQuote!=null&&<Info label="Your quotation" value={price(props.existingQuote)}/>}
      {props.customerReference&&<Info label="Customer reference" value={props.customerReference}/>}
    </section>
    <section className="xd036-detail-card">
      <h2 className="xd036-detail-caption">Full load instructions</h2>
      <p className="xd036-detail-notes">{props.notes?.trim()||'No additional handling instructions supplied.'}</p>
    </section>
    {props.memberPanel}
    {props.commercialFooter??<div className="xd036-detail-cta">
      {props.quoted
        ? <><p>Your quotation is recorded for this load.</p><button type="button" onClick={props.onSubmittedQuote}>View Submitted Quote</button></>
        : <button type="button" onClick={props.onQuote}>Quote Now</button>}
    </div>}
    {props.preferencePanel}
  </div>;
}
