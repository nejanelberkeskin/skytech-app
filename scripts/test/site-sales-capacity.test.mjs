import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDb, insertOrder, IDS } from './pglite-db.mjs';
import { salesCapacity } from '../../lib/sites/sales-capacity.ts';
import { salesSettingsSchema } from '../../lib/orders/settings-schema.ts';
import { loadSource } from './load-source.mjs';

const sql = await readFile(new URL('../../supabase/migrations/20261130201710_unified_price_and_site_sales_capacity.sql', import.meta.url), 'utf8');
async function dbBefore() {
  const db = await createDb();
  const fields = await readFile(new URL('../../supabase/migrations/015_project_sites.sql',import.meta.url),'utf8');
  await db.exec(fields.slice(fields.indexOf('ALTER TABLE public.lands'),fields.indexOf('DO $$')));
  await db.exec(await readFile(new URL('../../supabase/migrations/041_land_media_links.sql',import.meta.url),'utf8'));
  await db.exec(`ALTER ROLE service_role BYPASSRLS;
    ALTER TABLE lands ADD COLUMN region text, ADD COLUMN is_corporate boolean DEFAULT false,
      ADD COLUMN lat numeric, ADD COLUMN lng numeric, ADD COLUMN created_at timestamptz DEFAULT now();
    UPDATE lands SET area_hectares=capacity_seeds/5000.0;
    GRANT SELECT ON lands TO anon,authenticated;
    GRANT SELECT (id,name,area_hectares) ON lands TO anon,authenticated;
    GRANT SELECT ON lands,release_orders TO service_role;`);
  return db;
}
async function apply(db) { await db.exec(`BEGIN;\n${sql}\nCOMMIT;`); }

test('sales limits use treated hectares, not physical seed estimates; decimals and invalid input', () => {
  assert.equal(salesCapacity(100),500000);
  assert.equal(salesCapacity(92.8),464000);
  assert.equal(salesCapacity(95),475000);
  assert.equal(salesCapacity(0.01),50);
  assert.equal(salesCapacity(42.456),212300);
  for (const value of [null, undefined, 0, -1, NaN, Infinity, 20000.01]) assert.equal(salesCapacity(value),null);
});

test('migration sets one price, retains old orders and enforces capacity under actual reservation RPC', async () => {
  const db=await dbBefore();
  try {
    await db.exec(`UPDATE lands SET area_hectares=100 WHERE id='${IDS.land}'`);
    const order=await insertOrder(db,{quantity:20,unit:1000});
    await apply(db);
    assert.deepEqual((await db.query('SELECT unit_price_kurus,seed_ball_unit_price_kurus FROM sales_settings')).rows[0],{unit_price_kurus:4000,seed_ball_unit_price_kurus:4000});
    assert.equal((await db.query('SELECT unit_price_kurus FROM release_orders WHERE id=$1',[order])).rows[0].unit_price_kurus,1000);
    assert.equal((await db.query('SELECT capacity_seeds FROM lands WHERE id=$1',[IDS.land])).rows[0].capacity_seeds,500000);
    assert.equal((await db.query('SELECT reserve_release_capacity($1,499000) ok',[IDS.land])).rows[0].ok,true);
    assert.equal((await db.query('SELECT reserve_release_capacity($1,1) ok',[IDS.land])).rows[0].ok,false);
    await assert.rejects(db.exec('UPDATE sales_settings SET seed_ball_unit_price_kurus=5000'),/sales_settings_unified_price/);
    await assert.rejects(db.query('UPDATE lands SET capacity_seeds=600000 WHERE id=$1',[IDS.land]),/lands_hectare_sales_capacity/);
  } finally { await db.close(); }
});

test('migration refuses missing areas or a limit below existing holds, with transactional rollback', async () => {
  const db=await dbBefore();
  try {
    await db.exec(`UPDATE lands SET area_hectares=NULL WHERE id='${IDS.land}'`);
    await assert.rejects(apply(db),/treated area/); await db.exec('ROLLBACK');
    await db.exec(`UPDATE lands SET area_hectares=0.1 WHERE id='${IDS.land}'`);
    await assert.rejects(apply(db),/existing commitments/); await db.exec('ROLLBACK');
    assert.equal((await db.query('SELECT unit_price_kurus FROM sales_settings')).rows[0].unit_price_kurus,1000);
    assert.equal((await db.query('SELECT reserved_seeds FROM lands WHERE id=$1',[IDS.land])).rows[0].reserved_seeds,1000);
  } finally { await db.close(); }
});

test('percentage counts real paid orders only; unpaid, refunded, test and unallocated late payments excluded', async () => {
  const db=await dbBefore();
  try {
    await db.exec(`UPDATE lands SET area_hectares=100 WHERE id='${IDS.land}'`);
    await insertOrder(db,{status:'paid',quantity:105000});
    await insertOrder(db,{status:'refunded',quantity:10000});
    await insertOrder(db,{status:'paid',is_test:true,quantity:10000});
    const unheld=await insertOrder(db,{status:'paid',quantity:10000});
    await db.query(`UPDATE release_orders SET payment_meta='{"capacityHeld":false}' WHERE id=$1`,[unheld]);
    await apply(db);
    await insertOrder(db,{status:'awaiting_payment',paid_at:null,quantity:10000});
    const rows=(await db.query('SELECT * FROM site_sales_progress()')).rows;
    assert.deepEqual(rows.find(r=>r.land_id===IDS.land),{land_id:IDS.land,sales_percent:21});
    assert.equal(rows.find(r=>r.land_id===IDS.siteA).sales_percent,0);
    assert.equal(rows.some(r=>r.land_id===IDS.siteB),false,'private site absent');
    for (const role of ['anon','authenticated']) {
      await db.exec(`SET ROLE ${role}`);
      await assert.rejects(db.query('SELECT capacity_seeds FROM lands'),/permission denied/);
      await assert.rejects(db.query('SELECT * FROM lands'),/permission denied/);
      await assert.rejects(db.query('SELECT * FROM site_sales_progress()'),/permission denied/);
      assert.ok((await db.query('SELECT id,name,area_hectares FROM lands')).rows.length);
      await db.exec('RESET ROLE');
    }
    await db.exec('SET ROLE service_role');
    assert.equal((await db.query('SELECT * FROM site_sales_progress() WHERE land_id=$1',[IDS.land])).rows[0].sales_percent,21);
    await db.exec('RESET ROLE');
    const fn=(await db.query("SELECT prosecdef,proconfig FROM pg_proc WHERE proname='site_sales_progress'")).rows[0];
    assert.equal(fn.prosecdef,false);
    assert.deepEqual(fn.proconfig,['search_path=""']);
  } finally { await db.close(); }
});

const types=await import('../../lib/sites/types.ts');
const slug=await import('../../lib/sites/slug.ts');
const media=await import('../../lib/sites/media-links.ts');
const localization=await import('../../lib/sites/localization.ts');
const operations=await import('../../lib/sites/operations.ts');
function sitesModule(rpcResult, overrides={}) {
  const row={id:IDS.land,slug:'test-saha',name:'Test Saha',area_hectares:100,status:'open',is_public:true,species_slugs:[],capacity_seeds:500000,filled_seeds:98765,reserved_seeds:43210,...overrides};
  const q={};for(const m of ['select','eq','in','order'])q[m]=()=>q;
  q.then=(a,b)=>Promise.resolve({data:[row],error:null}).then(a,b);
  return loadSource('lib/sites/data.ts',{'server-only':{},react:{cache:f=>f},'@/lib/supabase/server':{createServiceRoleClient:()=>({from:()=>q,rpc:async()=>rpcResult})},'@/lib/seed-data':{SEED_TYPES_FALLBACK:[]},'./fixtures':{SITE_FIXTURES:[]},'./slug':slug,'./types':types,'./media-links':media,'./localization':localization,'./operations':operations});
}

test('public projection cannot serialize private columns even if upstream overshares; invalid/unavailable percent is null',async()=>{
  const sites=await sitesModule({data:[{land_id:IDS.land,sales_percent:21,capacity_seeds:500000}],error:null}).getProjectSites();
  assert.equal(sites[0].salesPercent,21);
  const text=JSON.stringify(sites);
  for(const secret of ['capacity_seeds','filled_seeds','reserved_seeds','500000','98765','43210'])assert.ok(!text.includes(secret),secret);
  for(const response of [{data:null,error:{message:'offline'}},{data:[{land_id:IDS.land,sales_percent:21.25}],error:null}]) {
    assert.equal((await sitesModule(response).getProjectSites())[0].salesPercent,null);
  }
});

test('settings reject split pricing before it can be persisted',()=>{
  const valid={unitPriceKurus:4000,seedBallUnitPriceKurus:4000,minQuantity:20,maxQuantity:100000,quantityPresets:[50,100],vatRate:20,invoiceTiming:'on_performance',prepDays:21,paymentTtlMinutes:45,ordersPaused:true};
  assert.ok(salesSettingsSchema.safeParse(valid).success);
  const result=salesSettingsSchema.safeParse({...valid,seedBallUnitPriceKurus:5000});
  assert.equal(result.success,false);
  assert.ok(result.error.issues.some(i=>i.message==='samePriceRequired'));
});

test('price change is blocked while a live checkout is open', async () => {
  const db=await dbBefore();
  try {
    await insertOrder(db,{status:'awaiting_payment',paid_at:null,quantity:10000});
    await assert.rejects(apply(db), /Unsettled checkouts/);
    await db.exec("ROLLBACK");
    assert.equal((await db.query("SELECT count(*)::int AS n FROM release_orders WHERE status='awaiting_payment'")).rows[0].n,1);
  } finally {await db.close()}
});

test('completed operations respect the current listing state independently',async()=>{
  for(const city of ['izmir','canakkale','bursa']) {
    for(const status of ['open','full','monitoring','seeded','scheduled']) {
      const [site] = await sitesModule({data:[]},{slug:city+'-proje-uygulama-sahasi',status}).getProjectSites();
      assert.equal(site.acceptsOrders,status==='open');
      assert.ok(!('seedReport' in site));
    }
  }
});
