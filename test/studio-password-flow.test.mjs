import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {makeSession} from '../netlify/functions/studio-session.mjs';

const origin='https://eyiycestudios27.netlify.app';
const fakeToken='fake-for-test_a1b2c3';
const chosen='Test-only password 123';
const body=(action, overrides={})=>JSON.stringify({action,token:fakeToken,password:chosen,...overrides});
const post=(payload,from=origin)=>new Request(origin+'/api/studio-desk/session',{method:'POST',headers:{origin:from,'content-type':'application/json'},body:payload});
test('recovery and invitation use distinct provider operations with same-origin protection',async()=>{
 const calls=[];
 const run=makeSession({authorize:async()=>null,origin,configured:()=>true,identity:async()=>({
   acceptInvite:(t,p)=>calls.push(['invite',t,p]),recoverPassword:(t,p)=>calls.push(['recover',t,p])
 })});
 assert.equal((await run(post(body('recover'),'https://example.invalid'))).status,403);
 assert.equal((await run(post(body('recover',{password:'short'})))).status,422);
 assert.equal((await run(post(body('recover',{token:'////bad/token'})))).status,422);
 assert.equal((await run(post(body('recover')))).status,200);
 assert.equal((await run(post(body('accept')))).status,200);
 assert.deepEqual(calls,[['recover',fakeToken,chosen],['invite',fakeToken,chosen]]);
});
test('expired reset messages do not expose email, token, or provider details',async()=>{
 const run=makeSession({authorize:async()=>null,origin,configured:()=>true,identity:async()=>({recoverPassword(){throw new Error(fakeToken)}})});
 const res=await run(post(body('recover')));
 assert.equal(res.status,401);
 assert.match(res.headers.get('cache-control'),/no-store/);
 assert.match(await res.text(),/expired|invalid/i);
});
test('homepage forwards only invite and recovery fragments to the branded admin, before tracking scripts',()=>{
 const home=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(home,/<script src="\/js\/studio-auth-landing.js"><\/script>/);
 const at=home.indexOf('/js/studio-auth-landing.js'),tracker=home.indexOf('pagead2.googlesyndication.com');
 assert.ok(at>=0&&tracker>at);
 const code=readFileSync(new URL('../public/js/studio-auth-landing.js',import.meta.url),'utf8');
 function simulate(hash){const actions=[];runInNewContext(code,{
   location:{pathname:'/',search:'',hash,replace:v=>actions.push(['go',v])},
   history:{replaceState:(_a,_b,v)=>actions.push(['strip',v])}
 });return actions;}
 for(const t of ['invite_token','recovery_token']){
   assert.deepEqual(simulate('#'+t+'='+fakeToken),[['strip','/'],['go','/admin/#'+t+'='+fakeToken]]);
 }
 assert.deepEqual(simulate('#services'),[]);
 assert.deepEqual(simulate('#invite_token=//example.invalid'),[['strip','/']]);
 assert.deepEqual(simulate('#recovery_token='+fakeToken+'&next=/bad'),[['strip','/']]);
});
