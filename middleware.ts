import { ACCOUNT_TERMS_VERSION } from "@/lib/legal/account-version";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { canonicalTurkishContentPath, isSeoContentPath, isTurkishLegalPage } from "@/lib/seo-policy";
import { updateSession } from "@/lib/supabase/middleware";
import { ORDER_LINK_TARGET_HEADER, ORDER_LINK_TOKEN_HEADER, orderLinkRewrite } from "@/lib/orders/link-gate";
import {
  RETIRED_REQUEST_REDIRECTS,
  isRetiredApi,
  isSuspendedApi,
  isSuspendedRoute,
  isTransactionOnlyAccountRoute,
  retiredPageRedirect,
} from "@/lib/site-config";

/**
 * ════════════════════════════════════════════════════════════════════════
 * Middleware — Locale routing + Supabase session + Auth + CSRF
 * ════════════════════════════════════════════════════════════════════════
 *
 * Akış:
 *   1. /api/* rotaları için CSRF + public API bypass + auth (mevcut)
 *   2. Sayfa rotaları için önce next-intl ile locale routing
 *   3. Locale prefix'i strip ederek mevcut auth/redirect logic'i uygula
 *   4. Korumalı rotalar (hesabim, kurumsal/panel, admin) auth zorunlu
 */

const intlMiddleware = createIntlMiddleware(routing);

// Locale prefix'i pathname'den kaldır → "/en/hesabim" → "/hesabim"
function stripLocale(pathname: string): string {
  const match = pathname.match(/^\/(tr|en|ru)(\/|$)(.*)$/);
  if (!match) return pathname;
  const rest = match[3] || "";
  return "/" + rest;
}

// Aktif locale'i pathname'den çıkar; default "tr"
function getLocaleFromPath(pathname: string): string {
  const match = pathname.match(/^\/(tr|en|ru)(\/|$)/);
  return match ? match[1] : "tr";
}

// /en/hesabim, /ru/auth/login gibi yolları doğru locale prefix'i ile rebuild
function localePath(path: string, locale: string): string {
  if (locale === "tr") return path;
  return `/${locale}${path}`;
}

/* ── Herkese açık sayfa rotaları (locale prefix'siz canonik form) ────── */
const PUBLIC_PAGE_PATTERNS: RegExp[] = [
  /^\/$/,
  // Ödeme sonucu ve (yalnız deneme kipinde) deneme ödeme sayfası — misafir müşteri de görür
  /^\/odeme(\/.*)?$/,
  /^\/sertifika(\/.*)?$/,
  /^\/siparis(\/.*)?$/,
  /^\/cayma$/,
  /^\/kendi-arazim$/,
  /^\/fatura(\/.*)?$/,
  /^\/kaplamali-tohum$/,
  /^\/tohum-topu(\/.*)?$/,
  /^\/tohumlarimiz(\/.*)?$/,
  /^\/dron-teknolojisi(\/.*)?$/,
  /^\/karbon-programi(\/.*)?$/,
  /^\/basinda-biz$/,
  /^\/projeler(\/.*)?$/,
  /^\/sahalar(\/.*)?$/,
  /^\/kurumsal-cozumler(\/.*)?$/,
  /^\/hakkimizda(\/.*)?$/,
  /^\/iletisim(\/.*)?$/,
  /^\/bilgi-al(\/.*)?$/,
  /^\/talep(\/.*)?$/,
  /^\/yakinda(\/.*)?$/,
  /^\/gizlilik-politikasi$/,
  // Satış hukuk sayfaları (bayrak kapalıyken sayfanın kendisi 404 döner — lib/legal/visibility.ts)
  /^\/on-bilgilendirme$/,
  /^\/mesafeli-satis-sozlesmesi$/,
  /^\/cayma-ve-iade$/,
  /^\/ifa-kosullari$/,
  /^\/islem-rehberi$/,
  /^\/kullanim-kosullari$/,
  /^\/kvkk$/,
  /^\/sozlesmeler(?:\/[^/]+)?$/,
  /^\/cerez-politikasi$/,
];

const PUBLIC_API_PREFIXES: string[] = [
  "/api/payment/callback",
  "/api/payment/donus",
  "/api/payment/b2b-checkout",
  "/api/public/",
  "/api/auth/",
  // Zamanlanmış işler: oturumla değil CRON_SECRET başlığıyla korunur (uç kendi denetler)
  "/api/cron/",
];

function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGE_PATTERNS.some((re) => re.test(pathname));
}
function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// Ödeme sağlayıcısının başka kaynaktan POST ettiği dönüş uçları. Güvenlikleri Origin'e değil,
// sonucun sağlayıcıdan sunucu tarafında sorgulanmasına dayanır.
const CSRF_EXEMPT_PREFIXES = ["/api/payment/callback", "/api/payment/donus"] as const;
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /* ── 1. API rotaları: locale prefix yok, mevcut logic ──────────────── */
  if (pathname.startsWith("/api/")) {
    // Eski satış uçları kalıcı kapalı; B2B uçları B2B sayfalarıyla aynı bayrağa bağlı.
    // Yöntemden ve kimlikten bağımsız, her şeyden ÖNCE uygulanır.
    if (isRetiredApi(pathname)) {
      return NextResponse.json({ error: "gone" }, { status: 410 });
    }
    if (isSuspendedApi(pathname)) {
      return NextResponse.json({ error: "closed" }, { status: 503 });
    }
    // CSRF
    if (
      MUTATION_METHODS.has(request.method) &&
      !CSRF_EXEMPT_PREFIXES.some((p) => pathname.startsWith(p))
    ) {
      const origin = request.headers.get("origin");
      const appHost = request.nextUrl.origin;
      if (!origin || origin !== appHost) {
        return NextResponse.json(
          { error: "CSRF doğrulaması başarısız. İstek reddedildi." },
          { status: 403 }
        );
      }
    }
    if (isPublicApi(pathname)) {
      return NextResponse.next();
    }
    // /api/admin/* için session refresh + downstream guard
    const { response } = await updateSession(request);
    return response;
  }

  /* ── 2-0. Sipariş bağlantısı belirteci: `/siparis/<no>?t=` ve `/odeme/sonuc/<no>?t=` sayfa render edilmeden
     kapı rotasına yeniden yazılır. Kapı belirteci sunucuda doğrulayıp çereze çevirir ve belirteçsiz adrese 303 ile
     yönlendirir; belirteç HTML'e, RSC yüküne ve Referer'a girmez (lib/orders/link-gate.ts). Dil yönlendirmesinden
     ÖNCE: next-intl'in yönlendirmesi sorgu dizisini (belirteci) yeni adrese taşırdı. ─────────────────────────── */
  const orderLink = orderLinkRewrite(pathname, request.nextUrl.searchParams);
  if (orderLink) {
    const headers = new Headers(request.headers);
    headers.set(ORDER_LINK_TOKEN_HEADER, orderLink.token);
    headers.set(ORDER_LINK_TARGET_HEADER, orderLink.target);
    return NextResponse.rewrite(new URL(orderLink.path, request.url), { request: { headers } });
  }

  if (/^\/ru(?:\/|$)/.test(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = pathname.replace(/^\/ru/, "/en");
    return NextResponse.redirect(target, 308);
  }

  // Normalize public content only. Account/order cookies are host-bound; those flows keep their host.
  if ((request.headers.get("host")?.split(":")[0] ?? request.nextUrl.hostname) === "www.skytechgreen.com" && isSeoContentPath(pathname)) {
    const canonical = request.nextUrl.clone();
    canonical.hostname = "skytechgreen.com";
    canonical.protocol = "https:";
    canonical.port = "";
    canonical.pathname = canonicalTurkishContentPath(pathname) ?? pathname;
    return NextResponse.redirect(canonical, 308);
  }

  const canonicalTr = canonicalTurkishContentPath(pathname);
  // next-intl rewrites / to /tr with this locale header. A rewritten internal request is
  // already canonical to the visitor; redirecting it would loop / → internal /tr → /.
  // This only controls URL presentation, never token/auth/permission checks.
  // RSC prefetch/navigation must retain Next's internal locale route; redirecting a
  // prefetched /tr URL prevents its cache entry from settling and repeats requests.
  // Next can strip transport headers before middleware; browser fetch metadata
  // still distinguishes background fetches from document navigation.
  const backgroundFetch = request.headers.get("sec-fetch-dest") === "empty"
    || ["cors", "same-origin"].includes(request.headers.get("sec-fetch-mode") ?? "");
  if (canonicalTr && !request.headers.has("x-next-intl-locale") && request.headers.get("rsc") !== "1"
    && !request.nextUrl.searchParams.has("_rsc") && !backgroundFetch) {
    const canonical = request.nextUrl.clone();
    canonical.pathname = canonicalTr;
    return NextResponse.redirect(canonical, 308);
  }

  /* ── 2. Sayfa rotaları: önce next-intl locale routing ───────────────── */
  const intlResponse = intlMiddleware(request);

  // Locale-aware path normalize: "/en/hesabim" → "/hesabim"
  const cleanPath = stripLocale(pathname);
  const locale = getLocaleFromPath(pathname);
  // HTML metadata owns legal language alternatives: translated navigation is not a translated document.
  if (isTurkishLegalPage(cleanPath)) intlResponse.headers.delete("link");

  // next-intl'in internal rewrite header'ı (ör. /admin/giris → /tr/admin/giris)
  // updateSession'ın döndürdüğü response'a taşınmalı; yoksa default-locale
  // (prefix'siz) rotalar 404 verir. Korumalı sayfalar dahil her yerde kullan.
  const withIntl = (response: NextResponse): NextResponse => {
    intlResponse.headers.forEach((value, key) => {
      if (key === "x-middleware-rewrite" || key === "x-middleware-override-headers" || key.startsWith("x-middleware-request")) {
        response.headers.set(key, value);
      }
    });
    return response;
  };

  /* ── 2a. Eski bireysel tohum satışının kaldırılan sayfaları (Faz 8) → yeni karşılıkları.
     Kalıcı (308): eski yer imleri ve arama sonuçları boşa düşmesin. ───────────────────── */
  const retiredPage = retiredPageRedirect(cleanPath);
  if (retiredPage) {
    return NextResponse.redirect(new URL(localePath(retiredPage, locale), request.url), 308);
  }

  /* ── 2b. Askıya alınmış akışlar → /yakinda ─────────────────────────────
     Bayraklar lib/site-config.ts'te: B2B sayfaları (kurumsal giriş/panel/teklif, fatura, orman)
     TRANSACTIONS_ENABLED; üyelik (auth, hesabim) ACCOUNTS_ENABLED; talep (/talep)
     REQUESTS_ENABLED. Admin paneli bilinçli olarak kapsam DIŞINDA.
     ────────────────────────────────────────────────────────────────────── */
  if (isSuspendedRoute(cleanPath)) {
    return NextResponse.redirect(new URL(localePath("/yakinda", locale), request.url));
  }

  /* ── 2b-ii. Kaldırılan talep adresleri (eski seçim sayfası, tohum talebi, açık arazi
     talep formu) → Proje Uygulama Sahaları. Eski `?saha=<slug>` bağlantıları doğrudan o
     sahanın sihirbazına gider. Geçici (307): tarayıcı önbelleğine yapışmasın. ────────── */
  const retiredTarget = RETIRED_REQUEST_REDIRECTS[cleanPath.replace(/\/+$/, "")];
  if (retiredTarget) {
    const saha = request.nextUrl.searchParams.get("saha");
    const target = saha && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(saha) && saha.length <= 80 ? `/sahalar/${saha}/katil` : retiredTarget;
    return NextResponse.redirect(new URL(localePath(target, locale), request.url), 307);
  }

  /* ── 2c. Üyelik açık, ödeme kapalı: sipariş/sertifika/davet sayfaları
     anlamsız → /hesabim (boş ekran yerine talep özeti). ─────────────── */
  if (isTransactionOnlyAccountRoute(cleanPath)) {
    return NextResponse.redirect(new URL(localePath("/hesabim", locale), request.url));
  }

  /* ── 3. Public sayfa rotaları: auth redirect yok ────────────────────── */
  if (isPublicPage(cleanPath)) {
    // Supabase session refresh yine yapılır (cookie rotation için)
    const { response } = await updateSession(request);
    return withIntl(response);
  }

  /* ── 5. Auth flow + korumalı rotalar ────────────────────────────────── */
  const { user, response, supabase } = await updateSession(request);
  if (supabase && user?.app_metadata.provider === "google" && (cleanPath.startsWith("/hesabim") || cleanPath.startsWith("/kurumsal/panel"))) {
    const { data } = await supabase.from("account_agreements").select("accepted_at").eq("user_id", user.id)
      .eq("terms_version", ACCOUNT_TERMS_VERSION).eq("membership_version", ACCOUNT_TERMS_VERSION).maybeSingle();
    if (!data) {
      const dest = new URL(localePath("/auth/uyelik-onayi", locale), request.url);
      dest.searchParams.set("next", pathname + request.nextUrl.search);
      return NextResponse.redirect(dest);
    }
  }

  if (cleanPath.startsWith("/hesabim")) {
    if (!user) {
      const loginUrl = new URL(localePath("/auth/login", locale), request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return withIntl(response);
  }

  if (cleanPath.startsWith("/admin") && !cleanPath.startsWith("/admin/giris")) {
    if (!user) {
      return NextResponse.redirect(new URL(localePath("/admin/giris", locale), request.url));
    }
    return withIntl(response);
  }

  if (cleanPath.startsWith("/kurumsal/panel")) {
    if (!user) {
      return NextResponse.redirect(new URL(localePath("/kurumsal/giris", locale), request.url));
    }
    return withIntl(response);
  }

  /* ── 6. Auth yönlendirme sayfaları ──────────────────────────────────── */
  if (cleanPath.startsWith("/auth/login") || cleanPath.startsWith("/auth/register")) {
    if (user) {
      // ?talep=<uuid> (misafir talebini hesaba bağlama) hesabım sayfasına taşınır
      const target = new URL(localePath("/hesabim", locale), request.url);
      const talep = request.nextUrl.searchParams.get("talep");
      if (talep && /^[0-9a-f-]{36}$/i.test(talep)) target.searchParams.set("talep", talep);
      return NextResponse.redirect(target);
    }
    return withIntl(response);
  }
  if (cleanPath === "/admin/giris") {
    if (user) {
      return NextResponse.redirect(new URL(localePath("/admin", locale), request.url));
    }
    return withIntl(response);
  }
  if (cleanPath === "/kurumsal/giris") {
    if (user) {
      return NextResponse.redirect(new URL(localePath("/kurumsal/panel", locale), request.url));
    }
    return withIntl(response);
  }

  return withIntl(response);
}

export const config = {
  matcher: [
    // Static asset'ler, favicon ve metadata route'larını (sitemap/robots/manifest/
    // llms.txt) hariç tut. Bu dosyalar next-intl locale rewrite'ına girmemeli —
    // aksi halde /tr/sitemap.xml'e yönlenip 404 döner. yandex_*.html: arama motoru
    // mülkiyet doğrulama dosyaları; [32-hex].txt: IndexNow key dosyası (kök dizinde
    // servis edilmeli, locale rewrite'sız).
    "/((?!_next/static|_next/image|favicon\\.ico|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|llms\\.txt|yandex_[^/]+\\.html|[a-f0-9]{32}\\.txt|images/.*\\.avif$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|mp4|webm|mov|docx|pdf)$).*)",
  ],
};
