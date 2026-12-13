import type { SupabaseClient } from "@supabase/supabase-js";
import { sendLegalMail } from "@/lib/mail";
import { REQUEST_TYPE_LABELS } from "@/lib/requests/labels";
import type { ServiceRequestType } from "@/lib/types";
import { membershipCopies } from "./membership-copies";
export async function deliverNotice(db:SupabaseClient, requestId:string|null=null) {
  const {data,error}=await db.rpc("claim_legal_mail",{p_request:requestId});
  if(error) throw new Error("claim_failed");
  let pending=0;
  for(const row of data??[]) {
    try{
      const membership=row.kind==="membership";
      const en=row.kind==="receipt"&&row.locale==="en";
      const label=membership?"Üyelik Sözleşmesi / Membership Agreement":REQUEST_TYPE_LABELS[en?"en":"tr"][row.topic as ServiceRequestType];
      const stamp=new Date(row.received).toLocaleString(en?"en-GB":"tr-TR",{timeZone:"Europe/Istanbul"});
      if(!membership&&(!/^TLP-[A-Z0-9]{6}$/.test(row.ref)||!label)) throw new Error("invalid_notice");
      const message=membership?"Üyelik sözleşmenizin Türkçe ve İngilizce kopyaları ektedir. / Your membership agreement is attached in Turkish and English."
       :row.kind==="staff"?"Bildirimi yönetim panelindeki Talepler bölümünden inceleyin. İlk bildirim tarihini esas alın."
       :en?"We received your notice. Please retain this reference. Our team will review it.":"Bildiriminiz kaydedildi. Lütfen bu numarayı saklayın. Ekibimiz bildiriminizi inceleyecek.";
      const providerId=await sendLegalMail({
        to:row.recipient,staff:row.kind==="staff",
        subject:membership?label:label+" · "+row.ref,
        text:membership?message:message+" "+row.ref+" · "+stamp+" (İstanbul)",
        key:row.id,attachments:membership?membershipCopies(row.version):undefined,
      });
      const result=await db.from("legal_deliveries").update({provider_id:providerId,sent_at:new Date().toISOString()})
        .eq("id",row.id).eq("lease",row.lease).select("id").single();
      if(result.error||!result.data)pending++;
    }catch{pending++}
  }
  return {pending};
}
