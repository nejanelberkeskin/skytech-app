"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { useRouter, usePathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

/**
 * Locale switcher — vitrin navbar'da ve mobil drawer'da kullanılır.
 * Aktif locale segment'i pathname'den okunur; tıklamada aynı path başka
 * locale prefix'iyle replace edilir.
 */
export default function LanguageSwitcher({ dark = false, large = false }: { dark?: boolean; large?: boolean }) {
  const t = useTranslations("languageSwitcher");
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const onChange = (newLocale: Locale) => {
    if (newLocale === current) return;
    startTransition(() => {
      router.replace(pathname, { locale: newLocale });
    });
  };

  return (
    <div
      role="group"
      aria-label={t("label")}
      className={`inline-flex items-center gap-0.5 rounded-lg p-0.5 font-semibold ${large ? "text-sm" : "text-[11px]"} ${
        dark
          ? "bg-white/10 border border-white/15"
          : "bg-white border border-[#14261a]/12"
      }`}
    >
      {routing.locales.map((loc) => {
        const active = loc === current;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => onChange(loc)}
            disabled={pending}
            aria-pressed={active}
            className={`${large ? "min-h-11 min-w-14 px-4" : "px-2.5 py-1 max-lg:min-h-11 max-lg:min-w-11"} rounded-md uppercase tracking-widest transition-colors ${
              active
                ? dark
                  ? "bg-white/20 text-white"
                  : "bg-[#1B6B3A] text-white"
                : dark
                  ? "text-white/70 hover:text-white"
                  : "text-[#14261a] hover:text-[#1B6B3A]"
            } disabled:opacity-50`}
          >
            {loc}
          </button>
        );
      })}
    </div>
  );
}
