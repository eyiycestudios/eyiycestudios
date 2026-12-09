import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeAnalytics} from '../netlify/functions/studio-analytics.mjs';
import {makeProjectInbox} from '../netlify/functions/studio-project-inbox.mjs';

test('live analytics starts at the cutover date, and never calls Cloudflare when signed out',async()=>{
 let call;let rights=false;
 const handler=makeAnalytics({authorize:async()=>rights,settings:()=>({account:'a'.repeat(32),site:'b'.repeat(32),token:'secret'.repeat(5),startDate:'2026-12-09T10:00:00Z'}),
 clock:()=>new Date('2026-12-09T13:00:00Z'),fetcher:async(url,opts)=>{
   call=JSON.parse(opts.body);
   return Response.json({data:{viewer:{accounts:[{traffic:[{count:45,sum:{visits:19}}]}]}}});
 }});
 const r=new Request('https://example.com/api/studio-desk/analytics?days=30');
 assert.equal((await handler(r)).status,403);assert.equal(call,undefined);
 rights=true;const result=await handler(r);assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{ok:true,source:'Cloudflare Web Analytics',start:'2026-12-09T10:00:00.000Z',end:'2026-12-09T13:00:00.000Z',pageViews:45,visits:19});
 assert.equal(call.variables.start,'2026-12-09T10:00:00.000Z');
 assert.match(result.headers.get('cache-control'),/no-store/);
});

test('project inbox never reads contacts without access, and safely reports storage failure',async()=>{
 let calls=0, allowed=false;
 const handler=makeProjectInbox({authorize:async(r,cap)=>allowed&&cap==='enquiries:read',store:async()=>{calls++;throw Error('private db detail')}});
 const req=new Request('https://example.com/api/studio-desk/project-inbox');
 assert.equal((await handler(req)).status,403);assert.equal(calls,0);
 allowed=true;
 const res=await handler(req);assert.equal(res.status,503);assert.doesNotMatch(await res.text(),/private db detail/);
});
