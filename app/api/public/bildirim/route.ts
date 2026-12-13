import { after, NextRequest, NextResponse } from "next/server";
import { getClientIP,rateLimit } from "@/lib/admin-auth";
import { hashIp,generateRequestNo } from "@/lib/requests/server";
import { noticeSchema } from "@/lib/requests/notices";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { deliverNotice } from "@/lib/legal/delivery";

export async function POST(req:NextRequest) {
  const reply=(data:object,status:number)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
  const ip=getClientIP(req);
  const limit=rateLimit("legal-notice:"+ip,8,600000);
  if(limit)return limit;
  if(!req.headers.get("content-type")?.includes("application/json"))return reply({error:"invalid"},415);
  const raw=await req.text();
  if(raw.length>6000)return reply({error:"invalid"},413);
  const parsed=noticeSchema.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));
  if(!parsed.success)return reply({error:"invalid"},400);
  const p=parsed.data;
  const db=createServiceRoleClient();
  const {data,error}=await db.rpc("record_service_notice",{p_token:p.token,p_no:generateRequestNo(),p_type:p.type,p_name:p.name,p_email:p.email,p_note:p.note,p_locale:p.locale,p_hash:hashIp(ip)});
  if(error||!data?.no)return reply({error:"unavailable"},503);
  after(async()=>{await deliverNotice(db,data.id).catch(()=>console.error("[notice] delivery pending"));});
  return reply({no:data.no,at:data.at},201);
}
