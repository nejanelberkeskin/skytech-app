import { buildPageMetadata } from "@/lib/seo";
import LegalLayout from "@/components/vitrin/LegalLayout";
import { Link } from "@/i18n/navigation";
import { siteDocuments } from "@/lib/legal/site-documents";
import { legalPagesVisible } from "@/lib/legal/visibility";

type Props = { params: Promise<{ locale: string }> };
const heading = (locale: string) => locale === "en" ? "Agreements and Forms" : "Sözleşmeler ve Formlar";

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  return buildPageMetadata({ title: heading(locale), description: heading(locale), path: "/sozlesmeler" }, locale);
}

export default async function DocumentsPage({ params }: Props) {
  const { locale } = await params;
  const en = locale === "en";
  const links = Object.entries(siteDocuments(locale)).map(([slug, doc]) => ({
    href: `/sozlesmeler/${slug}`, title: doc.title,
  }));
  if (legalPagesVisible()) links.push(
    { href: "/mesafeli-satis-sozlesmesi", title: en ? "Distance Service Agreement" : "Mesafeli Hizmet Sözleşmesi" },
    { href: "/on-bilgilendirme", title: en ? "Preliminary Information Form" : "Ön Bilgilendirme Formu" },
  );
  return <LegalLayout title={heading(locale)} path="/sozlesmeler" language={locale}>
    <ul className="divide-y divide-green-900/15">{links.map(({ href, title }) =>
      <li key={href}><Link href={href} className="block py-4 font-semibold text-green-900 underline-offset-4 hover:underline">{title}</Link></li>
    )}</ul>
  </LegalLayout>;
}
