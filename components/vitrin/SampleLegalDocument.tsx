import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import LegalBlocks from "@/components/vitrin/LegalBlocks";
import LegalLayout from "@/components/vitrin/LegalLayout";
import { SAMPLE_NOTICE, sampleLegalContext } from "@/lib/legal/sample";
import { getPublicSalesSettings } from "@/lib/orders/public-pricing";
import { contractDocument } from "@/lib/legal/templates/contract";
import { preInfoDocument } from "@/lib/legal/templates/pre-info";
import { LEGAL_DOCUMENTS_VERSION } from "@/lib/legal/version";
import { legalPagesVisible, samplePdfHref } from "@/lib/legal/visibility";

const BUILDERS = { pre_info: preInfoDocument, contract: contractDocument } as const;
const PDF_SLUG = { pre_info: "on-bilgilendirme", contract: "mesafeli-hizmet-sozlesmesi" } as const;

/**
 * "Ön Bilgilendirme Formu" ve "Mesafeli Satış Sözleşmesi" sayfalarının gövdesi:
 * siparişte kullanılan şablonun yer tutuculu örneği + PDF bağlantıları.
 */
export default async function SampleLegalDocument({
  kind,
  title,
  path,
}: {
  kind: keyof typeof BUILDERS;
  title: string;
  path: string;
}) {
  if (!legalPagesVisible()) notFound();
  const locale = await getLocale();
  const en = locale === "en";
  const document = BUILDERS[kind]({ ...sampleLegalContext(new Date(), await getPublicSalesSettings()), language: en ? "en" : "tr" });

  return (
    <LegalLayout title={en ? document.title : title} path={path} language={locale}>
      <div className="rounded-xl border border-[#fed7aa] bg-[#fff7ed] px-5 py-4 text-sm leading-relaxed text-[#7c2d12]">
        {en ? "Sample document. Your details, quantity, total and dates are filled in at checkout before you confirm your order." : SAMPLE_NOTICE}
      </div>

      <LegalBlocks blocks={document.blocks} />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#14261a]/10 pt-6 text-sm">
        <a
          href={samplePdfHref(PDF_SLUG[kind], locale)}
          target="_blank"
          rel="noopener"
          className="font-semibold text-[#1B6B3A] underline decoration-[#1B6B3A]/30 underline-offset-4 hover:decoration-[#1B6B3A]"
        >
          {en ? "Download sample (PDF)" : "Örnek metni PDF olarak indir"}
        </a>
        <a
          href={samplePdfHref("cayma-formu")}
          target="_blank"
          rel="noopener"
          className="font-semibold text-[#1B6B3A] underline decoration-[#1B6B3A]/30 underline-offset-4 hover:decoration-[#1B6B3A]"
        >
          {en ? "Withdrawal form (PDF, Turkish)" : "Cayma Formu (PDF)"}
        </a>
        <span className="text-xs text-[#6b8f6b]">{en ? "Version" : "Belge sürümü"} {LEGAL_DOCUMENTS_VERSION}</span>
      </div>
    </LegalLayout>
  );
}
