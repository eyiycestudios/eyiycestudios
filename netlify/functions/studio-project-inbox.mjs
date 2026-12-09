import { authorizeStudio,json,studioSql } from "../shared/studio-auth.mjs";
export const config={path:"/api/studio-desk/project-inbox"};
export function makeProjectInbox({authorize,store}){return async request=>{
 if(request.method!=="GET")return json({ok:false,error:"Method not allowed."},405,{allow:"GET"});
 if(!await authorize(request,"enquiries:read"))return json({ok:false,error:"Project access required."},403);
 try{return json({ok:true,enquiries:await store()});}catch{return json({ok:false,error:"The project inbox is not available."},503);}
};}
export default makeProjectInbox({authorize:authorizeStudio,store:async()=>{
 const sql=await studioSql();return await sql`SELECT * FROM studio_desk.list_project_enquiries()`;
}});
