import { authorizeStudio,json } from "../shared/studio-auth.mjs";
export const config={path:"/api/studio-desk/analytics"};
const endpoint="https://api.cloudflare.com/client/v4/graphql";
const query=`query EyiyceNewTraffic($account: String!, $site: String!, $start: Time!, $end: Time!) {
 viewer { accounts(filter: {accountTag: $account}) {
  traffic: rumPageloadEventsAdaptiveGroups(limit: 1, filter: {siteTag: $site, datetime_geq: $start, datetime_leq: $end}) {
   count sum { visits }
  }
 } }
}`;
const validId=s=>typeof s==="string"&&/^[a-z0-9]{32}$/i.test(s);
const toNumber=v=>(typeof v==="number"||typeof v==="string")&&/^\d+$/.test(String(v))&&Number.isSafeInteger(Number(v))?Number(v):null;
export function makeAnalytics({authorize,settings,fetcher=fetch,clock=()=>new Date()}){
 return async request=>{
  if(request.method!=="GET")return json({ok:false,error:"Method not allowed."},405,{allow:"GET"});
  const p=await authorize(request,"analytics:read");
  if(!p)return json({ok:false,error:"Analytics access required."},403);
  const {account,site,token,startDate}=settings();
  if(!validId(account)||!validId(site)||typeof token!=="string"||token.length<20||
     typeof startDate!=="string"||!/^\d{4}-\d{2}-\d{2}T[\d:]+Z$/.test(startDate))
    return json({ok:false,error:"Cloudflare live feed has not been configured."},503);
  const requested=Number(new URL(request.url).searchParams.get("days")||"7");
  if(![1,7,30].includes(requested))return json({ok:false,error:"Choose 1, 7 or 30 days."},400);
  const now=clock().valueOf(),anchor=Date.parse(startDate);
  if(!Number.isFinite(anchor)||anchor>now)return json({ok:false,error:"Analytics start date is not valid."},503);
  const start=new Date(Math.max(anchor,now-requested*86400000)).toISOString(),end=new Date(now).toISOString();
  try{
   const r=await fetcher(endpoint,{method:"POST",redirect:"error",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({query,variables:{account,site,start,end}}),signal:AbortSignal.timeout(8000)});
   const data=await r.json();
   const rows=data?.data?.viewer?.accounts?.[0]?.traffic;
   if(!r.ok||data?.errors?.length||!Array.isArray(rows))throw Error();
   const pageViews=rows.length?toNumber(rows[0]?.count):0;
   const visits=rows.length?toNumber(rows[0]?.sum?.visits):0;
   if(pageViews===null||visits===null)throw Error();
   return json({ok:true,source:"Cloudflare Web Analytics",start,end,pageViews,visits});
  }catch{return json({ok:false,error:"Cloudflare totals are not available yet. Check the read-only token and site access."},502)}
 };
}
export default makeAnalytics({authorize:authorizeStudio,settings:()=>({
 account:process.env.EYIYCE_CF_ACCOUNT,site:process.env.EYIYCE_CF_WEB_SITE_TAG,token:process.env.EYIYCE_CF_READ_TOKEN,startDate:process.env.EYIYCE_CF_START_DATE
})});
