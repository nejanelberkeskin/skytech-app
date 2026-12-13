"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

const paths = { terms: "/kullanim-kosullari", membership: "/sozlesmeler/uyelik-sozlesmesi" } as const;
export type Agreement = keyof typeof paths;
export function AgreementCheck({ kind, checked, onChange, error }: {
  kind: Agreement; checked: boolean; onChange: (value: boolean) => void; error?: string | null;
}) {
  const t = useTranslations("accountAgreements");
  return <div><label className="flex items-start gap-3 text-sm leading-relaxed">
    <input type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={!!error} className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" />
    <span>{t.rich(kind, { doc: (text) => <Link href={paths[kind]} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{text}</Link> })}</span>
  </label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</div>;
}
