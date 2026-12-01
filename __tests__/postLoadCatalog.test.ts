import { describe, expect, it } from 'vitest';
import { POST_LOAD_VEHICLES, POST_LOAD_CARGO, POST_LOAD_FREIGHT, normalizeFreightRequirements, postingFreightRequirements, freightHandlingFlags } from '../lib/postLoadCatalog';
import { VEHICLE_GROUPS, labelToVehicleType, labelToCargoType } from '../lib/vehicleTypes';
import { quoteSafeRequirementFlags, publicQuoteNotes } from '../app/api/driver/_lib/marketplacePublic';

describe('Post Load shared catalog and privacy', () => {
  it('round-trips every offered vehicle to its canonical slug', () => {
    expect(new Set(POST_LOAD_VEHICLES).size).toBe(POST_LOAD_VEHICLES.length);
    for (const [, options] of VEHICLE_GROUPS) for (const [label, slug] of options) {
      expect(POST_LOAD_VEHICLES).toContain(label);
      expect(labelToVehicleType(label)).toBe(slug);
    }
    expect(labelToVehicleType('Motorbike')).toBe('motorbike');
    expect(labelToVehicleType('Car')).toBe('car');
    expect(POST_LOAD_CARGO).toContain('Equipment');
    expect(labelToCargoType('Equipment')).toBe('equipment');
  });
  it('round-trips all freight options, removing duplicate and invalid values', () => {
    const requirements = [...POST_LOAD_FREIGHT, 'ADR', 'Private gate code 9999'];
    expect(normalizeFreightRequirements(requirements)).toEqual([...POST_LOAD_FREIGHT]);
    const details = { freightRequirements: requirements, publicQuoteNotes: 'Pallets', stopContacts: [{ email: 'private@example.test', notes: 'private gate code' }] };
    expect(postingFreightRequirements(details)).toEqual([...POST_LOAD_FREIGHT]);
    expect(postingFreightRequirements(JSON.stringify(details))).toEqual([...POST_LOAD_FREIGHT]);
    expect(quoteSafeRequirementFlags({load_details: JSON.stringify(details)})).toEqual([...POST_LOAD_FREIGHT]);
    expect(publicQuoteNotes(JSON.stringify(details))).toBe('Pallets');
    expect(quoteSafeRequirementFlags({special_requirements: 'Freight: FORS Silver, private notes, Freight: Fake'})).toEqual(['FORS Silver']);
  });
  it('derives handling flags on the server without relying on the client', () => {
    expect(freightHandlingFlags(['ADR', 'Fragile', 'Refrigerated / Chilled'])).toEqual({adr:true, fragile:true, temperatureControlled:true});
    expect(freightHandlingFlags([], {adr:true})).toEqual({adr:true, fragile:false, temperatureControlled:false});
    expect(freightHandlingFlags(['Ambient'])).toEqual({adr:false, fragile:false, temperatureControlled:false});
  });
});
