import { createHash, timingSafeEqual } from 'node:crypto';

export const config = { path: '/api/studio/editorial' };
const BODY_LIMIT = 48_000;
const DAY = 86_400_000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SECRET = /^[A-Za-z0-9._~-]{32,256}$/;
const ID_KEY = /^[A-Za-z0-9._:-]{8,120}$/;
const ACTOR = /^[A-Za-z0-9@._:-]{1,120}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){2,12}$/;
const STATUS = new Set(['draft','approved','rejected','queued_for_publish']);
const actions = new Map([['approve','editorial:approve'],['reject','editorial:approve'],['queue_publish','editorial:queue']]);
const hash = (input) => createHash('sha256').update(input).digest('hex');
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value, required, optional=[]) =>
 isRecord(value) && required.every(key => Object.hasOwn(value,key)) && Object.keys(value).every(key=>required.includes(key)||optional.includes(key));

class InvalidInput extends Error {}
const invalid = () => { throw new InvalidInput('Invalid editorial input'); };
const asText = (value,min,max) => {
 if (typeof value!=='string' || value.length>max || /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value)) invalid();
 const text=value.normalize('NFC').trim();
 if(text.length<min || text.length>max) invalid();
 return text;
};
function ISODate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))invalid();
 const date=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)invalid();
 return +date;
}
function doualaToday(){
 const keys=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Douala',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts();
 const parts=Object.fromEntries(keys.map(({type,value})=>[type,value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
export function parseOrganizerHosts(configured){
 if(typeof configured!=='string' || !configured.trim() || configured.length>4000)return null;
 const hosts=configured.split(',').map(host=>host.trim().toLowerCase());
 if(hosts.length>40 || hosts.some(host=>!isOrganizerHostname(host)))return null;
 return new Set(hosts);
}
function isOrganizerHostname(host){
 return typeof host==='string' && host.length<=250 &&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host) &&
  !/\.(?:localhost|local|internal|test|invalid|example)$/.test(host);
}
function standardHttps(value){
 if(typeof value!=='string'||value.length>700||value!==value.trim()||/[\\\u0000-\u0020\u007f]/.test(value))invalid();
 const match=/^https:\/\/([^/?#]+)(?=[/?#]|$)/i.exec(value);
 if(!match||/[@:%]/.test(match[1]))invalid();
 const url=URL.parse(value);
 if(!url||url.protocol!=='https:'||url.username||url.password||url.port)invalid();
 return url;
}
const tracking = key => /^(?:utm_|fbclid$|gclid$|msclkid$)/i.test(key);
function organizerUrl(value,hosts){
 const url=standardHttps(value);
 if(!hosts.has(url.hostname) || !isOrganizerHostname(url.hostname))invalid();
 if ((!url.pathname || url.pathname==='/') && ![...url.searchParams.keys()].some(key=>!tracking(key))) invalid();
 for(const [key,param] of url.searchParams){
  if(/^(?:redirect(?:_uri|_url|to)?|return(?:_to|url|to)?|continue|url|next|goto|target|dest(?:ination)?)$/i.test(key) ||
    /(?:^|[^\w])(?:https?:\/\/|\/\/)/i.test(param))invalid();
 }
 return url;
}
function sourceKey(url){
 const clean=new URL(url);
 clean.hash='';
 for(const key of [...clean.searchParams.keys()])if(tracking(key))clean.searchParams.delete(key);
 clean.searchParams.sort();
 return hash(clean.hostname.replace(/^www\./,'')+clean.pathname.replace(/\/+$/,'')+clean.search);
}
function sourceLink(value,hosts){
 if(!exactKeys(value,['url','label','evidence']))invalid();
 return {url:organizerUrl(value.url,hosts).href,label:asText(value.label,5,130),evidence:asText(value.evidence,20,700)};
}
const legal=new Map([
 ['CC0 1.0','/publicdomain/zero/1.0/'],
 ...['4.0','3.0','2.5','2.0'].flatMap(version=>[['CC BY '+version,'/licenses/by/'+version+'/'],['CC BY-SA '+version,'/licenses/by-sa/'+version+'/']]),
]);
function photoRights(image){
 if(!exactKeys(image,['sourceUrl','creator','license','licenseUrl','alt','caption']))invalid();
 const source=standardHttps(image.sourceUrl);
 const licenseURL=standardHttps(image.licenseUrl);
 const path=typeof image.license==='string'?legal.get(image.license):null;
 if(source.hostname!=='commons.wikimedia.org'||source.search||source.hash||!path||licenseURL.hostname!=='creativecommons.org'||(licenseURL.pathname.replace(/\/$/,'')+'/')!==path||licenseURL.search||licenseURL.hash)invalid();
 let filename;
 try{filename=decodeURIComponent(source.pathname);}catch{invalid();}
 if(!/^\/wiki\/File:[^/\\?#<>\x00-\x1f]{3,260}\.(?:jpe?g|png)$/iu.test(filename))invalid();
 return {
  sourceUrl:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(filename.slice('/wiki/File:'.length).replace(/ /g,'_')),
  creator:asText(image.creator,2,160),
  license:image.license,licenseUrl:'https://creativecommons.org'+path,
  alt:asText(image.alt,8,180),caption:asText(image.caption,12,350),
 };
}
function validateDraft(raw,hosts,atDate){
 if(!exactKeys(raw,['slug','title','headline','summary','startDate','endDate','checkedDate','location','source','intro','sections','images']))invalid();
 if(typeof raw.slug!=='string'||raw.slug.length>90||!SLUG.test(raw.slug))invalid();
 const now=ISODate(atDate),start=ISODate(raw.startDate),end=ISODate(raw.endDate),checked=ISODate(raw.checkedDate);
 if(end<start||end<now||start>now+120*DAY||end-start>31*DAY||checked>now||now-checked>3*DAY)invalid();
 if(!Array.isArray(raw.sections)||raw.sections.length<2||raw.sections.length>6||
  !Array.isArray(raw.images)||raw.images.length<2||raw.images.length>3)invalid();
 const images=raw.images.map(photoRights);
 if(new Set(images.map(photo=>photo.sourceUrl.toLowerCase())).size!==images.length)invalid();
 return {
  slug:raw.slug,title:asText(raw.title,8,110),headline:asText(raw.headline,8,130),summary:asText(raw.summary,35,190),
  startDate:raw.startDate,endDate:raw.endDate,checkedDate:raw.checkedDate,location:asText(raw.location,3,160),
  source:sourceLink(raw.source,hosts),intro:asText(raw.intro,30,2200),
  sections:raw.sections.map(section=>{
   if(!exactKeys(section,['heading','body']))invalid();
   return {heading:asText(section.heading,4,120),body:asText(section.body,20,2500)};
  }),images,
 };
}
const response=(status,data,headers={})=>Response.json(data,{
 status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...headers},
});
const problem=(status,error,headers)=>response(status,{ok:false,error},headers);
async function readJson(request){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return {status:415};
 const rawLen=request.headers.get('content-length');
 if((rawLen!==null&&!/^\d{1,12}$/.test(rawLen))||Number(rawLen)>BODY_LIMIT)return {status:413};
 if(!request.body)return {status:400};
 const reader=request.body.getReader();
 const chunks=[];let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>BODY_LIMIT){void reader.cancel().catch(()=>{});return {status:413};}
   chunks.push(value);
  }
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
  return isRecord(data)?{data}:{status:400};
 }catch{return {status:400};}
 finally{reader.releaseLock();}
}
function goodSecret(value){return typeof value==='string'&&SECRET.test(value);}
function bearerOk(request,secret){
 const value=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~-]{32,256})$/i)?.[1];
 return typeof value==='string'&&timingSafeEqual(Buffer.from(hash(value),'hex'),Buffer.from(hash(secret),'hex'));
}
function reviewList(url){
 for(const param of url.searchParams.keys())if(!['status','limit','before'].includes(param)||url.searchParams.getAll(param).length!==1)invalid();
 const status=url.searchParams.get('status')||null;
 if(status!==null&&!STATUS.has(status))invalid();
 const size=url.searchParams.get('limit')??'20';
 if(!/^(?:[1-9]|[1-4][0-9]|50)$/.test(size))invalid();
 const before=url.searchParams.get('before');
 if(before!==null&&!UUID.test(before))invalid();
 return {status,limit:Number(size),before:before?.toLowerCase()??null};
}
function exactExportQuery(url){
 for(const key of url.searchParams.keys())if(!['export','version'].includes(key)||url.searchParams.getAll(key).length!==1)invalid();
 const id=url.searchParams.get('export');
 const version=url.searchParams.get('version');
 if(id===null||!UUID.test(id)||version===null||!/^(?:[1-9]\d{0,5}|1000000|1000001)$/.test(version))invalid();
 return {id:id.toLowerCase(),expectedVersion:Number(version)};
}
function toCliDownload(draft,id,version,fingerprint){
 return {
  ...draft,
  images:draft.images.map(image=>({
   title:decodeURIComponent(new URL(image.sourceUrl).pathname.slice('/wiki/'.length)).replace(/_/g,' '),
   alt:image.alt,caption:image.caption,
  })),
  _studioApproval:{target:'test-only',draftId:id,version,draftSha256:fingerprint,photos:draft.images},
 };
}
export function createEditorialHandler({store,authorize,ingestSecret,trustedHosts,today=doualaToday,reportError=()=>{}}){
 async function principal(request,cap,context){
  if(typeof authorize!=='function')return null;
  const actor=await authorize(request,cap,context);
  return actor&&typeof actor.id==='string'&&ACTOR.test(actor.id)?actor.id:null;
 }
 return async (request,context)=>{
  const url=new URL(request.url);
  if(!['GET','POST'].includes(request.method))return problem(405,'method_not_allowed',{allow:'GET, POST'});
  const origin=request.headers.get('origin');
  if(origin&&origin!==url.origin)return problem(403,'not_authorized');
  try{
   if(request.method==='GET'){
    if(url.searchParams.has('export')||url.searchParams.has('version')){
     if(!await principal(request,'editorial:queue',context))return problem(403,'not_authorized');
     const input=exactExportQuery(url);
     if(!(trustedHosts instanceof Set)||!trustedHosts.size)return problem(503,'editorial_export_unavailable');
     const item=await store.exportQueued(input);
     if(item?.outcome==='missing')return problem(404,'not_found');
     if(item?.outcome==='stale')return problem(409,'organizer_evidence_stale');
     if(item?.outcome==='conflict')return problem(409,'review_state_changed');
     if(item?.outcome!=='ready'||item.id!==input.id||item.version!==input.expectedVersion)throw new Error('Unexpected editorial export outcome');
     const draft=validateDraft(item.draft,trustedHosts,today());
     const fingerprint=hash(JSON.stringify(draft));
     if(item.fingerprint!==fingerprint)throw new Error('The editorial snapshot changed');
     return response(200,toCliDownload(draft,item.id,item.version,fingerprint),{
      'content-disposition':'attachment; filename="eyiyce-event-'+draft.slug+'-v'+item.version+'.json"',
     });
    }
    if(!await principal(request,'editorial:read',context))return problem(403,'not_authorized');
    const filter=reviewList(url);
    const rows=await store.list(filter);
    if(!Array.isArray(rows)||rows.length>filter.limit)throw new Error('Unexpected editorial read outcome');
    return response(200,{ok:true,drafts:rows,nextCursor:rows.length===filter.limit ? rows.at(-1).id : null});
   }
   if(url.search) return problem(400,'bad_request');
   const {status,data}=await readJson(request);
   if(status)return problem(status,status===413?'request_too_large':status===415?'use_json':'bad_request');
   const action=data.action;
   if(action==='ingest'){
    if(!goodSecret(ingestSecret)||!(trustedHosts instanceof Set)||!trustedHosts.size)return problem(503,'research_ingest_unavailable');
    if(!bearerOk(request,ingestSecret))return problem(401,'research_credential_required',{'www-authenticate':'Bearer'});
    if(!exactKeys(data,['action','draft']))invalid();
    const key=request.headers.get('idempotency-key');
    if(typeof key!=='string'||!ID_KEY.test(key))invalid();
    const normalized=validateDraft(data.draft,trustedHosts,today());
    const outcome=await store.ingest({idempotencyKey:key,fingerprint:hash(JSON.stringify(normalized)),sourceKey:sourceKey(normalized.source.url),draft:normalized});
    if(outcome?.outcome==='conflict')return problem(409,'duplicate_or_conflict');
    if(outcome?.outcome==='limited')return problem(429,'research_quota',{ 'retry-after':'86400' });
    if(!['saved','same'].includes(outcome?.outcome)||!UUID.test(outcome.id??''))throw new Error('Unexpected editorial ingest outcome');
    return response(outcome.outcome==='saved'?201:200,{ok:true,id:outcome.id,replayed:outcome.outcome==='same'});
   }
   if(!actions.has(action))return problem(400,'unknown_action');
   const actorId=await principal(request,actions.get(action),context);
   if(!actorId)return problem(403,'not_authorized');
   if(!exactKeys(data,['action','id','expectedVersion'],action==='reject'?['reason']:[]))invalid();
   if(typeof data.id!=='string'||!UUID.test(data.id)||!Number.isSafeInteger(data.expectedVersion)||data.expectedVersion<1||data.expectedVersion>1_000_000)invalid();
   const reason=Object.hasOwn(data,'reason')?asText(data.reason,1,400):null;
   const changed=await store.transition({action,id:data.id.toLowerCase(),actorId,expectedVersion:data.expectedVersion,reason});
   if(changed?.outcome==='missing')return problem(404,'not_found');
   if(changed?.outcome==='stale')return problem(409,'organizer_evidence_stale');
   if(changed?.outcome==='conflict')return problem(409,'review_state_changed');
   const target={approve:'approved',reject:'rejected',queue_publish:'queued_for_publish'}[action];
   if(changed?.outcome!=='updated'||changed.status!==target||changed.id!==data.id.toLowerCase()||changed.version!==data.expectedVersion+1)throw new Error('Unexpected editorial mutation outcome');
   return response(200,{ok:true,id:changed.id,status:changed.status,version:changed.version});
  }catch(error){
   if(error instanceof InvalidInput)return problem(422,'invalid_editorial_input');
   reportError('Studio editorial service failed');
   return problem(503,'editorial_unavailable');
  }
 };
}
export function createNeonEditorialStore(query){
 return {
  async ingest({idempotencyKey,fingerprint,sourceKey,draft}){
   const rows=await query('SELECT studio_editorial.ingest_draft($1::text,$2::text,$3::text,$4::jsonb) AS result',[idempotencyKey,fingerprint,sourceKey,JSON.stringify(draft)]);
   return rows[0]?.result;
  },
  async list({status,limit,before}){
   const rows=await query('SELECT studio_editorial.list_drafts($1::text,$2::integer,$3::uuid) AS result',[status,limit,before]);
   return rows[0]?.result;
  },
  async exportQueued({id,expectedVersion}){
   const rows=await query('SELECT studio_editorial.export_queued_draft($1::uuid,$2::integer) AS result',[id,expectedVersion]);
   return rows[0]?.result;
  },
  async transition({action,id,expectedVersion,actorId,reason}){
   const rows=await query('SELECT studio_editorial.transition_draft($1::uuid,$2::integer,$3::text,$4::text,$5::text) AS result',[id,expectedVersion,action,actorId,reason]);
   return rows[0]?.result;
  },
 };
}
let database;
const store=createNeonEditorialStore(async (statement,params)=>{
 const connection=process.env.EYIYCE_STUDIO_DATABASE_URL;
 if(!connection)throw new Error('Missing Studio runtime connection');
 if(!database){const {neon}=await import('@neondatabase/serverless');database=neon(connection);}
 return database.query(statement,params);
});
const authorize=async(request,capability,context)=>{
 const {authorizeStudio}=await import('../shared/studio-auth.mjs');
 return authorizeStudio(request,capability,context);
};
export default createEditorialHandler({
 store,authorize,
 ingestSecret:process.env.EYIYCE_EDITORIAL_INGEST_SECRET,
 trustedHosts:parseOrganizerHosts(process.env.EYIYCE_EDITORIAL_ALLOWED_HOSTS),
 reportError:message=>console.error(message),
});
