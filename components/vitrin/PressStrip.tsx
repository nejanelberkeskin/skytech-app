import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { coverage } from "@/lib/press";

export default async function PressStrip() {
  const t = await getTranslations("pressPage");
  return (
    <section className="border-y border-[#14261a]/10 bg-[#f6f6f1] py-12 sm:py-16">
      <div className="vitrin-container">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <h2 className="display-headline text-3xl font-semibold text-[#14261a] sm:text-4xl">{t("title")}</h2>
          <Link href="/basinda-biz" className="font-semibold text-[#1B6B3A] underline underline-offset-4">
            {t("all")} <span aria-hidden>→</span>
          </Link>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {coverage.slice(0, 3).map(({publisher, topic, url}) => url && (
            <li key={publisher}>
              <a href={url} target="_blank" rel="noopener noreferrer" lang="tr"
                className="block h-full rounded-xl border border-[#14261a]/10 bg-white p-6 text-[#14261a] transition-colors hover:border-[#1B6B3A]">
                <span className="flex justify-between gap-3 text-lg font-bold">{publisher}<span aria-hidden className="text-[#1B6B3A]">↗</span></span>
                <span className="mt-3 block leading-relaxed text-[#3d5a3d]">{topic}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
