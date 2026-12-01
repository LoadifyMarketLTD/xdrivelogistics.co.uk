import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildStopContacts, readStopContact, readStopContacts, stopContactFields } from '../lib/postLoadStopContacts';
import { quoteSafeRequirementFlags, publicQuoteNotes } from '../app/api/driver/_lib/marketplacePublic';
import { buildJobOperationalPresentation } from '../app/api/driver/mobile/jobOperationalPresentation';

describe('private per-stop contact contract', () => {
  const input = { collectionCompany:'Warehouse A', collectionEmail:'a@example.test', collectionContactNotes:'Gate A', deliveryCompany:'Warehouse B', deliveryEmail:'b@example.test', deliveryContactNotes:'Gate B', additionalStops:[{company:'Crossdock', email:'c@example.test',contactNotes:'Gate C'}] };
  it('stores independently scoped collection, additional and delivery contacts', () => {
    const contacts = buildStopContacts(input);
    expect(contacts.map(c=>c.sequence)).toEqual([1,2,3]);
    const raw = JSON.stringify({stopContacts:contacts});
    expect(readStopContact(raw,1)).toMatchObject({company:'Warehouse A',email:'a@example.test',contactNotes:'Gate A'});
    expect(readStopContact(raw,2)).toMatchObject({company:'Crossdock',email:'c@example.test',contactNotes:'Gate C'});
    expect(readStopContact(raw,3)).toMatchObject({company:'Warehouse B',email:'b@example.test',contactNotes:'Gate B'});
    expect(readStopContact(raw,4)).toEqual({company:null,email:null,contactNotes:null});
  });
  it('supports two-stop bookings without modifying the legacy stop lifecycle', () => {
    const raw = JSON.stringify({stopContacts:buildStopContacts({...input,additionalStops:[]})});
    const result = buildJobOperationalPresentation({id:'test',load_details:raw});
    expect(result.legacyStops[0]).toMatchObject({company:'Warehouse A',contactEmail:'a@example.test',contactNotes:'Gate A'});
    expect(result.legacyStops[1]).toMatchObject({company:'Warehouse B',contactEmail:'b@example.test',contactNotes:'Gate B'});
  });
  it('uses the final delivery contact in the legacy fallback for a multi-stop route', () => {
    const result = buildJobOperationalPresentation({id:'test',load_details:JSON.stringify({stopContacts:buildStopContacts(input)})});
    expect(result.legacyStops[1]).toMatchObject({company:'Warehouse B',contactEmail:'b@example.test',contactNotes:'Gate B'});
  });
  it('preserves order when the form moves a stop and never shares a contact across stops', () => {
    const stops=[{company:'C',email:'c@example.test'},{company:'D',email:'d@example.test'}];
    expect(buildStopContacts({...input,additionalStops:[...stops].reverse()}).map(v=>v.email)).toEqual(['a@example.test','d@example.test','c@example.test','b@example.test']);
  });
  it('validates email and field size, allowing older clients and blank optional fields', () => {
    const schema=z.object(stopContactFields);
    expect(schema.safeParse({email:'not-an-email'}).success).toBe(false);
    expect(schema.safeParse({company:'x'.repeat(201)}).success).toBe(false);
    expect(schema.safeParse({contactNotes:'x'.repeat(2001)}).success).toBe(false);
    expect(schema.safeParse({email:''}).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(true);
  });
  it('never projects private contact metadata to quote-safe marketplace fields', () => {
    const raw=JSON.stringify({stopContacts:buildStopContacts(input),freightRequirements:['FORS Gold'],publicQuoteNotes:'Pallets'});
    expect(quoteSafeRequirementFlags({load_details:raw})).toEqual(['FORS Gold']);
    expect(publicQuoteNotes(raw)).toBe('Pallets');
    expect(readStopContacts('old notes')).toEqual([]);
    expect(readStopContacts({stopContacts:[null,{sequence:0,company:'bad'},{sequence:11,email:'bad'}]})).toEqual([]);
  });
});
