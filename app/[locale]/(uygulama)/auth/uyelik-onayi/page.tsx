import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { safeNext } from "@/lib/auth/safe-next";
import { ACCOUNT_TERMS_VERSION } from "@/lib/legal/account-version";
import { createServiceRoleClient, createSupabaseServer } from "@/lib/supabase/server";

export default async function AccountAgreementPage({ params, searchParams }: {
  params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { locale } = await params;
  const { next, error } = await searchParams;
  const prefix = locale === "en" ? "/en" : "";
  const target = safeNext(next, prefix + "/hesabim");
  const self = prefix + "/auth/uyelik-onayi?next=" + encodeURIComponent(target);
  const t = await getTranslations("accountAgreements");
  async function accept(form: FormData) {
    "use server";
    if (form.get("terms") !== "on" || form.get("membership") !== "on") redirect(self + "&error=required");
    const session = await createSupabaseServer();
    const { data: { user } } = await session.auth.getUser();
    if (!user) redirect(prefix + "/auth/login");
    const { error } = await createServiceRoleClient().from("account_agreements").insert({
      user_id: user.id, terms_version: ACCOUNT_TERMS_VERSION, membership_version: ACCOUNT_TERMS_VERSION,
    });
    if (error && error.code !== "23505") redirect(self + "&error=unavailable");
    redirect(target);
  }
  return <main className="mx-auto max-w-lg px-6 py-16"><h1 className="mb-6 text-2xl font-bold">{t("heading")}</h1>
    <form action={accept} className="space-y-4">{(["terms", "membership"] as const).map(kind =>
      <label key={kind} className="flex items-start gap-3"><input type="checkbox" name={kind} required className="mt-1" />
        <span>{t.rich(kind, { doc: (text) => <a className="underline" target="_blank" rel="noopener noreferrer" href={prefix + (kind === "terms" ? "/kullanim-kosullari" : "/sozlesmeler/uyelik-sozlesmesi")}>{text}</a> })}</span>
      </label>)}
      {error && <p role="alert">{t(error === "required" ? "required" : "retry")}</p>}
      <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-white">{t("continue")}</button>
    </form></main>;
}
