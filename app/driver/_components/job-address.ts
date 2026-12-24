/** Display only: never changes the original job or its reference fields. */
export function ownerJobAddress(address: string | null | undefined, postcode: string | null | undefined): string {
  const a = address?.trim() ?? '';
  const p = postcode?.trim() ?? '';
  const normal = (value:string) => value.toUpperCase().replace(/\s+/g,'');
  if (!p) return a || 'Not supplied';
  if (!a) return p;
  const parts = a.split(',').map(value=>value.trim()).filter(Boolean);
  let seen=false;
  const unique=parts.filter(part=>{if(normal(part)!==normal(p))return true;if(seen)return false;seen=true;return true;});
  const clean=unique.join(', ');
  return seen || normal(clean).endsWith(normal(p)) ? clean : clean+', '+p;
}

/** Presentation-only locality, excluding country and postcode tokens. */
export function ownerJobArea(address: string | null | undefined, postcode: string | null | undefined): string {
  const p=(postcode??'').trim().toUpperCase();
  const outcode=p.replace(/\s+/g,'').replace(/\d[A-Z]{2}$/,'');
  const parts=(address??'').split(',').map(x=>x.trim()).filter(Boolean);
  const locality=parts.reverse().map(part=>part.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi,'').trim()).find(part=>part&&!/^(GB|UK|UNITED KINGDOM|GREAT BRITAIN|ENGLAND|SCOTLAND|WALES|NORTHERN IRELAND)$/i.test(part));
  const name=locality?.toUpperCase();
  return name ? (outcode&&!name.endsWith(outcode)?name+' '+outcode:name) : outcode||'Location not supplied';
}
