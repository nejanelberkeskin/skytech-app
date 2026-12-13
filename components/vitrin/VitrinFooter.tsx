import Image from "next/image";
import { COMPANY } from "@/lib/company";
import { Link } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import LanguageSwitcher from "./LanguageSwitcher";
import CookiePreferencesLink from "./CookiePreferencesLink";
import KenxBadge from "./KenxBadge";
import { ORG_LEGAL_NAME, ORG_PARENT_URL, ORG_SOCIAL } from "@/lib/seo";
import { OWN_LAND_HREF, SITES_HREF } from "@/lib/sites/links";
import { REQUESTS_ENABLED } from "@/lib/site-config";
import { LEGAL_PAGES_ENABLED, SALES_LEGAL_PAGES } from "@/lib/legal/visibility";

export default async function VitrinFooter() {
  const en = (await getLocale()) === "en";
  const t = await getTranslations("footer");

  const HIZMETLER = [
    { label: t("services.coatedSeed"), href: "/kaplamali-tohum" },
    { label: t("services.seedBall"), href: "/tohum-topu" },
    { label: t("services.droneTech"), href: "/dron-teknolojisi" },
    { label: t("services.carbonProgram"), href: "/karbon-programi" },
    // Kendi arazi başvurusu: talep akışı kapalıyken sayfa /yakinda'ya gittiği için listede de yok.
    ...(REQUESTS_ENABLED ? [{ label: t("services.ownLand"), href: OWN_LAND_HREF }] : []),
    { label: t("services.corporate"), href: "/kurumsal-cozumler" },
  ];

  const HIZLI_LINKLER = [
    { label: t("quickLinks.sites"), href: SITES_HREF },
    { label: t("quickLinks.about"), href: "/hakkimizda" },
    { label: t("quickLinks.press"), href: "/basinda-biz" },
    { label: t("quickLinks.projects"), href: "/projeler" },
    { label: t("quickLinks.info"), href: "/bilgi-al" },
    { label: t("quickLinks.contact"), href: "/iletisim" },
  ];

  const YASAL = [
    { label: t("legal.documents"), href: "/sozlesmeler" },
    { label: t("legal.privacy"), href: "/gizlilik-politikasi" },
    { label: t("legal.terms"), href: "/kullanim-kosullari" },
    { label: t("legal.kvkk"), href: "/kvkk" },
    { label: t("legal.cookies"), href: "/cerez-politikasi" },
    ...(LEGAL_PAGES_ENABLED ? SALES_LEGAL_PAGES.map((p) => ({ label: en && p.path === "/mesafeli-satis-sozlesmesi" ? "Distance Service Agreement" : en && p.path === "/on-bilgilendirme" ? "Preliminary Information Form" : p.label, href: p.path })) : []),
  ];

  return (
    <footer className="relative bg-[#10241a] text-[#e0f0e0] mt-20 overflow-hidden">

      <div className="relative vitrin-container py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand */}
          <div className="lg:col-span-4">
            <Link href="/" aria-label="Skytech Green" className="inline-flex max-w-full items-center mb-5">
              <Image
                src="/images/brand/logo-light.webp"
                alt="Skytech Green"
                width={384}
                height={48}
                className="h-auto w-96 max-w-full"
              />
            </Link>
            <p className="text-sm text-[#a7d4a7] leading-relaxed mb-6 max-w-sm">
              {t("tagline")}
            </p>
            <div className="flex items-center gap-3">
              <SocialIcon href={ORG_SOCIAL.linkedin} aria="LinkedIn"><LinkedInIcon /></SocialIcon>
              <SocialIcon href={ORG_SOCIAL.instagram} aria="Instagram"><InstagramIcon /></SocialIcon>
              <SocialIcon href={ORG_SOCIAL.x} aria="X"><XIcon /></SocialIcon>
              <SocialIcon href={ORG_SOCIAL.youtube} aria="YouTube"><YouTubeIcon /></SocialIcon>
            </div>
          </div>

          {/* Hizmetler */}
          <div className="lg:col-span-2">
            <p className="text-[12px] font-semibold text-white uppercase tracking-[0.16em] mb-4">{t("servicesTitle")}</p>
            <ul className="lg:space-y-2.5">
              {HIZMETLER.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-[#a7d4a7] hover:text-white transition-colors inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 group"
                  >
                    <ArrowRightIcon className="w-3 h-3 text-[#a7d4a7]/60 group-hover:translate-x-0.5 transition-transform" />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Hızlı Linkler */}
          <div className="lg:col-span-2">
            <p className="text-[12px] font-semibold text-white uppercase tracking-[0.16em] mb-4">{t("quickLinksTitle")}</p>
            <ul className="lg:space-y-2.5">
              {HIZLI_LINKLER.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-[#a7d4a7] hover:text-white transition-colors inline-flex min-h-11 lg:min-h-0 items-center gap-1.5 group"
                  >
                    <ArrowRightIcon className="w-3 h-3 text-[#a7d4a7]/60 group-hover:translate-x-0.5 transition-transform" />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter + İletişim */}
          <div className="lg:col-span-4">
            <p className="text-[12px] font-semibold text-white uppercase tracking-[0.16em] mb-4">{t("contactTitle")}</p>
            <div className="space-y-2.5 text-sm text-[#a7d4a7]">
              <p className="flex items-start gap-2">
                <MailIcon className="w-4 h-4 text-[#a7d4a7]/70 mt-0.5 shrink-0" />
                <a href="mailto:info@skytechgreen.com" className="inline-flex min-h-11 lg:min-h-0 hover:underline">info@skytechgreen.com</a>
              </p>
              <p className="flex items-start gap-2">
                <PhoneIcon className="w-4 h-4 text-[#a7d4a7]/70 mt-0.5 shrink-0" />
                <span className="flex flex-col">
                  <a href="tel:+908503082600" className="min-h-11 lg:min-h-0 hover:underline">0850 308 2600</a>
                  <a href="tel:+905301276435" className="min-h-11 lg:min-h-0 hover:underline">+90 530 127 64 35</a>
                </span>
              </p>
              <p className="flex items-start gap-2">
                <PinIcon className="w-4 h-4 text-[#a7d4a7]/70 mt-0.5 shrink-0" />
                <span>{COMPANY.address.line}<br />{COMPANY.address.district} / {COMPANY.address.province}, {COMPANY.address.country}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar — 1: yasal bağlantılar · 2: telif + marka | dil + geliştirici | ödeme bandı.
          Sağdaki boşluk sabit "yukarı çık" düğmesi banda binmesin diye. */}
      <div className="relative border-t border-white/10">
        <div className="vitrin-container pt-6 pb-24 lg:pb-8">
          <ul className="flex flex-wrap justify-center lg:justify-start gap-x-5 lg:gap-y-2 text-xs max-lg:[&_a]:inline-flex max-lg:[&_a]:items-center max-lg:[&_a]:min-h-11 max-lg:[&_button]:min-h-11">
            {YASAL.map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="text-[#a7c5ab] hover:text-white transition-colors">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <CookiePreferencesLink className="text-[#a7c5ab] hover:text-white transition-colors" label={t("legal.cookiePreferences")} />
            </li>
          </ul>

          <div className="mt-5 border-t border-white/10 pt-5 flex flex-col items-center gap-5 xl:flex-row xl:items-center xl:justify-between xl:gap-8 xl:pr-20">
            <div className="flex items-start gap-2.5 text-xs text-[#a7c5ab] max-w-xl text-center xl:max-w-md xl:text-left">
              <Image
                src="/images/brand/logo-mark-light.webp"
                alt=""
                aria-hidden="true"
                width={26}
                height={26}
                className="hidden xl:block w-6 h-6 shrink-0 opacity-80"
              />
              <div className="space-y-1">
                <p>
                  &copy; {new Date().getFullYear()} {ORG_LEGAL_NAME} {t("rightsReserved")}
                </p>
                {/* Marka beyanı: Skytech Green bir marka, tüzel kişilik Skytech Havacılık A.Ş. */}
                <p className="text-[11px] text-[#a7c5ab]">
                  {t.rich("brandOf", {
                    company: ORG_LEGAL_NAME,
                    link: (chunks) => (
                      <a
                        href={ORG_PARENT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 decoration-[#6b8f6b]/40 hover:text-[#a7d4a7] hover:decoration-[#a7d4a7] transition-colors"
                      >
                        {chunks}
                      </a>
                    ),
                  })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-5 shrink-0">
              <LanguageSwitcher dark />
              <KenxBadge tone="light" />
            </div>
            <div className="w-full max-w-[340px] shrink-0 rounded-lg bg-white px-3 py-2">
              <Image
                src="/images/brand/logo_band_colored.svg"
                alt="iyzico, Mastercard, Visa, American Express, Troy"
                width={429}
                height={32}
                className="h-auto w-full"
                unoptimized
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

function SocialIcon({ href, aria, children }: { href: string; aria: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      aria-label={aria}
      target="_blank"
      rel="noopener noreferrer"
      className="size-11 lg:size-9 rounded-lg border border-white/15 flex items-center justify-center text-[#a7d4a7] hover:bg-[#1B6B3A] hover:text-white hover:border-[#1B6B3A] transition-colors"
    >
      {children}
    </a>
  );
}

function ArrowRightIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
      <polyline points="9 6 15 12 9 18" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <polyline points="3 7 12 13 21 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function PinIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}
function LinkedInIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.55V9h3.57v11.45z" />
    </svg>
  );
}
function InstagramIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </svg>
  );
}
function XIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
    </svg>
  );
}
function YouTubeIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}
