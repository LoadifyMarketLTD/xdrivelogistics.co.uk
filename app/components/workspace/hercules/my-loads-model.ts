/** XDrive My loads: only the authenticated company's own records. Assigned / awarded
 * carrier jobs owned by another company are not part of the shipper load register. */
export function ownedCompanyLoads<T extends {companyId:string}>(rows:readonly T[],activeCompanyId:string|null|undefined):T[]{
 return activeCompanyId?rows.filter(row=>row.companyId===activeCompanyId):[];
}

/** Customer actions retain the authoritative operational semantics after visual replacement. */
export function customerLoadActions(stage: string, submittedQuotes: number, awardedCarrierId?: string | null) {
  return {
    detailLabel: stage === 'open' ? 'Details' : 'Open booking',
    reviewQuotesHref: submittedQuotes > 0 && !awardedCarrierId ? '/customer/quotes' : null,
  } as const;
}