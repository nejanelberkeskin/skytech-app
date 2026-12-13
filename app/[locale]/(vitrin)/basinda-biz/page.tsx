import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import BreadCrumb from "@/components/vitrin/BreadCrumb";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import { coverage } from "@/lib/press";
import { buildPageMetadata } from "@/lib/seo";

const path = "/basinda-biz";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: "pressPage"});
  return buildPageMetadata({title: t("title"), description: t("intro"), path}, locale);
}

export default async function PressPage({params}: Props) {
  const {locale} = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pressPage");
  return <>
    <BreadcrumbSchema items={[{name: t("title"), path}]} />
    <BreadCrumb title={t("title")} subtitle={t("intro")} items={[{label: t("title")}]} />
    <section className="vitrin-container py-12 sm:py-16" aria-labelledby="publication-count">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <h2 id="publication-count" className="text-2xl font-semibold text-[#14261a]">{t("count", {count: coverage.length})}</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-[#3d5a3d]">{t("note")}</p>
      </div>
      <ul className="divide-y divide-[#14261a]/15 border-y border-[#14261a]/15">
        {coverage.map(({publisher,topic,url}) => {
          const row = <>
            <span lang="tr" className="text-lg font-semibold text-[#14261a]">{publisher}</span>
            <span lang="tr" className="text-[#3d5a3d]">{topic}</span>
            <span className="text-sm font-semibold text-[#1B6B3A] sm:text-right">{url ? <>{t("read")} <span aria-hidden>↗</span></> : t("archive")}</span>
          </>;
          const layout = "grid items-center gap-2 px-2 py-5 sm:grid-cols-[1fr_2fr_8rem] sm:gap-6";
          return <li key={publisher}>{url
            ? <a className={layout + " transition-colors hover:bg-[#f6f6f1]"} href={url} rel="noopener noreferrer" target="_blank">{row}</a>
            : <div className={layout}>{row}</div>}
          </li>;
        })}
      </ul>
    </section>
  </>;
}
