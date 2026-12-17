import test from 'node:test';
import assert from 'node:assert/strict';
import { siteOperation, areaFacts, operationMonth } from '../../lib/sites/operations.ts';
import { siteItemOf } from '../../lib/sites/admin-dto.ts';
import { isCompletedSite } from '../../lib/projects-data.ts';
import { scheduleFor } from '../../lib/orders/schedule.ts';

for (const [city, total, seeded] of [['izmir',600,93.8],['bursa',300,92.8],['canakkale',300,95]]) {
  const slug = city+'-proje-uygulama-sahasi';
  const record = siteOperation(slug);
  test(city+' has a completed season and distinct site, plan and footprint', () => {
    assert.ok(isCompletedSite({slug,phase:'open',acceptsOrders:true}));
    assert.equal(record.season, '2026-2027');
    assert.equal(record.totalAreaHectares, total);
    assert.equal(record.plannedAreaHectares, 100);
    assert.equal(record.seededAreaHectares, seeded);
    const areas = areaFacts(record,'tr');
    assert.equal(areas.find(x=>x.key==='releasedArea')?.value, seeded.toLocaleString('tr')+' ha');
    assert.doesNotMatch(JSON.stringify(record), /seedReport|releasedSeeds|estimatedSeeds/);
    const item = siteItemOf({id:'example',slug,status:'open',is_public:true},{edit:false,publish:false,capacity:false});
    assert.equal(item.visibility.acceptsOrders, true);
    assert.equal(item.seedReport.actual, null);
  });
  test(city+' skips completed work once without changing withdrawal', () => {
    for (const date of ['2026-12-17','2027-03-27','2027-04-01','2027-11-13']) {
      const now = new Date(date+'T12:00:00Z');
      const normal = scheduleFor(now);
      const next = scheduleFor(now,21,record.season);
      assert.equal(next.season.label,'2027-2028');
      assert.equal(next.rolledToNextSeason,date < '2027-04-01');
      assert.ok(next.earliestReleaseOn >= '2027-11-01');
      assert.equal(next.performanceDeadline,'2028-03-31');
      assert.equal(next.withdrawalDeadline,normal.withdrawalDeadline);
    }
  });
}
test('unlisted locations have no record and month precision is retained', () => {
  for (const name of ['__proto__','other','toString']) assert.equal(siteOperation(name),null);
  assert.equal(siteOperation('bursa-proje-uygulama-sahasi').releaseMonth,'2026-12');
  assert.equal(siteOperation("new-address","54a4a573-0a3d-48be-8709-a846d5f592e3"),siteOperation("bursa-proje-uygulama-sahasi"));
  assert.ok(siteOperation("canakkale-proje-uygulama-sahasi").regionalBoundary);
  const izmir = siteOperation('izmir-proje-uygulama-sahasi');
  assert.deepEqual(izmir.monitoringWindow,{from:'2027-05',through:'2027-06'});
  assert.equal(operationMonth(izmir.releaseMonth,'tr'),'Kasım 2026');
  assert.equal(operationMonth(siteOperation('canakkale-proje-uygulama-sahasi').releaseMonth,'en'),'December 2026');
});

test('admin sees only the matching site and season, never an estimate as an actual count', t => {
  const original=process.env.SITE_SEED_REPORTS_JSON;
  t.after(()=>{
    if(original===undefined) delete process.env.SITE_SEED_REPORTS_JSON;
    else process.env.SITE_SEED_REPORTS_JSON=original;
  });
  const read=id=>siteItemOf({id,slug:'bursa-proje-uygulama-sahasi'},{}).seedReport;
  process.env.SITE_SEED_REPORTS_JSON=JSON.stringify({
    'a:2026-2027':{estimated:520,actual:510},
    'b:2026-2027':{estimated:260},
    'c:2025-2026':{actual:101},
    'd:2026-2027':{estimated:'unknown',actual:-1},
  });
  assert.equal(read('a').actual,510);
  assert.equal(read('b').estimated,260);
  for(const id of ['b','c','d','e']) assert.equal(read(id).actual,null);
  process.env.SITE_SEED_REPORTS_JSON='{';
  assert.equal(read('a').actual,null);
});
