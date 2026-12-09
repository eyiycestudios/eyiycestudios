import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFinanceHandler, createFinanceStore, config } from '../netlify/functions/studio-finance.mjs';

const url='https://test.example/api/studio/finance';
const now=()=>new Date('2026-12-09T23:30:00.000Z');
const ids=['76ae5475-289e-4f99-a32c-40584e9dc19f','8bedd9df-5663-48b2-9a66-86d4fc242182','d11d46e4-154f-4ed6-9dce-896f95a66454'];
const person={id:'studio-staff-1',role:'owner'};
const sale={action:'record',kind:'sale',request_id:ids[0],entry_date:'2026-12-10',description:'Printing receipt',counterparty:'Fixture client',amount_fcfa:100000};
const expense={...sale,kind:'expense',request_id:ids[1],description:'Paper fixture'};
const cap = {
  owner:['finance:sales-read','finance:expense-read','finance:sales-write','finance:expense-write','finance:confirm'],
  sales_manager:['finance:sales-read','finance:sales-write'],
  bookkeeper:['finance:sales-read','finance:expense-read','finance:sales-write','finance:expense-write','finance:confirm'],
  accounts_viewer:[],
};
function setup(role='owner', makeStore) {
  const calls=[];
  const state=makeStore??{
    async list(params) {
      calls.push(['list',params]);
      const summary={};
      if(params.kinds.includes('sale')) summary.sales={awaiting_fcfa:100000,confirmed_fcfa:0,voided_fcfa:0};
      if(params.kinds.includes('expense')) summary.expenses={awaiting_fcfa:0,confirmed_fcfa:35000,voided_fcfa:0};
      return {entries:[],summary,has_more:false};
    },
    async record(data) { calls.push(['record',data]); return {id:ids[2],status:'awaiting',idempotent:false}; },
    async action(data) { calls.push(['action',data]); return {id:ids[2],status:data.action==='confirm'?'confirmed':'voided',idempotent:false}; },
  };
  return {calls,handle:createFinanceHandler({
    now,
    authorize:async (_, capability)=>cap[role].includes(capability)?{...person,role}:null,
    getStore:()=>state
  })};
}
function get(query='') { return new Request(url+query); }
function post(data,headers={}) { return new Request(url,{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://test.example',...headers},body:JSON.stringify(data)}); }

test('route is private, and sales manager sees sales totals only',async()=>{
  assert.equal(config.path,'/api/studio/finance');
  const {handle,calls}=setup('sales_manager');
  const r=await handle(get());
  assert.equal(r.status,200);
  assert.match(r.headers.get('Cache-Control'),/no-store/);
  const json=await r.json();
  assert.equal(json.summary.sales.awaiting_fcfa,100000);
  assert.ok(!('expenses' in json.summary));
  assert.deepEqual(calls,[['list',{kinds:['sale'],limit:50,offset:0}]]);
  assert.equal(json.access.confirm,false);
  assert.equal((await handle(get('?kind=expense'))).status,403);
  assert.equal((await setup('accounts_viewer').handle(get())).status,403);
});

test('only authorized manual records create awaiting sales and expenses',async()=>{
  const {handle,calls}=setup('sales_manager');
  assert.equal((await handle(post(expense))).status,403);
  const r=await handle(post(sale));
  assert.equal(r.status,201);
  assert.deepEqual(await r.json(),{ok:true,id:ids[2],status:'awaiting',idempotent:false});
  assert.equal(calls[0][1].actor_id,person.id);
  assert.equal(calls[0][1].kind,'sale');
  const bookkeeper=setup('bookkeeper');
  assert.equal((await bookkeeper.handle(post(expense))).status,201);
});

test('manual amounts are whole positive FCFA, dates real and not future, and clients cannot set status or actor',async()=>{
  const {handle,calls}=setup();
  for(const data of [{...sale,amount_fcfa:5.5},{...sale,amount_fcfa:-1},{...sale,amount_fcfa:'500'},{...sale,amount_fcfa:2147483648},{...sale,description:'  '},{...sale,entry_date:'2026-02-30'},{...sale,entry_date:'2026-12-11'},{...sale,status:'confirmed'},{...sale,actor_id:'bogus'}]){
    assert.equal((await handle(post(data))).status,400,JSON.stringify(data));
  }
  assert.deepEqual(calls,[]);
});

test('confirmation and voiding are separate audited actions and need their evidence',async()=>{
  const confirm={action:'confirm',entry_id:ids[2],request_id:ids[0],paid_on:'2026-12-09',payment_reference:'Receipt 101'};
  assert.equal((await setup('sales_manager').handle(post(confirm))).status,403);
  const {handle,calls}=setup('bookkeeper');
  assert.equal((await handle(post({...confirm,paid_on:''}))).status,400);
  assert.equal((await handle(post({action:'void',entry_id:ids[2],request_id:ids[1],reason:''}))).status,400);
  const r=await handle(post(confirm));
  assert.equal(r.status,200);
  assert.equal((await r.json()).status,'confirmed');
  await handle(post({action:'void',entry_id:ids[2],request_id:ids[1],reason:'Correcting duplicate invoice'}));
  assert.deepEqual(calls.map(([method,x])=>[method,x.action,x.actor_id,x.paid_on,x.reason]),[
    ['action','confirm',person.id,'2026-12-09',null],['action','void',person.id,null,'Correcting duplicate invoice']
  ]);
});

test('blocks cross-site submissions, preserves retry semantics, and keeps database errors private',async()=>{
  const {handle}=setup('owner',{record:async()=>({id:ids[2],status:'awaiting',idempotent:true})});
  assert.equal((await handle(post(sale,{Origin:'https://elsewhere.example'}))).status,403);
  assert.equal((await handle(post({...sale,description:'x'.repeat(17000)}))).status,413);
  const d=await handle(post(sale));
  assert.equal(d.status,200);
  assert.equal((await d.json()).idempotent,true);
  const failing=setup('owner',{record:async()=>{throw new Error('do not leak finance details');}});
  const r=await failing.handle(post(sale));
  assert.equal(r.status,503);
  assert.doesNotMatch(await r.text(),/do not leak/);
});

test('database adapter uses parameters and enforces sales-only summaries on permitted kinds',async()=>{
  const queries=[];
  const db=createFinanceStore({
    async query(text,values){
      queries.push({text,values});
      if(/LIMIT/i.test(text)) return [{id:ids[2],kind:'sale',amount_fcfa:123,status:'confirmed'}];
      if(/GROUP BY/i.test(text)) return [{kind:'sale',status:'confirmed',total:'123'}];
      throw new Error('unexpected statement');
    },
  });
  assert.deepEqual(await db.list({kinds:['sale'],limit:20,offset:1}),{
    entries:[{id:ids[2],kind:'sale',amount_fcfa:123,status:'confirmed'}],
    summary:{sales:{awaiting_fcfa:0,confirmed_fcfa:123,voided_fcfa:0}},
    has_more:false,
  });
  assert.ok(queries.every(q=>q.text.includes('kind = ANY($1::text[])')));
  assert.ok(queries.every(q=>q.values[0].join(',')==='sale'));
  const sql=await readFile(new URL('../migrations/004_studio_desk_finance.sql',import.meta.url),'utf8');
  assert.match(sql,/BEFORE UPDATE OR DELETE OR TRUNCATE/i);
  assert.match(sql,/FOR UPDATE/i);
  assert.match(sql,/REVOKE ALL ON FUNCTION/i);
});
