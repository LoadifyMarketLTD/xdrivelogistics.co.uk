'use client';

import { useEffect, useRef, useState, useId } from 'react';
import { townFromPostingAddress, validPostingTown } from '../../../lib/loadPostingTown';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { Textarea } from './hercules/original/components/ui/textarea';

export const normalizeOperationalPostcode = (value: string) => {
  const compact = value.toUpperCase().replace(/\s+/g, '').trim();
  return compact.length > 3 ? `${compact.slice(0, -3)} ${compact.slice(-3)}` : compact;
};
const isFullUkPostcode = (value: string) => /^(GIR 0AA|(?:[A-Z]{1,2}\d[A-Z\d]?|[A-Z]{1,2}\d{1,2}) \d[A-Z]{2})$/i.test(normalizeOperationalPostcode(value));

export const operationalAddressSuggestionLabel = (address: string, postcode: string) => {
  const query = postcode.trim().toUpperCase().replace(/\s+/g, '');
  const validQuery = isFullUkPostcode(query) ? normalizeOperationalPostcode(query) : /^[A-Z]{1,2}\d[A-Z\d]?$/.test(query) ? query : '';
  const parts = [...address.split(',').map(part => part.trim()), validQuery, 'GB'];
  const seen = new Set<string>();
  return parts.filter(part => {
    const key = part.toUpperCase().replace(/\s/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(', ');
};

export default function PostcodeAddressField({
  postcode,
  address,
  onAddress,
  onTown,
  onPostcodeResolved,
  error,
}: {
  postcode: string;
  address: string;
  onAddress: (value: string) => void;
  onTown?: (value: string) => void;
  onPostcodeResolved?: (value: string) => void;
  error?: string;
}) {
  const onAddressRef = useRef(onAddress);
  const onTownRef = useRef(onTown);
  const addressRef = useRef(address);
  const addressPostcodeRef = useRef({ address, postcode: normalizeOperationalPostcode(postcode) });
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [towns,setTowns]=useState<Record<string,string>>({});
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const listId = useId();
  const [lookupComplete, setLookupComplete] = useState(false);
  const [postcodeFound, setPostcodeFound] = useState<boolean | null>(null);

  useEffect(() => {
    onAddressRef.current = onAddress;
  }, [onAddress]);

  useEffect(() => {
    onTownRef.current = onTown;
  }, [onTown]);

  useEffect(() => {
    addressRef.current = address;
    if (addressPostcodeRef.current.address !== address) {
      addressPostcodeRef.current = { address, postcode: normalizeOperationalPostcode(postcode) };
    }
  }, [address, postcode]);

  // Town resolution must not depend on finding or selecting a street address.
  useEffect(() => {
    const normalized = normalizeOperationalPostcode(postcode);
    if (!onTownRef.current || !isFullUkPostcode(normalized)) return;
    const controller = new AbortController();
    let retryTimer: number | undefined;
    const resolveTown = async (attempt: number) => {
      try {
        const response = await fetch('/api/location/postcode-area?' + new URLSearchParams({ q: normalized, town: '1' }), {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        const payload = await response.json() as { town?: string | null };
        if (controller.signal.aborted) return;
        if (response.ok && payload.town && validPostingTown(payload.town)) {
          onTownRef.current?.(payload.town);
          return;
        }
        if (response.status === 404 || response.status === 400) return;
      } catch { if (controller.signal.aborted) return; }
      if (attempt === 0) retryTimer = window.setTimeout(() => void resolveTown(1), 750);
    };
    const timer = window.setTimeout(() => void resolveTown(0), 180);
    return () => { controller.abort(); window.clearTimeout(timer); window.clearTimeout(retryTimer); };
  }, [postcode]);

  useEffect(() => {
    const normalized = normalizeOperationalPostcode(postcode);
    setSuggestions([]);
    setTowns({});
    setOpen(false);
    setActiveSuggestion(-1);
    setLookupComplete(false);
    setPostcodeFound(null);

    if (postcode.replace(/\s/g, "").length < 3) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const token = readRouteAuthAccessToken();
        if (!token) return;

        const params = isFullUkPostcode(normalized) ? new URLSearchParams({postcode:normalized}) : new URLSearchParams({q:postcode.trim()});
        const response = await fetch(`/api/location/postcode-addresses?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
        });
        if (!response.ok) {
          if (!cancelled) setLookupComplete(true);
          return;
        }

        const payload = await response.json() as { suggestions?: unknown; towns?: Record<string,string>; configured?: boolean; provider?: string | null; postcodeFound?: boolean | null };
        if (payload.configured === false) return;

        const expected = normalized.replace(/\s/g, '').toUpperCase();
        const verifiedExactProvider = isFullUkPostcode(normalized) && ['ideal-postcodes', 'getaddress'].includes(payload.provider || '');
        const next = Array.isArray(payload.suggestions)
          ? payload.suggestions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).filter(item => { const matches=item.toUpperCase().match(/\b(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})\b/g) || []; return matches.some(match=>match.replace(/\s/g,'').startsWith(expected)) || (verifiedExactProvider && matches.length === 0); })
          : [];
        if (cancelled) return;

        setSuggestions(next);
        setTowns(payload.towns ?? {});
        setPostcodeFound(payload.postcodeFound ?? null);
        setLookupComplete(true);
        // Auto-resolve only when every suggestion agrees on the same verified town.
        // Never mistake administrative districts such as London Borough of Bexley for a post town.
        const candidates = next.map(label => {
          const supplied = payload.towns?.[label]?.trim();
          if (supplied && validPostingTown(supplied)) return supplied;
          const parts = label.split(',').map(part => part.trim());
          const postcodeIndex = parts.findIndex(part => isFullUkPostcode(part));
          const candidate = postcodeIndex >= 2 ? parts[postcodeIndex - 1] : '';
          return validPostingTown(candidate) ? candidate : '';
        });
        const resolved = candidates.length > 0 && candidates.every(town => town && town.toLowerCase() === candidates[0].toLowerCase()) ? candidates[0] : '';
        const sourceTown = addressPostcodeRef.current.postcode === normalized ? townFromPostingAddress(addressRef.current, normalized) : '';
        if ((sourceTown || resolved) && isFullUkPostcode(normalized)) onTownRef.current?.(sourceTown || resolved);
        if (isFullUkPostcode(normalized) && !addressRef.current.trim() && next.length === 1) {
          onAddressRef.current(next[0]);
          const confirmedTown=payload.towns?.[next[0]];
          if (confirmedTown && validPostingTown(confirmedTown)) onTownRef.current?.(confirmedTown);
          setOpen(false);
        } else {
          setOpen(next.length > 0);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
          setTowns({});
          setOpen(false);
          setLookupComplete(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [postcode]);

  const query = address.trim().toLocaleLowerCase('en-GB');
  const visibleSuggestions = suggestions.filter((suggestion) => {
    const normalizedSuggestion = suggestion.toLocaleLowerCase('en-GB');
    if (normalizedSuggestion === query) return false;
    return !query || normalizedSuggestion.includes(query);
  });

    const chooseSuggestion = (suggestion: string) => {
    if (isFullUkPostcode(suggestion)) {
    onPostcodeResolved?.(normalizeOperationalPostcode(suggestion));
    setOpen(false);
    return;
    }
    onAddress(suggestion);
    const found = suggestion.match(/\b(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})\b/i);
    if (found) onPostcodeResolved?.(normalizeOperationalPostcode(found[0]));
    const town=townFromPostingAddress(suggestion, found?.[0] ?? postcode) || towns[suggestion];
    if(town && validPostingTown(town)) onTown?.(town);
    setOpen(false);
  };

  return (
    <label className="relative grid gap-2 text-sm font-medium">Address *
      <Textarea
        className="min-h-24 resize-y"
        aria-invalid={error ? 'true' : undefined}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeSuggestion >= 0 && activeSuggestion < visibleSuggestions.length ? listId+'-'+activeSuggestion : undefined}
        onKeyDown={event=>{
          if(event.key==='Escape'){setOpen(false);setActiveSuggestion(-1);return;}
          if(!open||!visibleSuggestions.length)return;
          if(event.key==='ArrowDown'){event.preventDefault();setActiveSuggestion(i=>Math.min(i+1,visibleSuggestions.length-1));}
          else if(event.key==='ArrowUp'){event.preventDefault();setActiveSuggestion(i=>i<0?visibleSuggestions.length-1:Math.max(0,i-1));}
          else if(event.key==='Enter'&&activeSuggestion>=0&&visibleSuggestions[activeSuggestion]){event.preventDefault();chooseSuggestion(visibleSuggestions[activeSuggestion]);}
        }}
        value={address}
        placeholder={loading && !address ? 'Finding addresses…' : undefined}
        onFocus={() => {
          if (visibleSuggestions.length > 0) setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onChange={(event) => {
          onAddress(event.target.value);
          setActiveSuggestion(-1);
          if (suggestions.length > 0) setOpen(true);
        }}
      />
      {open && visibleSuggestions.length > 0 ? (
        <div
          role="listbox"
          id={listId}
          aria-label="Addresses for postcode"
          className="absolute top-full left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {visibleSuggestions.map((suggestion,index) => (
            <button
              key={suggestion}
              type="button"
              role="option"
              id={listId+'-'+index}
              aria-selected={activeSuggestion===index}
              className={'flex min-h-9 w-full cursor-pointer items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground '+(activeSuggestion===index?'bg-accent text-accent-foreground':'')}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseSuggestion(suggestion)}
            >
              {isFullUkPostcode(suggestion)
                ? `${normalizeOperationalPostcode(suggestion)}, GB`
                : operationalAddressSuggestionLabel(suggestion, postcode)}
            </button>
          ))}
        </div>
      ) : null}
      {lookupComplete && visibleSuggestions.length === 0 ? (
        <span aria-live="polite" className="text-sm text-muted-foreground">
          {isFullUkPostcode(normalizeOperationalPostcode(postcode)) && postcodeFound === true
            ? 'Postcode confirmed. Enter the property number and street manually.'
            : isFullUkPostcode(normalizeOperationalPostcode(postcode)) && postcodeFound === false
              ? 'Postcode not recognised. Check it, then enter the full address manually.'
              : 'No address suggestions found. You can enter the full address manually.'}
        </span>
      ) : null}
      {error ? <span className="text-sm text-destructive">{error}</span> : null}
    </label>
  );
}
