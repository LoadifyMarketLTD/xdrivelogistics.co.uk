'use client';

import { useEffect } from 'react';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';

const POSTCODE_OR_OUTCODE = /^(?:GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}|[A-Z]{1,2}\d[A-Z\d]?)$/;
const FULL_POSTCODE = /^(?:GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2})$/;
const LOCATION_QUERY = /^[A-Z0-9][A-Z0-9 .,'&()/-]{1,79}$/i;
function compact(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

function formattedPostcode(value: string) {
  const valueCompact = compact(value);
  return valueCompact.length > 3
    ? `${valueCompact.slice(0, -3)} ${valueCompact.slice(-3)}`
    : valueCompact;
}

function fieldContext(input: HTMLInputElement) {
  const label = input.closest('label');
  return [
    input.name,
    input.id,
    input.placeholder,
    input.getAttribute('aria-label') ?? '',
    input.getAttribute('autocomplete') ?? '',
    label?.textContent ?? '',
    input.parentElement?.textContent ?? '',
  ].join(' ').toLowerCase();
}

function isMixedLocationContext(context: string) {
  if (context.includes('enter location')) return true;
  if (context.includes('town / postcode') || context.includes('town/postcode')) return true;
  if (context.includes('postcode / area') || context.includes('postcode / anywhere')) return true;
  if (context.includes('location / postcode') || context.includes('location/postcode')) return true;
  if (context.includes('enter destination')) return true;
  if (context.includes('future location')) return true;
  return /(^|\s)(from|to|pickup|delivery)(?:\s*[:/]|\s|$)/.test(context);
}

function isPostcodeField(input: HTMLInputElement) {
  const type = (input.type || 'text').toLowerCase();
  if (!['text', 'search'].includes(type) || input.disabled || input.readOnly) return false;
  if (input.dataset.postcodeLookup === 'off') return false;
  const context = fieldContext(input);
  if (isMixedLocationContext(context)) return false;
  return context.includes('postcode') || context.includes('outcode');
}

function isOperationalLocationField(input: HTMLInputElement) {
  const type = (input.type || 'text').toLowerCase();
  if (!['text', 'search'].includes(type) || input.disabled || input.readOnly) return false;
  if (input.dataset.postcodeLookup === 'off') return false;
  return isMixedLocationContext(fieldContext(input));
}

function hintFor(input: HTMLInputElement) {
  const dedicated = input.parentElement?.querySelector<HTMLElement>(':scope > [data-hercules-postcode-area]');
  if (dedicated) {
    input.parentElement?.querySelector<HTMLElement>(':scope > [data-xdrive-postcode-area-for]')?.remove();
    return dedicated;
  }
  const existing = input.parentElement?.querySelector<HTMLElement>(':scope > [data-xdrive-postcode-area-for]');
  if (existing) return existing;
  const hint = document.createElement('span');
  hint.className = 'block text-xs text-muted-foreground';
  hint.dataset.xdrivePostcodeAreaFor = input.id || input.name || 'postcode';
  hint.setAttribute('aria-live', 'polite');
  hint.hidden = true;
  input.insertAdjacentElement('afterend', hint);
  return hint;
}

const locationDropdowns = new WeakMap<HTMLInputElement, HTMLElement>();
const savedInputAttributes = new WeakMap<HTMLInputElement, Record<string,string|null>>();
const selectedLocations = new WeakMap<HTMLInputElement,string>();
let suggestionId = 0;
const managedAttributes = ['role','aria-autocomplete','aria-controls','aria-expanded','aria-activedescendant'] as const;
const itemClass = 'flex w-full min-h-9 cursor-pointer items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground';

export function herculesLocationSuggestionLabel(suggestion: string, query: string) {
  const value = compact(query);
  const postcode = FULL_POSTCODE.test(value) ? formattedPostcode(value) : POSTCODE_OR_OUTCODE.test(value) ? value : '';
  const suggestionHasPostcode = /\b(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?(?:\s*\d[A-Z]{2})?)\b/i.test(suggestion);
  const suggestionHasCountry = /(?:,\s*GB|,\s*United Kingdom)\s*$/i.test(suggestion);
  const parts = [suggestion, suggestionHasPostcode ? '' : postcode, suggestionHasCountry ? '' : 'GB'];
  return parts.filter(Boolean).filter((item,index,all)=>all.findIndex(candidate=>candidate.toUpperCase().replace(/\s/g,'')===item.toUpperCase().replace(/\s/g,''))===index).join(', ');
}

function positionDropdown(input: HTMLInputElement, dropdown: HTMLElement) {
  const rect = input.getBoundingClientRect(), below = Math.max(0, window.innerHeight - rect.bottom - 8), above = Math.max(0,rect.top - 8);
  const openAbove = below < 120 && above > below;
  const maxHeight = Math.max(40, Math.min(240, openAbove ? above : below));
  const width = Math.min(rect.width, Math.max(0,window.innerWidth - 8));
  Object.assign(dropdown.style, {
    left: Math.max(4,Math.min(Math.round(rect.left),window.innerWidth-width-4))+'px',
    top: openAbove ? 'auto' : Math.round(rect.bottom+2)+'px',
    bottom: openAbove ? Math.round(window.innerHeight-rect.top+2)+'px' : 'auto',
    width: Math.round(width)+'px',
    maxHeight: Math.round(maxHeight)+'px',
  });
}

function existingDropdownFor(input: HTMLInputElement) {
  const dropdown = locationDropdowns.get(input) ?? null;
  return dropdown?.isConnected ? dropdown : null;
}

function dropdownFor(input: HTMLInputElement, portal: HTMLElement) {
  const existing = existingDropdownFor(input);
  if (existing) { positionDropdown(input,existing); return existing; }
  const dropdown = document.createElement('div');
  locationDropdowns.set(input,dropdown);
  dropdown.id = 'hercules-location-options-'+(++suggestionId);
  dropdown.dataset.xdriveLocationSuggestions = 'true';
  dropdown.className = 'z-50 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md';
  dropdown.setAttribute('role','listbox');
  dropdown.setAttribute('aria-label','Location suggestions');
  Object.assign(dropdown.style,{position: 'fixed',display:'none'});
  positionDropdown(input,dropdown);
  portal.appendChild(dropdown);
  return dropdown;
}

function hideDropdown(input: HTMLInputElement) {
  const dropdown=existingDropdownFor(input);
  if(dropdown){dropdown.remove();locationDropdowns.delete(input);}
  const previous=savedInputAttributes.get(input);
  if(previous){
    for(const name of managedAttributes){const value=previous[name];if(value===null)input.removeAttribute(name);else input.setAttribute(name,value);}
    savedInputAttributes.delete(input);
  }
}

function setActiveOption(input: HTMLInputElement, index: number) {
  const dropdown=existingDropdownFor(input);
  if(!dropdown||dropdown.style.display==='none')return;
  const options=Array.from(dropdown.querySelectorAll<HTMLButtonElement>('button[role="option"]'));
  if(!options.length)return;
  const next=Math.max(0,Math.min(options.length-1,index));
  dropdown.dataset.activeIndex=String(next);
  options.forEach((option,i)=>{
    option.setAttribute('aria-selected',i===next?'true':'false');
    option.classList.toggle('bg-accent',i===next);
    option.classList.toggle('text-accent-foreground',i===next);
  });
  input.setAttribute('aria-activedescendant',options[next].id);
  options[next].scrollIntoView({block:'nearest'});
}

function setReactInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
  setter?.call(input,value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
}

function renderSuggestions(input: HTMLInputElement, suggestions: string[], postcode: string, portal: HTMLElement) {
  if(!input.isConnected||document.activeElement!==input)return;
  const dropdown=dropdownFor(input,portal);
  dropdown.replaceChildren();
  const labels=[...new Set(suggestions.slice(0,12).map(suggestion=>herculesLocationSuggestionLabel(suggestion,postcode)))];
  labels.forEach((label,i)=>{
    const button=document.createElement('button');
    button.id=dropdown.id+'-'+i;
    button.type='button';
    button.className=itemClass;
    button.setAttribute('role','option');
    button.setAttribute('aria-selected','false');
    button.textContent=label;
    button.addEventListener('mousedown',event=>event.preventDefault());
    button.addEventListener('click',()=>{
      selectedLocations.set(input,label);
      setReactInputValue(input,label);
      hideDropdown(input);
    });
    dropdown.appendChild(button);
  });
  if(!dropdown.childElementCount){hideDropdown(input);return;}
  if(!savedInputAttributes.has(input))savedInputAttributes.set(input,Object.fromEntries(managedAttributes.map(name=>[name,input.getAttribute(name)])));
  input.setAttribute('role','combobox');
  input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-controls',dropdown.id);
  input.setAttribute('aria-expanded','true');
  input.removeAttribute('aria-activedescendant');
  delete dropdown.dataset.activeIndex;
  dropdown.style.display='block';
  positionDropdown(input,dropdown);
}

export default function OperationalPostcodeAreaResolver() {
  useEffect(() => {
    const portal=document.createElement('div');
    portal.className='hercules-original-surface';
    portal.dataset.herculesLocationPortal='true';
    portal.style.display='contents';
    document.body.appendChild(portal);
    const timers=new Map<HTMLInputElement,number>();
    const controllers=new Map<HTMLInputElement,AbortController>();
    const inputs=new Set<HTMLInputElement>();
    const areaCache=new Map<string,string>();
    const addressCache=new Map<string,string[]>();

    const cancel=(input:HTMLInputElement)=>{
      const previousTimer=timers.get(input);
      if(previousTimer)window.clearTimeout(previousTimer);
      timers.delete(input);
      controllers.get(input)?.abort();
      controllers.delete(input);
    };
    const resolve=(input:HTMLInputElement,immediate=false)=>{
      const postcodeField=isPostcodeField(input);
      const locationField=isOperationalLocationField(input);
      if(!postcodeField&&!locationField)return;
      if(locationField&&document.activeElement!==input)return;
      if(locationField&&selectedLocations.get(input)===input.value)return;
      inputs.add(input);
      const dedicated=input.parentElement?.querySelector<HTMLElement>(':scope > [data-hercules-postcode-area]');
      if(dedicated&&postcodeField){input.parentElement?.querySelector<HTMLElement>(':scope > [data-xdrive-postcode-area-for]')?.remove();return;}
      const hint = postcodeField ? hintFor(input) : null;
      const rawValue=input.value.trim(), value=compact(rawValue);
      cancel(input);
      const dropdown=existingDropdownFor(input);
      if(dropdown){dropdown.replaceChildren();hideDropdown(input);}
      const validLookup=postcodeField ? Boolean(value&&POSTCODE_OR_OUTCODE.test(value)) : Boolean(rawValue.length >= 2 && LOCATION_QUERY.test(rawValue));
      if(!validLookup){
        if(hint){hint.textContent='';hint.hidden=true;hint.removeAttribute('data-state');}
        return;
      }
      const run=async()=>{
        if(!input.isConnected||(locationField&&document.activeElement!==input))return;
        const controller=new AbortController();controllers.set(input,controller);
        if(locationField&&value.length>=2){
          const cacheKey=rawValue.toLocaleLowerCase('en-GB');
          const cachedAddresses=addressCache.get(cacheKey);
          if(cachedAddresses?.length)renderSuggestions(input,cachedAddresses,value,portal);
          else try{
            const token=readRouteAuthAccessToken();
            if(token){
              const params=FULL_POSTCODE.test(value)?new URLSearchParams({postcode:formattedPostcode(value)}):new URLSearchParams({ q: rawValue });
              const response=await fetch('/api/location/postcode-addresses?'+params.toString(),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal});
              const payload=await response.json().catch(()=>({})) as {suggestions?:unknown};
              const suggestions=Array.isArray(payload.suggestions)?payload.suggestions.filter((item):item is string=>typeof item==='string'&&item.trim().length>0):[];
              if(!controller.signal.aborted&&response.ok&&suggestions.length){
                addressCache.set(cacheKey,suggestions);
                if(input.value.trim()===rawValue)renderSuggestions(input,suggestions,value,portal);
              }
            }
          }catch(error){if(!(error instanceof DOMException&&error.name==='AbortError'))hideDropdown(input);}
        }
        if (locationField) return;
        if(!hint||!input.isConnected)return;
        const cachedArea=areaCache.get(value);
        if(cachedArea){hint.textContent=cachedArea;hint.hidden=false;hint.dataset.state='resolved';return;}
        hint.textContent='Identifying area…';hint.hidden=false;hint.dataset.state='loading';
        try{
          const response=await fetch('/api/location/postcode-area?q='+encodeURIComponent(value),{cache:'no-store',signal:controller.signal});
          const payload=await response.json().catch(()=>({})) as {area?:string;error?:string};
          if(controller.signal.aborted||!input.isConnected||compact(input.value)!==value)return;
          if(!response.ok||!payload.area){hint.textContent='';hint.hidden=true;hint.dataset.state='unresolved';return;}
          areaCache.set(value,payload.area);hint.textContent=payload.area;hint.hidden=false;hint.dataset.state='resolved';
        }catch(error){if(error instanceof DOMException&&error.name==='AbortError')return;hint.textContent='';hint.hidden=true;hint.dataset.state='unresolved';}
      };
      if(immediate)void run();else timers.set(input,window.setTimeout(()=>void run(),260));
    };
    const scan=(root:ParentNode=document)=>root.querySelectorAll<HTMLInputElement>('input').forEach(input=>{if(isPostcodeField(input)&&input.value.trim())resolve(input,true);});
    const onInput=(event:Event)=>{
      const input=event.target;if(!(input instanceof HTMLInputElement))return;
      if(selectedLocations.get(input)===input.value)return;
      selectedLocations.delete(input);
      resolve(input);
    };
    const onBlur=(event:FocusEvent)=>{
      const input=event.target;if(!(input instanceof HTMLInputElement))return;
      if(isOperationalLocationField(input)){cancel(input);hideDropdown(input);}
      else if(isPostcodeField(input))resolve(input,true);
    };
    const onFocus=(event:FocusEvent)=>{
      const input=event.target;if(!(input instanceof HTMLInputElement)||!isOperationalLocationField(input))return;
      resolve(input,true);
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      const input=event.target;if(!(input instanceof HTMLInputElement))return;
      const dropdown=existingDropdownFor(input);if(!dropdown||dropdown.style.display==='none')return;
      const options=Array.from(dropdown.querySelectorAll<HTMLButtonElement>('button[role="option"]'));
      const current=dropdown.dataset.activeIndex===undefined?-1:Number(dropdown.dataset.activeIndex);
      if(event.key==='Escape'){event.preventDefault();cancel(input);hideDropdown(input);}
      else if(event.key==='ArrowDown'){event.preventDefault();setActiveOption(input,current+1);}
      else if(event.key==='ArrowUp'){event.preventDefault();setActiveOption(input,current<0?options.length-1:current-1);}
      else if(event.key==='Enter'&&current>=0&&options[current]){event.preventDefault();options[current].click();}
    };
    const reposition=()=>{for(const input of inputs){const d=existingDropdownFor(input);if(d&&d.style.display!=='none'&&input.isConnected)positionDropdown(input,d);}};
    document.addEventListener('input',onInput,true);
    document.addEventListener('change',onInput,true);
    document.addEventListener('blur',onBlur,true);
    document.addEventListener('focus',onFocus,true);
    document.addEventListener('keydown',onKeyDown,true);
    window.addEventListener('resize',reposition);
    document.addEventListener('scroll',reposition,true);
    scan();
    const observer=new MutationObserver(mutations=>{
      for(const input of inputs)if(!input.isConnected){cancel(input);const d=existingDropdownFor(input);hideDropdown(input);d?.remove();inputs.delete(input);}
      for(const mutation of mutations)for(const node of mutation.addedNodes)if(node instanceof HTMLElement){
        if(node instanceof HTMLInputElement&&isPostcodeField(node)&&node.value.trim())resolve(node,true);
        scan(node);
      }
    });
    observer.observe(document.body,{childList:true,subtree:true});
    return ()=>{
      observer.disconnect();
      for(const input of inputs){cancel(input);hideDropdown(input);}
      portal.remove();
      document.removeEventListener('input',onInput,true);
      document.removeEventListener('change',onInput,true);
      document.removeEventListener('blur',onBlur,true);
      document.removeEventListener('focus',onFocus,true);
      document.removeEventListener('keydown',onKeyDown,true);
      window.removeEventListener('resize',reposition);
      document.removeEventListener('scroll',reposition,true);
    };
  },[]);
  return null;
}
