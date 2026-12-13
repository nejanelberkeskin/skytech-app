import { getTranslations } from "next-intl/server";

/** Receive ONLY the rounded percentage. Never pass private land records to this component. */
export default async function SiteSalesProgress({ percent, locale }: { percent: number | null | undefined; locale: string }) {
  if (percent == null || !Number.isInteger(percent) || percent < 0 || percent > 100) return null;
  const t = await getTranslations({ locale, namespace: "sitesPage" });
  return <div className="my-5 space-y-2">
    <p className="flex justify-between gap-3 text-sm text-[#3d5a3d]"><span>{t("salesProgress")}</span><span className="font-semibold text-[#1B6B3A]">{t("salesPercent", { value: percent })}</span></p>
    <div role="progressbar" aria-label={t("salesProgress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={t("salesPercent", { value: percent })} className="h-2 overflow-hidden rounded-full bg-[#e9ebe2]">
      <div className="h-full rounded-full bg-[#1B6B3A]" style={{ width: `${percent}%` }} />
    </div>
  </div>;
}
