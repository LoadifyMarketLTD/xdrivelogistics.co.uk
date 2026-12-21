import {test,expect} from '@playwright/test';
import {mockWorkspace,COMPANY,OTHER} from './helpers/workspaceRecoveryFixtures';
test.use({channel:'msedge',video:'off'});
test('active Company Admin Analytics route renders original page and verified fixture records',async({page})=>{
 const date=new Date(Date.now()-86400000).toISOString(),id='77777777-7777-4777-8777-777777777777',foreign='88888888-8888-4888-8888-888888888888';
 const jobs=[{id,company_id:OTHER,awarded_carrier_company_id:COMPANY,status:'delivered',pickup_location:'Blackburn',delivery_location:'Leeds',pickup_datetime:date,delivery_datetime:date,vehicle_type:'van',created_at:date,updated_at:date,client_name:'Fixture Customer'},
 {id:foreign,company_id:OTHER,awarded_carrier_company_id:OTHER,status:'delivered',pickup_location:'Foreign Collection',delivery_location:'Foreign Delivery',pickup_datetime:date,delivery_datetime:date,vehicle_type:'van',created_at:date,updated_at:date}];
 await mockWorkspace(page,'carrier',false,false,{jobs,job_commercial_agreements_effective:[{id:'agreement-fixture',job_id:id,supplier_company_id:COMPANY,agreed_amount:150,currency:'GBP',agreement_status:'accepted'}],job_stops:[{job_id:id,stop_type:'delivery',status:'completed',window_end:date,completed_at:date}]});
 await page.goto('/admin/finance/reports/analytics',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Performance Analytics'})).toBeVisible({timeout:60000});
 await expect(page.locator('[data-hercules-analytics]')).toBeVisible();
 await expect(page.getByRole('link',{name:'Reports & Excel exports'})).toHaveAttribute('href','/admin/finance/reports');
 await expect(page.getByText('Lane performance',{exact:true})).toBeVisible({timeout:30000});
 await expect(page.getByText('Blackburn ? Leeds',{exact:true})).toBeVisible();
 await expect(page.getByText('Foreign Collection',{exact:false})).toHaveCount(0);
 await expect(page.getByText('?150',{exact:true}).first()).toBeVisible();
});
test('dispatcher cannot render the Company Admin analytics content',async({page})=>{
 await mockWorkspace(page,'dispatcher');
 await page.goto('/admin/finance/reports/analytics',{waitUntil:'domcontentloaded'});
 await expect(page.locator('[data-hercules-analytics]')).toHaveCount(0);
});
