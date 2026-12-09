import { authorizeStudio,json,studioSql } from "../shared/studio-auth.mjs";
export const config={path:"/api/studio-desk/audit"};
export default async request=>{
 if(request.method!=="GET")return json({ok:false,error:"Method not allowed."},405,{allow:"GET"});
 if(!await authorizeStudio(request,"audit:read"))return json({ok:false,error:"Owner access required."},403);
 try{const sql=await studioSql();return json({ok:true,staffChanges:await sql`SELECT * FROM studio_desk.staff_activity()`});}
 catch{return json({ok:false,error:"The audit log is not available."},503);}
};
