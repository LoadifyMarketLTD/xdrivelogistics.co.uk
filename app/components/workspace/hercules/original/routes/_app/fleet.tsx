'use client';
import {useState} from "react";
import {Truck,UserCheck,Users,Wrench} from "lucide-react";
import DataTable,{type Column} from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import {Avatar,AvatarFallback} from "../../components/ui/avatar";
import {Tabs,TabsList,TabsTrigger} from "../../components/ui/tabs";
import {Button} from "../../components/ui/button";
import {matches} from "../../lib/collections";
import {formatDay,formatNumber,formatPct} from "../../lib/format";
import {DRIVER_STATUS} from "../../lib/status";
import {adaptFleet,VEHICLE_STATUS,type Driver,type Vehicle,type FleetProps} from "../../adapters/fleet-ops";

export default function FleetPage(p:FleetProps) {
  const {data,index,anchor,metrics,known}=adaptFleet(p.data);
  const [tab, setTab] = useState<"drivers" | "vehicles">("drivers");
  const [search, setSearch] = useState("");
  const onJob=metrics.onJob;
  const motSoon = (v: Vehicle) => v.motDue!==null && Date.parse(v.motDue)-anchor<=30*86_400_000;

  const driverCols: Column<Driver>[] = [
    {
      key: "name",
      header: "Driver",
      sortValue: (d) => d.name,
      cell: (d) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-8">
            <AvatarFallback className="bg-accent text-sm font-semibold text-accent-foreground">
              {d.name.split(" ").map((p) => p[0]).join("")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="font-medium">{d.name}</span>
            <span className="text-sm text-muted-foreground">{d.company}</span>
          </div>
        </div>
      ),
    },
    { key: "vehicle", header: "Vehicle", className: "max-md:hidden", cell: (d) => {
      return <div className="flex flex-col">{d.vehicleIds.length?d.vehicleIds.map(id=>{const v=index.vehicleById.get(id);return <div key={id} className="flex flex-col"><span className="font-mono text-sm">{v?.registration}</span><span className="text-sm text-muted-foreground">{v?.type}</span></div>}):"Not assigned"}</div>;
    } },
    { key: "location", header: "Location", cell: (d) => d.location.city, className: "max-lg:hidden" },
    {key:"hours",header:"Driving hours",className:"w-40 max-lg:hidden",cell:()=> "Unavailable"},{key:"rating",header:"Rating",align:"right",cell:()=> "Unavailable"},
    { key: "jobs", header: "Jobs (month)", align: "right", sortValue: (d) => d.jobsThisMonth??-1, cell: (d) => d.jobsThisMonth??"Unavailable", className: "max-sm:hidden" },
    { key: "status", header: "Status", sortValue: (d) => d.status, cell: (d) => <StatusBadge tone={DRIVER_STATUS[d.status].tone}>{DRIVER_STATUS[d.status].label}</StatusBadge> },
  ];

  driverCols.push({key:"actions",header:"Actions",cell:d=><div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={()=>p.onOpen?p.onOpen("driver",d.id):p.onNavigate("/admin/fleet/drivers")}>{p.onOpen?"View profile":"Driver"}</Button><Button size="sm" variant="secondary" onClick={()=>p.onNavigate("/admin/fleet/positions")}>Track</Button></div>});
  const vehicleCols: Column<Vehicle>[] = [
    { key: "reg", header: "Registration", sortValue: (v) => v.registration, cell: (v) => <span className="rounded border-2 border-slate-800 bg-yellow-300 px-1.5 py-0.5 font-mono text-sm font-bold text-slate-900">{v.registration}</span> },
    { key: "type", header: "Type", sortValue: (v) => v.type, cell: (v) => <div className="flex flex-col"><span className="font-medium">{v.type}</span><span className="text-sm text-muted-foreground">{v.make}</span></div> },
    { key: "payload", header: "Payload", align: "right", sortValue: (v) => v.payloadKg??-1, cell: (v) => v.payloadKg===null?"Not supplied":formatNumber(v.payloadKg)+" kg" },
    { key: "mileage", header: "Mileage", align: "right", cell: () => "Unavailable", className: "max-md:hidden" },
    { key: "driver", header: "Driver", cell: (v) => data.drivers.find((d)=>d.id===v.assignedDriverId)?.name ?? "-", className: "max-lg:hidden" },
    { key: "mot", header: "MOT due", sortValue: (v)=>v.motDue??"", cell: (v) => <span className={motSoon(v) ? "font-medium text-xd-danger" : undefined}>{v.motDue?formatDay(v.motDue):"Not recorded"}</span> },
    { key: "status", header: "Status", sortValue: (v) => v.status, cell: (v) => <StatusBadge tone={VEHICLE_STATUS[v.status].tone}>{VEHICLE_STATUS[v.status].label}</StatusBadge> },
  ];

  vehicleCols.push({key:"actions",header:"Actions",cell:v=><div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={()=>p.onOpen?p.onOpen("vehicle",v.id):p.onNavigate("/admin/fleet/vehicles")}>{p.onOpen?"View details":"Vehicle"}</Button>{p.onOpen&&<Button size="sm" variant="secondary" onClick={()=>p.onNavigate("/admin/vehicles?edit="+encodeURIComponent(v.id))}>Edit</Button>}</div>});
  const drivers = data.drivers.filter((d) => matches(search, d.name, d.company, d.location.city, DRIVER_STATUS[d.status].label, ...d.vehicleIds.map(id=>index.vehicleById.get(id)?.registration)));
  const vehicles = data.vehicles.filter((v) => matches(search, v.registration, v.type, v.make, data.drivers.find(d=>d.id===v.assignedDriverId)?.name));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Resources"
        title="Fleet and Driver Management"
        description="Your company's drivers and vehicles, with available operational records and roadworthiness evidence." actions={<>{p.tools}<Button variant="secondary" onClick={()=>p.onNavigate("/admin/fleet/assignments")}>Allocate jobs</Button><Button variant="secondary" disabled={p.data.loading} onClick={p.onRefresh}>Refresh</Button></>}
      />
      {p.data.error&&<p role="alert">{p.data.error}</p>}<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Drivers" value={metrics.drivers===null?null:formatNumber(metrics.drivers)} icon={Users} hint={onJob===null?"Active work unavailable":onJob+" on jobs"}/>
        <KpiCard label="Utilisation" value={metrics.utilisation===null?null:formatPct(metrics.utilisation)} icon={UserCheck} tone="success"/>
        <KpiCard label="Active vehicles" value={null} icon={Truck} tone="info" hint={metrics.vehicles===null?"Vehicle register unavailable":metrics.vehicles+" recorded"}/>
        <KpiCard label="Off road / MOT due" value={metrics.motDue===null?null:"- / "+metrics.motDue} icon={Wrench} tone="warning" to="/admin/fleet/compliance"/>
      </div>
      <Panel>
        <TableToolbar search={search} onSearch={setSearch} placeholder="Search fleet resources">
          <Button variant="secondary" onClick={()=>p.onNavigate(tab==="drivers"?(p.companyAdmin?"/admin/drivers?manage=1":"/admin/fleet/drivers"):(p.companyAdmin?"/admin/vehicles":"/admin/fleet/vehicles"))}>{tab==="drivers"?"Manage drivers":"Manage vehicles"}</Button><Tabs value={tab} onValueChange={(v) => {setTab(v === "vehicles" ? "vehicles" : "drivers");setSearch("");}}>
            <TabsList>
              <TabsTrigger value="drivers" className="cursor-pointer">Drivers</TabsTrigger>
              <TabsTrigger value="vehicles" className="cursor-pointer">Vehicles</TabsTrigger>
            </TabsList>
          </Tabs>
        </TableToolbar>
        {tab === "drivers" ? (
          <DataTable key="drivers" rows={drivers} columns={driverCols} rowKey={d=>d.id} emptyTitle={p.data.loading?"Loading fleet resources":known.drivers?"No resources match":"Resource data unavailable"}/>
        ) : (
          <DataTable key="vehicles" rows={vehicles} columns={vehicleCols} rowKey={v=>v.id} emptyTitle={p.data.loading?"Loading fleet resources":known.vehicles?"No resources match":"Resource data unavailable"}/>
        )}
      </Panel>
      {p.children}
    </PageContainer>
  );
}
