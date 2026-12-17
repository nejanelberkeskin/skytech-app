// Run against a local application backed by scripts/e2e/seo-fixture.mjs only.
import { chromium } from 'playwright';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
const base=process.env.BASE || 'http://127.0.0.1:3352';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname)) throw Error('Local only');
const out=process.env.OUTPUT || '../outputs/site-operations';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const results=[],network=[],errors=[];
const check=(name,ok)=>{results.push({name,ok:!!ok});if(!ok)console.log('FAIL',name);};
const privateInfo=/seedReport|releasedSeeds|estimatedSeeds|capacity_seeds|filled_seeds|reserved_seeds|1[34][.,\s]?0{3}[.,\s]?0{3}|12[.,\s]?992[.,\s]?000/;
try {
  for(const locale of ['tr','en']) for(const width of [390,1440]) {
    const context=await browser.newContext({viewport:{width,height:900}});
    const t=JSON.parse(await readFile(new URL('../../messages/'+locale+'.json',import.meta.url)));
    const tag=locale+'-'+width;
    const prefix=base+(locale==='tr'?'':'/'+locale);
    const scripts=[];
    await context.route('**/*',route=>{
      const r=route.request(),allowed=new URL(r.url()).origin===base && ['GET','HEAD'].includes(r.method());
      network.push({tag,url:r.url(),method:r.method(),allowed});
      return allowed?route.continue():route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('response',r=>{
      if(r.request().resourceType()==='script') scripts.push(r.text().then(s=>check(tag+' public JS '+r.url(),!privateInfo.test(s))).catch(e=>errors.push(String(e))));
    });
    async function visit(path) {
      const r=await page.goto(prefix+path,{waitUntil:'load'});
      check(tag+path+' route',r.status()===200&&new URL(page.url()).pathname===new URL(prefix+path).pathname);
      const body=await page.locator('body').innerText();
      check(tag+path+' private data',!privateInfo.test(body)&&!privateInfo.test(await r.text()));
      check(tag+path+' width',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      return body;
    }
    const done=t.siteOperation.seasonComplete.replace('{season}','2026-2027');
    for(const path of ['/projeler','/sahalar']){
      const body=await visit(path);
      check(tag+path+' three completed seasons',body.split(done).length===4);
      check(tag+path+' new purchases',body.includes(t.siteOperation.nextSowing));
    }
    for(const [slug,total,area] of [['izmir',600,93.8],['bursa',300,92.8],['canakkale',300,95]]) {
      const path='/sahalar/'+slug+'-proje-uygulama-sahasi';
      const body=await visit(path);
      check(tag+slug+' history',body.includes(done)&&body.includes('100 ha')&&body.includes('≈ '+total+' ha'));
      check(tag+slug+' area',body.includes(area.toLocaleString(locale)+' ha')&&!body.includes('382'));
      check(tag+slug+' new orders',body.includes(t.siteOperation.nextSowing)&&await page.locator('a[href*="'+path+'/katil"]').count()>0);
      check(tag+slug+' no auto playback',!await page.locator('iframe[src*="youtube"],video[autoplay]').count());
      if(locale==='tr') {
        await page.locator('dl').first().evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-245,behavior:'instant'}));
        await page.getByRole('button',{name:'Yalnız zorunlu',exact:true}).click({timeout:1100}).catch(()=>{});
        await page.screenshot({path:out+'/'+slug+'-'+tag+'.png'});
      }
      const wizard=await visit(path+'/katil');
      check(tag+slug+' wizard',wizard.includes(t.siteOperation.nextSowing)&&!wizard.includes('2028'));
    }
    await Promise.all(scripts);
    await context.close();
  }
} finally {
  await browser.close();
  check('no page errors',!errors.length);
  check('read-only local traffic',network.every(r=>r.allowed));
  await writeFile(out+'/browser.json',JSON.stringify({results,errors},null,2));
  await writeFile(out+'/network.json',JSON.stringify(network,null,2));
  console.log(results.filter(r=>r.ok).length+'/'+results.length);
  if(results.some(r=>!r.ok))process.exitCode=1;
}
