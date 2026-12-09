import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const endpoint = new URL('../netlify/functions/studio-affiliate.mjs', import.meta.url);
const module = new URL('../public/admin/affiliate-module.js', import.meta.url);

test('affiliate desk supplies its private browser and server entry points', async () => {
  await assert.doesNotReject(readFile(endpoint));
  const browser = await readFile(module, 'utf8');
  assert.match(browser, /export (?:async )?function renderAffiliateDesk\(/);
});

const request=(method='GET',body,headers={})=>new Request('https://studio.example/api/studio/affiliate',{
  method,
  ...(body!==undefined?{body:JSON.stringify(body)}:{}),
  headers: { 'content-type':'application/json', ...headers },
});

test('affiliate evidence and no-store response require an authorized Studio session', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  const response=await createAffiliateHandler({authorize:async()=>null,store:async()=>{throw Error('unexpected database access');}})(request());
  assert.equal(response.status,403);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.doesNotMatch(await response.text(),/Shipito/);
});

test('authorized evidence is from official direct sources, remains clearly draft, and contains no tagged links', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  const response=await createAffiliateHandler({authorize:async()=>({id:'owner'}),store:async()=>({list:async()=>[]})})(request());
  const body=await response.json();
  assert.equal(response.status,200);
  assert.deepEqual(body.opportunities.map(row=>row.id),['shipito','namecheap','hostinger']);
  const hosts=['www.shipito.com','www.namecheap.com','help.impact.com','www.hostinger.com'];
  for(const row of body.opportunities) {
    assert.equal(row.status,'draft');
    assert.match(row.checked_on,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(row.sources.length>=2);
    for(const source of row.sources) {
      const url=new URL(source.url);
      assert.equal(url.protocol,'https:');
      assert.ok(hosts.includes(url.hostname));
      assert.equal(url.search,'');
      assert.equal(url.hash,'');
    }
  }
  assert.doesNotMatch(JSON.stringify(body),/id_affiliate=|REFERRALCODE=|script>/i);
  assert.match(body.opportunities[0].review_next,/dashboard/i);
  assert.match(body.opportunities[1].cameroon,/not guaranteed/i);
  assert.match(body.opportunities[2].cameroon,/not confirmed/i);
});

test('affiliate review never supports posting, enrollment, or saving an affiliate link', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  const handler=createAffiliateHandler({authorize:async()=>({id:'owner'}),store:async()=>{throw Error('unexpected database access');}});
  for(const unsafe of [
    {id:'shipito',decision:'publish'},
    {id:'namecheap',decision:'enroll'},
    {id:'shipito',decision:'shortlist',affiliateUrl:'https://www.shipito.com/'},
    {id:'invalid',decision:'shortlist'}
  ]) assert.equal((await handler(request('POST',unsafe,{origin:'https://studio.example'}))).status,400);
  assert.equal((await handler(request('PUT'))).status,405);
});

test('review requires a same-origin request and the separate write permission', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  const handler=createAffiliateHandler({authorize:async(_request,permission)=>permission==='affiliate:read'?{id:'content'}:null,store:async()=>{throw Error('unexpected database access');}});
  const payload={id:'shipito',decision:'shortlist'};
  assert.equal((await handler(request('POST',payload,{origin:'https://different.example'}))).status,403);
  assert.equal((await handler(request('POST',payload,{origin:'https://studio.example'}))).status,403);
});

test('private selection records only static opportunity ID, bounded decision, and authenticated actor', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  let decision;
  const handler=createAffiliateHandler({
    authorize:async()=>({id:'studio-user'}),
    store:async()=>({
      list:async()=>decision?[{opportunity_id:decision.id,decision:decision.decision}]:[],
      save:async data=>{decision=data;}
    }),
  });
  const response=await handler(request('POST',{id:'shipito',decision:'shortlist'},{origin:'https://studio.example'}));
  assert.equal(response.status,200);
  assert.deepEqual(decision,{id:'shipito',decision:'shortlist',actor:'studio-user'});
  const listing=await (await handler(request())).json();
  assert.equal(listing.opportunities[0].status,'shortlist');
});

test('research remains available as drafts when private decision storage is unconfigured', async () => {
  const { createAffiliateHandler }=await import(endpoint);
  const response=await createAffiliateHandler({authorize:async()=>({id:'owner'}),store:async()=>{throw Error('private storage error');}})(request());
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.review_available,false);
  assert.ok(body.opportunities.every(row=>row.status==='draft'));
  assert.doesNotMatch(JSON.stringify(body),/private storage error/);
});
