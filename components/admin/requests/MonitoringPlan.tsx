"use client";
import {reports,unusedFee,type FollowUp} from "@/lib/requests/notices";
export default function MonitoringPlan({value,set,disabled}:{value:FollowUp|null;set:(p:FollowUp)=>void;disabled:boolean}){
  const field="mt-1 block w-full rounded-lg border px-3 py-2";
  return <fieldset className="space-y-3 rounded-xl border border-green-200 p-4 text-sm" disabled={disabled}>
    <legend className="font-semibold">Dönemlik takip</legend>
    {!value?<><p>Yalnız ayrı teklif kabul edildiyse plan oluşturun. Bu kayıt tahsilat veya iade yapmaz.</p>
      <button type="button" className="font-semibold underline" onClick={()=>set({start:"",feeKurus:0,delivered:[],ended:false})}>Kabul edilen teklifi planla</button></>:<>
      <label className="block">Fiilî ekim tarihi (Kasım–Mart)<input required type="date" value={value.start} onChange={e=>set({...value,start:e.target.value})} className={field}/></label>
      <label className="block">Takip bedeli (KDV dahil TL)<input className={field} required type="number" step="0.01" min="0.01" max="10000000" defaultValue={value.feeKurus?value.feeKurus/100:""} onChange={e=>set({...value,feeKurus:Math.round(Number(e.target.value)*100)})}/></label>
      {value.start&&reports(value.start).map((period,i)=><label key={i} className="flex items-center gap-2"><input type="checkbox" checked={value.delivered.includes(i)} onChange={e=>set({...value,delivered:e.target.checked?[...value.delivered,i]:value.delivered.filter(n=>n!==i)})}/>{period.year} {period.spring?"Mart–Mayıs":"Eylül–Kasım"} raporu teslim edildi</label>)}
      <label className="flex items-center gap-2"><input type="checkbox" checked={value.ended} onChange={e=>set({...value,ended:e.target.checked})}/>Takip sona erdi</label>
      <p>Kalan {6-value.delivered.length} raporun karşılığı {(unusedFee(value)/100).toLocaleString("tr-TR",{style:"currency",currency:"TRY"})}. İade işlemini ödeme kanıtıyla ayrıca doğrulayın.</p>
    </>}
  </fieldset>;
}
