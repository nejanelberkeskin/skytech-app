/**
 * Saha yönetimi yanıt DTO'ları — YALNIZ SUNUCU dönüştürücüleri, tipler istemciyle ortak. Sözleşme: web-brifler/30.
 *
 * Her alan açık kolon listesinden gelir (`*` yok). Konum koordinatı, galeri ve eski kurumsal bayrak panelde
 * kullanılmadığı için dönmez. Kapasite sayıları yalnız yönetim uçlarında; vitrine hiçbir yoldan çıkmaz.
 */
import { siteOperation } from "./operations";
import type { RecordScope } from "@/lib/admin/record-scope";
import type { LandStatus } from "./admin";
import { siteVisibility, type SiteColumn } from "./admin-access";
import type { WorkType } from "./types";
import { productTypeOf, type ProductType } from "@/lib/products";
import { readMediaLinks, type SiteMediaLink } from "./media-links";

export const SITE_ADMIN_COLUMNS = [
  "id", "slug", "name", "region", "province", "district", "area_hectares", "is_fire_affected", "fire_year",
  "work_type", "product_type", "species_slugs", "name_i18n", "summary_i18n", "cover_image", "video_url", "media_links", "sort_order", "status",
  "is_public", "capacity_seeds", "filled_seeds", "reserved_seeds", "certificate_month", "monitoring_month", "permit_status", "permit_reference", "permit_valid_until",
  "permit_verified_at", "created_at", "updated_at",
].join(", ");

export interface SiteAdminItem {
  id: string;
  slug: string | null;
  name: string;
  region: string | null;
  province: string | null;
  district: string | null;
  areaHectares: number | null;
  isFireAffected: boolean;
  fireYear: number | null;
  /** Sertifika / izleme içeriği teslim ayı (1–12). */
  certificateMonth: number | null;
  monitoringMonth: number | null;
  /** Bırakma izni: yalnız `verified` ve geçerlilik tarihi sezon sonunu kapsıyorsa sipariş açılır. */
  permit: { status: "missing" | "submitted" | "verified" | "rejected"; reference: string | null; validUntil: string | null; verifiedAt: string | null };
  workType: WorkType;
  productType: ProductType;
  speciesSlugs: string[];
  nameI18n: { en?: string; ru?: string };
  summaryI18n: { tr?: string; en?: string; ru?: string };
  coverImage: string | null;
  videoUrl: string | null;
  mediaLinks: SiteMediaLink[];
  sortOrder: number;
  status: LandStatus;
  isPublic: boolean;
  /** Vitrin etkisi: listelenir mi, sipariş alır mı. */
  visibility: { listed: boolean; acceptsOrders: boolean };
  seedReport: { season: string; plannedHectares: number; estimated: number | null; actual: number | null } | null;
  /** Satış kapasitesi ve fiilen kullanılan adetler. */
  capacity: { total: number; filled: number; reserved: number; available: number };
  createdAt: string | null;
  updatedAt: string | null;
  /** Bu kayıt için izin + kapsam (yeniden doğrulama ayrı: liste `mfa`). */
  capabilities: { edit: boolean; publish: boolean; capacity: boolean };
}

export interface SiteSpeciesOption {
  slug: string;
  name: string;
  latinName: string | null;
}

export interface SiteAdminListDto {
  items: SiteAdminItem[];
  /** Yalnız `?include=species` ile: katalogdaki bütün türler (pasif olan da; bilgi alanı). */
  species?: SiteSpeciesOption[];
  scope: RecordScope;
  capabilities: {
    /** Yeni saha (yayında olmadan): sites.read + sites.edit + sites.capacity.manage, hepsi `all`. */
    create: boolean;
    /** Yeni sahayı doğrudan yayında açmak: ek olarak sites.publish `all`. */
    createPublic: boolean;
    /** Silme: bugünkü sınır (eski SUPER_ADMIN rolü) korunur; 30 §6. */
    delete: boolean;
  };
  /** Yayın ve kapasite değişiklikleri için yeniden doğrulama durumu. */
  mfa: { enforced: boolean; satisfied: boolean; enrolled: boolean };
}

export interface SiteMutationDto {
  site: SiteAdminItem;
  /** Gerçekten değişen kolonlar (değişiklik yoksa boş; yazma ve audit yapılmadı). */
  changed: SiteColumn[];
}

type Row = Record<string, unknown>;
const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
/** `date` kolonu: REST "YYYY-MM-DD" döner; sürücüler Date/ISO an da dönebilir → takvim günü. */
const isoDay = (v: unknown): string | null => {
  const s = v instanceof Date ? v.toISOString() : typeof v === "string" ? v : "";
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const int = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
};
const maybeNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
function i18n<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const k of keys) {
      const v = (value as Row)[k];
      if (typeof v === "string" && v) out[k] = v;
    }
  }
  return out;
}

// Server configuration is keyed by immutable land ID and completed season.
// Never forward this dictionary, even to an admin with access to other sites.
function seedCounts(id: string, season: string) {
  const count = (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
  try {
    const values = JSON.parse(process.env.SITE_SEED_REPORTS_JSON || "{}")?.[id + ":" + season];
    return { estimated: count(values?.estimated), actual: count(values?.actual) };
  } catch {
    return { estimated: null, actual: null };
  }
}

export function siteItemOf(row: Row, capabilities: SiteAdminItem["capabilities"]): SiteAdminItem {
  const slug = text(row.slug);
  const operation = siteOperation(slug ?? "", String(row.id));
  const total = int(row.capacity_seeds);
  const filled = int(row.filled_seeds);
  const reserved = int(row.reserved_seeds);
  return {
    id: String(row.id),
    slug,
    // Planning estimate only. Neither a measured result nor a sales allocation.
    seedReport: operation ? {
      season: operation.season,
      plannedHectares: operation.plannedAreaHectares,
      ...seedCounts(String(row.id), operation.season),
    } : null,
    name: typeof row.name === "string" ? row.name : "",
    region: text(row.region),
    province: text(row.province),
    district: text(row.district),
    areaHectares: maybeNumber(row.area_hectares),
    isFireAffected: row.is_fire_affected === true,
    fireYear: maybeNumber(row.fire_year),
    certificateMonth: maybeNumber(row.certificate_month),
    monitoringMonth: maybeNumber(row.monitoring_month),
    permit: {
      status: (["missing", "submitted", "verified", "rejected"] as const).find((s) => s === row.permit_status) ?? "missing",
      reference: text(row.permit_reference),
      validUntil: isoDay(row.permit_valid_until),
      verifiedAt: text(row.permit_verified_at),
    },
    workType: (text(row.work_type) ?? "ormanlastirma_genclestirme") as WorkType,
    productType: productTypeOf(row.product_type),
    speciesSlugs: Array.isArray(row.species_slugs) ? row.species_slugs.map(String) : [],
    nameI18n: i18n(row.name_i18n, ["en", "ru"] as const),
    summaryI18n: i18n(row.summary_i18n, ["tr", "en", "ru"] as const),
    coverImage: text(row.cover_image),
    videoUrl: text(row.video_url),
    mediaLinks: readMediaLinks(row.media_links),
    sortOrder: int(row.sort_order),
    status: String(row.status) as LandStatus,
    isPublic: row.is_public === true,
    visibility: siteVisibility(row.is_public, row.status),
    capacity: { total, filled, reserved, available: Math.max(0, total - filled - reserved) },
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
    capabilities,
  };
}
