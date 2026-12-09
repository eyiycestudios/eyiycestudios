const roles = Object.freeze({
  owner: ["*"],
  "sales-manager": ["finance:sales-read","finance:sales-write","reviews:read","reviews:write"],
  "project-manager": ["enquiries:read","enquiries:write"],
  "print-reviewer": ["printers:read","printers:approve","printers:contact","printers:public-preview"],
  "events-editor": ["editorial:read","editorial:approve"],
  "affiliate-reviewer": ["affiliate:read"],
  publisher: ["editorial:read","editorial:queue","printers:public-preview","printers:queue"],
  analyst: ["analytics:read"],
  bookkeeper: ["finance:sales-read","finance:sales-write","finance:expense-read","finance:expense-write","finance:confirm"],
  "accounts-viewer": ["archive:read","archive:export"],
});
export const staffRoles=Object.freeze(Object.keys(roles).filter(x=>x!=="owner"));
export const emailOf=s=>typeof s==="string"&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())?s.trim().toLowerCase():null;
export const uuidOK=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
export const noStore={"cache-control":"no-store, private","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow"};
export const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...noStore,...extra}});
export function isStudioOrigin(req,expected=process.env.EYIYCE_STUDIO_ORIGIN){
  if(typeof expected!=="string")return false;
  try {return new URL(expected).protocol==="https:"&&new URL(expected).origin===expected&&new URL(req.url).origin===expected&&req.headers.get("origin")===expected}
  catch{return false}
}
export function can(role,cap){
  return typeof cap==="string"&&Object.hasOwn(roles,role)&&(cap==="session:read"||roles[role].includes("*")||roles[role].includes(cap));
}
export function makeAuthorizer({ getUser, lookup, ownerEmail, ownerId, origin }){
  return async (request,capability)=>{
    if(!["GET","HEAD"].includes(request.method)&&!isStudioOrigin(request,origin))return null;
    try{
      const user=await getUser();
      const email=emailOf(user?.email);
      if(!email||!uuidOK(user?.id)||!uuidOK(ownerId)||!emailOf(ownerEmail))return null;
      const id=user.id.toLowerCase();
      const isOwner=id===ownerId.toLowerCase()&&email===emailOf(ownerEmail);
      const row=isOwner?"owner":await lookup(id,email);
      if((!isOwner&&!staffRoles.includes(row))||!can(row,capability))return null;
      return Object.freeze({id,email,role:row});
    }catch{return null}
  };
}
export async function studioSql(){
  const uri=process.env.EYIYCE_STUDIO_DATABASE_URL;
  if(!uri)throw Error("Studio storage not configured");
  const {neon}=await import("@neondatabase/serverless");return neon(uri);
}
export const authorizeStudio=(request,capability,context)=>makeAuthorizer({
  ownerEmail:process.env.EYIYCE_STUDIO_OWNER_EMAIL,
  ownerId:process.env.EYIYCE_STUDIO_OWNER_ID,
  origin:process.env.EYIYCE_STUDIO_ORIGIN,
  getUser:async()=>{const {getUser}=await import("@netlify/identity");return await getUser()},
  lookup:async(id,email)=>{const sql=await studioSql();const x=await sql`SELECT studio_desk.active_staff_role(${id}::uuid,${email}) AS role`;return x[0]?.role;}
})(request,capability,context);
export async function tinyJson(request,max=13000){
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!request.body||
     Number(request.headers.get("content-length")||0)>max)return null;
  const reader=request.body.getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){void reader.cancel().catch(()=>{});return null}chunks.push(value)}
  const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks,size)));
  return data&&typeof data==="object"&&!Array.isArray(data)?data:null;
  }catch{return null}finally{reader.releaseLock()}
}
