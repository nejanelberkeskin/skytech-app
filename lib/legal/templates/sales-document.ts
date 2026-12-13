import contract from "../site-documents/contract.json" with { type: "json" };
import preInfo from "../site-documents/pre-info.json" with { type: "json" };
import contractEn from "../site-documents/en/contract.json" with { type: "json" };
import preInfoEn from "../site-documents/en/pre-info.json" with { type: "json" };
import { RELEASE_QTY, formatCount, formatTry } from "@/lib/pricing";
import { PRODUCT_EN, PRODUCT_TR } from "@/lib/products";
import { tradeRegistryLine } from "@/lib/company";
import { deliveryText } from "./shared";
import { trLongDate, trDayOf } from "../format";
import type { LegalBlock, LegalContext, LegalDocument } from "../types";

type SourceBlock = { text: string; heading?: boolean } | { slot: string } | { rows: string[][] };
type Row = [string, string];

export function salesDocument(kind: "contract" | "pre_info", ctx: LegalContext): LegalDocument {
  const en = ctx.language === "en";
  const lang = en ? "en" : "tr";
  const t = (tr: string, english: string) => en ? english : tr;
  const template = kind === "contract" ? (en ? contractEn : contract) : (en ? preInfoEn : preInfo);
  const date = (iso: string) => en ? iso : trLongDate(iso);
  const { season, earliestReleaseOn, withdrawalDeadline, rolledToNextSeason } = ctx.schedule;
  const seasonText = date(season.startsOn) + " – " + date(season.endsOn);
  const pending = t("Siparişte belirlenir", "Set at checkout");
  const minimum = formatCount(ctx.minQuantity ?? RELEASE_QTY.min, lang);
  const quantity = ctx.sample ? pending : formatCount(ctx.quantity, lang) + t(" adet", " seeds");
  const site = ctx.sample ? pending : [ctx.site.name, ctx.site.location].filter(Boolean).join(" · ");
  const product = ctx.site.product;
  const productName = en ? PRODUCT_EN[product.name === PRODUCT_TR.seed_ball.name ? "seed_ball" : "coated_seed"].name : product.name;
  const orderDate = ctx.sample ? pending : date(ctx.orderDate);
  const buyer = ctx.buyer;
  const table = (rows: Row[]): LegalBlock => ({ type: "table", rows });
  const buyerRows: Row[] = [
    [t("Ad soyad / Unvan", "Name / Company"), ctx.sample ? pending : buyer.name],
    [t("Adres", "Address"), ctx.sample ? pending : buyer.address],
    [t("Telefon / E-posta", "Phone / Email"), ctx.sample ? pending : buyer.phone + " / " + buyer.email],
  ];
  if (buyer.authorizedPerson) buyerRows.push([t("Siparişi veren yetkili", "Authorised representative"), buyer.authorizedPerson]);
  if (buyer.taxLine) buyerRows.push([t("Vergi dairesi / VKN", "Tax office / Tax ID"), buyer.taxLine]);
  const scope: Row[] = [
    [t("Kapsam", "Scope"), quantity],
    [t("Asgari sipariş miktarı", "Minimum order"), minimum + t(" adet", " seeds")],
    [t("Saha", "Site"), site],
    [t("Tohum tipi", "Seed type"), (ctx.sample ? pending : productName) + t(" – tür seçimi Skytech Green’e aittir", " – species selection rests with Skytech Green")],
    [t("Yöntem", "Method"), t("Dron ile Ekim (havadan serpme ekim)", "Drone sowing (aerial broadcasting)")],
    [t("Sertifikada yer alacak isim", "Name on the certificate"), ctx.sample ? pending : ctx.certificateName],
    [t("Dönemlik Takip (isteğe bağlı)", "Periodic Monitoring (optional)"), t("Seçilmedi", "Not selected")],
    [t("Ekim Sezonu", "Sowing season"), ctx.sample ? pending : seasonText],
  ];
  const delivery = (d: LegalContext["deliveries"]["certificate"]) =>
    en ? d ? "No later than " + d.lastDay : pending : deliveryText(d);
  scope.push(
    [t("Katılım Sertifikası teslim ayı (kesin son tarih)", "Certificate deadline"), delivery(ctx.deliveries.certificate) + t(" · Ekimden itibaren 30 günü geçemez.", " · Within 30 days of sowing at the latest.")],
    [t("İzleme içeriği teslim ayı (kesin son tarih)", "Monitoring images deadline"), delivery(ctx.deliveries.monitoring)],
  );
  if (!ctx.sample) {
    scope.push([t("En erken ekim tarihi", "Earliest sowing date"), date(earliestReleaseOn)],
      [t("Ekim son tarihi (kesin süre)", "Sowing deadline"), date(season.endsOn)],
      [t("Ödeme bugün tamamlanırsa cayma süresinin son günü", "Withdrawal deadline if paid today"), date(trDayOf(withdrawalDeadline))]);
  }
  const prices: Row[] = [
    [t("Birim fiyat (KDV dahil)", "Unit price (VAT included)"), formatTry(ctx.unitPriceKurus, lang)],
    [t("Dönemlik Takip bedeli", "Periodic Monitoring fee"), formatTry(0, lang)],
    [t("Toplam bedel (tüm vergiler dahil)", "Total price (all taxes included)"), ctx.sample ? pending : formatTry(ctx.totalKurus, lang)],
    [t("Toplamın içindeki KDV", "VAT included") + " (" + ctx.vatRate + "%)", ctx.sample ? pending : formatTry(ctx.vatKurus, lang)],
    [t("Teslimat ve diğer ek masraflar", "Delivery and other costs"), t("Yoktur. Teslim elektronik ortamda yapılır.", "None. Delivery is electronic.")],
    [t("Ödeme", "Payment"), t("Kredi kartı / banka kartı ile tek seferde, 3D Secure doğrulamasıyla, iyzico üzerinden. Kart bilgileri Skytech Green tarafından saklanmaz.", "Single payment by credit card / debit card with 3D Secure authentication via iyzico. Card details are not stored by Skytech Green.")],
    [t("Sipariş tarihi", "Order date"), orderDate],
  ];
  const blocks: LegalBlock[] = [];
  for (const block of template.blocks as SourceBlock[]) {
    if ("slot" in block) {
      switch (block.slot) {
        case "buyer":
          blocks.push(table(buyerRows));
          if (buyer.type === "corporate") blocks.push({ type: "note", text: t("Fatura tercihi tüketici sıfatını tek başına belirlemez. Tüketici olmayan alıcıya da site siparişinde aynı 14 günlük cayma ve iade hakkı sözleşmeyle tanınır.", "Invoice type alone does not determine consumer status. Non-consumer buyers ordering online also receive the same contractual 14-day right of withdrawal and refund.") });
          break;
        case "scope":
        case "order":
          blocks.push(table(scope));
          if (!ctx.sample && rolledToNextSeason) blocks.push({ type: "note", text: t("Ekim, ayrı onayınıza bağlı olarak bir sonraki sezonda yapılacaktır. ", "Sowing will take place next season subject to your separate approval. ") + seasonText });
          if (block.slot === "order") blocks.push(table(prices));
          break;
        case "pricing": blocks.push(table(prices)); break;
        case "signature":
        case "confirmation":
          blocks.push({ type: "paragraph", text: t("Elektronik onay", "Electronic approval") + " · " + (ctx.sample ? pending : (buyer.authorizedPerson ?? buyer.name) + " · " + (ctx.orderNo ? orderDate : t("Onay sırasında kaydedilir", "Recorded on confirmation"))) });
          break;
        default: throw new Error("Unknown sales document field: " + block.slot);
      }
    } else if ("rows" in block) {
      const rows: Row[] = block.rows.map(([label, value]) => [label, value === "{{service}}" ? t("Tohum ekimi sponsorluğu", "Seed sowing sponsorship") + (ctx.sample ? "" : " · " + quantity + " · " + site) : value || "_________________"]);
      const registry = tradeRegistryLine();
      if (registry && rows[0][1].startsWith("SKYTECH") && !rows.some(([, value]) => value.includes("510174"))) rows.push([t("Ticaret sicili", "Trade registry"), registry]);
      blocks.push(table(rows));
    } else {
      blocks.push({ type: block.heading ? "heading" : "paragraph", text: block.text.replace("{{min}}", minimum).replace("{{season}}", ctx.sample ? t("1 Kasım – 31 Mart", "1 November – 31 March") : seasonText) });
    }
  }
  const meta = [t("Belge sürümü", "Document version") + " · " + ctx.version];
  if (!ctx.sample) meta.push(t("Sipariş no", "Order no.") + " · " + (ctx.orderNo ?? t("Sipariş onaylandığında atanır", "Assigned on confirmation")), orderDate);
  return { kind, title: template.title, language: lang, version: ctx.version, meta, blocks };
}
