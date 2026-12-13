import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["tr", "en"],
  defaultLocale: "tr",
  // /tr/... değil de / olarak kalsın (default locale prefix yok)
  localePrefix: "as-needed",
  // Türkçe kök adreste, İngilizce /en altında sunulur.
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];
