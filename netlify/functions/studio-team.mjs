import { authorizeStudio,emailOf,json,staffRoles,studioSql,tinyJson,uuidOK } from "../shared/studio-auth.mjs";
export const config={path:"/api/studio-desk/team"};
export function makeTeam({authorize,storage,lookupIdentity}){
 return async request=>{
  const cap=["GET","HEAD"].includes(request.method)?"team:read":"team:write";
  if(!["GET","POST"].includes(request.method))return json({ok:false,error:"Method not allowed."},405,{allow:"GET, POST"});
  const owner=await authorize(request,cap);
  if(owner?.role!=="owner")return json({ok:false,error:"Owner access required."},403);
  try{
   if(request.method==="GET"){
    const db=await storage();return json({ok:true,staff:await db`SELECT * FROM studio_desk.staff_list()`});
   }
   const b=await tinyJson(request);
   if(!b||!uuidOK(b.user_id)||b.user_id.toLowerCase()===owner.id.toLowerCase()||
       !staffRoles.includes(b.role)||typeof b.active!=="boolean")
    return json({ok:false,error:"Select an invited member and a staff role."},422);
   const identity=await lookupIdentity(b.user_id);
   const email=emailOf(identity?.email);
   if(!email||!uuidOK(identity.id)||identity.id.toLowerCase()!==b.user_id.toLowerCase()||email===owner.email)
    return json({ok:false,error:"No eligible invited member was found."},404);
   const db=await storage();
   const out=await db`SELECT studio_desk.staff_assign(${owner.id}::uuid,${b.user_id}::uuid,${email},${b.role},${b.active}) AS changed`;
   return out[0]?.changed===true?json({ok:true}):json({ok:false,error:"This member has no active assignment to revoke."},409);
  }catch{return json({ok:false,error:"Team access could not be updated."},503)}
 };
}
export default makeTeam({authorize:authorizeStudio,storage:studioSql,lookupIdentity:async id=>{
 const {admin}=await import("@netlify/identity");
 // The trusted Netlify operator API performs this lookup, not a client email claim.
 if(typeof admin.getUser!=="function")return null;
 return await admin.getUser(id);
}});
