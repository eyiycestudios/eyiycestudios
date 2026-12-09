import test from "node:test";
import assert from "node:assert/strict";
import { makeAuthorizer,isStudioOrigin,can } from "../netlify/shared/studio-auth.mjs";
import { makeSession } from "../netlify/functions/studio-session.mjs";
const origin="https://studio.example.test",testEmail="owner@example.test";
const ownerId="c0981a2e-3928-4463-8a8f-63bd14d8f676",staffId="6bdf4c7b-213f-4e02-8843-529b2b8a9185";
const request=(method="GET",body,from=origin)=>new Request(origin+"/api/studio-desk/session",{method,headers:{origin:from,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
test("owner requires the configured Identity subject and email together",async()=>{
 const a=makeAuthorizer({origin,ownerEmail:testEmail,ownerId,getUser:async()=>({id:ownerId,email:testEmail}),lookup:async()=>null});
 assert.equal((await a(request(),"team:write")).role,"owner");
 const b=makeAuthorizer({origin,ownerEmail:testEmail,ownerId,getUser:async()=>({id:staffId,email:testEmail,roles:["owner"]}),lookup:async()=>null});
 assert.equal(await b(request(),"team:write"),null);
});
test("server roster defines roles; revoking it takes effect immediately",async()=>{
 let role="print-reviewer";const a=makeAuthorizer({origin,ownerEmail:testEmail,ownerId,getUser:async()=>({id:staffId,email:"staff@example.test",appMetadata:{roles:["owner"]}}),lookup:async()=>role});
 assert.equal((await a(request(),"printers:contact")).role,"print-reviewer");
 assert.equal(await a(request(),"printers:queue"),null);
 role=null;assert.equal(await a(request(),"printers:contact"),null);
 assert.equal(can("accounts-viewer","finance:expense-read"),false);
 assert.equal(can("sales-manager","team:write"),false);
});
test("state-changing calls require exact verified site origin; auth failures close access",async()=>{
 const a=makeAuthorizer({origin,ownerEmail:testEmail,ownerId,getUser:async()=>{throw Error("idp offline")},lookup:async()=>null});
 assert.equal(isStudioOrigin(request("POST",{action:"logout"},"https://another.example.test"),origin),false);
 assert.equal(await a(request(),"session:read"),null);
});
test("login rejects cross-origin requests and returns no credentials or auth internals",async()=>{
 let calls=0;
 const h=makeSession({authorize:async()=>null,origin,configured:()=>true,identity:async()=>({login:async()=>{calls++;throw Error("sensitive provider failure")}})});
 const b={action:"login",email:testEmail,password:"password-sample"};
 assert.equal((await h(request("POST",b,"https://another.example.test"))).status,403);
 assert.equal(calls,0);
 const denied=await h(request("POST",b));assert.equal(denied.status,401);assert.doesNotMatch(await denied.text(),/sensitive|password-sample/);
 const get=await h(request());assert.equal(get.status,401);assert.match(get.headers.get("cache-control"),/no-store/);
});
