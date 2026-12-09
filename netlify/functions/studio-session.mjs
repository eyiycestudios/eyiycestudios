import { authorizeStudio,emailOf,isStudioOrigin,json,tinyJson } from "../shared/studio-auth.mjs";
export const config={path:"/api/studio-desk/session"};
export function makeSession({authorize,identity,origin,configured}){
 return async request=>{
  if(request.method==="GET"){
   const actor=await authorize(request,"session:read");
   return actor?json({ok:true,user:actor}):json({ok:false,error:"Sign in with an invited account."},401);
  }
  if(request.method!=="POST")return json({ok:false,error:"Use the sign-in form."},405,{allow:"GET, POST"});
  if(!isStudioOrigin(request,origin))return json({ok:false,error:"Open sign-in on the Studio Desk domain."},403);
  if(!configured())return json({ok:false,error:"Studio Desk sign-in is not configured yet."},503);
  const b=await tinyJson(request,9000);
  if(!b||!["login","accept","recover","logout"].includes(b.action))return json({ok:false,error:"Invalid sign-in request."},400);
  try{
   const api=await identity();
   if(b.action==="logout"){await api.logout();return json({ok:true});}
   const pw=b.password;
   if(typeof pw!=="string"||pw.length<1||pw.length>256)return json({ok:false,error:"Enter your password."},422);
   if(b.action==="login"){
    const email=emailOf(b.email);if(!email)return json({ok:false,error:"Enter your invitation email."},422);
    await api.login(email,pw);
   }else{
    if(typeof b.token!=="string"||!/^([A-Za-z0-9_.-]{8,4096})$/.test(b.token)||pw.length<12)
      return json({ok:false,error:"Use a valid email link and a password of at least 12 characters."},422);
    if(b.action==="recover")await api.recoverPassword(b.token,pw);
    else await api.acceptInvite(b.token,pw);
   }
   return json({ok:true});
  }catch{return json({ok:false,error:b.action==="login"?"Could not sign in. Check your email and password.":"This email link is invalid or expired. Ask for a fresh link."},401)}
 };
}
export default makeSession({authorize:authorizeStudio,identity:()=>import("@netlify/identity"),origin:process.env.EYIYCE_STUDIO_ORIGIN,
 configured:()=>Boolean(process.env.EYIYCE_STUDIO_OWNER_ID&&process.env.EYIYCE_STUDIO_OWNER_EMAIL&&process.env.EYIYCE_STUDIO_ORIGIN)});
