import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import {noticeSchema,reports,unusedFee} from '../../lib/requests/notices.ts';
import {corporateApplicationSchema} from '../../lib/corporate/accounts.ts';
import {membershipCopies} from '../../lib/legal/membership-copies.ts';
const migration=async f=>readFile(new URL('../../supabase/migrations/'+f+'.sql',import.meta.url),'utf8');
test('legal intake is private, idempotent and does not refund an order; mail is claimed once',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email varchar(255),email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
 CREATE TABLE public.lands(id uuid PRIMARY KEY); CREATE TABLE public.corporate_accounts(id uuid,user_id uuid);
 CREATE TABLE public.sales_settings(min_quantity int,updated_at timestamptz);
 CREATE TABLE public.release_orders(id uuid,is_test boolean,completed_at timestamptz,cancelled_at timestamptz,refunded_at timestamptz);`);
 const req=await migration("014_service_requests");
 await db.exec(req.slice(req.indexOf("CREATE TABLE IF NOT EXISTS public.service_requests"),req.indexOf("DROP TRIGGER IF EXISTS trg_service_requests_updated_at")));
 await db.exec(await migration('20261203144518_membership_and_minimum_quantity'));
 await db.exec("BEGIN;"+await migration("20261213194538_legal_service_intake")+"COMMIT;");
 const query=async s=>(await db.query(s)).rows;
 const token=crypto.randomUUID();
 const submit=note=>query(`select public.record_service_notice('${token}','TLP-AB23CD','withdrawal_notice','Test Kişi','test@example.com','${note}','tr',null) as result`);
 const result=(await submit(""))[0].result;
 assert.ok(result.at);assert.deepEqual((await submit(""))[0].result,result);
 assert.equal((await submit("changed"))[0].result,null);
 assert.equal((await query("select * from public.release_orders")).length,0);
 assert.equal((await query("select * from service_requests where retention_due_at>now()+interval '9 years'")).length,1);
 await db.exec(`INSERT INTO auth.users(email,raw_app_meta_data,raw_user_meta_data) VALUES ('test@example.com','{"provider":"email"}','{"terms_version":"2026-12.2","membership_version":"2026-12.2"}')`);
 assert.equal((await query("select * from claim_legal_mail()")).length,2);
 assert.equal((await query("select * from claim_legal_mail()")).length,0);
 await db.exec("update auth.users set email_confirmed_at=now()");
 assert.equal((await query("select * from claim_legal_mail()"))[0].kind,"membership");
 await db.exec(`INSERT INTO corporate_accounts(user_id,application_legal_receipt) SELECT id,'{"terms":"2026-12.2","membership":"2026-12.2"}' FROM auth.users`);
 assert.equal((await query("select * from legal_deliveries where kind='membership'")).length,1);
 await db.exec("INSERT INTO service_requests(request_no,type,contact_name,email) VALUES ('TEST','land_application','Deneme','test@example.com');UPDATE service_requests SET status='closed' WHERE request_no='TEST'");
 assert.equal((await query("select * from service_requests where request_no='TEST' and retention_due_at between now()+interval '11 months' and now()+interval '13 months'")).length,1);
 for(const role of ['anon','authenticated']){
 assert.equal((await query(`select has_function_privilege('${role}','public.claim_legal_mail(uuid)','execute') as ok`))[0].ok,false);
 assert.equal((await query(`select has_table_privilege('${role}','public.legal_deliveries','SELECT') as ok`))[0].ok,false);
 }
 await db.exec("delete from auth.users");
 assert.equal((await query("select * from legal_review_dates where category='membership' AND due_at>now()+interval '23 months'")).length,1);
 }finally{await db.close()}
});
test('notice data cannot set a price, consent or customer identity',()=>{
 const data={name:"Test Example",email:"test@example.com",locale:"tr",website:"",token:crypto.randomUUID(),note:"",type:"withdrawal_notice"};
 assert.ok(noticeSchema.safeParse(data).success);
 for(const patch of [{name:"  "},{email:"bad"},{user_id:"id"},{website:"bad"},{marketing:true},{fee:1}]){
 assert.equal(noticeSchema.safeParse({...data,...patch}).success,false)}
 assert.equal(reports("2026-11-12").length,6);
 assert.equal(reports("2026-11-12")[5].year,2029);
 assert.equal(unusedFee({feeKurus:60000,delivered:[0,1]}),40000);
});
test('tax registration distinguishes a company from a sole trader',()=>{
 const form={companyTitle:'Örnek Şirket',taxId:'10000000146',taxOffice:'OSTİM',address:'Örnek Sokak 1',authorizedPerson:'Test Kişi',email:'a@example.com',phone:'05320000000',authority:true,terms:true,membership:true};
 assert.equal(corporateApplicationSchema.safeParse(form).success,false);
 assert.equal(corporateApplicationSchema.safeParse({...form,soleTrader:true}).success,true);
 assert.equal(corporateApplicationSchema.safeParse({...form,taxId:"1234567890"}).success,true);
});
test('both signed version copies are generated without sending an email',()=>{
 const files=membershipCopies('2026-12.2');
 assert.equal(files.length,2);
 for(const file of files)assert.equal(Buffer.from(file.content,"base64").toString("ascii",0,5),"%PDF-");
 assert.throws(()=>membershipCopies("unknown"));
});
