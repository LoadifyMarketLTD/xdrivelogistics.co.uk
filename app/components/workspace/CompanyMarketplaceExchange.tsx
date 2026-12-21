'use client';
import { OperationalRegisterHeader } from "./OperationalRegisterHeader";
import { Fragment } from 'react';
import HerculesWonWork from './hercules/won-work';
import ExchangeRegister, { ExchangeQuoteKpis, exchangeQuoteMetrics, ExchangeField, ExchangeStatus } from './hercules/exchange-register';
import { workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { companyAdminQuoteStage, companyAdminBidAmount } from './companyAdminQuotePolicy';
import MarketplaceLoadMap from './MarketplaceLoadMap';
import CxLoadCard from './CxLoadCard';
import CxQuoteCard from './CxQuoteCard';
import { ActionButton, AlertBanner, PageFrame, Panel, OperationalTable } from './WorkspaceUI';
import { type WonRow, type QuoteTimeWindow, EMPTY_QUOTE_FILTERS, QUOTE_TIME_WINDOWS, DEFAULT_FILTERS, LOAD_TYPES, fieldStyle, labelStyle, money, when, cxWhen, cxShortWhen, cxSlotParts, cxQuoteServiceLabel, vehicleLabel, routeLabel, bidAmount, bidStage, descriptionLabel } from "./useCompanyMarketplaceController";
import { useCompanyMarketplaceController, type CompanyMarketplaceProps } from "./useCompanyMarketplaceController";
import { CompanyAdminMarketplaceView } from "./CompanyAdminMarketplace";
import MarketplaceSearchFields from "./MarketplaceSearchFields";
import MarketplaceOperationalDialogs from "./MarketplaceOperationalDialogs";
export default function CompanyMarketplaceExchange(props:CompanyMarketplaceProps={}) {
const controller=useCompanyMarketplaceController(props);
const {fixtureData}=props;
const { hasSupabaseSession, companyAdmin, companyId, tab, filters, setFilters, page, setPage, loads, bids, won, wonSearch, setWonSearch, wonLoadedFor, total, totalPages, loading, error, notice, setNotice, generatedAt, viewMode, setViewMode, expanded, setExpanded, recentSearches, setMemberTarget, quoteStateView, setQuoteStateView, quoteFilters, setQuoteFilters, quoteSearch, setQuoteSearch, setAppliedQuoteFilters, expandedQuotes, setExpandedQuotes, working, loadLoads, loadListTab, setFilter, canQuoteLoad, canCancelLoadQuote, openQuote, withdrawQuote, updateQuoteLifecycle, quoteBookedByOptions, visibleBids, allVisibleQuotesExpanded, toggleAllVisibleQuotes, visibleLoads, mapLoads, allVisibleExpanded, toggleExpandAll } = controller;
return (
    <PageFrame>
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}{notice && <AlertBanner tone="info">{notice}</AlertBanner>}{!companyId && hasSupabaseSession && <AlertBanner tone="info">Resolving your active company workspace…</AlertBanner>}

      {tab === 'loads' && <>
      {companyAdmin ? <CompanyAdminMarketplaceView controller={controller}/> : <>
        <div className="xdrive-exchange-workspace-layout xdrive-loads-workspace-layout xdrive-admin-marketplace-identity" style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <aside className="carrier-exchange-rail" style={{ flex: '0 0 var(--ws-filter-rail-w, 196px)', width: 'var(--ws-filter-rail-w, 196px)', minWidth: 0, alignSelf: 'flex-start' }}>
            <Panel title="Search Loads">{<MarketplaceSearchFields controller={controller}/>}</Panel>
          </aside>

          <main style={{ flex: '1 1 760px', minWidth: 0 }}>
            <OperationalRegisterHeader title={<><strong>Search Loads Results</strong>{generatedAt && <small>{new Date(generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })}</small>}</>} controls={<><span role="group" aria-label="Loads view mode" className="cx-loads-view-toggle">
                  <label><input type="radio" name="loads-view-mode" checked={viewMode === 'list'} onChange={() => setViewMode('list')} /> List View</label>
                  <label><input type="radio" name="loads-view-mode" checked={viewMode === 'map'} onChange={() => setViewMode('map')} /> Interactive Freight Radar Map</label>
                  <label><input type="radio" name="loads-view-mode" checked={viewMode === 'beta-map'} onChange={() => setViewMode('beta-map')} /> <span className="cx-loads-beta-label">Beta</span> Interactive Freight Radar Map</label></span><select aria-label="Quick Search" defaultValue="" className="cx-loads-quick-search" onChange={(event) => { const found = recentSearches.find((item) => item.id === event.target.value); if (found) { setFilters({ ...DEFAULT_FILTERS, ...found.filters }); setPage(1); setNotice('Quick Search loaded: ' + found.label + '. Press Search to refresh results.'); } event.currentTarget.value = ''; }}><option value="">Quick Search</option>{recentSearches.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
              <label className="cx-loads-posted-within">Show loads posted within last <select value={filters.postedWithinHours} onChange={(event) => setFilter('postedWithinHours', event.target.value)}><option value="">all</option><option value="1">1 hour</option><option value="3">3 hours</option><option value="6">6 hours</option><option value="12">12 hours</option><option value="24">24 hours</option><option value="48">48 hours</option></select></label></>} actions={<>{viewMode === 'list' && <button type="button" className="cx-expand-entries-control" disabled={!visibleLoads.length} onClick={toggleExpandAll}>{allVisibleExpanded ? 'Collapse All Entries' : 'Expand All Entries'}</button>}
                <ActionButton tone="secondary" onClick={() => void loadLoads(page, false)} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</ActionButton></>} tabs={<div className="carrier-exchange-secondary-tabs cx-loads-secondary-tabs">{LOAD_TYPES.map(([value, label]) => <button key={value} type="button" aria-pressed={filters.loadType === value} onClick={() => setFilter('loadType', value)} className={`carrier-exchange-tab${filters.loadType === value ? ' carrier-exchange-tab--active' : ''}`}>{label}</button>)}</div>} pagination={<span className="cx-loads-pagination">
                <label>Items per Page: <select aria-label="Loads per page" value={filters.pageSize} onChange={(event) => setFilter('pageSize', event.target.value)}><option value="10">10</option><option value="25">25</option><option value="50">50</option></select></label>
                <button type="button" disabled={page <= 1 || loading} onClick={() => void loadLoads(page - 1, false)} aria-label="Previous loads page">&#8249;</button>
                <span>{total === 0 ? '0' : `${(page - 1) * Number(filters.pageSize) + 1}-${Math.min(page * Number(filters.pageSize), total)} of ${total}`}</span>
                <button type="button" disabled={page >= totalPages || loading} onClick={() => void loadLoads(page + 1, false)} aria-label="Next loads page">&#8250;</button></span>} />

            {viewMode !== 'list' ? <MarketplaceLoadMap loads={mapLoads} onQuote={(loadId) => { const target = loads.find((load) => load.id === loadId); if (target) openQuote(target); }} onDetails={(loadId) => { const target=loads.find(load=>load.id===loadId); if(companyAdmin&&target)openQuote(target); else {setViewMode('list');setExpanded((current)=>new Set(current).add(loadId));} }} /> : <div className="xdrive-cx-load-list">
              {visibleLoads.map((load) => {
                const isExpanded = expanded.has(load.id);
                const pickupWhen = cxSlotParts(load.pickup_datetime, load.pickup_time_slot);
                const deliveryWhen = cxSlotParts(load.delivery_datetime, load.delivery_time_slot || (!load.delivery_datetime ? 'ASAP' : null));
                const requestedVehicle = vehicleLabel(load);
                const notes = load.special_requirements || load.access_restrictions || '';
                return <CxLoadCard
                  key={load.id}
                  from={routeLabel(load.pickup_location, load.pickup_postcode)}
                  to={routeLabel(load.delivery_location, load.delivery_postcode)}
                  routeMeta={load.exchange_visibility === 'direct' ? <span className="xdrive-cx-load-card__direct">Direct invite</span> : null}
                  pickup={pickupWhen}
                  delivery={deliveryWhen}
                  band={descriptionLabel(load.jobDescription)}
                  posted={<>Posted by {load.posterName}</>}
                  postedAt={load.exchange_posted_at ? <>@ {cxWhen(load.exchange_posted_at)}</> : null}
                  loadId={load.id.slice(0, 8).toUpperCase()}
                  vehicle={requestedVehicle}
                  expanded={isExpanded}
                  freight={<>
                    <div><span>Dist:</span><strong>{load.journeyDistanceMiles != null ? `${load.journeyDistanceMiles.toFixed(1)} miles` : 'Not Supplied'}</strong></div>
                    <div><span>Weight:</span><strong>{load.weight_kg != null ? `${Number(load.weight_kg).toLocaleString()} kg` : 'Not Supplied'}</strong></div>
                    <div><span>Packaging:</span><strong>{load.pallets != null ? `${load.pallets} Pallet${load.pallets === 1 ? '' : 's'}` : load.requested_cargo_label || load.cargo_type?.replace(/_/g, ' ') || 'Not Supplied'}</strong></div>
                    <div><span>Dims:</span><strong>Not Supplied</strong></div>
                  </>}
                  commercial={<>
                    <div><span>Requested:</span><strong>{requestedVehicle}</strong></div>
                    <div><span>Payment Terms:</span><strong>{load.payment_terms || 'Not Supplied'}</strong></div>
                    <div><span>Hard copy POD:</span><strong>{load.hard_copy_pod || 'Not Supplied'}</strong></div>
                  </>}
                  notes={notes ? <><span>Load Notes:</span><strong>{notes}</strong></> : null}
                  footer={<>
                    <button type="button" className="xdrive-cx-load-footer__expander" onClick={() => setExpanded((current) => { const next = new Set(current); if (next.has(load.id)) next.delete(load.id); else next.add(load.id); return next; })} aria-label={isExpanded ? 'Collapse load' : 'Expand load'}>{isExpanded ? 'â–´' : 'â–¾'}</button>
                    {companyAdmin ? canQuoteLoad(load) ? <button type="button" className="xdrive-cx-load-footer__quote" onClick={()=>openQuote(load)}>Quote Now</button> : canCancelLoadQuote(load) ? <button type="button" className="xdrive-cx-quote-card__cancel" disabled={working} onClick={()=>openQuote(load)}>Cancel Quote</button> : null : !load.myBid || ['withdrawn','rejected','unsuccessful'].includes(load.myBid.status) ? <button type="button" className="xdrive-cx-load-footer__quote" onClick={()=>openQuote(load)}>Quote Now</button> : null}
                    <span className="xdrive-cx-load-footer__member">
                      <button className="xdrive-inline-link" type="button" onClick={() => companyAdmin ? openQuote(load) : setExpanded((current) => new Set(current).add(load.id))}>View Details</button>
                      {load.posterMemberCode ? <span> ({load.posterMemberCode})</span> : null}
                      <button className="xdrive-inline-link xdrive-cx-load-footer__company" type="button" onClick={() => setMemberTarget(load)}>{load.posterName}</button>
                      {load.posterPhone ? <a href={`tel:${load.posterPhone.replace(/\s+/g, '')}`}>{load.posterPhone}</a> : null}
                    </span>
                  </>}
                />;
              })}
              {!loading && visibleLoads.length === 0 && <div className="carrier-exchange-empty" style={{ minHeight: 52, padding: 10, display: 'grid', placeItems: 'center', textAlign: 'center', color: '#64748b', border: '1px solid #dbe2ea', background: '#fff' }}>No live loads match this search.</div>}
            </div>}
            <div hidden><span>Page {page} of {totalPages} · {total} results</span><div style={{ display: 'flex', gap: 4 }}><ActionButton tone="secondary" disabled={page <= 1 || loading} onClick={() => void loadLoads(page - 1, false)}>Previous</ActionButton><ActionButton tone="secondary" disabled={page >= totalPages || loading} onClick={() => void loadLoads(page + 1, false)}>Next</ActionButton></div></div>
          </main>
        </div>
      </>}
      </>}

      {tab === 'bids' && <div style={{display:'contents'}}>
      {companyAdmin ? <ExchangeRegister title="Quotes" description="Every quote you have submitted, the work you have won, and quotes that were unsuccessful or withdrawn."
        kpis={<ExchangeQuoteKpis metrics={exchangeQuoteMetrics(bids, companyId, Boolean(generatedAt) && !loading && total === bids.length)}/>}
        filters={<>
          <div className="xd-exchange-toolbar">
            <div className="xd-exchange-tabs" role="tablist" aria-label="Quote states">
              {([['submitted','Submitted'],['awarded','Won work'],['unsuccessful','Unsuccessful'],['archived','Archived'],['all','All Sent'],['lost','Lost'],['expired','Expired'],['received','Received']] as const).map(([id,label])=><button key={id} role="tab" type="button" aria-selected={quoteStateView===id} onClick={()=>{if(id==='received'&&!fixtureData){window.location.assign('/admin/bids');return;}setQuoteStateView(id);}}>{label}</button>)}
            </div>
            <div className="xd-exchange-search">
              <input aria-label="Search quotes by load, city or poster" placeholder="Load, city, poster..." value={quoteSearch} onChange={e=>setQuoteSearch(e.target.value)}/>
              <button className="xd-exchange-button" type="button" onClick={toggleAllVisibleQuotes} disabled={!visibleBids.length}>{allVisibleQuotesExpanded?'Collapse All Entries':'Expand All Entries'}</button>
            </div>
          </div>
          <details className="xd-exchange-filter-detail">
            <summary>Advanced filters</summary>
            <div className="xd-exchange-filter-grid">
              <label>Pickup Time Within:<select value={quoteFilters.pickupWithin} onChange={e=>setQuoteFilters(c=>({...c,pickupWithin:e.target.value as QuoteTimeWindow}))}>{QUOTE_TIME_WINDOWS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
              <label>Delivery Time Within:<select value={quoteFilters.deliveryWithin} onChange={e=>setQuoteFilters(c=>({...c,deliveryWithin:e.target.value as QuoteTimeWindow}))}>{QUOTE_TIME_WINDOWS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
              <label>Load ID / Ref<input value={quoteFilters.loadRef} placeholder="Load ID / ref" onChange={e=>setQuoteFilters(c=>({...c,loadRef:e.target.value}))}/></label>
              <label>Booked by:<select value={quoteFilters.bookedBy} onChange={e=>setQuoteFilters(c=>({...c,bookedBy:e.target.value}))}><option value="">Any</option>{quoteBookedByOptions.map(n=><option key={n}>{n}</option>)}</select></label>
              <div className="xd-exchange-search"><button className="xd-exchange-button" data-primary="true" type="button" onClick={()=>setAppliedQuoteFilters(quoteFilters)}>Search</button><button className="xd-exchange-button" type="button" onClick={()=>{setQuoteFilters(EMPTY_QUOTE_FILTERS);setAppliedQuoteFilters(EMPTY_QUOTE_FILTERS);setQuoteSearch('');}}>Clear</button></div>
            </div>
          </details>
        </>}>
        <div className="xd-exchange-scroll" tabIndex={0} aria-label="Quotes register">
          <table className="xd-exchange-table" aria-label="Marketplace quotes"><thead><tr><th>Load</th><th>Route</th><th className="xd-exchange-wide">Posted by</th><th className="xd-exchange-wide">Submitted</th><th>My quote</th><th className="xd-exchange-wide">vs budget</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{visibleBids.map(bid=>{
              const stage=companyAdminQuoteStage(bid);
              const expandedQuote=expandedQuotes.has(bid.id);
              const canCancel=bid.company_id===companyId && bid.status==='submitted' && ['submitted','viewed','shortlisted'].includes(stage);
              const amount=companyAdminBidAmount(bid);
              const budget=bid.job?.budget_amount==null || String(bid.job.budget_amount).trim()===''?null:Number(bid.job.budget_amount);
              const delta=amount!==null && budget!==null && Number.isFinite(budget) && budget>0 && (bid.currency||'GBP')===(bid.job?.currency||'GBP') ? (amount-budget)/budget*100 : null;
              const vehicle=bid.job?.requested_vehicle_label||bid.job?.vehicle_type?.replace(/_/g,' ')||'Not supplied';
              const pickup=cxSlotParts(bid.job?.pickup_datetime,bid.job?.pickup_time_slot);
              const delivery=cxSlotParts(bid.job?.delivery_datetime,bid.job?.delivery_time_slot);
              const notes=[bid.job?.load_details,bid.job?.special_requirements].filter(Boolean).join(' / ');
              return <Fragment key={bid.id}>
                <tr>
                  <td><strong>{bid.job_id.slice(0,8).toUpperCase()}</strong></td>
                  <td className="xd-route">{routeLabel(bid.job?.pickup_location,bid.job?.pickup_postcode)} {'\u2192'} {routeLabel(bid.job?.delivery_location,bid.job?.delivery_postcode)}<small>{vehicle}</small></td>
                  <td className="xd-exchange-wide">{bid.job?.posterName||'Marketplace member'}</td>
                  <td className="xd-exchange-wide">{when(bid.created_at)}</td>
                  <td><strong>{money(amount,bid.currency||'GBP')}</strong></td>
                  <td className="xd-exchange-wide">{delta===null?'Not supplied':`${delta>0?'+':''}${delta.toFixed(0)}%`}</td>
                  <td><ExchangeStatus status={stage}/></td>
                  <td><div className="xd-exchange-search">
                    <button className="xd-exchange-button" type="button" aria-expanded={expandedQuote} aria-label={expandedQuote?'Collapse quote':'Expand quote'} onClick={()=>setExpandedQuotes(current=>{const next=new Set(current);if(next.has(bid.id))next.delete(bid.id);else next.add(bid.id);return next;})}>{expandedQuote?'Hide':'Details'}</button>
                    {canCancel&&<button className="xd-exchange-button" data-danger="true" type="button" disabled={working} onClick={()=>void withdrawQuote(bid.id)}>Cancel Quote</button>}
                    {stage!=='archived'&&['accepted','unsuccessful','withdrawn','expired'].includes(stage)&&<button className="xd-exchange-button" type="button" disabled={working} onClick={()=>void updateQuoteLifecycle(bid.id,'archive_bidder')}>Archive</button>}
                    {stage==='archived'&&<button className="xd-exchange-button" type="button" disabled={working} onClick={()=>void updateQuoteLifecycle(bid.id,'unarchive_bidder')}>Restore</button>}
                  </div></td>
                </tr>
                {expandedQuote&&<tr><td colSpan={8}><div className="xd-exchange-detail">
                  <ExchangeField label="Collection">{pickup.primary} {pickup.meta}</ExchangeField><ExchangeField label="Delivery">{delivery.primary} {delivery.meta}</ExchangeField>
                  <ExchangeField label="Service">{cxQuoteServiceLabel(bid.job)}</ExchangeField><ExchangeField label="Posted at">{when(bid.job?.exchange_posted_at||bid.created_at)}</ExchangeField>
                  <ExchangeField label="Vehicle">{vehicle}</ExchangeField><ExchangeField label="Weight">{Number(bid.job?.weight_kg)>0?`${bid.job?.weight_kg} kg`:'Not supplied'}</ExchangeField>
                  <ExchangeField label="Packaging">{bid.job?.pallets?`${bid.job.pallets} pallets`:bid.job?.requested_cargo_label||bid.job?.cargo_type||'Not supplied'}</ExchangeField>
                  <ExchangeField label="Dimensions">{[bid.job?.length_cm,bid.job?.width_cm,bid.job?.height_cm].every(v=>Number(v)>0)?`${bid.job?.length_cm} x ${bid.job?.width_cm} x ${bid.job?.height_cm} cm`:'Not supplied'}</ExchangeField>
                  <ExchangeField label="Member">{bid.job?.posterName||'Marketplace member'} {bid.job?.posterMemberCode||''}</ExchangeField>
                  <ExchangeField label="Phone">{bid.job?.posterPhone?<a href={`tel:${bid.job.posterPhone.replace(/\s+/g,'')}`}>{bid.job.posterPhone}</a>:'Not supplied'}</ExchangeField>
                  <ExchangeField label="Load notes">{notes||'Not supplied'}</ExchangeField><ExchangeField label="Distance / ETA / rating">Not supplied</ExchangeField>
                  <button className="xd-exchange-button" type="button" onClick={()=>window.location.assign(`/admin/marketplace/directory?member=${encodeURIComponent(bid.job?.posterMemberCode||bid.job?.posterName||'')}`)}>View Details</button>
                  {stage==='accepted'&&<a className="xd-exchange-button" href="/admin/won-work">Won work</a>}
                </div></td></tr>}
              </Fragment>;
            })}</tbody>
          </table>
        </div>
        {loading?<p className="xd-exchange-empty" role="status">Loading quotes...</p>:!visibleBids.length&&<p className="xd-exchange-empty">{!generatedAt?'Quote data unavailable.':bids.length?'No quotes match the current state and search filters.':'No marketplace quotes have been submitted by this company.'}</p>}
      </ExchangeRegister> : <div className="xdrive-exchange-workspace-layout xdrive-admin-marketplace-identity" style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <aside className="carrier-exchange-rail" style={{ flex: '0 0 var(--ws-filter-rail-w, 196px)', width: 'var(--ws-filter-rail-w, 196px)', minWidth: 0, alignSelf: 'flex-start' }}>
          <Panel title="Search Panel">
            <div style={{ display: 'grid', gap: 6 }}>
              <label><span style={labelStyle}>Pickup Time Within:</span><select value={quoteFilters.pickupWithin} onChange={(event) => setQuoteFilters((current) => ({ ...current, pickupWithin: event.target.value as QuoteTimeWindow }))} style={{ ...fieldStyle, width: '100%' }}>{QUOTE_TIME_WINDOWS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label><span style={labelStyle}>Delivery Time Within:</span><select value={quoteFilters.deliveryWithin} onChange={(event) => setQuoteFilters((current) => ({ ...current, deliveryWithin: event.target.value as QuoteTimeWindow }))} style={{ ...fieldStyle, width: '100%' }}>{QUOTE_TIME_WINDOWS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label><span style={labelStyle}>Load ID / Ref</span><input value={quoteFilters.loadRef} onChange={(event) => setQuoteFilters((current) => ({ ...current, loadRef: event.target.value }))} placeholder="Load ID / ref" style={{ ...fieldStyle, width: '100%' }} /></label>
              <label><span style={labelStyle}>Booked by:</span><select value={quoteFilters.bookedBy} onChange={(event) => setQuoteFilters((current) => ({ ...current, bookedBy: event.target.value }))} style={{ ...fieldStyle, width: '100%' }}><option value="">Any</option>{quoteBookedByOptions.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
              <div className="cx-quote-search-actions"><ActionButton tone="success" onClick={() => setAppliedQuoteFilters(quoteFilters)}>Search</ActionButton><ActionButton tone="secondary" onClick={() => { setQuoteFilters(EMPTY_QUOTE_FILTERS); setAppliedQuoteFilters(EMPTY_QUOTE_FILTERS); }}>Clear</ActionButton></div>
            </div>
          </Panel>
        </aside>
        <main style={{ flex: '1 1 760px', minWidth: 0 }}>
          <OperationalRegisterHeader title={<h1>Quotes</h1>} summary={<span>{visibleBids.length} quotes in this view</span>} actions={<><button type="button" className="cx-expand-entries-control" onClick={toggleAllVisibleQuotes} disabled={!visibleBids.length}>{allVisibleQuotesExpanded ? 'Collapse All Entries' : 'Expand All Entries'}</button></>} tabs={<div className="carrier-exchange-secondary-tabs cx-quote-state-tabs" role="tablist" aria-label="Quote states">{([
            ...(companyAdmin ? [['all', 'All Sent'], ['awarded','Awarded'], ['lost','Lost'], ['expired','Expired']] as const : []),
            ['received', 'Received'],
            ['archived', 'Archived'],
            ['submitted', 'Submitted'],
            ['unsuccessful', 'Unsuccessful'],
          ] as const).map(([id, label]) => <button key={id} type="button" aria-selected={quoteStateView === id} onClick={() => { if(companyAdmin && id==='received' && !fixtureData){ window.location.assign('/admin/bids'); return; } setQuoteStateView(id); }} className={`carrier-exchange-tab${quoteStateView === id ? ' carrier-exchange-tab--active' : ''}`}>{label}</button>)}</div>} />
          <div className="xdrive-cx-quote-list">
            {visibleBids.map((bid) => {
              const expandedQuote = expandedQuotes.has(bid.id);
              const stage = companyAdmin ? companyAdminQuoteStage(bid) : bidStage(bid);
              const jobStatus = String(bid.job?.current_status ?? bid.job?.status ?? '').toLowerCase();
              const sold = stage === 'unsuccessful' || stage === 'accepted' || ['awarded', 'allocated', 'booked', 'in_progress', 'completed', 'delivered'].includes(jobStatus);
              const serviceLabel = cxQuoteServiceLabel(bid.job);
              const vehicle = bid.job?.requested_vehicle_label || bid.job?.vehicle_type?.replace(/_/g, ' ') || 'Vehicle not supplied';
              const pickupLabel = cxSlotParts(bid.job?.pickup_datetime, bid.job?.pickup_time_slot);
              const deliveryLabel = cxSlotParts(bid.job?.delivery_datetime, bid.job?.delivery_time_slot || (!bid.job?.delivery_datetime ? 'ASAP' : null));
              const loadNotes = [bid.job?.load_details, bid.job?.special_requirements].filter(Boolean).join(' · ');
              const quoteAmount = money(companyAdmin ? companyAdminBidAmount(bid) : bidAmount(bid), bid.currency || 'GBP');
              const activeQuote = ['submitted', 'viewed', 'shortlisted'].includes(stage) && (!companyAdmin || (bid.company_id === companyId && bid.status === 'submitted'));
              const footerState = stage === 'unsuccessful'
                ? `Your Quote was Unsuccessful ${quoteAmount}`
                : stage === 'accepted'
                  ? `Your Quote was Accepted ${quoteAmount}`
                  : stage === 'withdrawn'
                    ? `Quote Withdrawn ${quoteAmount}`
                    : stage === 'expired'
                      ? `Quote Expired ${quoteAmount}`
                      : stage === 'archived'
                        ? `Archived Quote ${quoteAmount}`
                        : `You Quoted ${quoteAmount} @ ${cxShortWhen(bid.created_at)}`;
              return <CxQuoteCard
                key={bid.id}
                routeFrom={routeLabel(bid.job?.pickup_location, bid.job?.pickup_postcode)}
                routeTo={routeLabel(bid.job?.delivery_location, bid.job?.delivery_postcode)}
                pickup={pickupLabel}
                delivery={deliveryLabel}
                band={serviceLabel}
                sold={sold}
                postedAt={<>@ {cxWhen(bid.job?.exchange_posted_at || bid.created_at)}</>}
                service={sold ? serviceLabel : <>Posted by {bid.job?.posterName || 'Marketplace member'}</>}
                loadId={bid.job_id.slice(0, 8).toUpperCase()}
                vehicle={vehicle}
                stage={stage}
                expanded={expandedQuote}
                expandedContent={<><div className="xdrive-cx-quote-card__freight"><div><span>Dist:</span><strong>Unknown</strong></div><div><span>Weight:</span><strong>{Number.isFinite(Number(bid.job?.weight_kg)) && Number(bid.job?.weight_kg) > 0 ? `${Number(bid.job?.weight_kg)} kg` : 'Not Supplied'}</strong></div><div><span>Packaging:</span><strong>{bid.job?.pallets ? `${bid.job.pallets} Pallet${bid.job.pallets === 1 ? '' : 's'}` : bid.job?.requested_cargo_label || bid.job?.cargo_type?.replace(/_/g, ' ') || 'Not Supplied'}</strong></div><div><span>Dims:</span><strong>{[bid.job?.length_cm, bid.job?.width_cm, bid.job?.height_cm].every((value) => Number(value) > 0) ? `${Number(bid.job?.length_cm)} x ${Number(bid.job?.width_cm)} x ${Number(bid.job?.height_cm)} cm` : 'Not Supplied'}</strong></div></div>{loadNotes ? <div className="xdrive-cx-quote-card__notes"><span>Load Notes:</span><strong>{loadNotes}</strong></div> : null}<div className="xdrive-cx-quote-table"><div className="xdrive-cx-quote-table__head"><span>Quote from Member</span><span>Vehicle</span><span>Rating</span><span>Phone</span><span>Created</span><span>Quote</span><span>ETA</span><span>Distance</span></div><div className="xdrive-cx-quote-table__row"><strong>{bid.job?.posterName || 'Marketplace member'}{bid.job?.posterMemberCode ? ` (${bid.job.posterMemberCode})` : ''}</strong><span>{vehicle}</span><span>—</span><span>{bid.job?.posterPhone || 'Not Supplied'}</span><span>{cxShortWhen(bid.created_at)}</span><strong>{quoteAmount}</strong><span>Not Supplied</span><span>Unknown</span></div></div></>}
                footer={<>
                  <button type="button" className="xdrive-cx-quote-card__expander" onClick={() => setExpandedQuotes((current) => { const next = new Set(current); if (next.has(bid.id)) next.delete(bid.id); else next.add(bid.id); return next; })} aria-label={expandedQuote ? 'Collapse quote' : 'Expand quote'}>{expandedQuote ? 'â–´' : 'â–¾'}</button>
                  {activeQuote ? <button type="button" className="xdrive-cx-quote-card__cancel" disabled={working} onClick={() => void withdrawQuote(bid.id)}>Cancel Quote</button> : null}
                  <span className={`xdrive-cx-quote-card__quote-state xdrive-cx-quote-card__quote-state--${stage}`}>{footerState}</span>
                  <span className="xdrive-cx-quote-card__member" style={{ marginLeft: 'auto' }}>
                    <button type="button" className="xdrive-inline-link" onClick={() => window.location.assign(`/admin/marketplace/directory?member=${encodeURIComponent(bid.job?.posterMemberCode || bid.job?.posterName || '')}`)}>View Details</button>
                    {bid.job?.posterMemberCode ? <span> ({bid.job.posterMemberCode})</span> : null}
                    <strong>{bid.job?.posterName || 'Marketplace member'}</strong>
                    {bid.job?.posterPhone ? <a href={`tel:${bid.job.posterPhone.replace(/\s+/g, '')}`}>{bid.job.posterPhone}</a> : null}
                  </span>
                  {stage !== 'archived' && ['accepted', 'unsuccessful', 'withdrawn', 'expired'].includes(stage) ? <button type="button" className="xdrive-inline-link" disabled={working} onClick={() => void updateQuoteLifecycle(bid.id, 'archive_bidder')}>Archive</button> : null}
                  {stage === 'archived' ? <button type="button" className="xdrive-inline-link" disabled={working} onClick={() => void updateQuoteLifecycle(bid.id, 'unarchive_bidder')}>Restore</button> : null}
                </>}
              />;
            })}
            {!loading && visibleBids.length === 0 && <div className="carrier-exchange-empty" style={{ minHeight: 52, padding: 10, display: 'grid', placeItems: 'center', textAlign: 'center', color: '#64748b', border: '1px solid #dbe2ea', background: '#fff' }}>{bids.length === 0 ? 'No marketplace quotes have been submitted by this company.' : 'No quotes match the current state and search filters.'}</div>}
          </div>
        </main>
      </div>}
      </div>}

      {tab === 'won' && companyAdmin && <HerculesWonWork rows={won} available={Boolean(companyId)&&wonLoadedFor===companyId&&Boolean(generatedAt)&&!loading&&!error&&total===won.length} loading={loading} onRefresh={()=>void loadListTab('won')} routeLabel={routeLabel} when={when} money={money}/>}
      {tab === 'won' && !companyAdmin && <div className="xdrive-exchange-workspace-layout" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
        <aside className="carrier-exchange-rail" style={{ flex: '0 0 var(--ws-filter-rail-w, 196px)', width: 'var(--ws-filter-rail-w, 196px)', minWidth: 0, alignSelf: 'flex-start' }}>
          <Panel title="Search Loads">
            <div style={{ display: 'grid', gap: 8 }}>
              <label><span style={labelStyle}>Load ID / Route / Member</span><input value={wonSearch} onChange={(event) => setWonSearch(event.target.value)} placeholder="Search won work" style={{ ...fieldStyle, width: '100%' }} /></label>
              <ActionButton tone="secondary" onClick={() => setWonSearch('')}>Clear</ActionButton>
            </div>
          </Panel>
        </aside>
        <main style={{ flex: '1 1 760px', minWidth: 0 }}>
        <Panel title="Won Work" description="Marketplace loads awarded to your company." flush>
        <OperationalTable<WonRow>
          columns={[
            { id: 'load', header: 'Load', cell: (job) => <strong>{job.id.slice(0, 8).toUpperCase()}</strong> },
            { id: 'route', header: 'Route', cell: (job) => <strong>{routeLabel(job.pickup_location, job.pickup_postcode)} â†’ {routeLabel(job.delivery_location, job.delivery_postcode)}</strong> },
            { id: 'member', header: 'Member', cell: (job) => <>{job.posterName || 'Marketplace member'}{job.posterMemberCode ? <div className="workspace-record-meta">ID {job.posterMemberCode}</div> : null}</> },
            { id: 'pickup', header: 'Pickup', cell: (job) => when(job.pickup_datetime) },
            { id: 'vehicle', header: 'Vehicle', cell: (job) => job.requested_vehicle_label || job.vehicle_type?.replace(/_/g, ' ') || '—' },
            { id: 'status', header: 'Status', semanticStatus: true, cell: (job) => workspaceJobOperationalLabel(job) },
            { id: 'budget', header: 'Budget', align: 'right', cell: (job) => money(job.budget_amount, job.currency || 'GBP') },
            { id: 'action', header: 'Action', isAction: true, align: 'right', cell: (job) => <ActionButton tone="secondary" onClick={() => window.location.assign(`/admin/jobs/${job.id}`)}>Open Job</ActionButton> },
          ]}
          rows={won.filter((job) => !wonSearch.trim() || [job.id, job.pickup_location, job.pickup_postcode, job.delivery_location, job.delivery_postcode, job.posterName, job.posterMemberCode].some((value) => String(value ?? '').toLowerCase().includes(wonSearch.trim().toLowerCase())))}
          getRowKey={(job) => job.id}
          loading={loading}
          empty={<div className="carrier-exchange-empty">No marketplace work has been awarded to this company yet.</div>}
        />
        </Panel>
        </main>
      </div>}

      <MarketplaceOperationalDialogs controller={controller}/>
    </PageFrame>
  );
}
