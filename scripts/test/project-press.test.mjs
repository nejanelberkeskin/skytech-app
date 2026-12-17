import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { coverage } from '../../lib/press.ts';
import { projectMapEntries } from '../../lib/projects-data.ts';
import { siteOperation } from '../../lib/sites/operations.ts';

test('press index keeps inaccessible articles as unlinked archive records', () => {
  assert.equal(new Set(coverage.map(x => x.publisher)).size, coverage.length);
  assert.ok(coverage.length >= 27);
  const urls = coverage.flatMap(x => x.url ? [x.url] : []);
  assert.equal(new Set(urls).size, urls.length);
  for (const url of urls) assert.equal(new URL(url).protocol, 'https:');
  for (const publisher of ['Haberci TV', 'Gazete Detay']) {
    assert.equal(coverage.find(c => c.publisher === publisher)?.url, null);
  }
});

test('map reflects sharing, participation and monitoring without leaking other site fields', () => {
  const sites = ['released','monitoring','open','scheduled'].map((phase,i) => ({
    id:String(i), province:'İzmir', name:'Saha', phase, acceptsOrders: phase==='open', internal:'hidden',
  }));
  const rows = projectMapEntries([...sites, {...sites[0],province:null}]);
  assert.deepEqual(rows.map(r => r.status), ['completed','completed','active','pilot']);
  assert.ok(rows.every(r => !('internal' in r)));
});

test('field covers and film posters are local, real files and completed galleries are distinct', () => {
  for (const city of ['izmir','canakkale','bursa']) {
    const record = siteOperation(city+'-proje-uygulama-sahasi');
    assert.match(record.satelliteCover,/sentinel2-/);
    assert.equal(Boolean(record.filmPoster),city !== 'bursa');
    for (const path of [record.satelliteCover,record.filmPoster,...(record.photos??[]).map(x=>x.src)].filter(Boolean)) {
      assert.match(path,/^\/images\//);
      assert.ok(existsSync('public'+path),path);
    }
  }
});
