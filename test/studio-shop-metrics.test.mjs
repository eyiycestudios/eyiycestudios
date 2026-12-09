import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createShopMetricsHandler, createShopMetricsStore, config } from '../netlify/functions/studio-shop-metrics.mjs';
import { createShopTracker } from '../public/js/studio-shop-metrics.js';

const endpoint='https://preview.example/api/studio/shop-metrics';
const post=(value,headers={})=>new Request(endpoint,{method:'POST',headers:{Origin:'https://preview.example','Content-Type':'application/json',...headers},body:JSON.stringify(value)});
const fixedNow=()=>new Date('2026-12-08T23:55:00.000Z');
function build({authorized=true,enabled=true}={}) {
  const calls=[];
  const handle=createShopMetricsHandler({
    authorize:async (_,cap)=>authorized&&cap==='analytics:read',
    writer:async()=>enabled?{increment:async (...x)=>calls.push(['increment',...x])}:null,
    reader:async()=>({rows:async (...x)=>{calls.push(['read',...x]);return [
      {metric_day:'2026-12-08',event_type:'cart_add',event_count:4},
      {metric_day:'2026-12-09',event_type:'checkout_intent',event_count:2},
    ];}}),
    now:fixedNow, enabled:()=>enabled
  });
  return {calls,handle};
}
test('anonymous writer sees only an allowlisted literal event',async()=>{
  const {calls,handle}=build();
  assert.equal(config.path,'/api/studio/shop-metrics');
  assert.equal((await handle(post({event:'cart_add'}))).status,204);
  assert.equal((await handle(post({event:'checkout_intent'}))).status,204);
  for(const payload of [
    {event:'paid'}, {event:'cart_add',cart:'sample-cart'}, {event:'cart_add',visitor:'sample-visitor'},
    {event:'checkout_intent',url:'https://preview.example/'}, {event:'x'.repeat(500)}
  ]) assert.ok((await handle(post(payload))).status >= 400);
  assert.equal((await handle(post({event:'cart_add'},{Origin:'https://elsewhere.example'}))).status,403);
  assert.deepEqual(calls,[['increment','cart_add'],['increment','checkout_intent']]);
});
test('optional writer and privacy signals do not affect checkout or write an event',async()=>{
  const one=build({enabled:false});
  assert.equal((await one.handle(post({event:'cart_add'}))).status,204);
  assert.deepEqual(one.calls,[]);
  const two=build();
  assert.equal((await two.handle(post({event:'checkout_intent'},{'Sec-GPC':'1'}))).status,204);
  assert.equal((await two.handle(post({event:'checkout_intent'},{DNT:'1'}))).status,204);
  assert.deepEqual(two.calls,[]);
});
test('only analytics capability can read Cameroon-day aggregate metrics, never sales',async()=>{
  const denied=build({authorized:false});
  assert.equal((await denied.handle(new Request(endpoint))).status,403);
  assert.deepEqual(denied.calls,[]);
  const {calls,handle}=build();
  const r=await handle(new Request(endpoint+'?days=2'));
  assert.equal(r.status,200);
  assert.match(r.headers.get('Cache-Control'),/no-store/);
  assert.deepEqual(await r.json(),{
    ok:true,collection_enabled:true,window:{days:2,start:'2026-12-08',end:'2026-12-09',timezone:'Africa/Douala'},
    totals:{cart_additions:4,checkout_intents:2},
    series:[{date:'2026-12-08',cart_additions:4,checkout_intents:0},{date:'2026-12-09',cart_additions:0,checkout_intents:2}]
  });
  assert.deepEqual(calls,[['read','2026-12-08','2026-12-09']]);
  assert.equal((await handle(new Request(endpoint+'?days=999'))).status,400);
});
test('browser helper sends no cookie, cart contents or referring URL and debounces independently',async()=>{
  const writes=[];
  let now=10000, blocked=false;
  const track=createShopTracker({fetchImpl:async (...args)=>{writes.push(args);},now:()=>now,privacy:()=>blocked});
  await track('cart_add'); await track('cart_add'); await track('checkout_intent');
  now+=1500;
  await track('cart_add'); blocked=true; await track('checkout_intent');
  assert.deepEqual(writes.map(([path,init])=>[path,JSON.parse(init.body)]),[
    ['/api/studio/shop-metrics',{event:'cart_add'}],['/api/studio/shop-metrics',{event:'checkout_intent'}],['/api/studio/shop-metrics',{event:'cart_add'}]
  ]);
  for (const [,init] of writes) {
    assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.keepalive,true);
  }
  const rejected=createShopTracker({fetchImpl:async()=>{throw new Error('offline');},privacy:()=>false});
  await assert.doesNotReject(rejected('cart_add'));
});
test('database store never accepts client context and migration only stores day, event, count',async()=>{
  const calls=[];
  const db=createShopMetricsStore({query:async (...args)=>{calls.push(args);return [];}});
  await db.increment('cart_add');
  await db.rows('2026-12-08','2026-12-09');
  assert.deepEqual(calls.map(([,values])=>values),[['cart_add'],['2026-12-08','2026-12-09']]);
  assert.match(calls[0][0],/studio_desk.record_shop_metric/);
  const migration=await readFile(new URL('../migrations/009_studio_shop_metrics.sql',import.meta.url),'utf8');
  assert.match(migration,/PRIMARY KEY\s*\(metric_day,event_type\)/);
  assert.match(migration,/event_count < 10000/);
  assert.match(migration,/REVOKE ALL ON FUNCTION/);
  assert.doesNotMatch(migration,/\b(ip_address|user_agent|visitor_id|basket_id|referer|email|phone)\b/i);
});
test('existing cart keeps checkout behavior and only instruments actual Shop interactions',async()=>{
  const js=await readFile(new URL('../public/js/store-cart.js',import.meta.url),'utf8');
  assert.match(js,/shop-products/);
  assert.match(js,/studio-shop-metrics\.js/);
  assert.match(js,/trackMetric\('cart_add'\)/);
  assert.match(js,/trackMetric\('checkout_intent'\)/);
  assert.match(js,/window\.open\(wa,'_blank'\)/);
  assert.match(js,/formsubmit\.co\/ajax/);
});
