import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { config, createEditorialHandler, parseOrganizerHosts } from '../netlify/functions/studio-editorial.mjs';

import { validateDraft as validateCliDraft } from '../scripts/event-editorial.mjs';

const day='2026-12-09';
const id='f1198b1c-238d-48a1-8ce2-cebdc0411b0f';
const secret='test-only-research-bearer-0000000000000000000';
const draft={
 slug:'douala-workshop-market-2026',
 title:'Douala Workshop Market 2026', headline:'What to expect at the Douala Workshop Market',
 summary:'A weekend market with craft demonstrations from independent Douala makers.',
 startDate:'2026-12-11',endDate:'2026-12-12',checkedDate:day,location:'Bonanjo, Douala',
 source:{url:'https://mboapass.com/editorial-fixture?utm_source=seed',label:'Organizer event programme',evidence:'The linked official organizer page describes craft demonstrations and the dates.'},
 intro:'The announced programme includes stalls and local demonstrations.',
 sections:[{heading:'Market programme',body:'Visitors can see craft and textile demonstrations throughout the weekend.'},{heading:'Plan your visit',body:'Check the programme for the announced opening hours before travelling.'}],
 images:[
  {sourceUrl:'https://commons.wikimedia.org/wiki/File:Bonanjo_douala.jpg',creator:'Minette Lontsie',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',alt:'Buildings across Bonanjo',caption:'Illustrative view of Bonanjo. Not an event photo.'},
  {sourceUrl:'https://commons.wikimedia.org/wiki/File:Laptop_on_a_desk.jpg',creator:'Radek Grzybowski',license:'CC0 1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',alt:'A laptop on a desk',caption:'Contextual image only. Not from the market.'},
 ],
};
function fixture(options={}){
 let record=null, calls=[];
 const store={
  ingest:async input=>{
   calls.push(['ingest',input]);
   if(record) return input.idempotencyKey===record.key && input.fingerprint===record.fingerprint?{outcome:'same',id}:{outcome:'conflict'};
   record={id,key:input.idempotencyKey,fingerprint:input.fingerprint,status:'draft',version:1,draft:input.draft};
   return {outcome:'saved',id};
  },
  list:async options=>{calls.push(['list',options]);return record?[{id,status:record.status,version:record.version,draft:record.draft}]:[];},
  exportQueued:async ({id:requestedId,expectedVersion})=>{
   calls.push(['export',requestedId,expectedVersion]);
   if(!record || requestedId!==record.id)return {outcome:'missing'};
   if(record.status!=='queued_for_publish'||expectedVersion!==record.version)return {outcome:'conflict'};
   return {outcome:'ready',id:record.id,version:record.version,fingerprint:record.fingerprint,draft:record.draft};
  },
  transition:async input=>{
   calls.push(['transition',input]);
   if(!record || input.id!==record.id) return {outcome:'missing'};
   if(input.expectedVersion!==record.version) return {outcome:'conflict'};
   const status=input.action==='approve'&&record.status==='draft'?'approved':input.action==='queue_publish'&&record.status==='approved'?'queued_for_publish':input.action==='reject'&&record.status!=='rejected'?'rejected':null;
   if(!status)return {outcome:'conflict'};
   record.status=status; record.version++;
   return {outcome:'updated',id,status,version:record.version};
  },
 };
 const roleCaps={editor:['editorial:read','editorial:approve'],publisher:['editorial:read','editorial:queue'],affiliate:['affiliate:read']};
 const authorize=async(request,capability)=>{
  const actor=request.headers.get('x-fixture-role');
  calls.push(['authorize',capability]);
  return roleCaps[actor]?.includes(capability)?{id:actor+'-uuid',email:'fixture@example.invalid',role:actor}:null;
 };
 return {handler:createEditorialHandler({store,authorize,ingestSecret:secret,trustedHosts:parseOrganizerHosts('mboapass.com'),today:()=>day,...options}),calls};
}
function req(payload, {role,bearer=undefined,key='event-editorial-fixture-v1',query='',origin}={}){
 const headers={};
 if(role) headers['x-fixture-role']=role;
 if(bearer!==undefined)headers.authorization='Bearer '+bearer;
 if(origin!==undefined)headers.origin=origin;
 if(payload!==undefined)Object.assign(headers,{'content-type':'application/json','idempotency-key':key});
 return new Request('https://eyiyce-preview.netlify.app/api/studio/editorial'+query,{method:payload===undefined?'GET':'POST',headers,...payload===undefined?{}:{body:JSON.stringify(payload)}});
}
test('research credentials only create drafts, never list, approve or publish them',async()=>{
 const {handler,calls}=fixture();
 const ingest={action:'ingest',draft};
 assert.equal((await handler(req(ingest))).status,401);
 assert.equal((await handler(req(ingest,{bearer:'wrong'}))).status,401);
 const r=await handler(req(ingest,{bearer:secret}));
 assert.equal(r.status,201);
 assert.deepEqual(await r.json(),{ok:true,id,replayed:false});
 assert.equal(r.headers.get('cache-control'),'no-store');
 const retry=await handler(req(ingest,{bearer:secret}));
 assert.equal(retry.status,200);
 assert.deepEqual(await retry.json(),{ok:true,id,replayed:true});
 assert.equal((await handler(req({...ingest,draft:{...draft,location:'Changed'}},{bearer:secret}))).status,409);
 assert.equal((await handler(req(undefined,{bearer:secret}))).status,403);
 assert.equal((await handler(req({action:'approve',id,expectedVersion:1},{bearer:secret}))).status,403);
 assert.equal((await handler(req({action:'queue_publish',id,expectedVersion:1},{bearer:secret}))).status,403);
 assert.ok(calls.filter(([k])=>k==='ingest').every(([,v])=>!('status' in v.draft)));
});
test('ingestion rejects leaked draft privileges, unsafe source links, mismatched licenses and invalid data without store writes',async()=>{
 const {handler,calls}=fixture();
 for(const bad of [
  {...draft,status:'approved'},
  {...draft,source:{...draft.source,url:'https://mboapass.com.attacker.invalid/a'}},
  {...draft,source:{...draft.source,url:'https://mboapass.com@host.invalid/real'}},
  {...draft,source:{...draft.source,url:'https://mboapass.com:8443/real'}},
  {...draft,source:{...draft.source,url:'http://mboapass.com/real'}},
  {...draft,source:{...draft.source,url:'https://mboapass.com/open?returnTo=https://site.invalid/'}},
  {...draft,source:{...draft.source,url:'https://mboapass.com/'}},
  {...draft,source:{...draft.source,url:'https://mboapass.com/?utm_source=not-an-event'}},
  {...draft,images:[draft.images[0],{...draft.images[1],licenseUrl:'https://creativecommons.org/licenses/by-nc/4.0/'}]},
  {...draft,images:[draft.images[0],{...draft.images[1],sourceUrl:'https://commons.wikimedia.org/wiki/NotAFile'}]},
  {...draft,images:[draft.images[0]]},
  {...draft,images:[draft.images[0],draft.images[0]]},
  {...draft,headline:'<script>Not editorial copy</script>'},
  {...draft,startDate:'2026-02-30'},
  {...draft,endDate:'2026-12-02'},
 ]) assert.equal((await handler(req({action:'ingest',draft:bad},{bearer:secret}))).status,422,bad.source?.url);
 assert.deepEqual(calls,[]);
});
test('review role and publisher have distinct optimistic transitions; publication is never claimed',async()=>{
 const {handler,calls}=fixture();
 await handler(req({action:'ingest',draft},{bearer:secret}));
 assert.equal((await handler(req(undefined,{role:'affiliate'}))).status,403);
 assert.equal((await handler(req({action:'queue_publish',id,expectedVersion:1},{role:'publisher'}))).status,409);
 assert.equal((await handler(req({action:'approve',id,expectedVersion:1},{role:'publisher'}))).status,403);
 const approved=await handler(req({action:'approve',id,expectedVersion:1},{role:'editor'}));
 assert.equal(approved.status,200);
 assert.deepEqual(await approved.json(),{ok:true,id,status:'approved',version:2});
 assert.equal((await handler(req({action:'queue_publish',id,expectedVersion:2},{role:'editor'}))).status,403);
 assert.equal((await handler(req({action:'queue_publish',id,expectedVersion:1},{role:'publisher'}))).status,409);
 assert.equal((await handler(req({action:'publish',id,expectedVersion:2},{role:'publisher'}))).status,400);
 const queued=await handler(req({action:'queue_publish',id,expectedVersion:2},{role:'publisher'}));
 const body=await queued.json();
 assert.deepEqual(body,{ok:true,id,status:'queued_for_publish',version:3});
 assert.equal((await handler(req(undefined,{role:'publisher',query:'?status=queued_for_publish'}))).status,200);
 assert.ok(calls.find(([k,data])=>k==='transition'&&data.action==='queue_publish'&&data.actorId==='publisher-uuid'));
});
test('configuration fails closed and invalid envelopes are bounded',async()=>{
 assert.equal(config.path,'/api/studio/editorial');
 assert.equal(parseOrganizerHosts('https://mboapass.com'),null);
 assert.equal(parseOrganizerHosts('*.mboapass.com'),null);
 assert.equal(parseOrganizerHosts('127.0.0.1'),null);
 for(const options of [{ingestSecret:''},{trustedHosts:null}]){
  const {handler}=fixture(options);
  assert.equal((await handler(req({action:'ingest',draft},{bearer:secret}))).status,503);
 }
 const {handler,calls}=fixture();
 assert.equal((await handler(req({action:'ingest',draft},{bearer:secret,key:'x'}))).status,422);
 assert.equal((await handler(req(undefined,{role:'editor',query:'?limit=88'}))).status,422);
 assert.equal((await handler(req({action:'ingest',draft:{...draft,intro:'X'.repeat(50_000)}},{bearer:secret}))).status,413);
 assert.equal((await handler(req({action:'approve',id,expectedVersion:0},{role:'editor'}))).status,422);
 assert.equal((await handler(req({action:'approve',id,expectedVersion:1},{role:'editor',origin:'https://unrelated.invalid'}))).status,403);
 assert.equal(calls.filter(([k])=>k==='ingest'||k==='transition').length,0);
});
test('SQL persists draft review, no direct public grants and atomic checked transitions',async()=>{
 const sql=await readFile(new URL('../migrations/005_studio_desk_editorial.sql',import.meta.url),'utf8');
 assert.match(sql,/idempotency_key text NOT NULL UNIQUE/);
 assert.match(sql,/source_key text NOT NULL UNIQUE/);
 assert.match(sql,/DEFAULT 'draft'/);
 assert.match(sql,/status = 'approved'[\s\S]{0,70}queued_for_publish/);
 assert.match(sql,/FOR UPDATE/);
 assert.match(sql,/REVOKE ALL ON FUNCTION studio_editorial\.transition_draft[^;]+FROM PUBLIC/);
 assert.doesNotMatch(sql,/'published'/);
});


test('publisher export is a private attachment of the exact queued draft usable by the staging CLI',async()=>{
 const {handler,calls}=fixture();
 const list=(version=3,role='publisher',suffix='')=>req(undefined,{role,query:'?export='+id+'&version='+version+suffix});
 await handler(req({action:'ingest',draft},{bearer:secret}));
 assert.equal((await handler(list(1,'publisher'))).status,409);
 assert.equal((await handler(list(1,'editor'))).status,403);
 assert.equal((await handler(req(undefined,{query:'?export='+id+'&version=1',bearer:secret}))).status,403);
 assert.equal((await handler(req({action:'approve',id,expectedVersion:1},{role:'editor'}))).status,200);
 assert.equal((await handler(list(2))).status,409);
 assert.equal((await handler(req({action:'queue_publish',id,expectedVersion:2},{role:'publisher'}))).status,200);
 assert.equal((await handler(list(2))).status,409);
 assert.equal((await handler(list(3,'publisher','&limit=5'))).status,422);
 assert.equal((await handler(list(3,'publisher','&version=3'))).status,422);
 const report=await handler(list());
 assert.equal(report.status,200);
 assert.equal(report.headers.get('cache-control'),'no-store');
 assert.equal(report.headers.get('content-disposition'),'attachment; filename="eyiyce-event-douala-workshop-market-2026-v3.json"');
 const body=await report.json();
 assert.equal(body.headline,draft.headline);
 assert.equal(body.images[0].title,'File:Bonanjo douala.jpg');
 assert.equal(body.images[0].alt,draft.images[0].alt);
 assert.deepEqual(body._studioApproval.photos[0],draft.images[0]);
 assert.equal(body._studioApproval.draftId,id);
 assert.equal(body._studioApproval.version,3);
 assert.equal(body._studioApproval.target,'test-only');
 assert.match(body._studioApproval.draftSha256,/^[a-f0-9]{64}$/);
 assert.ok(!('status' in body));
 assert.ok(!('actor' in body._studioApproval));
 assert.equal(validateCliDraft(body,{today:day,trusted:new Set(['mboapass.com'])}).slug,draft.slug);
 assert.ok(calls.some(([name,key,version])=>name==='export'&&key===id&&version===3));
 assert.equal((await handler(req({action:'reject',id,expectedVersion:3},{role:'editor'}))).status,200);
 assert.equal((await handler(list(3))).status,409);
});

test('export SQL requires one fresh exact queued version without public grants',async()=>{
 const sql=await readFile(new URL('../migrations/010_studio_desk_editorial_export.sql',import.meta.url),'utf8');
 assert.match(sql,/status\s*<>\s*'queued_for_publish'/i);
 assert.match(sql,/version\s*<>\s*p_version/i);
 assert.match(sql,/approved_at is null/i);
 assert.match(sql,/older\.checked_date|item\.checked_date/);
 assert.match(sql,/REVOKE ALL ON FUNCTION studio_editorial\.export_queued_draft[^;]+FROM PUBLIC/);
});
