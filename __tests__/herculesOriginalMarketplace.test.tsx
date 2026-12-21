import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MarketplacePage, { marketplacePageFilter, type MarketplaceCard } from '../app/components/workspace/hercules/original/routes/_app/marketplace';

const now = Date.parse('2026-12-21T10:00:00Z');
const load: MarketplaceCard = {
  id:'job-1', reference:'REAL-REF', origin:'Blackburn', destination:'London',
  region:'BB', vehicleType:'Luton', cargo:'Pallets', postedBy:'Member A',
  collectionAt:'2026-12-21T12:00:00Z', collectionLabel:'12:00', weight:'500 kg',
  distance:'210 mi loaded', budget:'£123.45', privateLabel:null, urgent:false, quoted:false,
};
describe('Hercules original marketplace production adapter',()=>{
  it('filters by actual search terms, region and vehicle',()=>{
    expect(marketplacePageFilter(load,'live','pallet','BB','Luton','any',now)).toBe(true);
    expect(marketplacePageFilter(load,'live','secret','all','all','any',now)).toBe(false);
    expect(marketplacePageFilter(load,'live','','SW','all','any',now)).toBe(false);
    expect(marketplacePageFilter(load,'live','','all','Artic','any',now)).toBe(false);
  });
  it('uses explicit ASAP, private and own quote states without inventing records',()=>{
    expect(marketplacePageFilter(load,'urgent','','all','all','any',now)).toBe(false);
    expect(marketplacePageFilter({...load,urgent:true},'urgent','','all','all','any',now)).toBe(true);
    expect(marketplacePageFilter({...load,privateLabel:'Direct invite'},'private','','all','all','any',now)).toBe(true);
    expect(marketplacePageFilter(load,'quoted_by_me','','all','all','any',now)).toBe(false);
    expect(marketplacePageFilter({...load,quoted:true},'quoted_by_me','','all','all','any',now)).toBe(true);
  });
  it('date windows reject expired and invalid timestamps',()=>{
    expect(marketplacePageFilter(load,'live','','all','all','today',now)).toBe(true);
    expect(marketplacePageFilter(load,'live','','all','all','tomorrow',now)).toBe(false);
    expect(marketplacePageFilter({...load,collectionAt:'2026-12-22T12:00:00Z'},'live','','all','all','tomorrow',now)).toBe(true);
    expect(marketplacePageFilter({...load,collectionAt:null},'live','','all','all','week',now)).toBe(false);
    expect(marketplacePageFilter({...load,collectionAt:'2026-12-20T12:00:00Z'},'live','','all','all','today',now)).toBe(false);
  });
  it('renders original page with authorized input and retains commercial control slots',()=>{
    const html=renderToStaticMarkup(createElement(MarketplacePage,{
      live:[load], total:50, complete:false, loaded:true, loading:false, postedValue:'£123.45', canPost:false,
      onPost:()=>{}, onOpen:()=>{}, details:id=>createElement('span',null,'Details '+id),
      controls:'Map controls',advanced:'Server search filters',pagination:'Next page',map:null,
    }));
    for(const value of ['Find Loads','REAL-REF','Blackburn','London','123.45','Details job-1','Map controls','Server search filters','Next page','Unavailable','Quick filters apply to this page'])expect(html).toContain(value);
    expect(html).not.toContain('>Post load<');
  });
});