'use client';
import { useState } from 'react';
import OriginalLoadDetailSheet from './hercules/original/routes/_app/-components/load-detail-sheet';
import './hercules/original/hercules-source-scoped.css';
import HerculesOriginalMarketplace, { type MarketplaceCard } from './hercules/original/routes/_app/marketplace';
import { Button as HerculesButton } from './hercules/original/components/ui/button';
import { companyAdminQuoteStage } from './companyAdminQuotePolicy';
import MarketplaceLoadMap from './MarketplaceLoadMap';
import { LOAD_TYPES, money, when, cxSlotParts, vehicleLabel, routeLabel, descriptionLabel } from "./useCompanyMarketplaceController";
import { useCompanyMarketplaceController, type MarketplaceController, type CompanyMarketplaceProps } from "./useCompanyMarketplaceController";
import MarketplaceSearchFields from "./MarketplaceSearchFields";
import MarketplaceOperationalDialogs from "./MarketplaceOperationalDialogs";
export function CompanyAdminMarketplaceView({controller}:{controller:MarketplaceController}) {
const { hasSupabaseSession, companyAdmin, companyId, filters, page, quick, setQuick, registerSummary, loads, total, totalPages, loading, error, generatedAt, viewMode, setViewMode, expanded, setExpanded, setMemberTarget, working, loadLoads, setFilter, canQuoteLoad, canCancelLoadQuote: canAdminCancel, openQuote, visibleLoads, mapLoads, allVisibleExpanded, toggleExpandAll, postedLoadValue } = controller;
const canCancelLoadQuote=(load:MarketplaceController['loads'][number])=>companyAdmin&&canAdminCancel(load);
const [detailId,setDetailId]=useState<string|null>(null);
const selected=loads.find(l=>l.id===detailId)??null;
return <div className="hercules-original-surface" data-hercules-marketplace><HerculesOriginalMarketplace
        live={loads.map((load): MarketplaceCard => ({
          id:load.id, reference:load.booking_reference||load.id.slice(0,8).toUpperCase(),
          origin:routeLabel(load.pickup_location,load.pickup_postcode),destination:routeLabel(load.delivery_location,load.delivery_postcode),
          region:load.pickup_postcode?.trim().toUpperCase().match(/^[A-Z]+/)?.[0]??'',
          vehicleType:vehicleLabel(load),cargo:load.requested_cargo_label||load.cargo_type||'',
          postedBy:load.posterName,collectionAt:load.pickup_datetime,
          collectionLabel:cxSlotParts(load.pickup_datetime,load.pickup_time_slot).primary+' '+cxSlotParts(load.pickup_datetime,load.pickup_time_slot).meta,
          weight:load.weight_kg==null?'Not supplied':Number(load.weight_kg).toLocaleString('en-GB')+' kg',
          distance:load.journeyDistanceMiles==null?'Distance not supplied':load.journeyDistanceMiles.toFixed(1)+' mi loaded',
          budget:money(load.budget_amount,load.currency||'GBP'),
          privateLabel:load.exchange_visibility==='direct'?'Direct invite':load.exchange_visibility==='private_group'?'Private group':null,
          urgent:load.pickup_time_slot?.trim().toUpperCase()==='ASAP',
          quoted:Boolean(load.myBid&&load.myBid.company_id===companyId&&['submitted','viewed','shortlisted'].includes(companyAdminQuoteStage(load.myBid))),
        }))}
        register={companyAdmin?registerSummary:null} quick={companyAdmin?quick:undefined} onQuickChange={companyAdmin?setQuick:undefined}
        total={total} complete={total===loads.length} loaded={Boolean(generatedAt)&&!error} loading={loading}
        postedValue={postedLoadValue} canPost={companyAdmin&&Boolean(companyId&&hasSupabaseSession)} onPost={()=>window.location.assign('/admin/post-load')}
        onOpen={setDetailId}
        details={id=>{
          const load=loads.find(l=>l.id===id);
          if(!load)return null;
          const isExpanded=expanded.has(id);
          return <div className="rounded-lg border bg-card p-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <HerculesButton variant="outline" size="sm" onClick={()=>setDetailId(load.id)}>View Details</HerculesButton>
              {canQuoteLoad(load)?<HerculesButton size="sm" onClick={()=>openQuote(load)}>Quote Now</HerculesButton>:canCancelLoadQuote(load)?<HerculesButton variant="outline" size="sm" onClick={()=>openQuote(load)} disabled={working}>Cancel Quote</HerculesButton>:null}
              <HerculesButton variant="outline" size="sm" aria-expanded={isExpanded} onClick={()=>setExpanded(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;})}>{isExpanded?'Hide':'More'}</HerculesButton>
            </div>
            {isExpanded&&<dl className="mt-3 grid grid-cols-2 gap-2">
              <div><dt>Delivery</dt><dd>{when(load.delivery_datetime)} {load.delivery_time_slot}</dd></div>
              <div><dt>Service</dt><dd>{descriptionLabel(load.jobDescription)}</dd></div>
              <div><dt>Posted at</dt><dd>{when(load.exchange_posted_at)}</dd></div>
              <div><dt>Packaging</dt><dd>{load.pallets!=null?load.pallets+' pallets':load.requested_cargo_label||load.cargo_type||'Not supplied'}</dd></div>
              <div><dt>Payment terms</dt><dd>{load.payment_terms||'Not supplied'}</dd></div>
              <div><dt>Hard copy POD</dt><dd>{load.hard_copy_pod||'Not supplied'}</dd></div>
              <div><dt>Notes</dt><dd>{load.special_requirements||load.access_restrictions||'Not supplied'}</dd></div>
              <div><dt>Member</dt><dd>{load.company_id?<button type="button" onClick={()=>setMemberTarget(load)}>{load.posterName} {load.posterMemberCode||''}</button>:load.posterName}</dd></div>
              <div><dt>Phone</dt><dd>{load.posterPhone?<a href={'tel:'+load.posterPhone.replace(/\s+/g,'')}>{load.posterPhone}</a>:'Not supplied'}</dd></div>
            </dl>}
          </div>;
        }}
        controls={<div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <label>Load type <select aria-label="Load type" value={filters.loadType} onChange={e=>setFilter('loadType',e.target.value)}>{LOAD_TYPES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          {viewMode==='list'&&<HerculesButton variant="outline" disabled={!visibleLoads.length} onClick={toggleExpandAll}>{allVisibleExpanded?'Collapse All Entries':'Expand All Entries'}</HerculesButton>}
          <HerculesButton variant="outline" disabled={loading} onClick={()=>void loadLoads(page,false)}>Refresh</HerculesButton>
          <HerculesButton variant={viewMode==='list'?'default':'outline'} onClick={()=>setViewMode('list')}>List View</HerculesButton>
          <HerculesButton variant={viewMode==='map'?'default':'outline'} onClick={()=>setViewMode('map')}>Interactive Freight Radar Map</HerculesButton>
          <HerculesButton variant={viewMode==='beta-map'?'default':'outline'} onClick={()=>setViewMode('beta-map')}>Beta map</HerculesButton>
        </div>}
        advanced={<details className="rounded-xl border bg-card p-4"><summary>Search filters and saved searches</summary>{<MarketplaceSearchFields controller={controller}/>}</details>}
        pagination={<div className="flex flex-wrap items-center gap-3 border-t p-4">
          <label>Items per page <select aria-label="Loads per page" value={filters.pageSize} onChange={e=>setFilter('pageSize',e.target.value)}>{['10','25','50'].map(n=><option key={n}>{n}</option>)}</select></label>
          <HerculesButton variant="outline" disabled={page<=1||loading} onClick={()=>void loadLoads(page-1,false)}>Previous</HerculesButton>
          <span>{total===0?'0':(page-1)*Number(filters.pageSize)+1+'-'+Math.min(page*Number(filters.pageSize),total)+' of '+total}</span>
          <HerculesButton variant="outline" disabled={page>=totalPages||loading} onClick={()=>void loadLoads(page+1,false)}>Next</HerculesButton>
        </div>}
        map={viewMode==='list'?null:ids=><MarketplaceLoadMap loads={mapLoads.filter(m=>ids.includes(m.id))} canQuote={id=>{const l=loads.find(l=>l.id===id);return Boolean(l&&canQuoteLoad(l));}} onQuote={id=>{const l=loads.find(l=>l.id===id);if(l&&canQuoteLoad(l))openQuote(l);}} onDetails={setDetailId}/>}
      />
      <OriginalLoadDetailSheet load={selected?{
        id:selected.id,reference:selected.booking_reference||selected.id.slice(0,8).toUpperCase(),
        origin:routeLabel(selected.pickup_location,selected.pickup_postcode),destination:routeLabel(selected.delivery_location,selected.delivery_postcode),
        customer:selected.posterName,distance:selected.journeyDistanceMiles==null?'Distance not supplied':selected.journeyDistanceMiles.toFixed(1)+' mi',
        vehicleType:vehicleLabel(selected),weight:selected.weight_kg==null?'Not supplied':String(selected.weight_kg)+' kg',
        pallets:selected.pallets==null?'Not supplied':String(selected.pallets),cargo:selected.requested_cargo_label||selected.cargo_type||'Not supplied',
        budget:money(selected.budget_amount,selected.currency||'GBP'),privateLabel:selected.exchange_visibility==='direct'?'Direct invite':selected.exchange_visibility==='private_group'?'Private group':null,
        urgent:selected.pickup_time_slot?.trim().toUpperCase()==='ASAP',quoted:Boolean(selected.myBid&&selected.myBid.company_id===companyId&&['submitted','viewed','shortlisted'].includes(companyAdminQuoteStage(selected.myBid))),
        collection:when(selected.pickup_datetime)+' '+(selected.pickup_time_slot||''),delivery:when(selected.delivery_datetime)+' '+(selected.delivery_time_slot||''),
        notes:selected.special_requirements||selected.access_restrictions||'Not supplied',requirements:selected.special_requirements||'',
        paymentTerms:selected.payment_terms||'Not supplied',hardPod:selected.hard_copy_pod||'Not supplied'
      }:null} onClose={()=>setDetailId(null)} actions={selected?<div className="flex flex-wrap gap-2">
        {canQuoteLoad(selected)?<HerculesButton size="sm" onClick={()=>{setDetailId(null);openQuote(selected)}}>Submit quote</HerculesButton>:canCancelLoadQuote(selected)?<HerculesButton variant="outline" size="sm" onClick={()=>{setDetailId(null);openQuote(selected)}}>View or withdraw quote</HerculesButton>:null}
        {selected.company_id&&<HerculesButton variant="outline" size="sm" onClick={()=>{setDetailId(null);setMemberTarget(selected)}}>Member profile</HerculesButton>}
      </div>:null}/>
      </div>;
}
export default function CompanyAdminMarketplace(props:CompanyMarketplaceProps={}) {
const controller=useCompanyMarketplaceController(props);
return <div>{!controller.companyId&&controller.hasSupabaseSession&&<p role="status">Resolving your active company workspace…</p>}{controller.error&&<p role="alert">{controller.error}</p>}{controller.notice&&<p role="status">{controller.notice}</p>}<CompanyAdminMarketplaceView controller={controller}/><MarketplaceOperationalDialogs controller={controller}/></div>;
}
