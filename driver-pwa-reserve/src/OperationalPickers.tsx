import {useLayoutEffect,useRef,useState,type SelectHTMLAttributes,type InputHTMLAttributes} from 'react';

/** Keep the native picker, keyboard, form semantics and event contract.
 * Mirror the selected label in a wrapping visual surface, rather than shrinking it. */
export function OperationalSelect(props:SelectHTMLAttributes<HTMLSelectElement>){
 const ref=useRef<HTMLSelectElement>(null);
 const [display,setDisplay]=useState('');
 const sync=()=>setDisplay(ref.current?.selectedOptions[0]?.textContent??'');
 useLayoutEffect(sync,[props.value,props.children]);
 return <span className="xd-operational-picker"><span className="xd-picker-value" aria-hidden="true">{display}</span><span className="xd-picker-chevron" aria-hidden="true">▾</span><select {...props} ref={ref} onChange={event=>{sync();props.onChange?.(event);}}/></span>;
}
export function OperationalFilePicker(props:InputHTMLAttributes<HTMLInputElement>){
 return <span className="xd-operational-picker xd-operational-file"><span className="xd-picker-value" aria-hidden="true">Choose files</span><input {...props} type="file"/></span>;
}
