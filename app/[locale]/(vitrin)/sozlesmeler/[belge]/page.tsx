import DataRequestDownloads from "@/components/vitrin/DataRequestDownloads";
import { buildPageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import LegalLayout from "@/components/vitrin/LegalLayout";
import { siteDocuments } from "@/lib/legal/site-documents";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; belge: string }> }) {
  const { locale, belge } = await params;
  const documents = siteDocuments(locale);
  if (!Object.hasOwn(documents, belge)) notFound();
  return buildPageMetadata({ title: documents[belge].title, description: documents[belge].title, path: `/sozlesmeler/${belge}` }, locale);
}

export default async function DocumentPage({ params }: { params: Promise<{ locale: string; belge: string }> }) {
  const { locale, belge } = await params;
  const en = locale === "en";
  const documents = siteDocuments(locale);
  if (!Object.hasOwn(documents, belge)) notFound();
  const doc = documents[belge];
  return <LegalLayout language={locale} title={doc.title} path={`/sozlesmeler/${belge}`}>
    {belge === "ilgili-kisi-basvuru-formu" && <DataRequestDownloads locale={locale} />}
    {belge === "arazi-sahibi-sozlesmesi" && <p>{en ? "Sample agreement. The parties complete and sign it after accepting the quotation." : "Örnek sözleşme. Taraflar teklif kabul edildikten sonra doldurup imzalar."}</p>}
    {belge === "hediye-sertifikasi" && <p>{en ? "Online gifts currently use anonymous certificates. Named gifts require a separate arrangement." : "Bireysel internet siparişinde hediye için adsız sertifika seçilir. İsimli hediye koşulları bu hizmet ayrıca kararlaştırıldığında uygulanır."}</p>}
    {belge === "uyelik-sozlesmesi" && <p>{en ? "Version" : "Sürüm"} 2026-12.2</p>}
    {belge === "saklama-ve-imha" && <p>{en ? "Draft pending board approval" : "Yönetim kurulu onayı bekleyen taslak"}</p>}
    {["acik-riza", "ticari-elektronik-ileti"].includes(belge) && <p>{en ? "Reading this document does not grant consent. Choose your preferences on the relevant form." : "Bu metni okumak onay oluşturmaz. Tercihlerinizi ilgili formda ayrı ayrı belirleyebilirsiniz."}</p>}
    <article className="min-w-0 space-y-4 leading-relaxed [overflow-wrap:anywhere]">{doc.blocks.map((block, i) => {
      if ("rows" in block) return <div key={i} className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><tbody>{block.rows.map((row, r) =>
        <tr key={r}>{row.map((cell, c) => <td key={c} className="border border-slate-300 p-3 align-top">{cell}</td>)}</tr>
      )}</tbody></table></div>;
      if (block.heading) return <h2 key={i} className="pt-4 text-xl font-bold">{block.text}</h2>;
      return <p key={i}>{block.text}</p>;
    })}</article>
  </LegalLayout>;
}
