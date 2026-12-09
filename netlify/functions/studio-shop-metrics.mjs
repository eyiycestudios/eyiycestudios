import { authorizeStudio, json, noStore, studioSql, tinyJson } from '../shared/studio-auth.mjs';

export const config = { path: '/api/studio/shop-metrics' };
const TYPES = new Map([['cart_add','cart_additions'],['checkout_intent','checkout_intents']]);
const WAT = 'Africa/Douala';
const watDate = new Intl.DateTimeFormat('en-CA',{timeZone:WAT,year:'numeric',month:'2-digit',day:'2-digit'});

function dayOf(value) {
  const p=Object.fromEntries(watDate.formatToParts(value).map(({type,value})=>[type,value]));
  return p.year+'-'+p.month+'-'+p.day;
}
function dayBack(day, offset) {
  const x=new Date(day+'T00:00:00.000Z');
  x.setUTCDate(x.getUTCDate()-offset);
  return x.toISOString().slice(0,10);
}
const zero=()=>({cart_additions:0,checkout_intents:0});

export function createShopMetricsStore(sql) {
  return {
    async increment(type) {
      if (!TYPES.has(type)) throw new Error('Invalid metric');
      await sql.query('SELECT studio_desk.record_shop_metric($1::text)',[type]);
    },
    async rows(start,end) {
      return sql.query('SELECT metric_day::text AS metric_day,event_type,event_count FROM studio_desk.shop_metric_daily WHERE metric_day BETWEEN $1::date AND $2::date ORDER BY metric_day,event_type',[start,end]);
    }
  };
}

async function defaultWriter() {
  const dsn=process.env.EYIYCE_SHOP_METRICS_DATABASE_URL;
  if (!dsn) return null;
  const {neon}=await import('@neondatabase/serverless');
  return createShopMetricsStore(neon(dsn));
}
const defaultReader=async()=>createShopMetricsStore(await studioSql());
function empty() { return new Response(null,{status:204,headers:noStore}); }

export function createShopMetricsHandler({
  authorize=authorizeStudio,writer=defaultWriter,reader=defaultReader,
  enabled=()=>Boolean(process.env.EYIYCE_SHOP_METRICS_DATABASE_URL),now=()=>new Date()
}={}) {
  return async(request,context)=>{
    try {
      const url=new URL(request.url);
      if (request.method==='POST') {
        const site=request.headers.get('sec-fetch-site');
        if (url.protocol!=='https:' || request.headers.get('origin')!==url.origin ||
          (site && site!=='same-origin')) return json({ok:false,error:'Request not allowed.'},403);
        if (request.headers.get('sec-gpc')==='1' || request.headers.get('dnt')==='1') return empty();
        const body=await tinyJson(request,128);
        if (!body || Object.keys(body).length!==1 || !TYPES.has(body.event)) return json({ok:false,error:'Invalid shop event.'},400);
        const db=await writer();
        if (db) await db.increment(body.event);
        return empty();
      }
      if (request.method!=='GET') return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET, POST'});
      if (!await authorize(request,'analytics:read',context)) return json({ok:false,error:'Not authorized.'},403);
      const raw=url.searchParams.get('days')??'30';
      if (!/^[1-9]\d?$/.test(raw) || Number(raw)>90) return json({ok:false,error:'Days must be from 1 to 90.'},400);
      const days=Number(raw);
      const end=dayOf(now()),start=dayBack(end,days-1);
      const dayMap=new Map(Array.from({length:days},(_,i)=>{
        const date=dayBack(end,days-i-1);
        return [date,{date,...zero()}];
      }));
      const rows=await (await reader()).rows(start,end);
      const totals=zero();
      for(const row of rows) {
        const day=dayMap.get(row.metric_day), name=TYPES.get(row.event_type), n=Number(row.event_count);
        if (!day || !name || !Number.isInteger(n) || n<0 || n>10000) throw new Error('Invalid aggregate');
        day[name]=n; totals[name]+=n;
      }
      return json({ok:true,collection_enabled:enabled(),window:{days,start,end,timezone:WAT},totals,series:[...dayMap.values()]});
    }catch{
      return json({ok:false,error:'Shop activity is temporarily unavailable.'},503);
    }
  };
}
export default createShopMetricsHandler();
