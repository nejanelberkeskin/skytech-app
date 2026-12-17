import YouTubeLite from "@/components/vitrin/shared/YouTubeLite";
import { youtubeIdFrom } from "@/lib/sites/releases";
import SiteSalesProgress from "@/components/vitrin/sahalar/SiteSalesProgress";
import SiteOperation from "@/components/vitrin/sahalar/SiteOperation";
import { siteOperation, areaFacts } from "@/lib/sites/operations";
import { unitPriceFor } from "@/lib/orders/settings-schema";
import Image from "next/image";
import { coverImageCredit } from "@/lib/sites/image-credit";
import { siteBoundaryImage } from "@/lib/sites/boundary";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import BreadcrumbSchema from "@/components/seo/BreadcrumbSchema";
import BreadCrumb from "@/components/vitrin/BreadCrumb";
import SectionHeading from "@/components/vitrin/SectionHeading";
import SectionWrapper from "@/components/vitrin/SectionWrapper";
import { SiteBadges } from "@/components/vitrin/sahalar/SiteCard";
import SeasonTimeline from "@/components/vitrin/shared/SeasonTimeline";
import SiteReleases from "@/components/vitrin/sahalar/SiteReleases";
import StickySiteCta from "@/components/vitrin/sahalar/StickySiteCta";
import SiteMedia from "@/components/vitrin/sahalar/SiteMedia";
import { getSalesSettings } from "@/lib/orders/settings";
import { PRICING_VISIBLE, formatTry } from "@/lib/pricing";
import { getProjectSiteBySlug } from "@/lib/sites/data";
import { getSiteReleases } from "@/lib/sites/releases-data";
import { formatLongDay } from "@/lib/orders/dates";
import { SITES_HREF, siteDetailHref, siteOrderHref } from "@/lib/sites/links";
import type { SiteLocale } from "@/lib/sites/types";
import { buildPageMetadata } from "@/lib/seo";

export const revalidate = 300;
type Props = {
  params: Promise<{ locale: SiteLocale; slug: string }>;
  searchParams: Promise<{ ornek?: string | string[] }>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const site = await getProjectSiteBySlug(slug, locale);
  if (!site) notFound();
  const t = await getTranslations({ locale, namespace: "siteDetail" });
  const poster = siteOperation(site.slug, site.id)?.filmPoster;
  return buildPageMetadata(
    {
      title: site.name,
      description: t("meta", { name: site.name }),
      path: siteDetailHref(site),
      image: poster ? { url: poster, alt: site.name } : undefined,
    },
    locale,
  );
}
export default async function SiteDetailPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const site = await getProjectSiteBySlug(slug, locale);
  if (!site) notFound();
  // `?ornek=` yalnız geliştirme örnekleri içindir. Canlıda `searchParams` HİÇ okunmaz: okunursa sayfa
  // her istekte yeniden üretilir ve yukarıdaki `revalidate` (5 dakikalık önbellek) devre dışı kalır.
  const ornek = process.env.NODE_ENV === "production" ? null : (await searchParams).ornek;
  const boundary = siteBoundaryImage(site.slug);
  const releases = await getSiteReleases(site.id, {
    sample: typeof ornek === "string" ? ornek : null,
  });
  const releaseDates: Record<string, string> = {};
  for (const release of releases) {
    releaseDates[release.releasedOn] = formatLongDay(release.releasedOn, locale);
    if (release.video) {
      releaseDates[release.video.publishedOn] = formatLongDay(
        release.video.publishedOn,
        locale,
      );
    }
  }
  const [t, shared, seeds, products] = await Promise.all([
    getTranslations({ locale, namespace: "siteDetail" }),
    getTranslations({ locale, namespace: "sitesPage" }),
    getTranslations({ locale, namespace: "ourSeeds" }),
    getTranslations({ locale, namespace: "products" }),
  ]);
  const seo = await getTranslations({ locale, namespace: "seoContent" });
  const operation = siteOperation(site.slug, site.id);
  const operationT = await getTranslations({ locale, namespace: "siteOperation" });
  const film = operation?.completed ? operation.filmPoster : undefined;
  const filmId = film && youtubeIdFrom(site.videoUrl);
  const videoText = await getTranslations({ locale, namespace: "siteReleases" });
  const location = [site.district, site.province].filter(Boolean).join(", ");
  const facts = [
    ...(location ? [{ label: t("location"), value: location }] : []),
    ...(operation
      ? areaFacts(operation, locale).map(({ key, value }) => ({
          label: operationT(key, { season: operation.season }), value,
        }))
      : site.areaHectares === null ? [] : [{
          label: t("area"),
          value: shared("hectares", { value: new Intl.NumberFormat(locale).format(site.areaHectares) }),
        }]),
    { label: t("workType"), value: shared(`workTypes.${site.workType}`) },
    { label: products("label"), value: products(`${site.productType}.name`) },
    { label: operation ? operationT("participation") : t("phase"), value: shared(`phases.${site.phase}`) },
  ];
  return (
    <div className="[&_nav]:flex-wrap [&_nav>span]:min-w-0 [&_h1]:break-words [&_h1]:[overflow-wrap:anywhere]">
      <BreadcrumbSchema items={[{ name: shared("title"), path: SITES_HREF }, { name: site.name, path: siteDetailHref(site) }]} />
      {film && operation ? (
        <header className="vitrin-container pt-6 sm:pt-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#1B6B3A]">
            <Link href={SITES_HREF} className="hover:underline">← {shared("title")}</Link>
            <span>{operationT("seasonComplete", { season: operation.season })}</span>
          </div>
          <h1 className="display-headline mb-6 text-3xl font-semibold text-[#14261a] sm:text-5xl">{site.name}</h1>
          {filmId ? (
            <YouTubeLite key={filmId} youtubeId={filmId} poster={film} title={site.name}
              playLabel={{text: operationT("play"), accessibleName: operationT("play") + " · " + site.name}}
              note={videoText("consentNote")} />
          ) : (
            <div className="relative aspect-video overflow-hidden rounded-xl bg-[#10241a]">
              <Image src={film} fill priority sizes="(min-width: 1280px) 1200px, 100vw"
                className="object-cover" alt={operationT("flightCover", {name: site.name})} />
            </div>
          )}
        </header>
      ) : <BreadCrumb
        title={site.name}
        items={[
          { label: shared("title"), href: SITES_HREF },
          { label: site.name },
        ]}
      />}
      <SectionWrapper className={film ? "!pt-8" : ""}>
        <SiteBadges site={site} locale={locale} />
        {operation && (
          <div className="mt-5 space-y-1 text-[#1B6B3A]">
            {!film && <p className="font-semibold">{operationT("seasonComplete", { season: operation.season })}</p>}
            {site.acceptsOrders && <p>{operationT("nextSowing")}</p>}
          </div>
        )}
        {(site.phase === "open" || site.phase === "full") && <SiteSalesProgress percent={site.salesPercent} locale={locale} />}
        <dl className="my-8 grid grid-cols-1 gap-6 rounded-xl border border-[#14261a]/12 bg-[#f6f6f1] p-6 sm:grid-cols-2 lg:grid-cols-4 lg:p-8">
          {facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wider text-[#3d5a3d]">
                {fact.label}
              </dt>
              <dd className="mt-2 break-words text-lg font-semibold text-[#14261a]">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        {site.coverImage && (
          <div className="relative mb-12 aspect-[4/3] overflow-hidden rounded-xl sm:aspect-[16/7]">
            <Image
              src={site.coverImage}
              unoptimized={/^https?:\/\//i.test(site.coverImage)}
              alt={[site.name, site.province].filter(Boolean).join(" — ")}
              fill
              sizes="(min-width: 1280px) 1200px, 100vw"
              className="object-cover"
            />
            {coverImageCredit(site.coverImage) && (
              <span className="absolute bottom-2 right-3 rounded bg-black/45 px-2 py-0.5 text-[10px] text-white/90">
                {coverImageCredit(site.coverImage)}
              </span>
            )}
          </div>
        )}
        <SiteOperation site={site} locale={locale} />
        {(site.summary || location) && (
          <section className="mb-14 max-w-3xl">
            <h2 className="display-headline text-2xl font-semibold text-[#14261a]">
              {t("about")}
            </h2>
            <p className="mt-4 leading-relaxed text-[#3d5a3d]">
              {site.summary ?? seo("siteSummary", { name: site.name, location, product: products(`${site.productType}.name`), phase: shared(`phases.${site.phase}`) })}
            </p>
          </section>
        )}
        <section className="mb-14 max-w-3xl space-y-4">
          <h2 className="text-2xl font-semibold text-[#14261a]">{seo("scopeTitle")}</h2>
          <p className="leading-relaxed text-[#3d5a3d]">{seo("scope")}</p>
          {site.species.length === 0 && <p className="text-sm leading-relaxed text-[#3d5a3d]">{seo("speciesPending")}</p>}
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-[#1B6B3A]">
            <Link className="underline underline-offset-4" href={site.productType === "coated_seed" ? "/kaplamali-tohum" : "/tohum-topu"}>{seo("methodLink")}</Link>
            <Link className="underline underline-offset-4" href="/karbon-programi">{seo("reportsLink")}</Link>
          </div>
        </section>
        {site.species.length > 0 && (
          <section className="mb-14">
            <SectionHeading
              title={t("speciesTitle")}
              subtitle={t("speciesNote")}
              align="left"
              className="!mb-8 [&_h2]:!text-3xl sm:[&_h2]:!text-4xl"
            />
            <div className="grid gap-5 md:grid-cols-2">
              {site.species.map((species) => (
                <article
                  key={species.slug}
                  className="flex flex-col gap-5 rounded-xl border border-[#14261a]/12 p-5 sm:flex-row sm:p-6"
                >
                  {species.image && (
                    <div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-[#f6f6f1]">
                      <Image
                        src={species.image}
                        unoptimized={/^https?:\/\//i.test(species.image)}
                        alt={
                          seeds.has(`seeds.${species.slug}.name`)
                            ? seeds(`seeds.${species.slug}.name`)
                            : species.name
                        }
                        fill
                        sizes="112px"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-xl font-semibold text-[#14261a]">
                      {seeds.has(`seeds.${species.slug}.name`)
                        ? seeds(`seeds.${species.slug}.name`)
                        : species.name}
                    </h3>
                    <p className="mt-1 text-sm italic text-[#3d5a3d]">
                      {species.latinName}
                    </p>
                    {t.has(`reasons.${species.slug}`) && (
                      <p className="mt-4 text-sm leading-relaxed text-[#3d5a3d]">
                        {t(`reasons.${species.slug}`)}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {site.gallery.length > 0 && (
          <section className="mb-14">
            <h2 className="mb-6 text-2xl font-semibold text-[#14261a]">
              {t("gallery")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {site.gallery.map((src, i) => (
                <div
                  key={`${src}-${i}`}
                  className="relative aspect-[4/3] overflow-hidden rounded-xl"
                >
                  <Image
                    src={src}
                    unoptimized={/^https?:\/\//i.test(src)}
                    alt={t("galleryAlt", {
                      name: site.name,
                      location,
                      number: i + 1,
                    })}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          </section>
        )}
        {site.lat !== null && site.lng !== null && location && (
          <section className="mb-10 flex items-center gap-4 rounded-xl bg-[#f6f6f1] p-5">
            <svg
              aria-hidden="true"
              className="h-8 w-8 shrink-0 text-[#1B6B3A]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
              <circle cx="12" cy="10" r="2" />
            </svg>
            <div>
              <h2 className="text-sm text-[#3d5a3d]">{t("location")}</h2>
              <p className="font-semibold text-[#14261a]">{location}</p>
            </div>
          </section>
        )}
        {boundary && (
          <section className="mb-14" aria-labelledby="site-boundary-title">
            <h2 id="site-boundary-title" className="mb-2 text-2xl font-semibold text-[#14261a]">
              {t("boundary.title")}
            </h2>
            <p className="mb-5 text-sm text-[#3d5a3d]">
              {t(operation ? (operation.regionalBoundary ? "boundary.regional" : "boundary.seeded") : "boundary.caption", { date: formatLongDay(boundary.capturedOn, locale) })}
            </p>
            <figure>
              <a href={boundary.src} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl border border-[#14261a]/12">
                <Image
                  src={boundary.src}
                  alt={t("boundary.alt", { name: site.name })}
                  width={boundary.width}
                  height={boundary.height}
                  sizes="(min-width: 1024px) 1000px, 100vw"
                  className="h-auto w-full"
                />
              </a>
              <figcaption className="mt-2 text-xs text-[#3d5a3d]">{coverImageCredit(boundary.src)}</figcaption>
            </figure>
          </section>
        )}
        {!operation?.completed && <SeasonTimeline
          locale={locale}
          currentMonth={new Date().getUTCMonth()}
        />}
        <SiteReleases releases={releases} dates={releaseDates} locale={locale} />
        <SiteMedia links={site.mediaLinks} locale={locale} />
        {!filmId && !releases.some((release) => release.video) &&
          site.videoUrl &&
          /^https:\/\//i.test(site.videoUrl) && (
            <a
              href={site.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex text-[#1B6B3A] underline underline-offset-4"
            >
              {t("video")} ↗
            </a>
          )}
        <section className="mt-12 flex flex-col items-start justify-between gap-6 rounded-xl border border-[#14261a]/12 bg-[#f6f6f1] p-6 sm:p-8 lg:flex-row lg:items-center">
          {site.acceptsOrders ? (
            <Link
              href={siteOrderHref(site)}
              className="vitrin-cta-primary !whitespace-normal !text-center"
            >
              {t("order")}
            </Link>
          ) : (
            <p className="max-w-xl font-medium text-[#14261a]">
              {t(`phaseInfo.${site.phase}`)}
            </p>
          )}
          <Link
            href={SITES_HREF}
            className="text-sm font-semibold text-[#1B6B3A] underline underline-offset-4"
          >
            {t("back")}
          </Link>
        </section>
      </SectionWrapper>
      {site.acceptsOrders && (
        <StickySiteCta
          href={siteOrderHref(site)}
          label={t("sticky")}
          siteName={site.name}
          priceNote={
            PRICING_VISIBLE
              ? t("stickyPrice", {
                  price: formatTry(unitPriceFor(site.productType, await getSalesSettings()), locale),
                  unit: products(`${site.productType}.unitSingular`),
                })
              : null
          }
        />
      )}
    </div>
  );
}
