/** Presentation labels only. These do not alter stored classifications or approve evidence. */
const labels: Record<string, string> = {
  mot: 'MOT',
  driving_licence: 'Driving Licence',
  driving_license: 'Driving Licence',
  motor_insurance: 'Motor Insurance',
  vehicle_insurance: 'Motor Insurance',
  goods_in_transit: 'Goods in Transit & Liability Insurance',
  public_liability: 'Public Liability',
  motor_fleet_insurance: 'Motor Fleet Insurance',
  hire_and_reward: 'Hire & Reward',
  hire_reward: 'Hire & Reward',
  operator_licence: 'Operator Licence',
  passport: 'Passport',
  id_card: 'Identity Card',
  right_to_work: 'Right to Work',
  road_tax: 'Road Tax',
};

export function documentLabel(value: string, family?: string): string {
  const key = value.trim().toLowerCase().replace(/[ -]+/g, '_');
  if (!key) return 'Document';
  if (key === 'insurance') return family === 'vehicle' ? 'Motor Insurance' : 'Insurance (category not specified)';
  if (key === 'goods_vehicle_test') return 'Goods Vehicle Test (historical classification)';
  return labels[key] ?? value.trim().replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

// Validated stored categories; MOT and historical goods-vehicle tests are not insurance.
export const insuranceDocumentFilter = 'doc_type.ilike.%insurance%,doc_type.eq.goods_in_transit,doc_type.eq.public_liability';
/** Safe known type aliases for the commercial labels shown in this workspace. */
export function documentTypesMatchingSearch(tokens: string[], family: string): string[] {
  return [...Object.keys(labels), 'insurance', 'goods_vehicle_test'].filter(type => {
    const label = documentLabel(type, family).toLowerCase();
    return tokens.every(token => label.includes(token));
  });
}