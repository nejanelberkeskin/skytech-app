import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import BreadCrumb from "@/components/vitrin/BreadCrumb";
import SectionWrapper from "@/components/vitrin/SectionWrapper";
import SectionHeading from "@/components/vitrin/SectionHeading";
import ProjectsGrid from "@/components/vitrin/projeler/ProjectsGrid";
import { isCompletedSite, projectMapEntries } from "@/lib/projects-data";
import TurkeyMap from "@/components/vitrin/TurkeyMap";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import { getProjectSites } from "@/lib/sites/data";
import type { SiteLocale } from "@/lib/sites/types";

import { buildPageMetadata } from "@/lib/seo";
import { SITES_HREF } from "@/lib/sites/links";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: SiteLocale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "projectsPage" });
  return buildPageMetadata(
    {
      title: t("meta.title"),
      description: t("meta.description"),
      path: "/projeler",
    },
    locale
  );
}

export default async function ProjelerPage({ params }: { params: Promise<{ locale: SiteLocale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("projectsPage");

  const sites = await getProjectSites(locale);
  const completed = sites.filter(isCompletedSite);
  const provinces = new Set(sites.map(site => site.province).filter(Boolean));
  const STATS = [
    { value: completed.length, label: t("stats.completed") },
    { value: provinces.size, label: t("stats.provinces") },
  ];

  return (
    <>
      <BreadcrumbSchema items={[{ name: t("breadcrumbSchemaName"), path: "/projeler" }]} />
      <BreadCrumb
        title={t("breadcrumbTitle")}
        subtitle={t("breadcrumbSubtitle")}
        items={[{ label: t("breadcrumbSchemaName") }]}
      />

      {sites.length > 0 ? <>
      <SectionWrapper className="!pt-10">
        <div className="mb-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-[#3d5a3d]">
          {STATS.map(stat => (
            <p key={stat.label} className="flex items-center gap-2">
              <span className="text-3xl font-semibold text-[#1B6B3A]">{stat.value}</span>{stat.label}
            </p>
          ))}
        </div>
        <ProjectsGrid sites={sites} locale={locale} />
        <div className="mt-10 text-center">
          <Link href={SITES_HREF} className="vitrin-cta-primary">{t("list.sitesCta")}</Link>
        </div>
      </SectionWrapper>
      {/* İnteraktif Türkiye Haritası */}
      <SectionWrapper variant="tinted">
        <SectionHeading
          badge={t("map.badge")}
          title={
            <>
              {t("map.titleLine")}{" "}
              <span className="text-[#1B6B3A]">{t("map.titleAccent")}</span>
            </>
          }
          subtitle={t("map.subtitle")}
        />
        <TurkeyMap projects={projectMapEntries(sites)} />
      </SectionWrapper>

      </> : <SectionWrapper><Link className="vitrin-cta-primary" href={SITES_HREF}>{t("list.sitesCta")}</Link></SectionWrapper>}
      {/* CTA */}
      <SectionWrapper variant="light">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="display-headline text-3xl sm:text-4xl lg:text-5xl font-bold text-[#14261a] mb-5">
            {t("cta.titleLine")} <span className="text-[#1B6B3A]">{t("cta.titleAccent")}</span> {t("cta.titleTail")}
          </h2>
          <p className="text-base text-[#3d5a3d] mb-8 max-w-xl mx-auto">
            {t("cta.subtitle")}
          </p>
          <Link href="/bilgi-al" className="vitrin-cta-primary">{t("cta.button")}</Link>
        </div>
      </SectionWrapper>
    </>
  );
}
