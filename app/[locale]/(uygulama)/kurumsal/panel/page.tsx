"use client";

import { useState, useEffect, useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { User } from "@supabase/supabase-js";
import { useRouter } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase/browser";
import { Button, Card, CardStat } from "@/components/ui";
import type { CorporateQuote } from "@/lib/types";
import { intlLocale, uiLocale } from "@/lib/utils/locale";
import { moneyTry, plainTl } from "@/lib/utils/money-display";
import { seedRangeLabelKey } from "@/lib/corporate/quote-options";
import { TRANSACTIONS_ENABLED } from "@/lib/site-config";

// Durum adı ve açıklaması çeviriden (corporatePages.overview.status.<key>); DB durum değerleri değişmez.
const STATUS_META: Record<string, { key: string; badge: string; icon: string }> = {
  PENDING:  { key: "pending",  badge: "ring-1 ring-yellow-500/50 bg-yellow-500/10 text-yellow-800",   icon: "" },
  QUOTED:   { key: "quoted",   badge: "ring-1 ring-emerald-500/50 bg-emerald-500/10 text-emerald-700", icon: "" },
  PAID:     { key: "paid",     badge: "ring-1 ring-emerald-500/50 bg-emerald-500/10 text-emerald-700", icon: "" },
  REJECTED: { key: "rejected", badge: "ring-1 ring-red-500/50 bg-red-500/10 text-red-700",           icon: "" },
  EXPIRED:  { key: "expired",  badge: "ring-1 ring-slate-500/50 bg-slate-500/10 text-slate-600",     icon: "⌛" },
};
const FALLBACK_META = { key: "unknown", badge: "ring-1 ring-slate-500/50 bg-slate-500/10 text-slate-600", icon: "" };
const normalizeStatus = (s: string): string => s?.toUpperCase() ?? "PENDING";
const getMeta = (status: string) => STATUS_META[normalizeStatus(status)] ?? FALLBACK_META;

function QuoteAlert({
  quote,
  onPayClick,
}: {
  quote: CorporateQuote;
  onPayClick: () => void;
}) {
  const meta = getMeta(quote.status);
  const isQuoted = normalizeStatus(quote.status) === "QUOTED";
  const t = useTranslations("corporatePages.overview");
  const lang = uiLocale(useLocale());

  return (
    <div className={`rounded-2xl p-5 ring-2 ${
      isQuoted ? "ring-emerald-500/40 bg-emerald-500/[0.05]" : "ring-yellow-500/30 bg-yellow-500/[0.05]"
    }`}>
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h3 className="font-bold text-slate-900 text-lg">
            {isQuoted ? t("alert.readyTitle") : t("alert.reviewTitle")}
          </h3>
          {t.has(`status.${meta.key}.desc`) && <p className="text-sm text-slate-700 mt-1">{t(`status.${meta.key}.desc`)}</p>}

          {isQuoted && quote.approved_price && (
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs text-slate-600">{t("alert.total")}</p>
                <p className="text-2xl font-bold text-emerald-700">
                  {moneyTry(Number(quote.approved_price), lang)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">{t("alert.seedCount")}</p>
                <p className="text-lg font-bold text-slate-900">{quote.approved_seed_count != null ? t("alert.seedUnit", { count: quote.approved_seed_count }) : null}</p>
              </div>
              {quote.admin_note && (
                <div className="flex-1">
                  <p className="text-xs text-slate-600">{t("alert.adminNote")}</p>
                  <p className="text-sm text-slate-700">{quote.admin_note}</p>
                </div>
              )}
            </div>
          )}

          {isQuoted && (
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="primary" size="lg" onClick={onPayClick}>
                {t("alert.pay")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Ana Sayfa ──────────────────────────────────────────────────────────────────
export default function CorporateDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [quotes, setQuotes] = useState<CorporateQuote[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  // Kurumsal ödeme kapalıyken "Öde" düğmesi ödeme sayfasına gitmez, bilgi notu gösterir.
  const [payNotice, setPayNotice] = useState(false);
  const t = useTranslations("corporatePages.overview");
  const tc = useTranslations("corporatePages");
  const lang = uiLocale(useLocale());

  const load = useCallback(async () => {
    setLoading(true);setLoadError(false);
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session) { router.push("/kurumsal/giris"); return; }
      setUser(session.user);
      const res = await fetch("/api/kurumsal/quotes", { cache: "no-store" });
      if (!res.ok) throw new Error("quotes");
      const data = await res.json();
      if (!Array.isArray(data) || data.some(q => !q || typeof q.id !== "string" || typeof q.status !== "string")) throw new Error("invalid_quotes");
      setQuotes(data);
    } catch { setQuotes([]);setLoadError(true); }
    finally { setLoading(false); }
  }, [router]);
  useEffect(() => { void load(); }, [load]);
  if (loadError) return <div className="p-6 space-y-3"><p role="alert">{t("loadError")}</p><button className="min-h-11 underline" onClick={() => void load()}>{t("retry")}</button></div>;

  if (!user || loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div role="status" aria-label={tc("loading")} className="w-8 h-8 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  const companyName = user.user_metadata?.company_name || t("companyFallback");
  const activeQuote = quotes.find((q) => {
    const s = normalizeStatus(q.status);
    return s === "PENDING" || s === "QUOTED";
  });
  const paidQuotes = quotes.filter((q) => normalizeStatus(q.status) === "PAID");

  const goToPay = (quoteId: string) =>
    TRANSACTIONS_ENABLED
      ? router.push({ pathname: "/kurumsal/panel/odeme", query: { quote_id: quoteId } })
      : setPayNotice(true);

  return (
    <>
      <div className="p-8 space-y-8 animate-fade-in">
        {/* Başlık */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
            <p className="text-sm text-slate-600 mt-1">{t("subtitle", { company: companyName })}</p>
          </div>
          {quotes.length > 0 && !activeQuote && (
            <Button variant="primary" onClick={() => router.push("/kurumsal/teklif-al")}>
              {t("newQuote")}
            </Button>
          )}
        </div>
        {payNotice && (
          <div role="status" className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-5 py-4 text-sm text-emerald-800">
            {t("paySoon")}
          </div>
        )}

        {/* Aktif Teklif Uyarısı */}
        {activeQuote && (
          <QuoteAlert
            quote={activeQuote}
            onPayClick={() => goToPay(activeQuote.id)}
          />
        )}

        {/* Özet kartları */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <CardStat icon="" label={t("stats.active")}
            value={quotes.filter(q => { const s = normalizeStatus(q.status); return s === "PENDING" || s === "QUOTED"; }).length.toString()}
            sub={t("stats.activeSub")} />
          <CardStat icon="" label={t("stats.paid")} value={paidQuotes.length.toString()} sub={t("stats.paidSub")} />
          <CardStat icon="" label={t("stats.seeds")}
            value={paidQuotes.reduce((s, q) => s + (q.approved_seed_count || 0), 0).toLocaleString(intlLocale(lang))}
            sub={t("stats.seedsSub")} />
          <CardStat icon="" label={t("stats.invested")}
            value={plainTl(paidQuotes.reduce((s, q) => s + Number(q.approved_price || 0), 0), lang)}
            sub={t("stats.investedSub")} />
        </div>

        {/* Teklif geçmişi */}
        <Card variant="solid" padding="none">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">{t("history")}</h2>
            <span className="text-xs text-slate-500">{t("quoteCount", { count: quotes.length })}</span>
          </div>

          {quotes.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-slate-600 mb-4">{t("empty")}</p>
              <Button variant="primary" onClick={() => router.push("/kurumsal/teklif-al")}>
                {t("firstQuote")}
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {quotes.map((q) => {
                const meta = getMeta(q.status);
                const isQuoted = normalizeStatus(q.status) === "QUOTED";
                return (
                  <div key={q.id} className="px-5 py-4 flex flex-wrap items-center gap-4 hover:bg-slate-50 transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-900 font-medium truncate">
                        #{q.id.slice(0, 8)} — {seedRangeLabelKey(q.seed_count) ? tc(`quoteOptions.seed.${seedRangeLabelKey(q.seed_count)}`) : q.seed_count}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(q.created_at).toLocaleDateString(intlLocale(lang))} —{" "}
                        {q.need_types?.map(n =>
                          t(n === "orman" ? "need.orman" : n === "sertifika" ? "need.sertifika" : "need.karbon")
                        ).join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      {q.approved_price ? (
                        <p className="text-sm font-bold text-slate-900">
                          {plainTl(Number(q.approved_price), lang)}
                        </p>
                      ) : null}
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}>
                        {t(`status.${meta.key}.label`)}
                      </span>
                    </div>
                    {isQuoted && (
                      <div className="flex gap-2 shrink-0 ml-auto">
                        <Button variant="primary" size="sm" onClick={() => goToPay(q.id)}>
                          {t("payShort")}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Toplu dağıtım, atomik kapasite ve belge teslimi tamamlanana kadar kapalıdır. */}
      </div>
    </>
  );
}
