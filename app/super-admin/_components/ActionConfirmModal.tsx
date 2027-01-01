'use client';

import { useState, useEffect, useRef } from 'react';
import { Textarea as OriginalTextarea } from "../../components/workspace/hercules/original/components/ui/textarea";
import { Button as OriginalButton } from "../../components/workspace/hercules/original/components/ui/button";

const X = { blue:'#1D57D8', navy:'#0B2F6B', orange:'#F5A300', white:'#FFFFFF', charcoal:'#1A1F2B', light:'#F4F6F8', border:'#E5E7EB', red:'#C62828' } as const;

export type ActionConfirmModalProps = { open:boolean; title:string; description:React.ReactNode; confirmLabel:string; cancelLabel?:string; danger?:boolean; reasonLabel?:string; reasonRequired?:boolean; reasonPlaceholder?:string; submitting?:boolean; onConfirm:(reason:string)=>void; onCancel:()=>void; };

export function ActionConfirmModal({open,title,description,confirmLabel,cancelLabel='Cancel',danger=true,reasonLabel='Reason (required)',reasonRequired=true,reasonPlaceholder='Describe the reason for this action…',submitting=false,onConfirm,onCancel}:ActionConfirmModalProps){
 const [reason,setReason]=useState('');
 const reasonRef=useRef<HTMLTextAreaElement>(null);
 const previousFocusRef=useRef<HTMLElement | null>(null);
 const onCancelRef=useRef(onCancel);
 const submittingRef=useRef(submitting);
 useEffect(()=>{onCancelRef.current=onCancel;submittingRef.current=submitting;},[onCancel,submitting]);
 useEffect(()=>{
  if(!open)return;
  setReason('');
  previousFocusRef.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const timer=window.setTimeout(()=>reasonRef.current?.focus(),0);
  const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!submittingRef.current)onCancelRef.current();};
  document.addEventListener('keydown',onKeyDown);
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  return()=>{window.clearTimeout(timer);document.removeEventListener('keydown',onKeyDown);document.body.style.overflow=previousOverflow;previousFocusRef.current?.focus();};
 },[open]);
 if(!open)return null;
 const reasonTooShort=reasonRequired&&reason.trim().length<5; const isDisabled=submitting||reasonTooShort; const confirmColor=danger?X.red:X.blue;
 return <div role='dialog' aria-modal='true' aria-labelledby='acm-title' style={{position:'fixed',inset:0,zIndex:1000,backgroundColor:'rgba(74,74,74,.24)',display:'flex',alignItems:'center',justifyContent:'center',padding:'24px'}} onClick={e=>{if(e.target===e.currentTarget)onCancel();}}>
  <div style={{backgroundColor:X.white,border:`1px solid ${X.border}`,borderTop:`4px solid ${confirmColor}`,borderRadius:'8px',padding:'24px',width:'100%',maxWidth:'520px',maxHeight:'calc(100dvh - 48px)',overflowY:'auto',boxShadow:'0px 2px 6px rgba(0,0,0,0.08)',fontFamily:'inherit',color:X.charcoal}}>
   <h2 id='acm-title' style={{margin:'0 0 8px',fontSize: 18, lineHeight: "28px", fontWeight: 600,color:X.navy}}>{title}</h2>
   <div style={{margin:'0 0 16px',fontSize:'14px',color:X.charcoal,lineHeight:1.5}}>{description}</div>
   <label htmlFor='acm-reason' style={{display:'block',marginBottom:'6px',fontSize: 14, lineHeight: "20px", fontWeight: 500,color:X.charcoal}}>{reasonLabel}{reasonRequired&&<span style={{color:X.red,marginLeft:'3px'}}>*</span>}</label>
   <OriginalTextarea ref={reasonRef} id='acm-reason' value={reason} onChange={e=>setReason(e.target.value)} rows={4} placeholder={reasonPlaceholder} disabled={submitting} aria-invalid={reasonRequired&&reason.trim().length>0&&reasonTooShort} style={{width:'100%', boxSizing:'border-box', resize:'vertical'}}/>
   {reasonRequired&&reason.trim().length>0&&reasonTooShort&&<p style={{margin:'5px 0 0',fontSize:'14px',color:X.red}}>Reason must be at least 5 characters.</p>}
   <p style={{margin:'10px 0 0',fontSize:'14px',color:X.charcoal,lineHeight:1.45,opacity:.78}}>This action is recorded in the platform audit log with operator, reason and timestamp.</p>
   <div style={{display:'flex',gap:'10px',marginTop:'18px',justifyContent:'flex-end',flexWrap:'wrap'}}><OriginalButton size="lg" variant="secondary" type='button' onClick={onCancel} disabled={submitting} style={{minHeight:'44px'}}>{cancelLabel}</OriginalButton><OriginalButton size="lg" variant={danger ? "danger" : "default"} type='button' onClick={()=>{if(!isDisabled)onConfirm(reason.trim());}} disabled={isDisabled} style={{minHeight:'44px'}}>{submitting?'…':confirmLabel}</OriginalButton></div>
  </div>
 </div>;
}
