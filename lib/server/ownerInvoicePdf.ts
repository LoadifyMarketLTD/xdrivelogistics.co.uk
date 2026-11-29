import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFFont } from 'pdf-lib';
import { validateInvoiceVatTotals, type InvoiceVatTreatment } from '../invoiceVat';
import type { InvoiceChargeBreakdown } from './reserveInvoiceChargeLines';
import { drawOfficialXDrivePdfLogo, officialXDriveLogoBytes } from './officialXDrivePdfLogo';
import { drawOfficialPodCover, type ProfessionalPodDetails, type HandoverDetails } from './professionalPodPdf';

type InvoiceEvidenceImage = {
  bytes: Uint8Array;
  label?: string | null;
};

type InvoicePdfInput = {
  invoiceNumber: string;
  jobReference?: string | null;
  invoiceDate: string;
  serviceDate?: string | null;
  dueDate: string;
  issuerName: string;
  issuerAddress?: string | null;
  issuerCompanyNumber?: string | null;
  issuerVatNumber?: string | null;
  issuerXdId?: string | null;
  issuerEmail?: string | null;
  issuerPhone?: string | null;
  issuerWebsite?: string | null;
  clientName: string;
  clientAddress?: string | null;
  clientEmail?: string | null;
  customerCompanyNumber?: string | null;
  customerVatNumber?: string | null;
  customerXdId?: string | null;
  customerReference?: string | null;
  loadId?: string | null;
  orderedAt?: string | null;
  leftAt?: string | null;
  deliveryNotes?: string | null;
  pickupLocation?: string | null;
  pickupDateTime?: string | null;
  deliveryLocation?: string | null;
  deliveryDateTime?: string | null;
  deliveredAt?: string | null;
  recipientName?: string | null;
  cargoDescription?: string | null;
  vehicleDescription?: string | null;
  serviceDescription?: string | null;
  bankAccountName?: string | null;
  bankSortCode?: string | null;
  bankAccountNumber?: string | null;
  paypalEmail?: string | null;
  logoBytes?: Uint8Array | null;
  evidenceImages?: InvoiceEvidenceImage[];
  signatureAttestation?: string | null;
  podSummary?: { deliveredOn: string | null; receivedBy: string | null; leftAt: string | null; noOfItems: number | null; deliveryStatus: string | null; deliveryNotes: string | null } | null;
  podDetails?: ProfessionalPodDetails | null;
  podHandover?: HandoverDetails | null;
  podSignatureDataUrl?: string | null;
  podDeliveryPhotoCount?: number;
  approvedChargeBreakdown?: InvoiceChargeBreakdown | null;
  netAmount: number;
  vatAmount: number;
  vatRate: number;
  vatTreatment?: InvoiceVatTreatment | null;
  totalAmount: number;
  currency: string;
  paymentTerms?: string | null;
};

const safeText = (value: string | null | undefined, fallback = '') =>
  value?.trim() || fallback;

const pdfText = (value: string | null | undefined, fallback = '') =>
  safeText(value, fallback)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\u00A3\u00B7\u20AC]/g, '?');

const finiteMoney = (value: number) => Number.isFinite(value) ? value : 0;

const money = (value: number, currency: string) => {
  try {
    return pdfText(new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value));
  } catch {
    return `${value.toFixed(2)} ${pdfText(currency, 'GBP')}`;
  }
};

const formatDate = (value: string | null | undefined) => {
  if (!value) return '';
  const parsed = new Date(value.length <= 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(parsed.getTime())) return pdfText(value);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/London',
  });
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return pdfText(value);
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/London',
  });
};

const wrapText = (text: string, maxChars = 70) => {
  const words = pdfText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
};

const fitText = (font: PDFFont, value: string, maxWidth: number, size: number, minSize = 6.5) => {
  let current = size;
  while (current > minSize && font.widthOfTextAtSize(value, current) > maxWidth) current -= 0.25;
  return current;
};

const wrapTextToWidth = (
  font: PDFFont,
  value: string,
  maxWidth: number,
  size: number,
  maxLines = Number.POSITIVE_INFINITY,
) => {
  const words = pdfText(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = word;
    } else {
      let chunk = '';
      for (const character of word) {
        const candidate = chunk + character;
        if (font.widthOfTextAtSize(candidate, size) > maxWidth && chunk) {
          lines.push(chunk);
          if (lines.length >= maxLines) break;
          chunk = character;
        } else {
          chunk = candidate;
        }
      }
      if (lines.length >= maxLines) break;
      current = chunk;
    }
  }

  if (current && lines.length < maxLines) lines.push(current);

  if (lines.length === maxLines) {
    const consumed = lines.join(' ').split(/\s+/).filter(Boolean).length;
    if (consumed < words.length) {
      let last = lines.at(-1) ?? '';
      while (last && font.widthOfTextAtSize(`${last}...`, size) > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[lines.length - 1] = `${last}...`;
    }
  }

  return lines;
};

const embedImage = async (pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> => {
  try {
    return await pdf.embedPng(bytes);
  } catch {
    try {
      return await pdf.embedJpg(bytes);
    } catch {
      return null;
    }
  }
};

const requireVatTreatment = (input: InvoicePdfInput): InvoiceVatTreatment => {
  if (!input.vatTreatment) throw new Error('Explicit invoice VAT treatment is required.');
  if (!validateInvoiceVatTotals({...input, treatment: input.vatTreatment})) throw new Error('Invoice VAT totals are inconsistent.');
  return input.vatTreatment;
};

export async function buildInvoicePdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(16 / 255, 36 / 255, 63 / 255);
  const slate = rgb(69 / 255, 82 / 255, 101 / 255);
  const muted = rgb(108 / 255, 119 / 255, 135 / 255);
  const border = rgb(218 / 255, 225 / 255, 232 / 255);
  const navy = rgb(10 / 255, 35 / 255, 79 / 255);
  const pale = rgb(247 / 255, 249 / 255, 252 / 255);
  const orange = rgb(245 / 255, 163 / 255, 0 / 255);
  const white = rgb(1, 1, 1);
  const pageWidth = 595.28, margin = 35;
  const contentWidth = pageWidth - margin * 2;
  const issuerName = pdfText(input.issuerName, 'Invoice issuer');
  const vatTreatment = requireVatTreatment(input);
  const fit = (value: string, x: number, y: number, width: number, size = 9, strong = false, color = ink) => {
    const font = strong ? bold : regular;
    const s = pdfText(value);
    page.drawText(s, { x, y, font, size: fitText(font, s, width, size, 7), color });
  };
  const label = (value: string, x: number, y: number) => fit(value.toUpperCase(), x, y, 190, 7.2, true, muted);
  const wrapped = (value: string | null | undefined, x: number, y: number, width: number, maxLines = 2) => {
    const lines = wrapTextToWidth(regular, pdfText(value), width, 8.5, maxLines);
    lines.forEach((line, i) => fit(line, x, y - i * 12, width, 8.5, false, slate));
    return lines.length;
  };
  // Approved V0.1 sweeping header, six-field metadata grid.
  page.drawSvgPath('M 0 120 C 85 120 70 0 180 0 L 325 0 L 325 120 Z',{x:270,y:842,color:orange});
  page.drawSvgPath('M 0 120 C 85 120 70 0 170 0 L 305 0 L 305 120 Z',{x:290,y:842,color:navy});
  await drawOfficialXDrivePdfLogo(pdf,page,{x:margin,y:747,maxWidth:210,maxHeight:65});
  fit('INVOICE',405,780,160,28,true,white);
  fit('FREIGHT TRANSPORT SERVICES',380,762,185,8,false,white);
  page.drawRectangle({x:margin,y:608.89,width:contentWidth,height:82,color:pale,borderColor:border,borderWidth:.7});
  const meta=[
    ['INVOICE NUMBER',input.invoiceNumber],['INVOICE DATE',formatDate(input.invoiceDate)],['SERVICE DATE',formatDate(input.serviceDate||input.deliveredAt)||'Not provided'],
    ['DUE DATE',formatDate(input.dueDate)],['JOB REFERENCE',pdfText(input.jobReference||input.loadId,'Not provided')],['CUSTOMER REFERENCE',pdfText(input.customerReference,'Not provided')]
  ];
  meta.forEach(([k,v],i)=>{const x=margin+12+(i%3)*171, top=674-Math.floor(i/3)*36;label(k,x,top);fit(v,x,top-15,157,10,true,navy);});
  let y=595.89;
  const rightFit=(value:string,x:number,y:number,width:number,size=10,strong=true,color=navy)=>{
    const font=strong?bold:regular;const v=pdfText(value);const actual=fitText(font,v,width,size,7);
    page.drawText(v,{x:x-font.widthOfTextAtSize(v,actual),y,font,size:actual,color});
  };
  const otherX = 304;
  const nextPage = () => {
    page = pdf.addPage([595.28, 841.89]);
    page.drawRectangle({x:0,y:820,width:pageWidth,height:22,color:navy});
    fit('INVOICE / '+input.invoiceNumber,margin,785,contentWidth,16,true,navy);
    y=760;
  };
  const ensure = (height:number) => { if(y-height<55) nextPage(); };
  const section = (heading:string) => {
    ensure(44);
    page.drawRectangle({x:margin,y:y-24,width:contentWidth,height:24,color:navy});
    fit(heading,margin+10,y-16,contentWidth-20,9,true,white);
    y-=34;
  };
  const lines = (value:string, width=contentWidth-20) => wrapTextToWidth(regular,pdfText(value),width,9);
  const paragraph = (value:string) => {
    for(const line of lines(value)){ensure(14);fit(line,margin+10,y,contentWidth-20,9,false,slate);y-=14;}
  };
  const party = (heading:string, values:string[]) => {
    section(heading);
    values.filter(Boolean).forEach(v=>paragraph(v));
    y-=10;
  };
  const sender=[issuerName,pdfText(input.issuerAddress),input.issuerCompanyNumber?'Company No. '+input.issuerCompanyNumber:'',input.issuerVatNumber?'VAT No. '+input.issuerVatNumber:'',input.issuerXdId?'XDrive ID '+input.issuerXdId:'',pdfText(input.issuerEmail),pdfText(input.issuerPhone)];
  const customer=[input.clientName,pdfText(input.clientAddress),input.customerCompanyNumber?'Company No. '+input.customerCompanyNumber:'',input.customerVatNumber?'VAT No. '+input.customerVatNumber:'',pdfText(input.clientEmail)];
  const left=sender.filter(Boolean).flatMap(v=>lines(v,222)),right=customer.filter(Boolean).flatMap(v=>lines(v,222));
  const cardHeight=Math.max(120,42+Math.max(left.length,right.length)*14);
  if(cardHeight<=y-55){
    for(const [x,heading,values] of [[margin,'FROM / SUPPLIER',left],[otherX,'BILL TO / CUSTOMER',right]] as const){
      page.drawRectangle({x,y:y-cardHeight,width:256,height:cardHeight,color:white,borderColor:border,borderWidth:.8});
      page.drawRectangle({x,y:y-24,width:256,height:24,color:navy});
      page.drawRectangle({x,y:y-cardHeight,width:3,height:cardHeight,color:orange});
      fit(heading,x+10,y-16,228,9,true,white);
      values.forEach((v,i)=>fit(v,x+12,y-38-i*14,224,i===0?12:9,i===0,ink));
    }
    y-=cardHeight+12;
  }else{party('FROM / SUPPLIER',sender);party('BILL TO / CUSTOMER',customer);}
  if(input.pickupLocation||input.deliveryLocation){
    section('TRANSPORT DETAILS');
    if(input.pickupLocation)paragraph('Collection: '+input.pickupLocation);
    if(input.deliveryLocation)paragraph('Delivery: '+input.deliveryLocation);
    if(input.vehicleDescription)paragraph('Vehicle: '+input.vehicleDescription);
    if(input.cargoDescription)paragraph('Cargo: '+input.cargoDescription);
    y-=10;
  }
  const items=input.approvedChargeBreakdown?[{description:'Agreed transport charge',amount:input.approvedChargeBreakdown.transportAmount},...input.approvedChargeBreakdown.charges]:[{description:pdfText(input.serviceDescription,'Freight transport service'),amount:input.netAmount}];
  if(items.some(v=>!Number.isFinite(v.amount)||(input.approvedChargeBreakdown&&v.amount<=0))||items.reduce((n,v)=>n+Math.round(v.amount*100),0)!==Math.round(input.netAmount*100))throw new Error('Invoice item totals do not match the verified subtotal.');
  const tableHeader=()=>{
    ensure(48);
    page.drawRectangle({x:margin,y:y-25,width:contentWidth,height:25,color:navy});
    fit('QTY',margin+12,y-17,35,9,true,white);
    fit('SERVICE DESCRIPTION',margin+65,y-17,300,9,true,white);
    rightFit('AMOUNT',pageWidth-margin-12,y-17,100,9,true,white);
    y-=25;
  };
  tableHeader();
  for(const [index,item] of items.entries()){
    const description=lines(item.description,305);
    let first=true;
    for(const line of description){
      if(y-22<55){nextPage();tableHeader();}
      page.drawRectangle({x:margin,y:y-22,width:contentWidth,height:22,color:index%2===0?pale:white,borderColor:border,borderWidth:.3});
      if(first){fit('1',margin+15,y-15,30,10,true);rightFit(money(item.amount,input.currency),pageWidth-margin-12,y-15,105,11);}
      fit(line,margin+65,y-15,305,10,first);
      first=false;y-=22;
    }
  }
  y-=14;
  for(const value of [input.orderedAt?'Ordered: '+formatDateTime(input.orderedAt):'',input.deliveredAt?'Delivered: '+formatDateTime(input.deliveredAt):'',input.recipientName?'Received by: '+input.recipientName:'',input.leftAt?'Left at: '+input.leftAt:'',input.deliveryNotes?'Delivery notes: '+input.deliveryNotes:''].filter(Boolean))paragraph(value);
  y-=12;
  const payment=[input.bankAccountName&&input.bankSortCode&&input.bankAccountNumber&&/^\d{6}$/.test(input.bankSortCode.replace(/[-\s]/g,''))&&/^\d{6,10}$/.test(input.bankAccountNumber.replace(/\s/g,''))?'Bank transfer':'Payment instructions',...(input.bankAccountName&&input.bankSortCode&&input.bankAccountNumber&&/^\d{6}$/.test(input.bankSortCode.replace(/[-\s]/g,''))&&/^\d{6,10}$/.test(input.bankAccountNumber.replace(/\s/g,''))?['Account holder: '+input.bankAccountName,'Sort code: '+input.bankSortCode,'Account number: '+input.bankAccountNumber]:['Request verified payment instructions from issuer.']),...(input.paypalEmail?['PayPal: '+input.paypalEmail]:[]),'Reference: '+input.invoiceNumber,'Payment terms: '+pdfText(input.paymentTerms,'30 days')].flatMap(v=>lines(v,228));
  const h=Math.max(144,42+payment.length*13);
  ensure(h+12);
  page.drawRectangle({x:margin,y:y-h,width:252,height:h,color:white,borderColor:border,borderWidth:.7});
  page.drawRectangle({x:margin,y:y-h,width:3,height:h,color:orange});
  page.drawRectangle({x:margin+3,y:y-24,width:249,height:24,color:navy});
  fit('PAYMENT DETAILS',margin+12,y-16,230,10,true,white);
  payment.forEach((v,i)=>fit(v,margin+12,y-39-i*13,228,9,i===0));
  page.drawRectangle({x:300,y:y-76,width:260,height:76,color:white,borderColor:border,borderWidth:.7});
  fit('Subtotal',312,y-21,130,10,true);rightFit(money(input.netAmount,input.currency),548,y-21,100);
  fit('VAT ('+input.vatRate+'%)',312,y-43,130,10);rightFit(money(input.vatAmount,input.currency),548,y-43,100);
  page.drawRectangle({x:300,y:y-99,width:260,height:39,color:navy});
  page.drawRectangle({x:467,y:y-99,width:93,height:39,color:orange});
  fit('TOTAL DUE ('+input.currency+')',312,y-84,150,11,true,white);
  rightFit(money(input.totalAmount,input.currency),550,y-84,78,15);
  const note=vatTreatment==='not_registered'?'Supplier not VAT registered.':vatTreatment==='reverse_charge'?'Reverse charge: customer accounts for VAT.':vatTreatment==='zero_rated'?'VAT zero-rated supply.':'';
  if(note)fit(note,304,y-116,250,8,false,slate);
  y-=h+12;
  for(const [index,p] of pdf.getPages().entries()){
    p.drawLine({start:{x:margin,y:42},end:{x:555,y:42},color:border,thickness:.7});
    p.drawRectangle({x:0,y:0,width:pageWidth,height:34,color:navy});
    p.drawText('XDrive Logistics | '+(index+1),{x:margin,y:13,font:bold,size:9,color:white});
    p.drawText('www.xdrivelogistics.co.uk',{x:390,y:13,font:regular,size:8,color:white});
  }

  pdf.setSubject('XDrive invoice pages: '+pdf.getPageCount());
  const evidenceItems = input.evidenceImages ?? [];
  const isPdfEvidence = (item: InvoiceEvidenceImage) => String.fromCharCode(...item.bytes.slice(0, 5)) === '%PDF-';
  const includeOfficialPod = Boolean(input.podDetails && input.podSignatureDataUrl);
  // Signature first, then collection, delivery, damage and other evidence.
  const evidenceOrder = (label: string | null | undefined) =>
    label === 'Signature' ? 0 : label === 'Collection' ? 1 : label === 'Delivery' ? 2 : label === 'Damage evidence' ? 3 : 4;
  const imageEvidence = evidenceItems
    .filter((item) => !isPdfEvidence(item) && !(includeOfficialPod && item.label === 'Signature'))
    .sort((a, b) => evidenceOrder(a.label) - evidenceOrder(b.label));
  const pdfEvidence = evidenceItems.filter(isPdfEvidence);
  // The official POD companion page uses the exact same approved A4
  // renderer as the standalone PDF. Only verified handwritten evidence can
  // produce it; without a complete POD the existing invoice stays unchanged.
  if (input.podDetails && input.podSignatureDataUrl) {
    await drawOfficialPodCover(pdf, await officialXDriveLogoBytes(), input.issuerName,
      { ...input.podDetails, reference: input.jobReference || input.podDetails.reference || input.podDetails.id },
      input.podSignatureDataUrl, input.podDeliveryPhotoCount ?? 0, input.podHandover ?? {});
  }

  // Authoritative handover record accompanies the approved official POD cover.
  if (input.podSummary) {
    const handover = pdf.addPage([595.28, 841.89]);
    handover.drawText('PROOF OF DELIVERY', { x: 42, y: 780, font: bold, size: 20, color: navy });
    handover.drawLine({ start: { x: 42, y: 761 }, end: { x: 553, y: 761 }, color: orange, thickness: 2 });
    const fields: Array<[string, string | number | null]> = [
      ['Received By', input.podSummary.receivedBy],
      ['Delivered On', input.podSummary.deliveredOn],
      ['Left At', input.podSummary.leftAt],
      ['Items delivered', input.podSummary.noOfItems],
      ['Delivery status', input.podSummary.deliveryStatus],
      ['Driver / delivery notes', input.podSummary.deliveryNotes],
    ];
    fields.forEach(([heading, value], index) => {
      const y = 718 - index * 80;
      handover.drawText(heading, { x: 48, y, font: bold, size: 11, color: navy });
      const lines = wrapText(pdfText(value == null ? '' : String(value), 'Not recorded'), 90);
      lines.slice(0, 3).forEach((line, lineIndex) => {
        handover.drawText(line, { x: 48, y: y - 22 - lineIndex * 13, font: regular, size: 10, color: slate });
      });
    });
  }
  // Appendices
  if (input.signatureAttestation) {
    const attestation = pdf.addPage([595.28, 841.89]);
    attestation.drawText('Recipient attestation', { x: 42, y: 790, font: bold, size: 16, color: ink });
    wrapText(input.signatureAttestation, 92).forEach((text, index) => {
      attestation.drawText(text, { x: 42, y: 755 - index * 14, font: regular, size: 9, color: slate });
    });
  }

  for (const item of imageEvidence) {
    const image = await embedImage(pdf, item.bytes);
    if (!image) throw new Error('POD image is not a valid PNG or JPEG.');
    const appendix = pdf.addPage([595.28, 841.89]);
    appendix.drawText(pdfText(item.label, 'POD evidence'), { x: 42, y: 790, font: bold, size: 14, color: ink });
    const scale = Math.min(511 / image.width, 700 / image.height);
    appendix.drawImage(image, { x: 42, y: 55, width: image.width * scale, height: image.height * scale });
  }

  for (const item of pdfEvidence) {
    const document = await PDFDocument.load(item.bytes);
    const pages = await pdf.copyPages(document, document.getPageIndices());
    for (const evidencePage of pages) pdf.addPage(evidencePage);
  }

  return pdf.save();
}
