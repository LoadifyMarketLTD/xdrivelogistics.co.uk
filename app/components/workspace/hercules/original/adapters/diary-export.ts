'use client';

export type ExportTable={filename:string;title:string;sheetName?:string;subtitle?:string;header:string[];rows:Array<Array<string|number|null|undefined>>};
export type ExportFormat='csv'|'xlsx'|'pdf';

export function safeExportCell(value:string|number|null|undefined):string {
  const s=value===null||value===undefined?'':String(value);
  return typeof value==='string'&&/^[\s]*[=+\-@\t\r]/.test(s)?"'"+s:s;
}
export function buildDiaryCsv(table:ExportTable) {
  const cell=(v:string|number|null|undefined)=>'"'+safeExportCell(v).replace(/"/g,'""')+'"';
  return '\uFEFF'+[table.header,...table.rows].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
function save(blob:Blob,filename:string){
  const href=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=href;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
}
/** PDF is generated locally from the actual, already-authorised visible rows.
 * Standard Helvetica rejects characters it cannot encode rather than silently corrupting them.
 */
export async function buildDiaryPdf(table:ExportTable) {
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
  const size=10,margin=36,width=841.89,height=595.28;
  let page=doc.addPage([width,height]),y=height-margin;
  function line(text:string,weight=10){
    const chunks:string[]=[];let chunk='';
    for(const char of text.normalize('NFC').replace(/[\r\n\t]/g,' ')){
      const next=chunk+char;
      if(font.widthOfTextAtSize(next,weight)>width-margin*2&&chunk){chunks.push(chunk);chunk=char;}
      else chunk=next;
    }
    chunks.push(chunk);
    for(const part of chunks){
      if(y<margin+weight){page=doc.addPage([width,height]);y=height-margin;}
      page.drawText(part,{x:margin,y:y-weight,font,size:weight,color:rgb(0.12,0.16,0.23)});
      y-=weight+4;
    }
  }
  line(table.title,18);
  line(table.subtitle??'XDrive Logistics | Visible schedule records',size);
  y-=8;
  for(const row of table.rows){
    for(let i=0;i<table.header.length;i++)line(table.header[i]+': '+String(row[i]??''),size);
    y-=10;
  }
  return doc.save();
}
export async function exportTable(format:ExportFormat,table:ExportTable){
  if(format==='csv'){save(new Blob([buildDiaryCsv(table)],{type:'text/csv;charset=utf-8'}),table.filename+'.csv');return;}
  if(format==='xlsx'){
    const {downloadXlsx}=await import('../../../../../../lib/spreadsheetExport');
    await downloadXlsx(table.filename,[{name:table.sheetName??'Diary',title:table.title,columns:table.header.map((header,i)=>({header,key:'c'+i,width:25})),rows:table.rows.map(row=>Object.fromEntries(row.map((v,i)=>['c'+i,safeExportCell(v)])))}]);
    return;
  }
  const bytes=await buildDiaryPdf(table);
  save(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),table.filename+'.pdf');
}