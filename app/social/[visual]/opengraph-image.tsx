import { ImageResponse } from 'next/og';
import { getCanonicalSiteOrigin } from '../../../lib/siteUrl';

export const runtime = 'edge';
export const alt = 'XDrive Logistics';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const BRAND_ORIGIN = getCanonicalSiteOrigin();
const BRAND_LOGO = `${BRAND_ORIGIN}/xdrive-logo-primary.png`;
const BRAND_MARK = `${BRAND_ORIGIN}/favicon.svg`;

const visuals: Record<string, { label: string; code: string; accent: string; motif: string }> = {
  platform: { label: 'Platform', code: 'PL', accent: '#F5A300', motif: 'POST · QUOTE · AWARD · POD' },
  broker: { label: 'Brokers', code: 'BR', accent: '#F5A300', motif: 'POST · COMPARE · AWARD' },
  customer: { label: 'Customers', code: 'CU', accent: '#FFFFFF', motif: 'REQUEST · VISIBILITY · POD' },
  driver: { label: 'Drivers', code: 'DR', accent: '#16A34A', motif: 'ASSIGNED · LIVE · DELIVERED' },
  carrier: { label: 'Carriers', code: 'CA', accent: '#F5A300', motif: 'CAPACITY · DISPATCH · POD' },
  'owner-driver': { label: 'Owner Drivers', code: 'OD', accent: '#F5A300', motif: 'FIND · QUOTE · RUN' },
  pricing: { label: 'Membership Pricing', code: '£', accent: '#F5A300', motif: 'FREE THROUGH 31 MAR 2027 · MONTHLY ROLLING AFTER' },
  operations: { label: 'Operations', code: 'OP', accent: '#FFFFFF', motif: 'ALLOCATE · TRACK · COMPLETE' },
  pod: { label: 'POD & Records', code: 'POD', accent: '#16A34A', motif: 'EVIDENCE · HISTORY · READY' },
  finance: { label: 'Finance', code: 'FN', accent: '#F5A300', motif: 'COMPLETE · INVOICE · FOLLOW UP' },
  access: { label: 'Early Access', code: 'EA', accent: '#F5A300', motif: 'APPLY · REVIEW · JOIN' },
  network: { label: 'Join XDrive', code: 'NX', accent: '#FFFFFF', motif: 'DRIVERS · CARRIERS · BROKERS · CUSTOMERS' },
};

const pricingPlans = [
  ['Owner Driver', '£29.99'],
  ['Customer / Shipper', '£29.99'],
  ['Small Carrier', '£59.99'],
  ['Broker', '£79.99'],
] as const;

function PricingPreview() {
  return (
    <div style={{ width: '1200px', height: '630px', display: 'flex', flexDirection: 'column', background: '#F4F6F8', color: '#1A1F2B', fontFamily: 'Arial,sans-serif' }}>
      <div style={{ height: '90px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 58px', background: '#fff', borderBottom: '1px solid #DDE5EF' }}>
        <img src={BRAND_LOGO} alt="XDrive Logistics" width="300" height="84" style={{ width: '300px', height: '84px', objectFit: 'contain' }} />
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', fontWeight: 900, color: '#0B2F6B' }}><span>Platform</span><span>Brokers</span><span>Couriers</span><span style={{ color: '#F5A300' }}>Pricing</span><span>Access</span></div>
      </div>

      <div style={{ height: '245px', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '34px 62px', background: 'linear-gradient(135deg,#0B2F6B 0%,#1D57D8 100%)', color: '#fff' }}>
        <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.16em', color: '#F5A300' }}>XDRIVE MEMBERSHIP</div>
        <div style={{ marginTop: '13px', fontSize: '52px', lineHeight: 1, fontWeight: 900, letterSpacing: '-0.035em' }}>Simple pricing. Free through 31 March 2027.</div>
        <div style={{ marginTop: '16px', fontSize: '18px', fontWeight: 700, color: '#F4F6F8' }}>No XDrive commission on job value. No XDrive booking fee. Monthly rolling after the free period.</div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '26px 48px 30px', background: 'linear-gradient(180deg,#FFFFFF 0%,#F4F6F8 100%)' }}>
        <div style={{ display: 'flex', gap: '14px' }}>
          {pricingPlans.map(([name, price]) => (
            <div key={name} style={{ flex: 1, minHeight: '190px', display: 'flex', flexDirection: 'column', borderRadius: '18px', border: '1px solid #F5A300', background: 'linear-gradient(135deg,#0B2F6B 0%,#1D57D8 100%)', padding: '18px', color: '#fff' }}>
              <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.11em', color: '#F5A300' }}>XDRIVE MEMBERSHIP</div>
              <div style={{ marginTop: '10px', fontSize: '20px', fontWeight: 900 }}>{name}</div>
              <div style={{ marginTop: '18px', fontSize: '31px', fontWeight: 900 }}>{price}<span style={{ marginLeft: '6px', fontSize: '11px', color: '#F4F6F8' }}>/ month + VAT</span></div>
              <div style={{ marginTop: '14px', display: 'flex', alignSelf: 'flex-start', borderRadius: '999px', border: '1px solid rgba(245,163,0,.45)', background: 'rgba(245,163,0,.10)', padding: '6px 9px', fontSize: '10px', fontWeight: 900, color: '#F5A300' }}>Free through 31 March 2027</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ visual: string }> }) {
  const { visual: key } = await params;

  if (key === 'pricing') {
    return new ImageResponse(<PricingPreview />, { width: 1200, height: 630 });
  }

  const visual = visuals[key] || visuals.platform;
  return new ImageResponse(
    <div style={{ width: '1200px', height: '630px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 70px', background: 'linear-gradient(135deg,#0B2F6B 0%,#1D57D8 100%)', color: '#fff', fontFamily: 'Arial,sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <img src={BRAND_MARK} alt="" width="72" height="72" style={{ width: '72px', height: '72px', borderRadius: '18px' }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}><div style={{ fontSize: '32px', fontWeight: 900 }}>XDrive Logistics</div><div style={{ marginTop: '5px', fontSize: '18px', color: '#F4F6F8' }}>Courier & Freight Exchange Platform</div></div>
        </div>
        <div style={{ fontSize: '17px', fontWeight: 900, color: '#F5A300' }}>XDRIVELOGISTICS.CO.UK</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '760px' }}><div style={{ fontSize: '19px', fontWeight: 900, color: visual.accent, letterSpacing: '0.1em' }}>{visual.label.toUpperCase()}</div><div style={{ marginTop: '18px', fontSize: '62px', lineHeight: 1.02, fontWeight: 900, letterSpacing: '-0.035em' }}>{`XDrive for ${visual.label}`}</div><div style={{ marginTop: '22px', fontSize: '20px', fontWeight: 800, color: '#F4F6F8' }}>{visual.motif}</div></div>
        <div style={{ width: '230px', height: '230px', borderRadius: '42px', border: `3px solid ${visual.accent}`, background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: visual.code.length > 2 ? '54px' : '78px', fontWeight: 900, color: visual.accent }}>{visual.code}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,.18)', paddingTop: '22px', fontSize: '19px', fontWeight: 800, color: '#F4F6F8' }}><div>Move Freight. Manage Operations. Grow Your Network.</div><div>XDrive Logistics Ltd · UK</div></div>
    </div>,
    { width: 1200, height: 630 },
  );
}
