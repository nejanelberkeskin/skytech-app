/** Completed field work is a historical record. Publication, capacity and sales
 * status remain independent properties of the land. */
export interface SiteOperation {
  season: string;
  releaseMonth: string;
  completed: true;
  totalAreaHectares: number;
  plannedAreaHectares: number;
  seededAreaHectares: number;
  regionalBoundary?: boolean;
  fireContext?: { hectares: number; scopeKey: string; source: string; publisher: string };
  certificatesDelivered?: boolean;
  monitoringWindow?: { from: string; through: string };
  photos?: { src: string; caption: string }[];
  satelliteCover: string;
  filmPoster?: string;
}
const base = "/images/sahalar/aliaga-2026-11/";
const season = { season: "2026-2027", completed: true, plannedAreaHectares: 100 } as const;
const operations: Readonly<Record<string, SiteOperation>> = {
  "izmir-proje-uygulama-sahasi": {
    satelliteCover: "/images/sahalar/izmir-aliaga-sentinel2-2026-10.webp",
    ...season, releaseMonth: "2026-11", totalAreaHectares: 600, seededAreaHectares: 93.8,
    fireContext: { hectares: 907, scopeKey: "izmirFire", publisher: "OGM · 06.08.2026", source: "https://www.ogm.gov.tr/izmirobm/haberler/aliaga-bozkoy-ile-foca-ilipinar-arasinda-25-haziran-2025-tarihinde-meydana-gelen-orman-yanginindan-etkilenen-alanda-agacla" },
    certificatesDelivered: true,
    monitoringWindow: { from: "2027-05", through: "2027-06" },
    photos: [
      { src: base + "01.webp", caption: "inspection" },
      { src: base + "02.webp", caption: "team" },
      { src: base + "05.webp", caption: "drying" },
      { src: base + "06.webp", caption: "preparation" },
      { src: base + "09.webp", caption: "drone" },
      { src: base + "10.webp", caption: "equipment" },
      { src: "/images/saha-arsivi/aliaga-yamac.webp", caption: "aerial" },
      { src: base + "12.webp", caption: "release" },
    ],
    filmPoster: "/images/saha-arsivi/aliaga-ucus.webp",
  },
  "bursa-proje-uygulama-sahasi": {
    satelliteCover: "/images/sahalar/bursa-diskaya-sentinel2-2026-10.webp",
    ...season, releaseMonth: "2026-12", totalAreaHectares: 300, seededAreaHectares: 92.8,
  },
  "canakkale-proje-uygulama-sahasi": {
    satelliteCover: "/images/sahalar/canakkale-saraycik-sentinel2-2026-09.webp",
    // The regional KMZ does not establish the seeded footprint.
    ...season, releaseMonth: "2026-12", totalAreaHectares: 300, seededAreaHectares: 95, regionalBoundary: true,
    filmPoster: "/images/saha-arsivi/saraycik-sirtlar.webp",
    photos: [
      { src: "/images/saha-arsivi/saraycik-ekip.webp", caption: "crew" },
      { src: "/images/saha-arsivi/saraycik-hazne.webp", caption: "hopper" },
      { src: "/images/saha-arsivi/saraycik-yamac.webp", caption: "flight" },
      { src: "/images/saha-arsivi/saraycik-arazi.webp", caption: "ridge" },
    ],
    fireContext: { hectares: 617, scopeKey: "canakkaleFire", publisher: "DHA · 21.08.2025", source: "https://www.dha.com.tr/foto-galeri/canakkaledeki-4-yanginda-5-bin-236-hektar-orman-alani-zarar-gordu-2703724" },
  },
};
// Keep history attached to the land if its public URL changes.
const originalSlugs = new Map([
  ["202c05e1-4963-4982-89f7-ded181ab57c2", "izmir-proje-uygulama-sahasi"],
  ["54a4a573-0a3d-48be-8709-a846d5f592e3", "bursa-proje-uygulama-sahasi"],
  ["e6879a26-27cb-4c87-8bf8-450a083bc544", "canakkale-proje-uygulama-sahasi"],
]);
export function siteOperation(slug: string, id?: string): SiteOperation | null {
  const key = originalSlugs.get(id ?? "") ?? slug;
  return Object.hasOwn(operations, key) ? operations[key] : null;
}
export function operationMonth(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}-01T12:00:00Z`));
}

export function areaFacts(operation: SiteOperation, locale: string) {
  const display = (n: number) => new Intl.NumberFormat(locale).format(n) + " ha";
  return [
    { key: "totalArea", value: "≈ " + display(operation.totalAreaHectares) },
    { key: "plannedArea", value: display(operation.plannedAreaHectares) },
    { key: "releasedArea", value: display(operation.seededAreaHectares) },
  ];
}
