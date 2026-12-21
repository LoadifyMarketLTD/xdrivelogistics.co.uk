'use client';
import WorkspaceRestrictionBanner from './WorkspaceRestrictionBanner';
import { companyAdminQuoteStage, companyAdminBidAmount } from './companyAdminQuotePolicy';
import MarketplaceQuoteNowDialog from './MarketplaceQuoteNowDialog';
import { MemberProfileOverlay } from './MemberProfile';
import { ActionButton, AlertBanner } from './WorkspaceUI';
import { type QuoteExtraKind, QUOTE_EXTRA_OPTIONS, money, cxWhen, vehicleLabel, vehicleImageSrc, routeLabel, loadTypeLabel, descriptionLabel } from "./useCompanyMarketplaceController";
import type { MarketplaceController } from "./useCompanyMarketplaceController";
export default function MarketplaceOperationalDialogs({controller}:{controller:MarketplaceController}) {
const { user, companyAdmin, companyId, error, memberTarget, setMemberTarget, bidTarget, setBidTarget, quoteAmount, setQuoteAmount, quoteMessage, setQuoteMessage, quoteCurrency, setQuoteCurrency, quoteVehicles, quoteVehiclesLoading, quoteVehicleId, setQuoteVehicleId, quoteExtras, setQuoteExtras, working, canQuoteLoad, canCancelLoadQuote, submitQuote, withdrawQuote, quoteExtrasTotal, quoteTotal, quoteCurrencySymbol, selectedQuoteVehicle } = controller;
return <>{memberTarget?.company_id && <MemberProfileOverlay companyId={memberTarget.company_id} onClose={() => setMemberTarget(null)} />}

      {bidTarget && <MarketplaceQuoteNowDialog
        target={{
          id: bidTarget.id,
          ...(companyAdmin ? { companyId: bidTarget.company_id, reference: bidTarget.booking_reference || bidTarget.id, pickupDate: bidTarget.pickup_datetime ? new Date(bidTarget.pickup_datetime).toLocaleDateString('en-GB',{timeZone:'Europe/London'}) : null, deliveryDate: bidTarget.delivery_datetime ? new Date(bidTarget.delivery_datetime).toLocaleDateString('en-GB',{timeZone:'Europe/London'}) : null, pickupStart: bidTarget.pickup_time_slot, deliveryTime: bidTarget.delivery_time_slot, pallets: bidTarget.pallets, weight: bidTarget.weight_kg == null ? null : String(bidTarget.weight_kg)+' kg', cargo: bidTarget.requested_cargo_label || bidTarget.cargo_type, service: loadTypeLabel(bidTarget.loadType), notes: [descriptionLabel(bidTarget.jobDescription),bidTarget.special_requirements,bidTarget.access_restrictions].filter(Boolean).join('\n'), paymentTerms: bidTarget.payment_terms, hardPod: bidTarget.hard_copy_pod, distanceMiles: bidTarget.journeyDistanceMiles } : {}),
          memberName: bidTarget.posterName,
          memberCode: bidTarget.posterMemberCode,
          requestedVehicle: vehicleLabel(bidTarget),
          pickup: companyAdmin ? routeLabel(bidTarget.pickup_location,bidTarget.pickup_postcode) : `${routeLabel(bidTarget.pickup_location, bidTarget.pickup_postcode)}, GB`,
          delivery: companyAdmin ? routeLabel(bidTarget.delivery_location,bidTarget.delivery_postcode) : `${routeLabel(bidTarget.delivery_location, bidTarget.delivery_postcode)}, GB`,
          pickupWhen: cxWhen(bidTarget.pickup_datetime),
          deliveryWhen: bidTarget.delivery_datetime ? cxWhen(bidTarget.delivery_datetime) : 'ASAP',
        }}
        working={working}
        draftOwnerId={companyAdmin && companyId && user?.id ? companyId+':'+user.id : null}
        readOnlyContent={companyAdmin && !canQuoteLoad(bidTarget) ? <div><h3>Existing quotation</h3>{error&&<AlertBanner tone="danger">{error}</AlertBanner>}<p>{bidTarget.myBid ? money(companyAdminBidAmount(bidTarget.myBid),bidTarget.myBid.currency||'GBP')+' — '+companyAdminQuoteStage(bidTarget.myBid) : 'This load is not available for quoting.'}</p>{canCancelLoadQuote(bidTarget)&&bidTarget.myBid&&<ActionButton tone="danger" disabled={working} onClick={()=>void withdrawQuote(bidTarget.myBid!.id)}>Confirm Cancel Quote</ActionButton>}<ActionButton tone="secondary" disabled={working} onClick={()=>setBidTarget(null)}>Close</ActionButton></div> : undefined}
        errorContent={error ? <div className="xdrive-quote-modal__error"><AlertBanner tone="danger">{error}</AlertBanner><WorkspaceRestrictionBanner companyId={companyId} operation="quote" inline /></div> : null}
        vehicleValue={quoteVehicleId}
        vehicleOptions={quoteVehicles.map((vehicle) => ({
          value: vehicle.id,
          label: [vehicle.reg_plate, vehicle.make, vehicle.model, vehicle.type?.replace(/_/g, ' ')].filter(Boolean).join(' · '),
        }))}
        vehicleLoading={quoteVehiclesLoading}
        onVehicleChange={setQuoteVehicleId}
        selectedVehicleImageSrc={selectedQuoteVehicle ? vehicleImageSrc(selectedQuoteVehicle.type ?? vehicleLabel(bidTarget)) : null}
        currencyValue={quoteCurrency}
        currencyOptions={[
          { value: 'GBP', label: 'GBP - Pounds' },
          { value: 'EUR', label: 'EUR - Euro' },
          { value: 'USD', label: 'USD - US Dollars' },
        ]}
        onCurrencyChange={(value) => setQuoteCurrency(value as 'GBP' | 'EUR' | 'USD')}
        currencySymbol={quoteCurrencySymbol}
        amount={quoteAmount}
        onAmountChange={setQuoteAmount}
        extras={quoteExtras}
        extraOptions={QUOTE_EXTRA_OPTIONS}
        onAddExtra={() => setQuoteExtras((current) => [...current, { id: `${Date.now()}-${current.length}`, kind: 'congestion', amount: '' }])}
        onExtraKindChange={(id, kind) => setQuoteExtras((current) => current.map((item) => item.id === id ? { ...item, kind: kind as QuoteExtraKind } : item))}
        onExtraAmountChange={(id, amount) => setQuoteExtras((current) => current.map((item) => item.id === id ? { ...item, amount } : item))}
        onRemoveExtra={(id) => setQuoteExtras((current) => current.filter((item) => item.id !== id))}
        onRestoreExtras={(restored) => setQuoteExtras(restored.map(extra => ({ ...extra, kind: extra.kind as QuoteExtraKind })))}
        total={quoteTotal}
        extrasTotal={quoteExtrasTotal}
        message={quoteMessage}
        onMessageChange={setQuoteMessage}
        onClose={() => setBidTarget(null)}
        onSubmit={(meta) => void submitQuote(meta)}
      />}
    </>;
}
