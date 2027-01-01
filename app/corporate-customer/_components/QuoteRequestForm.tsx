import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
export default function QuoteRequestForm({action,query={}}:{action:(form:FormData)=>void|Promise<void>;query?:{submitted?:string;error?:string}}){

 return <PageContainer><PageHeader eyebrow="Transport" title="Request a quote" description="Submit your transport requirements to XDrive Logistics."/><Panel><form action={action} className="grid gap-4 p-4 sm:grid-cols-2">
 {query.submitted==='1'&&<p role="status">Request submitted.</p>}
 {query.error==='invalid'&&<p role="alert">Check the transport details and dates.</p>}
 <label className="grid gap-2">Collection address<Textarea rows={3} name="collection_address" required minLength={5} maxLength={500}/></label>
 <label className="grid gap-2">Delivery address<Textarea rows={3} name="delivery_address" required minLength={5} maxLength={500}/></label>
 <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2">Collection date<Input name="collection_date" type="date" required/></label><label className="grid gap-2">Delivery date<Input name="delivery_date" type="date" required/></label></div>
 <label className="grid gap-2">Cargo description<Textarea rows={3} name="cargo_description" required maxLength={2000}/></label>
 <label className="grid gap-2">Total weight (kg)<Input name="weight_kg" type="number" min="0.01" step="0.01" required/></label>
 <label className="grid gap-2">Vehicle type<NativeSelect name="vehicle_type">{['Any','Small van','Large van','Luton','HGV'].map(v=><NativeSelectOption key={v}>{v}</NativeSelectOption>)}</NativeSelect></label>
 <label className="grid gap-2">Special instructions<Textarea rows={3} name="special_instructions" maxLength={2000}/></label>
 <Button type="submit" variant="commercial">Submit quote request</Button>
 </form></Panel></PageContainer>;
}