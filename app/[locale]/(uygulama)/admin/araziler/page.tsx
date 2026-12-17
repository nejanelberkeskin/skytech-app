"use client";

import { salesCapacity } from "@/lib/sites/sales-capacity";

import { useAdmin } from "@/lib/admin-context";
import { Link } from "@/i18n/navigation";
import { containDialogTab } from "@/lib/hooks/dialog-keyboard";
import { accessRequest } from "@/components/admin/access/transport";
import { AdminApiError, errorText } from "@/components/admin/operations/client";
import type { SiteAdminItem as Land, SiteAdminListDto, SiteMutationDto, SiteSpeciesOption as SpeciesOption } from "@/lib/sites/admin-dto";
import type { ApiWarning } from "@/lib/api/envelope";
import { siteAccessKey, statusAllowed } from "@/components/admin/sites/view";

import { useEffect, useState, useCallback, useRef } from "react";
import RoleGuard from "@/components/RoleGuard";
import { CardStat, Button, Input, Select, Textarea } from "@/components/ui";

import { TR_ILLER_ALFABETIK } from "@/lib/tr-iller";
import { WORK_TYPES, type WorkType } from "@/lib/sites/types";
import { PRODUCT_TYPES, type ProductType } from "@/lib/products";
import { slugify } from "@/lib/sites/slug";
import { MEDIA_LIMITS, type MediaKind } from "@/lib/sites/media-links";
import {
  LAND_STATUSES,
  LAND_STATUS_LABELS,
  SITE_LIMITS,
  WORK_TYPE_LABELS,
  PRODUCT_TYPE_LABELS,
  siteAdminSchema,
  siteFieldErrors,
  type LandStatus,
} from "@/lib/sites/admin";

/* ═══════════════════════════════════════════════════════════════════════
   Yönetim — Proje Uygulama Sahaları
   ═══════════════════════════════════════════════════════════════════════
   Vitrindeki saha kartlarını ve saha sayfalarını besleyen kayıtlar buradan
   yönetilir: konum, hektar, yangın bilgisi, çalışma türü, sahaya ekilen
   tür(ler), çok dilli ad/tanıtım, kapak ve video.
   KAPASİTE yalnız bu ekranda görünür; vitrinde hektar gösterilir, ekilecek
   tohum topu sayısı gösterilmez.
   ═══════════════════════════════════════════════════════════════════════ */

type ModalMode = "add" | "edit" | "delete" | "publish" | null;

interface SiteForm {
  name: string;
  slug: string;
  province: string;
  district: string;
  area_hectares: string;
  is_fire_affected: boolean;
  fire_year: string;
  work_type: WorkType;
  product_type: ProductType;
  species_slugs: string[];
  name_en: string;
  name_ru: string;
  summary_tr: string;
  summary_en: string;
  summary_ru: string;
  cover_image: string;
  video_url: string;
  media_links: MediaRow[];
  sort_order: string;
  status: LandStatus;
  is_public: boolean;
  capacity_seeds: string;
  certificate_month: string;
  monitoring_month: string;
  permit_reference: string;
  permit_valid_until: string;
  /** Yalnız gönderimde: "" = karar yok. */
  permit_decision: "" | "verified" | "rejected";
}

/** Haber/video satırı (formda metin; boş satır gönderilmez). */
interface MediaRow {
  kind: MediaKind;
  title: string;
  source: string;
  url: string;
  date: string;
}
const EMPTY_MEDIA: MediaRow = { kind: "news", title: "", source: "", url: "", date: "" };

const PERMIT_LABELS = { missing: "İzin bilgisi yok", submitted: "Doğrulama bekliyor", verified: "Doğrulandı", rejected: "Reddedildi" } as const;

/** Teslim ayı seçenekleri (izleme dönemi Nisan–Eylül); sözleşmede bu ayın son günü kesin son tarih olur. */
const DELIVERY_MONTHS: [number, string][] = [[4, "Nisan"], [5, "Mayıs"], [6, "Haziran"], [7, "Temmuz"], [8, "Ağustos"], [9, "Eylül"]];

const EMPTY_FORM: SiteForm = {
  name: "",
  slug: "",
  province: "",
  district: "",
  area_hectares: "",
  is_fire_affected: true,
  fire_year: "",
  work_type: "ormanlastirma_genclestirme",
  product_type: "coated_seed",
  species_slugs: [],
  name_en: "",
  name_ru: "",
  summary_tr: "",
  summary_en: "",
  summary_ru: "",
  cover_image: "",
  video_url: "",
  media_links: [],
  sort_order: "0",
  status: "open",
  is_public: true,
  capacity_seeds: "",
  certificate_month: "",
  monitoring_month: "",
  permit_reference: "",
  permit_valid_until: "",
  permit_decision: "",
};

const fmt = (n: number) => n.toLocaleString("tr-TR");
const num = (v: string): number | null => {
  const t = v.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const hectares = (l: Land): number | null => {
  const n = typeof l.areaHectares === "string" ? Number(l.areaHectares) : l.areaHectares;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

function formFromLand(l: Land): SiteForm {
  const ha = hectares(l);
  return {
    name: l.name,
    slug: l.slug ?? "",
    province: l.province ?? l.region ?? "",
    district: l.district ?? "",
    area_hectares: ha !== null ? String(ha).replace(".", ",") : "",
    is_fire_affected: l.isFireAffected ?? false,
    fire_year: l.fireYear ? String(l.fireYear) : "",
    work_type: l.workType ?? "ormanlastirma_genclestirme",
    product_type: l.productType ?? "coated_seed",
    species_slugs: l.speciesSlugs ?? [],
    name_en: l.nameI18n?.en ?? "",
    name_ru: l.nameI18n?.ru ?? "",
    summary_tr: l.summaryI18n?.tr ?? "",
    summary_en: l.summaryI18n?.en ?? "",
    summary_ru: l.summaryI18n?.ru ?? "",
    cover_image: l.coverImage ?? "",
    video_url: l.videoUrl ?? "",
    media_links: (l.mediaLinks ?? []).map((m) => ({ ...m, date: m.date ?? "" })),
    sort_order: String(l.sortOrder ?? 0),
    status: l.status,
    is_public: l.isPublic,
    capacity_seeds: String(l.capacity.total),
    certificate_month: l.certificateMonth ? String(l.certificateMonth) : "",
    monitoring_month: l.monitoringMonth ? String(l.monitoringMonth) : "",
    permit_reference: l.permit.reference ?? "",
    permit_valid_until: l.permit.validUntil ?? "",
    permit_decision: "",
  };
}

/** Form → API gövdesi (şemanın beklediği türlerde). */
function payloadFromForm(f: SiteForm) {
  return {
    name: f.name,
    slug: f.slug,
    province: f.province,
    district: f.district,
    area_hectares: num(f.area_hectares),
    is_fire_affected: f.is_fire_affected,
    fire_year: f.is_fire_affected ? num(f.fire_year) : null,
    work_type: f.work_type,
    product_type: f.product_type,
    species_slugs: f.species_slugs,
    name_en: f.name_en,
    name_ru: f.name_ru,
    summary_tr: f.summary_tr,
    summary_en: f.summary_en,
    summary_ru: f.summary_ru,
    cover_image: f.cover_image,
    video_url: f.video_url,
    media_links: f.media_links
      .filter((m) => m.title.trim() || m.url.trim() || m.source.trim())
      .map((m) => ({ ...m, date: m.date || null })),
    sort_order: num(f.sort_order) ?? 0,
    status: f.status,
    is_public: f.is_public,
    capacity_seeds: salesCapacity(num(f.area_hectares)) ?? NaN,
    certificate_month: f.certificate_month ? Number(f.certificate_month) : null,
    monitoring_month: f.monitoring_month ? Number(f.monitoring_month) : null,
    permit_reference: f.permit_reference,
    permit_valid_until: f.permit_valid_until || null,
    permit_decision: f.permit_decision || null,
  };
}

function StatusBadge({ land }: { land: Land }) {
  if (!land.isPublic) {
    return (
      <span className="text-xs font-medium px-2.5 py-1 rounded-full ring-1 ring-orange-500/40 bg-orange-500/10 text-orange-700">
        Yayında değil
      </span>
    );
  }
  const tone: Record<LandStatus, string> = {
    open: "ring-emerald-500/40 bg-emerald-500/10 text-emerald-700",
    full: "ring-amber-500/40 bg-amber-500/10 text-amber-800",
    scheduled: "ring-sky-500/40 bg-sky-500/10 text-sky-700",
    seeded: "ring-lime-500/40 bg-lime-500/10 text-lime-700",
    monitoring: "ring-violet-500/40 bg-violet-500/10 text-violet-700",
    closed: "ring-slate-500/40 bg-slate-500/10 text-slate-600",
  };
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ring-1 ${tone[land.status]}`}>
      {LAND_STATUS_LABELS[land.status]}
    </span>
  );
}

// ── Ana bileşen ───────────────────────────────────────────────────────────────
function SahalarContent() {
  const { refresh } = useAdmin();
  const state = useRef({ alive: false, generation: 0, busy: false });
  const [data, setData] = useState<SiteAdminListDto | null>(null);
  const lands = data?.items ?? [], species = data?.species ?? [];
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null), [selectedLand, setSelectedLand] = useState<Land | null>(null);
  const [form, setForm] = useState<SiteForm>(EMPTY_FORM);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [saving, setSaving] = useState(false), [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null), [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<ApiWarning[]>([]);
  const load = useCallback(async () => {
    const generation = ++state.current.generation;
    setLoading(true); setLoadError(null); setData(null);
    try {
      const { data } = await accessRequest<SiteAdminListDto>("/api/admin/lands?include=species");
      if (!state.current.alive || generation !== state.current.generation) return;
      if (!Array.isArray(data?.items) || !data.capabilities || !data.scope || !data.mfa) throw new Error("Saha yanıtı okunamadı.");
      setData(data); setBlocked(false); setVerificationRequired(false);
    } catch (e) {
      if (!state.current.alive || generation !== state.current.generation) return;
      setLoadError(errorText(e));
      if (e instanceof AdminApiError && [401, 403].includes(e.status)) void refresh();
    } finally { if (state.current.alive && generation === state.current.generation) setLoading(false); }
  }, [refresh]);
  useEffect(() => { const token = state.current; token.alive = true; void load(); return () => { token.alive = false; token.generation++; }; }, [load]);
  const speciesName = (slug: string) => species.find(s => s.slug === slug)?.name ?? slug;
  const resetErrors = () => { setError(null); setFieldErrors({}); };
  const closeModal = () => { if (state.current.busy) return; setModalMode(null); setSelectedLand(null); resetErrors(); };
  const reload = () => { closeModal(); void load(); };
  const openAdd = () => { if (!data?.capabilities.create || blocked) return; setSelectedLand(null); setForm({ ...EMPTY_FORM, is_public: false, sort_order: String(lands.length * 10) }); resetErrors(); setModalMode("add"); };
  const openEdit = (land: Land) => { setSelectedLand(land); setForm(formFromLand(land)); resetErrors(); setModalMode("edit"); };
  const openDelete = (land: Land) => { setSelectedLand(land); resetErrors(); setModalMode("delete"); };
  const togglePublished = (land: Land) => { setSelectedLand(land); resetErrors(); setModalMode("publish"); };
  const mutate = async (method: string, body: object) => {
    if (state.current.busy || blocked) return;
    state.current.busy = true; setSaving(true); resetErrors(); setSuccess(null);
    try {
      const result = await accessRequest<SiteMutationDto | { deleted: true; id: string }>("/api/admin/lands", method, body);
      if (!state.current.alive) return;
      if (method === "DELETE" ? !("deleted" in result.data && result.data.deleted && result.data.id === selectedLand?.id) : !("site" in result.data && result.data.site?.id && (method === "POST" || result.data.site.id === selectedLand?.id) && Array.isArray(result.data.changed))) throw new Error("İşlem sonucu doğrulanamadı. Tekrar göndermeden önce listeyi yenileyin.");
      setWarnings(previous => [...previous, ...result.warnings]);
      setSuccess(method === "DELETE" ? "Saha silindi." : "Saha bilgileri kaydedildi.");
      setModalMode(null); setSelectedLand(null); await load();
    } catch (e) {
      if (!state.current.alive) return;
      setError(errorText(e));
      if (e instanceof AdminApiError && e.details?.fields && typeof e.details.fields === "object") setFieldErrors(Object.fromEntries(Object.entries(e.details.fields).filter((pair): pair is [string, string] => typeof pair[1] === "string")));
      const editable = e instanceof AdminApiError && ["invalid_body", "slug_taken"].includes(e.code);
      setBlocked(!editable);
      setVerificationRequired(e instanceof AdminApiError && e.code === "mfa_required");
      if (e instanceof AdminApiError && [401,403,404].includes(e.status) && e.code !== "mfa_required") { setModalMode(null); setSelectedLand(null); setData(null); void refresh(); }
    } finally { state.current.busy = false; if (state.current.alive) setSaving(false); }
  };
  const handleSave = async () => {
    const payload = payloadFromForm(form), pre = siteAdminSchema.safeParse(payload);
    if (!pre.success) { setFieldErrors(siteFieldErrors(pre.error.issues)); setError("Lütfen işaretli alanları kontrol edin."); return; }
    await mutate(modalMode === "add" ? "POST" : "PUT", modalMode === "add" ? payload : { id: selectedLand?.id, ...payload });
  };
  const handleDelete = () => { if (selectedLand && data?.capabilities.delete) void mutate("DELETE", { id: selectedLand.id }); };
  const editCaps = modalMode === "add" ? { edit: true, capacity: true, publish: !!data?.capabilities.createPublic } : selectedLand?.capabilities ?? { edit: false, capacity: false, publish: false };
  // ── Metrikler ─────────────────────────────────────────────────────────────
  const needsVerification = verificationRequired || (!blocked && data?.mfa.enforced && !data.mfa.satisfied && (data.capabilities.create || data.items.some(s => s.capabilities.publish || s.capabilities.capacity)));
  const published = lands.filter((l) => l.isPublic && l.status !== "closed");
  const openCount = published.filter((l) => l.status === "open").length;
  const totalHectares = published.reduce((s, l) => s + (hectares(l) ?? 0), 0);
  const totalFilled = lands.reduce((s, l) => s + l.capacity.filled, 0);
  const missingInfo = published.filter((l) => hectares(l) === null || !(l.speciesSlugs ?? []).length).length;

  return (
    <div className="p-4 md:p-8 space-y-8">
      {/* Başlık */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Proje Uygulama Sahaları</h1>
          <p className="text-sm text-slate-600 mt-1">
            Vitrindeki saha kartlarını ve saha sayfalarını buradan yönetirsiniz. Satış limiti ve adetler yalnız yetkili panellerde görünür; vitrinde yalnız satış yüzdesi gösterilir.
          </p>
        </div>
        {data?.capabilities.create && <Button variant="primary" disabled={blocked || saving || loading} onClick={openAdd}>
          + Yeni Saha Ekle
        </Button>}
        <Button variant="secondary" disabled={saving || loading} onClick={reload}>Listeyi yenile</Button>
      </div>

      {data && <p className="text-sm text-slate-700">{data.scope.kind === "all" ? "Kapsam: tüm sahalar" : `Kapsam: yetkili olduğunuz ${data.scope.siteIds.length} saha`}</p>}
      {(blocked || needsVerification) && <div className="rounded-xl border border-amber-400/30 p-4 text-sm text-amber-800 space-y-3">
        <p>{blocked ? "İşlem yeniden gönderilmeyecek. Güncel kayıtları yüklemek için listeyi yenileyin." : "Yayın ve kapasite değişiklikleri için yeniden doğrulama gerekir."}</p>
        {needsVerification && <><Link href="/admin/guvenlik" target="_blank" rel="noopener noreferrer" className="underline">Hesap güvenliğini aç (yeni sekme)</Link><p>Doğrulamadan sonra listeyi yenileyip işlemi yeniden seçin.</p></>}
      </div>}
      {success && <p role="status" className="text-emerald-800">{success}</p>}
      {warnings.map((w,i) => <p role="alert" key={i} className="text-amber-800">{w.message} İşlemi tekrar göndermeyin.</p>)}
      {error && !modalMode && <p role="alert" className="text-red-700">{error}</p>}
      {/* Özet */}
      {data && <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <CardStat icon="" label="Yayındaki Saha" value={fmt(published.length)} sub={`${fmt(openCount)} katılıma açık`} />
        <CardStat icon="" label="Toplam Alan" value={totalHectares.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} sub="hektar (yayındaki sahalar)" />
        <CardStat icon="" label="İfa edilen satış adedi" value={fmt(totalFilled)} sub="görüntüleme kapsamındaki sahalar" />
        <CardStat icon="" label="Eksik Bilgi" value={fmt(missingInfo)} sub="hektarı ya da türü girilmemiş" />
      </div>}

      {loadError && (
        <div role="alert" className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-700">{loadError}</div>
      )}

      {/* Saha tablosu */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-slate-200 border-t-emerald-500 rounded-full animate-spin" />
        </div>
      ) : data ? (
        <div className="bg-white border border-white/[0.06] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">Tüm Sahalar</h2>
            <span className="text-xs text-slate-500">{lands.length} saha</span>
          </div>

          {lands.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-slate-600 mb-4">Henüz saha eklenmemiş.</p>
              {data.capabilities.create && <Button variant="primary" disabled={blocked} onClick={openAdd}>İlk Sahayı Ekle</Button>}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {lands.map((l) => {
                const used = l.capacity.filled + l.capacity.reserved;
                const pct = l.capacity.total > 0 ? Math.round((used / l.capacity.total) * 100) : 0;
                const ha = hectares(l);
                const place = [l.district, l.province ?? l.region].filter(Boolean).join(", ");
                const speciesList = (l.speciesSlugs ?? []).map(speciesName);
                return (
                  <div key={l.id} className="px-5 py-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center hover:bg-white/[0.02] transition-colors">
                    {/* Saha */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-slate-900 font-medium break-words">{l.name}</p>
                        <StatusBadge land={l} />
                      </div>
                      {place && <p className="text-xs text-slate-500 mt-1">{place}</p>}
                      {l.slug && (
                        <a
                          href={`/sahalar/${l.slug}`}
                          target="_blank"
                          rel="noopener"
                          className="text-xs text-emerald-700 hover:text-emerald-700 mt-1 inline-block break-all"
                        >
                          /sahalar/{l.slug} ↗
                        </a>
                      )}
                    </div>

                    {/* Vitrin bilgileri */}
                    <div className="text-xs text-slate-600 space-y-1 min-w-0">
                      <p>
                        <span className="text-slate-500">Alan:</span>{" "}
                        {ha !== null ? (
                          <span className="text-slate-800">{ha.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} hektar</span>
                        ) : (
                          <span className="text-amber-800">girilmemiş</span>
                        )}
                        {l.isFireAffected && (
                          <span className="ml-2 text-orange-700">Yangın Sahası{l.fireYear ? ` · ${l.fireYear}` : ""}</span>
                        )}
                      </p>
                      <p>
                        <span className="text-slate-500">Çalışma:</span>{" "}
                        <span className="text-slate-800">{WORK_TYPE_LABELS[l.workType ?? "ormanlastirma_genclestirme"]}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">Ürün:</span>{" "}
                        <span className="text-slate-800">{PRODUCT_TYPE_LABELS[l.productType ?? "coated_seed"]}</span>
                      </p>
                      <p className="break-words">
                        <span className="text-slate-500">Tür:</span>{" "}
                        {speciesList.length ? (
                          <span className="text-slate-800">{speciesList.join(", ")}</span>
                        ) : (
                          <span className="text-amber-800">girilmemiş</span>
                        )}
                      </p>
                    </div>

                    {/* Kapasite (yalnız panel) */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-white rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${pct >= 90 ? "bg-amber-400" : "bg-emerald-500"}`}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-600 shrink-0">%{pct}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1.5">
                        {fmt(l.capacity.filled)} ifa edilen satış + {fmt(l.capacity.reserved)} ayrılan / {fmt(l.capacity.total)}
                      </p>
                      {l.seedReport && (
                        <div className="mt-2 text-xs leading-relaxed text-slate-600">
                          <p className="font-medium">{l.seedReport.season} · Ekim tamamlandı</p>
                          <p>Planlanan alan {l.seedReport.plannedHectares} ha</p>
                          <p>Tahmini tohum adedi {l.seedReport.estimated === null ? "girilmedi" : fmt(l.seedReport.estimated)}</p>
                          <p>Ekilen tohum adedi {l.seedReport.actual === null ? "henüz bildirilmedi" : fmt(l.seedReport.actual)}</p>
                        </div>
                      )}
                    </div>

                    {/* İşlemler */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(l.capabilities.edit || l.capabilities.capacity || l.capabilities.publish) && <button disabled={saving || blocked}

                        onClick={() => openEdit(l)}
                        className="text-xs text-slate-700 hover:text-slate-900 transition-colors px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-200"
                      >
                        Düzenle
                      </button>}
                      {l.capabilities.publish && <button disabled={saving || blocked}
                        onClick={() => togglePublished(l)}
                        className={`text-xs transition-colors px-3 py-2 rounded-lg border ${
                          l.isPublic
                            ? "text-orange-700 border-orange-500/20 hover:bg-orange-500/10"
                            : "text-emerald-700 border-emerald-500/20 hover:bg-emerald-500/10"
                        }`}
                      >
                        {l.isPublic ? "Yayından al" : "Yayına al"}
                      </button>}
                      {data.capabilities.delete && <button disabled={saving || blocked}
                        onClick={() => openDelete(l)}
                        className="text-xs text-red-700 hover:text-red-700 transition-colors px-3 py-2 rounded-lg hover:bg-red-500/10 border border-red-500/[0.15]"
                      >
                        Sil
                      </button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
       ) : null}

      {/* ── Modallar ─────────────────────────────────────────────────────── */}
      {(modalMode === "add" || modalMode === "edit") && (
        <SiteModal
          mode={modalMode}
          form={form}
          setForm={setForm}
          species={species}
          onSave={handleSave}
          onClose={closeModal}
          saving={saving}
          error={error}
          fieldErrors={fieldErrors}
          caps={editCaps} original={selectedLand} blocked={blocked} onReload={reload}
        />
      )}

      {modalMode === "publish" && selectedLand && <SiteDialog title="Yayın durumunu değiştir" busy={saving} onClose={closeModal}><h2 className="font-semibold text-slate-900">{selectedLand.name}</h2><p className="text-slate-700 my-4">{selectedLand.isPublic ? "Saha yayından alınacak ve yeni sipariş kabulü duracak." : "Saha yayına alınacak. Katılıma açık evredeyse yeni sipariş kabul edilecek."}</p>{error && <p role="alert" className="text-red-700">{error}</p>}{blocked && <Recovery onReload={reload} />}<div className="flex gap-3 mt-4"><Button disabled={saving} onClick={closeModal} variant="ghost">Vazgeç</Button><Button disabled={saving || blocked} onClick={() => void mutate("PUT", { id: selectedLand.id, maintenance: selectedLand.isPublic })}>Onayla</Button></div></SiteDialog>}
      {modalMode === "delete" && selectedLand && (
        <DeleteModal land={selectedLand} onConfirm={handleDelete} onClose={closeModal} saving={saving} error={error} blocked={blocked} onReload={reload} />
      )}
    </div>
  );
}

// ── Saha Ekle/Düzenle ─────────────────────────────────────────────────────────
function SiteModal({
  mode,
  form,
  setForm,
  species,
  onSave,
  onClose,
  saving,
  error,
  fieldErrors, caps, original, blocked, onReload,
}: {
  caps: Land["capabilities"]; original: Land | null; blocked: boolean; onReload: () => void;
  mode: "add" | "edit";
  form: SiteForm;
  setForm: (f: SiteForm) => void;
  species: SpeciesOption[];
  onSave: () => void;
  onClose: () => void;
  saving: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
}) {
  const set = <K extends keyof SiteForm>(key: K, val: SiteForm[K]) => setForm({ ...form, [key]: val });
  const toggleSpecies = (slug: string) =>
    set(
      "species_slugs",
      form.species_slugs.includes(slug) ? form.species_slugs.filter((s) => s !== slug) : [...form.species_slugs, slug]
    );
  const slugPreview = form.slug.trim() || slugify(form.name) || "saha-adi";

  return (
    <SiteDialog title={mode === "add" ? "Yeni Saha Ekle" : "Sahayı Düzenle"} busy={saving} onClose={onClose}>
        <h2 id="site-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          {mode === "add" ? "Yeni Saha Ekle" : "Sahayı Düzenle"}
        </h2>
        <p className="text-sm text-slate-600 mb-6">
          Tanıtım bilgileri vitrine yansır; satış limiti ve adetler yalnız yönetimde görünür. Müşteriye yalnız satış yüzdesi gönderilir.
        </p>

        <fieldset disabled={saving || blocked} className="space-y-7">
          {/* 1 · Temel */}
          <Section disabled={!caps.edit} title="Temel bilgiler">
            <Input
              label="Saha adı"
              required
              placeholder="örn. Çanakkale Proje Uygulama Sahası"
              value={form.name}
              maxLength={SITE_LIMITS.name.max}
              onChange={(e) => set("name", e.target.value)}
              error={fieldErrors.name}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <Select label="İl" value={form.province} onChange={(e) => set("province", e.target.value)} error={fieldErrors.province}>
                <option value="">İl seçin</option>
                {/* Listede olmayan eski bir değer kayıtlıysa kaybolmasın */}
                {form.province && !TR_ILLER_ALFABETIK.some((il) => il.ad === form.province) && (
                  <option value={form.province}>{form.province}</option>
                )}
                {TR_ILLER_ALFABETIK.map((il) => (
                  <option key={il.kod} value={il.ad}>{il.ad}</option>
                ))}
              </Select>
              <Input
                label="İlçe"
                placeholder="örn. Eceabat"
                value={form.district}
                maxLength={SITE_LIMITS.place}
                onChange={(e) => set("district", e.target.value)}
                error={fieldErrors.district}
              />
            </div>
            <Input
              label="Sayfa adresi"
              placeholder="boş bırakılırsa addan üretilir"
              value={form.slug}
              onChange={(e) => set("slug", e.target.value)}
              error={fieldErrors.slug}
              helperText={
                mode === "edit"
                  ? `skytechgreen.com/sahalar/${slugPreview} — adresi değiştirirseniz eski bağlantılar çalışmaz.`
                  : `skytechgreen.com/sahalar/${slugPreview}`
              }
            />
          </Section>

          {/* 2 · Saha bilgisi */}
          <Section disabled={!caps.edit} title="Saha bilgisi">
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Bu dönemde tohumlanacak alan (hektar)"
                disabled={!caps.capacity}
                inputMode="decimal"
                placeholder="örn. 42,5"
                value={form.area_hectares}
                onChange={(e) => set("area_hectares", e.target.value)}
                error={fieldErrors.area_hectares}
                helperText="Genel yangın alanı değildir. Satış limiti bu alan × 5.000 olarak hesaplanır; alan vitrinde gösterilir."
              />
              <Select
                label="Çalışma türü"
                value={form.work_type}
                onChange={(e) => set("work_type", e.target.value as WorkType)}
                error={fieldErrors.work_type}
              >
                {WORK_TYPES.map((w) => (
                  <option key={w} value={w}>{WORK_TYPE_LABELS[w]}</option>
                ))}
              </Select>
              <Select
                label="Ekilen ürün"
                value={form.product_type}
                onChange={(e) => set("product_type", e.target.value as ProductType)}
                error={fieldErrors.product_type}
                helperText="Sözleşmedeki hizmet tanımını belirler. Her iki ürün aynı birim bedeli kullanır. Değiştirmek yayın yetkisi ister."
              >
                {PRODUCT_TYPES.map((p) => (
                  <option key={p} value={p}>{PRODUCT_TYPE_LABELS[p]}</option>
                ))}
              </Select>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-start">
              <Toggle
                label="Yangın Sahası"
                desc="Vitrinde “Yangın Sahası” rozeti çıkar."
                checked={form.is_fire_affected}
                onChange={(v) => setForm({ ...form, is_fire_affected: v, fire_year: v ? form.fire_year : "" })}
              />
              {form.is_fire_affected && (
                <Input
                  label="Yangın yılı"
                  inputMode="numeric"
                  placeholder="örn. 2023 (isteğe bağlı)"
                  value={form.fire_year}
                  onChange={(e) => set("fire_year", e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                  error={fieldErrors.fire_year}
                />
              )}
            </div>

            <div>
              <p className="block text-sm font-medium text-slate-700 mb-1.5">Sahaya ekilen tür(ler)</p>
              {species.length === 0 ? (
                <p className="text-xs text-slate-500">Katalogda tür bulunamadı; önce Katalog ekranından tür ekleyin.</p>
              ) : (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Sahaya ekilen türler">
                  {species.map((s) => {
                    const active = form.species_slugs.includes(s.slug);
                    return (
                      <button
                        key={s.slug}
                        type="button"
                        role="checkbox"
                        aria-checked={active}
                        onClick={() => toggleSpecies(s.slug)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700"
                            : "bg-white border-slate-200 text-slate-700 hover:border-slate-200"
                        }`}
                      >
                        {s.name}
                        {s.latinName && <span className="ml-1.5 italic text-slate-500">{s.latinName}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              {fieldErrors.species_slugs ? (
                <p className="text-xs text-red-700 mt-1.5">{fieldErrors.species_slugs}</p>
              ) : (
                <p className="text-xs text-slate-500 mt-1.5">
                  Müşteri tür seçmez; burada işaretlediğiniz tür(ler) saha kartında ve sipariş sırasında bilgi olarak gösterilir.
                </p>
              )}
            </div>
          </Section>

          <Section disabled={!caps.publish} title="Teslim ayları">
            <div className="grid sm:grid-cols-2 gap-4">
              {(["certificate_month", "monitoring_month"] as const).map((key) => (
                <Select
                  key={key}
                  label={key === "certificate_month" ? "Katılım Sertifikası teslim ayı" : "İzleme içeriği teslim ayı"}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  error={fieldErrors[key]}
                >
                  <option value="">Seçilmedi</option>
                  {DELIVERY_MONTHS.map(([n, m]) => (
                    <option key={n} value={String(n)}>{m}</option>
                  ))}
                </Select>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Sözleşmede kesin son tarih, ekim son tarihinden (31 Mart) sonraki ilk seçilen ayın son günü olarak yazılır; örn. Haziran → 30 Haziran.
              Sertifika ayı izleme ayından sonra olamaz. İki ay da seçilmeden bu sahada sipariş açılmaz. Değişiklik yalnız yeni siparişleri etkiler
              ve yayın yetkisi (iki adımlı doğrulama) ister.
            </p>
          </Section>

          <Section disabled={!caps.edit && !caps.publish} title="Ekim izni">
            <p className="text-xs text-slate-600 mb-3">
              Durum: <strong className="text-slate-800">{original ? PERMIT_LABELS[original.permit.status] : PERMIT_LABELS.missing}</strong>
              {original?.permit.verifiedAt ? ` · doğrulama ${new Date(original.permit.verifiedAt).toLocaleDateString("tr-TR")}` : ""}.
              İzin bilgisini girmek onay değildir; yetkili kişi belgeyi inceleyip ayrıca “Doğrulandı” seçer. Bilgi değişirse doğrulama düşer.
              Doğrulanmış ve geçerliliği ekim son tarihini kapsayan izni olmayan sahada sipariş açılmaz.
            </p>
            <div className="grid sm:grid-cols-3 gap-4">
              <Input
                label="İzni veren makam ve izin no"
                placeholder="örn. … Orman Bölge Müdürlüğü, 2026/14"
                value={form.permit_reference}
                maxLength={300}
                onChange={(e) => set("permit_reference", e.target.value)}
                error={fieldErrors.permit_reference}
              />
              <Input
                label="Geçerlilik son günü"
                type="date"
                value={form.permit_valid_until}
                onChange={(e) => set("permit_valid_until", e.target.value)}
                error={fieldErrors.permit_valid_until}
              />
              {original && caps.publish && (
                <Select
                  label="İzin kararı"
                  value={form.permit_decision}
                  onChange={(e) => set("permit_decision", e.target.value as SiteForm["permit_decision"])}
                  error={fieldErrors.permit_decision}
                >
                  <option value="">Değiştirme</option>
                  <option value="verified">Belgeyi inceledim — doğrulandı</option>
                  <option value="rejected">Reddedildi</option>
                </Select>
              )}
            </div>
          </Section>

          {/* 3 · Yayın ve kapasite */}
          <Section title="Yayın ve kapasite">
            <div className="grid sm:grid-cols-3 gap-4">
              <Select
                disabled={!caps.edit && !caps.publish}
                label="Evre"
                value={form.status}
                onChange={(e) => set("status", e.target.value as LandStatus)}
                error={fieldErrors.status}
                helperText="Geçmiş ekimler kayıtlı kalır. Yeni katılım için sahayı yayında ve katılıma açık tutun."
              >
                {LAND_STATUSES.map((s) => (
                  <option key={s} value={s} disabled={!!original && !statusAllowed(original, s)}>{LAND_STATUS_LABELS[s]}</option>
                ))}
              </Select>
              <Input
                readOnly
                label="Satış limiti (adet)"
                required
                inputMode="numeric"
                placeholder="örn. 50000"
                value={String(salesCapacity(num(form.area_hectares)) ?? "")}
                error={fieldErrors.capacity_seeds}
                helperText="Tohumlanacak hektar × 5.000. Fiziksel tohum miktarı değildir. Müşteriye yalnız satış yüzdesi gönderilir."
              />
              <Input
                disabled={!caps.edit}
                label="Sıra"
                inputMode="numeric"
                value={form.sort_order}
                onChange={(e) => set("sort_order", e.target.value.replace(/[^\d-]/g, ""))}
                error={fieldErrors.sort_order}
                helperText="Küçük sayı önce listelenir."
              />
            </div>
            <Toggle
              disabled={!caps.publish}
              label="Yayında"
              desc="Kapalıysa saha vitrinde listelenmez ve talep alınmaz."
              checked={form.is_public}
              onChange={(v) => set("is_public", v)}
            />
          </Section>

          {/* 4 · Tanıtım ve çeviriler */}
          <Section disabled={!caps.edit} title="Tanıtım ve çeviriler" hint="Boş bırakılan dilde Türkçe ad gösterilir; tanıtım yoksa o bölüm hiç çıkmaz.">
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="İngilizce ad"
                placeholder="örn. Çanakkale Project Site"
                value={form.name_en}
                maxLength={SITE_LIMITS.name.max}
                onChange={(e) => set("name_en", e.target.value)}
                error={fieldErrors.name_en}
              />
              <Input
                label="Rusça ad"
                placeholder="örn. Проектный участок Чанаккале"
                value={form.name_ru}
                maxLength={SITE_LIMITS.name.max}
                onChange={(e) => set("name_ru", e.target.value)}
                error={fieldErrors.name_ru}
              />
            </div>
            {(["tr", "en", "ru"] as const).map((lang) => {
              const key = `summary_${lang}` as const;
              return (
                <Textarea
                  key={lang}
                  label={`Kısa tanıtım — ${lang === "tr" ? "Türkçe" : lang === "en" ? "İngilizce" : "Rusça"}`}
                  rows={3}
                  maxLength={SITE_LIMITS.summary}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  error={fieldErrors[key]}
                  helperText={`${form[key].length}/${SITE_LIMITS.summary} · Sayısal vaat (çimlenme oranı, ağaç sayısı, karbon) yazmayın.`}
                />
              );
            })}
          </Section>

          {/* 5 · Görsel ve video */}
          <Section disabled={!caps.edit} title="Görsel ve video">
            <Input
              label="Kapak görseli"
              placeholder="/images/sahalar/canakkale.webp ya da https://…"
              value={form.cover_image}
              onChange={(e) => set("cover_image", e.target.value)}
              error={fieldErrors.cover_image}
              helperText="Görsel yüklendikten sonra yolunu yazın. Boşsa varsa saha uydu görüntüsü gösterilir."
            />
            <Input
              label="Saha filmi (YouTube)"
              placeholder="https://www.youtube.com/watch?v=…"
              value={form.video_url}
              onChange={(e) => set("video_url", e.target.value)}
              error={fieldErrors.video_url}
              helperText="Aliağa ve Saraycık’ta film sayfanın başında açılır. YouTube paylaşım bağlantısını girin ve videonun yerleştirmeye açık olduğundan emin olun. Boş bırakırsanız yalnız fotoğraf gösterilir."
            />
          </Section>

          {/* 6 · Haber ve videolar */}
          <Section disabled={!caps.edit} title="Haberler ve videolar">
            <p className="text-sm text-slate-600">
              Sahayla ilgili haberler ve videolar (ör. yangının haberleri). Saha sayfasında kart olarak gösterilir, bağlantı yeni sekmede açılır.
            </p>
            {fieldErrors.media_links && <p role="alert" className="text-sm text-red-700">{fieldErrors.media_links}</p>}
            {form.media_links.map((m, i) => {
              const patch = (p: Partial<MediaRow>) =>
                set("media_links", form.media_links.map((x, j) => (j === i ? { ...x, ...p } : x)));
              const err = (k: string) => fieldErrors[`media_links.${i}.${k}`];
              return (
                <div key={i} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
                  <Select label="Tür" value={m.kind} onChange={(e) => patch({ kind: e.target.value as MediaKind })}>
                    <option value="news">Haber</option>
                    <option value="video">Video</option>
                  </Select>
                  <Input label="Kaynak" placeholder="AA, TRT Haber…" value={m.source} onChange={(e) => patch({ source: e.target.value })} error={err("source")} />
                  <Input label="Başlık" wrapperClassName="sm:col-span-2" value={m.title} onChange={(e) => patch({ title: e.target.value })} error={err("title")} />
                  <Input label="Bağlantı" placeholder="https://…" value={m.url} onChange={(e) => patch({ url: e.target.value })} error={err("url")} />
                  <Input label="Yayın tarihi" type="date" value={m.date} onChange={(e) => patch({ date: e.target.value })} error={err("date")} />
                  <div className="sm:col-span-2">
                    <Button variant="ghost" size="sm" onClick={() => set("media_links", form.media_links.filter((_, j) => j !== i))}>
                      Kaldır
                    </Button>
                  </div>
                </div>
              );
            })}
            {form.media_links.length < MEDIA_LIMITS.items && (
              <Button variant="secondary" size="sm" onClick={() => set("media_links", [...form.media_links, { ...EMPTY_MEDIA }])}>
                + Haber ya da video ekle
              </Button>
            )}
          </Section>
        </fieldset>

        {error && (
          <div role="alert" className="mt-6 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-700">
            {error}
          </div>
        )}

        {blocked && <Recovery onReload={onReload} />}
        <div className="flex gap-3 mt-6">
          <Button variant="ghost" disabled={saving} onClick={onClose} className="flex-1">
            İptal
          </Button>
          <Button variant="primary" onClick={onSave} disabled={saving || blocked || !form.name.trim() || !salesCapacity(num(form.area_hectares))} className="flex-1">
            {saving ? "Kaydediliyor…" : mode === "add" ? "Sahayı Ekle" : "Değişiklikleri Kaydet"}
          </Button>
        </div>
    </SiteDialog>
  );
}

function Section({ title, hint, children, disabled }: { title: string; hint?: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 mb-1">{title}</h3>
      {hint && <p className="text-xs text-slate-500 mb-3">{hint}</p>}
      <div className={`space-y-4 ${hint ? "" : "mt-3"}`}>{children}</div>
    </fieldset>
  );
}

function Toggle({
  label,
  desc,
  checked,
  onChange, disabled,
}: {
  label: string;
  desc: string;
  disabled?: boolean;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 px-4 bg-white border border-slate-200 rounded-xl">
      <div>
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
          checked ? "bg-emerald-500" : "bg-slate-100"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

// ── Silme Onayı ───────────────────────────────────────────────────────────────
function DeleteModal({
  land,
  onConfirm,
  onClose,
  saving,
  error, blocked, onReload,
}: {
  blocked: boolean; onReload: () => void;
  land: Land;
  onConfirm: () => void;
  onClose: () => void;
  saving: boolean;
  error: string | null;
}) {
  const hasRecords = land.capacity.filled > 0 || land.capacity.reserved > 0;

  return (
    <SiteDialog title="Sahayı Sil" busy={saving} onClose={onClose}>
        <div className="flex items-start gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Sahayı Sil</h2>
            <p className="text-sm text-slate-600 mt-1">
              <span className="text-slate-900 font-medium">{land.name}</span> kaydını kalıcı olarak silmek istediğinizden emin misiniz?
              Saha sayfası da yayından kalkar.
            </p>

            {hasRecords && (
              <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-700">Bu sahada {fmt(land.capacity.filled)} ekilmiş ve {fmt(land.capacity.reserved)} ayrılmış adet kaydı var; silinemez.
                Bunun yerine “Yayından al” düğmesini kullanın.
              </div>
            )}
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-700">
            {error}
          </div>
        )}

        {blocked && <Recovery onReload={onReload} />}
        <div className="flex gap-3 mt-6">
          <Button variant="ghost" disabled={saving} onClick={onClose} className="flex-1">
            Vazgeç
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={saving || blocked || hasRecords} className="flex-1">
            {saving ? "Siliniyor…" : "Evet, Sil"}
          </Button>
        </div>
    </SiteDialog>
  );
}

// ── Export ────────────────────────────────────────────────────────────────────
export default function SahalarPage() {
  const { me } = useAdmin();
  return (
    <RoleGuard path="/admin/araziler">
      <SahalarContent key={siteAccessKey(me)} />
    </RoleGuard>
  );
}

function Recovery({ onReload }: { onReload: () => void }) { return <div className="space-y-3 border border-amber-400/30 rounded-xl p-3 my-4 text-sm text-amber-800"><p>İşlem otomatik tekrarlanmayacak. Yeniden doğrulama gerekiyorsa hesap güvenliğini açın; ardından güncel kayıtları yükleyip işlemi yeniden seçin.</p><Link href="/admin/guvenlik" target="_blank" rel="noopener noreferrer" className="underline">Hesap güvenliği (yeni sekme)</Link><Button variant="secondary" onClick={onReload}>Güncel kayıtları yükle</Button></div>; }
function SiteDialog({ title, busy, onClose, children }: { title: string; busy: boolean; onClose: () => void; children: React.ReactNode }) {
 const ref = useRef<HTMLDialogElement>(null);
 useEffect(() => { const el=ref.current, previous=document.activeElement instanceof HTMLElement ? document.activeElement : null; el?.showModal(); return () => { el?.close(); if(previous?.isConnected)previous.focus(); }; }, []);
 return <dialog ref={ref} aria-label={title} aria-busy={busy} onKeyDown={containDialogTab} onCancel={e => { if(busy)e.preventDefault();else onClose(); }} className="m-auto w-[calc(100%-1rem)] max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-white border border-white/15 p-4 sm:p-6 text-white backdrop:bg-slate-900/40">{children}</dialog>;
}
