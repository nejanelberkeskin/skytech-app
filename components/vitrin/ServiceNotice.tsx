"use client";
import { useLocale } from "next-intl";
import { useRef, useState } from "react";
import { Link } from "@/i18n/navigation";

export default function ServiceNotice({withdrawal=false,site=""}:{withdrawal?:boolean;site?:string}) {
  const en = useLocale()==="en";
  const t = (tr:string,eng:string)=>en?eng:tr;
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [cancel,setCancel]=useState(false);
  const [receipt,setReceipt]=useState<{no:string;at:string}>();
  const attempt=useRef({body:"",token:""});
  const lock=useRef(false);
  const title=withdrawal?t("Sipariş numaramı bilmiyorum","I don’t know my order number"):t("Dönemlik takip seçenekleri","Periodic monitoring options");
  const input="mt-1 block min-h-12 w-full rounded-lg border border-[#a0b4a5] bg-white px-3 py-2 text-base";
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(lock.current) return;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    const payload={...data,locale:en?"en":"tr",type:withdrawal?"withdrawal_notice":cancel?"monitoring_cancel":"monitoring_quote"};
    const body=JSON.stringify(payload);
    if(attempt.current.body!==body) attempt.current={body,token:crypto.randomUUID()};
    lock.current=true;
    setBusy(true);setFailed(false);
    try{
      const res=await fetch("/api/public/bildirim",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,token:attempt.current.token})});
      const value=await res.json();
      if(!res.ok||!value.no||!value.at) throw new Error();
      setReceipt(value);
    }catch{setFailed(true)}finally{lock.current=false;setBusy(false)}
  }
  return <details id={withdrawal?"numarasiz":"donemlik-takip"} className="my-6 rounded-xl border border-green-900/15 bg-[#f6faf6] px-5 text-[#163525]">
    <summary className="cursor-pointer py-4 font-semibold">{title}</summary>
    {receipt?<div role="status" className="space-y-2 pb-5">
      <strong>{withdrawal?t("Cayma bildiriminiz alındı.","We received your withdrawal notice."):t("Talebiniz alındı.","Request received.")}</strong>
      <p>{receipt.no} · {new Date(receipt.at).toLocaleString(en?"en-GB":"tr-TR",{timeZone:"Europe/Istanbul"})} (İstanbul)</p>
      {withdrawal&&<p>{t("Bildirim tarihiniz kaydedildi. Ekibimiz siparişinizi eşleştirecek. Bu kayıt iadenin tamamlandığı anlamına gelmez.","We recorded the time of your notice. Our team will match it to your order. A refund has not yet been confirmed.")}</p>}
    </div>:<form onSubmit={submit} className="space-y-4 pb-5">
      {withdrawal?<p>{t("Adınızı ve siparişte kullandığınız e-postayı girerek doğrudan cayma bildirimi gönderebilirsiniz. Gerekçe gerekmez.","Submit your withdrawal notice using your name and the email address used for the order. No reason is required.")}</p>:<>
        <p>{t("Standart izleme dahildir. Ek takip, ekimi izleyen üç yıl boyunca her ilkbahar ve sonbaharda toplam altı rapor içerir. Ayrı fiyat teklifi ve onay gerektirir. Bu form ödeme oluşturmaz.","Standard monitoring is included. Extended monitoring includes six reports over three years, each spring and autumn after sowing. A separate quote and acceptance are required. This form creates no charge.")}</p>
        <label className="block">{t("Talep türü","Request type")}<select className={input} value={cancel?"cancel":"quote"} onChange={e=>setCancel(e.target.value==="cancel")} disabled={busy}>
          <option value="quote">{t("Teklif almak istiyorum","Request a quote")}</option><option value="cancel">{t("Mevcut takibi sonlandırmak istiyorum","End my current monitoring service")}</option>
        </select></label>
      </>}
      <fieldset disabled={busy} className="space-y-3">
        <label className="block">{t("Ad soyad","Full name")}<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={input}/></label>
        <label className="block">{t("E-posta","Email")}<input type="email" name="email" autoComplete="email" required maxLength={254} className={input}/></label>
        <label className="block">{t("Saha veya ek bilgi (isteğe bağlı)","Site or additional information (optional)")}<textarea name="note" defaultValue={site} maxLength={500} className={input}/></label>
        <input name="website" type="hidden" value=""/>
      </fieldset>
      <p>{t("Bilgileriniz bildiriminizi değerlendirmek ve yanıtlamak için işlenir.","We use your details to review and respond to your request.")} <Link href="/kvkk" target="_blank" className="font-semibold underline">{t("KVKK Aydınlatma Metni","Privacy notice")}</Link></p>
      {failed&&<p role="alert">{t("Kayıt doğrulanamadı. Bilgilerinizi kontrol ederek tekrar deneyin veya e-posta gönderin.","Unable to confirm receipt. Check your details and retry or email us.")} <a href="mailto:info@skytechgreen.com" className="underline">info@skytechgreen.com</a></p>}
      <button disabled={busy} className="min-h-12 rounded-lg bg-[#195c35] px-5 py-3 font-semibold text-white disabled:opacity-60">{busy?"…":withdrawal?t("Cayma bildirimimi gönder","Submit withdrawal notice"):cancel?t("Sonlandırma talebimi gönder","Submit cancellation request"):t("Teklif iste","Request a quote")}</button>
    </form>}
  </details>;
}
