import {timingSafeEqual} from "node:crypto";
import {createServiceRoleClient} from "@/lib/supabase/server";
import {deliverNotice} from "@/lib/legal/delivery";
export const maxDuration=50;
export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  const actual=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+secret);
  if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return new Response(null,{status:401});
  try{
    const db=createServiceRoleClient();
    const {pending}=await deliverNotice(db);
    const {count,error}=await db.from("legal_deliveries").select("id",{count:"exact",head:true}).is("sent_at",null).lt("first_try",new Date(Date.now()-23*3600000).toISOString());
    if(error||pending||count)throw new Error();
    return new Response(null,{status:204});
  }catch{return new Response(null,{status:503});}
}
