/**
 * Resend E-posta Servisi — REST API ile çalışır (SDK bağımlılığı yok).
 *
 * Env: RESEND_API_KEY, RESEND_FROM_EMAIL (ör: "Skytech Green <noreply@skytechgreen.com>")
 *
 * Şablonlar:
 *  - Satış modeli v2 (bırakma siparişi): teyit, bildirim, cayma, satıcı iptali, iade, sertifika, video.
 *  - Talep formları ve iletişim formu bildirimleri.
 *  - B2B: sendB2BQuoteReadyEmail (teklif hazır), sendEmployeeCertificateEmail (çalışan sertifikası).
 * Eski bireysel tohum satışının şablonları (sipariş onayı, ekildi, kargo, teslim) Faz 8'de kaldırıldı.
 */

import { createServiceRoleClient } from "@/lib/supabase/server";
import type { ServiceRequest } from "@/lib/types";
import {
  REQUEST_TYPE_LABELS,
  invoiceRowsOf,
  requestSummaryRows,
  type LabelLocale,
  type SummaryRow,
} from "@/lib/requests/labels";

// ── Resend REST wrapper ──────────────────────────────────────────────

export interface SendEmailParams {
  idempotency?: string;
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  /** Resend ekleri: içerik base64 (ör. sözleşme PDF'leri). */
  attachments?: { filename: string; content: string }[];
}

interface ResendResponse {
  id?: string;
  statusCode?: number;
  message?: string;
}

/** RESEND_API_KEY yokken sendEmail'in döndürdüğü kimlik: e-posta GÖNDERİLMEDİ demektir. */
export const SKIPPED_ID = "skipped-no-api-key";

async function sendEmail(params: SendEmailParams): Promise<ResendResponse> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "Skytech Green <noreply@skytechgreen.com>";

  if (!apiKey) {
    console.warn("[mail] RESEND_API_KEY not set — skipping email send");
    return { id: SKIPPED_ID };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(params.idempotency ? {"Idempotency-Key":params.idempotency} : {}),
      "Content-Type": "application/json",
    },
    ...(params.idempotency ? {signal:AbortSignal.timeout(6000)} : {}),
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      reply_to: params.replyTo,
      ...(params.attachments?.length ? { attachments: params.attachments } : {}),
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    console.error("[mail] Resend request failed:", res.status);
    throw new Error(data.message || "Email send failed");
  }

  if (typeof data?.id !== "string" || !data.id.trim() || data.id === SKIPPED_ID) throw new Error("invalid_provider_response");
  return data as ResendResponse;
}

// ── Email log helper ────────────────────────────────────────────────

async function logEmail(
  template: string,
  recipientEmail: string,
  subject: string,
  relatedId: string | null,
  resendId: string | null,
  error: string | null = null
) {
  // Anahtar yokken (yerel geliştirme) hiçbir şey gönderilmez; "gönderildi" diye kayıt düşme.
  if (resendId === SKIPPED_ID) return;
  try {
    const supabase = createServiceRoleClient();
    await supabase.from("email_logs").insert({
      template,
      recipient_email: recipientEmail,
      subject,
      related_id: relatedId,
      resend_id: resendId,
      status: error ? "failed" : "sent",
      error_message: error,
    });
  } catch (e) {
    console.error("[mail] Failed to log email:", e);
  }
}

// ── Hata mesajı (unknown → string) ───────────────────────────────────

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// ── HTML escape helper (XSS koruması) ────────────────────────────────

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ── Shared HTML wrapper ─────────────────────────────────────────────

function emailLayout(title: string, content: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background: #f8fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    .container { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
    .card { background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .header { background: linear-gradient(135deg, #059669, #0d9488); padding: 32px 28px; text-align: center; }
    .header h1 { color: #ffffff; font-size: 22px; margin: 0; font-weight: 700; }
    .header p { color: rgba(255,255,255,0.8); font-size: 13px; margin: 8px 0 0; }
    .body { padding: 28px; }
    .body p { color: #334155; font-size: 15px; line-height: 1.7; margin: 0 0 16px; }
    .info-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #dcfce7; }
    .info-row:last-child { border-bottom: none; }
    .info-label { color: #64748b; font-size: 13px; }
    .info-value { color: #1e293b; font-size: 14px; font-weight: 600; }
    .btn { display: inline-block; background: #059669; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-weight: 600; font-size: 15px; margin: 8px 0; }
    .footer { text-align: center; padding: 24px 28px; border-top: 1px solid #f1f5f9; }
    .footer p { color: #94a3b8; font-size: 12px; margin: 0; }
    .price-tag { font-size: 28px; font-weight: 800; color: #059669; }
  </style>
</head>
<body>
  <div class="container">
    <div class="card">
      ${content}
      <div class="footer">
        <p>Skytech Green — Doğaya Yatırım, Geleceğe Miras</p>
        <p style="margin-top: 4px;">Bu e-posta otomatik olarak gönderilmiştir.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

// ═════════════════════════════════════════════════════════════════════
// B2B QUOTE READY — Kurumsal teklif hazır
// ═════════════════════════════════════════════════════════════════════

interface B2BQuoteReadyData {
  email: string;
  companyName: string;
  contactPerson: string;
  quoteId: string;
  approvedPrice: number;
  approvedSeedCount: number;
  adminNote?: string;
  pricePerSeed: number;
}

export async function sendB2BQuoteReadyEmail(data: B2BQuoteReadyData) {
  const subject = `Teklifiniz Hazır — ${data.companyName}`;

  const html = emailLayout(subject, `
    <div class="header">
      <h1>Teklifiniz Hazırlandı!</h1>
      <p>${esc(data.companyName)} için özel fiyatlandırma</p>
    </div>
    <div class="body">
      <p>Sayın <strong>${esc(data.contactPerson)}</strong>,</p>
      <p><strong>${esc(data.companyName)}</strong> adına gönderdiğiniz teklif talebimiz incelendi ve özel fiyatlandırmanız hazırlandı.</p>

      <div class="info-box">
        <div class="info-row">
          <span class="info-label">Teklif No</span>
          <span class="info-value">#${data.quoteId.slice(0, 8).toUpperCase()}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Tohum Sayısı</span>
          <span class="info-value">${data.approvedSeedCount.toLocaleString("tr-TR")} adet</span>
        </div>
        <div class="info-row">
          <span class="info-label">Birim Fiyat</span>
          <span class="info-value">${data.pricePerSeed.toLocaleString("tr-TR", { style: "currency", currency: "TRY" })} / tohum</span>
        </div>
        <div style="padding: 16px 0; text-align: center; border-bottom: none;">
          <span class="info-label">Toplam Tutar</span><br />
          <span class="price-tag">${data.approvedPrice.toLocaleString("tr-TR", { style: "currency", currency: "TRY" })}</span>
        </div>
      </div>

      ${data.adminNote ? `
      <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; margin: 16px 0;">
        <p style="color: #1e40af; font-size: 13px; margin: 0 0 4px; font-weight: 600;">Admin Notu:</p>
        <p style="color: #1e40af; font-size: 14px; margin: 0;">${esc(data.adminNote)}</p>
      </div>
      ` : ""}

      <p>Teklifi onaylamak ve ödeme yapmak için kurumsal panelinize giriş yapın.</p>
      <p style="text-align: center; margin-top: 24px;">
        <a href="${process.env.NEXT_PUBLIC_APP_URL || "https://skytechgreen.com"}/kurumsal/panel/odeme" class="btn">
          Teklifi Onayla & Öde
        </a>
      </p>

      <p style="color: #94a3b8; font-size: 13px; margin-top: 24px;">
        Bu teklif 30 gün geçerlidir. Sorularınız için bize ulaşmaktan çekinmeyin.
      </p>
    </div>
  `);

  try {
    const result = await sendEmail({ to: data.email, subject, html });
    await logEmail("b2b_quote_ready", data.email, subject, data.quoteId, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail("b2b_quote_ready", data.email, subject, data.quoteId, null, errorMessage(e));
    throw e;
  }
}

// ═════════════════════════════════════════════════════════════════════
// B2B EMPLOYEE CERTIFICATE — çalışan sertifikası
// ═════════════════════════════════════════════════════════════════════

interface EmployeeCertificateData {
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  seedCount: number;
  certificateId: string | null;
  allocationId: string;
}

export async function sendEmployeeCertificateEmail(data: EmployeeCertificateData) {
  const subject = `${data.companyName} adına ${data.seedCount.toLocaleString("tr-TR")} Tohum Ekildi!`;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://skytechgreen.com";
  const certLink = data.certificateId
    ? `${appUrl}/sertifika/${data.certificateId}`
    : `${appUrl}/hesabim/sertifikalar`;

  const co2 = ((data.seedCount / 100) * 1.5).toFixed(1);

  const html = emailLayout(subject, `
    <div class="header" style="background: linear-gradient(135deg, #059669, #0f766e);">
      <h1>🌱 Sizin Adınıza Tohum Ekildi!</h1>
      <p>${esc(data.companyName)}'in doğaya katkısının bir parçasısınız</p>
    </div>
    <div class="body">
      <p>Sayın <strong>${esc(data.recipientName)}</strong>,</p>
      <p>
        <strong>${esc(data.companyName)}</strong> çalışan sürdürülebilirlik programı kapsamında
        <strong> ${data.seedCount.toLocaleString("tr-TR")} tohum</strong> Türkiye'nin ormanlarına ekildi.
        Bu ekimin bir parçası olarak kişisel sertifikanız hazırlandı.
      </p>

      <div class="info-box">
        <div class="info-row">
          <span class="info-label">Adınıza Ekilen Tohum</span>
          <span class="info-value">🌱 ${data.seedCount.toLocaleString("tr-TR")} adet</span>
        </div>
        <div class="info-row">
          <span class="info-label">Firma</span>
          <span class="info-value">${esc(data.companyName)}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Yıllık CO₂ Tutulumu</span>
          <span class="info-value">~${co2} ton</span>
        </div>
      </div>

      <div style="background: linear-gradient(135deg, rgba(5,150,105,0.08), rgba(6,78,59,0.05)); border: 1px solid rgba(52,211,153,0.2); border-radius: 14px; padding: 20px; margin: 20px 0; text-align: center;">
        <p style="color: #059669; font-size: 13px; font-weight: 700; margin: 0 0 4px;">🏆 Kişisel Sertifikanız Hazır</p>
        <p style="color: #475569; font-size: 13px; margin: 0;">Dijital sertifikanızı görüntüleyebilir, sosyal medyada paylaşabilirsiniz.</p>
      </div>

      <p style="text-align: center; margin-top: 24px;">
        <a href="${certLink}" class="btn">
          🌐 Sertifikamı Görüntüle
        </a>
      </p>

      <p style="text-align: center; margin-top: 12px;">
        <a href="https://wa.me/?text=${encodeURIComponent(
          `🌱 ${data.companyName} adına ${data.seedCount.toLocaleString("tr-TR")} tohum ektim! Sertifikamı görmek için: ${certLink}`
        )}"
          style="color: #059669; font-size: 13px; text-decoration: none;">
          WhatsApp'ta Paylaş
        </a>
      </p>
    </div>
  `);

  try {
    const result = await sendEmail({ to: data.recipientEmail, subject, html });
    await logEmail(
      "employee_certificate",
      data.recipientEmail,
      subject,
      data.allocationId,
      result.id || null
    );
    return result;
  } catch (e: unknown) {
    await logEmail(
      "employee_certificate",
      data.recipientEmail,
      subject,
      data.allocationId,
      null,
      errorMessage(e)
    );
    throw e;
  }
}

// ── Bilgi-al formu bildirimi ──────────────────────────────────────────

interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  subject: string;
  message: string;
}

/**
 * /bilgi-al formu gönderiminde info@'ya bildirim gönderir.
 * replyTo submitter'ın kendi e-postası — doğrudan "Yanıtla" ile cevap gider.
 */
export async function sendContactFormNotification(data: ContactFormData) {
  const notifyTo = process.env.CONTACT_NOTIFY_EMAIL || "info@skytechgreen.com";
  const subject = `[Bilgi Al] ${esc(data.subject)} — ${esc(data.name)}`;

  const html = emailLayout(
    "Yeni Bilgi Talebi",
    `
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:6px 0;color:#6b8f6b;width:120px;">Ad Soyad</td><td style="padding:6px 0;font-weight:600;">${esc(data.name)}</td></tr>
        <tr><td style="padding:6px 0;color:#6b8f6b;">E-posta</td><td style="padding:6px 0;font-weight:600;">${esc(data.email)}</td></tr>
        ${data.phone ? `<tr><td style="padding:6px 0;color:#6b8f6b;">Telefon</td><td style="padding:6px 0;">${esc(data.phone)}</td></tr>` : ""}
        ${data.company ? `<tr><td style="padding:6px 0;color:#6b8f6b;">Şirket</td><td style="padding:6px 0;">${esc(data.company)}</td></tr>` : ""}
        <tr><td style="padding:6px 0;color:#6b8f6b;">Konu</td><td style="padding:6px 0;font-weight:600;">${esc(data.subject)}</td></tr>
      </table>
      <p style="margin:16px 0 4px;color:#6b8f6b;font-size:13px;">Mesaj</p>
      <p style="white-space:pre-wrap;background:#f8faf5;border-radius:8px;padding:14px;font-size:14px;">${esc(data.message)}</p>
    `
  );

  try {
    const result = await sendEmail({ to: notifyTo, subject, html, replyTo: data.email });
    await logEmail("contact_form", notifyTo, subject, null, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail("contact_form", notifyTo, subject, null, null, errorMessage(e));
    throw e;
  }
}

// ═════════════════════════════════════════════════════════════════════
// 8. SERVICE REQUEST — talep bildirimi (şirkete) + alındı onayı (talep sahibine)
// ═════════════════════════════════════════════════════════════════════

/** Talep e-postalarının hedef adresi — bilgi-al formuyla aynı kutu. */
export function requestNotifyEmail(): string {
  return process.env.REQUEST_NOTIFY_EMAIL || process.env.CONTACT_NOTIFY_EMAIL || "info@skytechgreen.com";
}

/** Yönetim panelinde siparişi doğrudan açan bağlantı (oturum gerektirir). */
const adminOrderUrl = (orderNo: string) => `${appUrl()}/admin/birakma-siparisleri?no=${encodeURIComponent(orderNo)}`;

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "https://skytechgreen.com";
}

function summaryTable(rows: SummaryRow[]): string {
  if (rows.length === 0) return "";
  return `
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:12px 0;">
        ${rows
          .map((r) => {
            const value = r.href
              ? `<a href="${esc(r.href)}" style="color:#059669;word-break:break-all;">${esc(r.value)}</a>`
              : r.multiline
                ? `<span style="white-space:pre-wrap;">${esc(r.value)}</span>`
                : esc(r.value);
            return `<tr>
              <td style="padding:7px 12px 7px 0;color:#6b8f6b;vertical-align:top;width:150px;">${esc(r.label)}</td>
              <td style="padding:7px 0;font-weight:600;color:#1e293b;vertical-align:top;">${value}</td>
            </tr>`;
          })
          .join("")}
      </table>`;
}

/** Talep sahibinin dilinde (ru → en) sabit metinler. */
const CONFIRM_TEXT = {
  tr: {
    subject: (no: string) => `Başvurunuz alındı — ${no}`,
    title: "Başvurunuz Alındı",
    sub: "Başvurunuz kayda alındı; ekibimiz inceleyip sizinle iletişime geçecek",
    hello: (name: string) => `Merhaba <strong>${name}</strong>,`,
    intro: (type: string, no: string) =>
      `Başvurunuz bize ulaştı: <strong>${type}</strong>. Kayıt numaranız: <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>. Yazışmalarınızda bu numarayı belirtmeniz süreci hızlandırır.`,
    summaryTitle: "Başvuru özeti",
    next: "Ekibimiz başvurunuzu inceleyip verdiğiniz iletişim bilgileri üzerinden size dönüş yapacak. Ayrıntılar ve takvim bu görüşmede netleştirilir; şu an sizden herhangi bir ödeme istenmemektedir.",
    account: (url: string) =>
      `Başvurunuzun durumunu takip etmek için <a href="${url}" class="btn">ücretsiz hesap oluşturabilirsiniz</a>.`,
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
  },
  en: {
    subject: (no: string) => `We received your application — ${no}`,
    title: "Application Received",
    sub: "Your application is recorded; our team will review it and contact you",
    hello: (name: string) => `Hello <strong>${name}</strong>,`,
    intro: (type: string, no: string) =>
      `Your <strong>${type}</strong> has reached us. Your reference number is <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>. Quoting it in your correspondence speeds things up.`,
    summaryTitle: "Application summary",
    next: "Our team will review your application and get back to you using the contact details you provided. Details and scheduling are clarified in that conversation; no payment is requested at this stage.",
    account: (url: string) =>
      `To track the status of your application you can <a href="${url}" class="btn">create a free account</a>.`,
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
  },
} as const;

type MailLocale = keyof typeof CONFIRM_TEXT;

/**
 * Ödemede dur (PAYMENT_SOON) kipinde saha kaydının teyidi: müşteri "Satın Al" ile geldi, ödeme henüz açık değil.
 * "Talep" dili yerine "ödeme açılınca haber" dili; ödeme alınmadığı açıkça yazılır.
 */
interface ConfirmText {
  subject: (no: string) => string;
  title: string;
  sub: string;
  hello: (name: string) => string;
  intro: (type: string, no: string) => string;
  summaryTitle: string;
  next: string;
  account: (url: string) => string;
  contact: string;
}
const PREORDER_CONFIRM_TEXT: Record<MailLocale, ConfirmText> = {
  tr: {
    subject: (no: string) => `Kaydınız alındı — ${no}`,
    title: "Kaydınız Alındı",
    sub: "Ödeme açıldığında size haber vereceğiz",
    hello: (name: string) => `Merhaba <strong>${name}</strong>,`,
    intro: (_type: string, no: string) =>
      `Seçtiğiniz saha ve adet kaydedildi. Kayıt numaranız: <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>.`,
    summaryTitle: "Sipariş özeti",
    next: "Çevrim içi ödeme çok yakında açılıyor. Açıldığında bu e-posta adresine ya da telefonunuza haber vereceğiz; siparişinizi bu bilgilerle tamamlayabilirsiniz. Şu an kartınızdan herhangi bir çekim yapılmadı.",
    account: (url: string) =>
      `Kaydınızı hesabınızdan görmek için <a href="${url}" class="btn">ücretsiz hesap oluşturabilirsiniz</a>.`,
    contact: CONFIRM_TEXT.tr.contact,
  },
  en: {
    subject: (no: string) => `You're on the list — ${no}`,
    title: "You're on the List",
    sub: "We will let you know when payment opens",
    hello: (name: string) => `Hello <strong>${name}</strong>,`,
    intro: (_type: string, no: string) =>
      `The site and quantity you chose have been saved. Your reference number is <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>.`,
    summaryTitle: "Order summary",
    next: "Online payment opens very soon. We will let you know by e-mail or phone when it does, so you can complete your order with these details. Your card has not been charged.",
    account: (url: string) =>
      `To see this in your account you can <a href="${url}" class="btn">create a free account</a>.`,
    contact: CONFIRM_TEXT.en.contact,
  },
};

const mailLocale = (l: LabelLocale): MailLocale => (l === "tr" ? "tr" : "en");

interface RequestMailInput {
  request: ServiceRequest;
  landName?: string | null;
  /** Hesap oluşturma bağlantısı gösterilsin mi (ACCOUNTS_ENABLED) */
  accountLink?: boolean;
  /** Ödemede dur kipinde saha kaydı: "talep" yerine "ödeme açılınca haber" metni */
  preorder?: boolean;
}

/**
 * Şirkete yeni talep bildirimi. replyTo talep sahibinin e-postası (varsa) —
 * "Yanıtla" doğrudan ona gider. Konu satırı talep numarası ile başlar;
 * posta kutusunda arama/filtreleme kolaylaşır.
 */
export async function sendServiceRequestNotification({ request, landName }: RequestMailInput) {
  const notifyTo = requestNotifyEmail();
  const typeLabel = REQUEST_TYPE_LABELS.tr[request.type];
  const subject = `[Talep] ${request.request_no} · ${typeLabel} — ${request.contact_name}`;
  const rows = [
    ...requestSummaryRows(request, "tr", landName),
    ...invoiceRowsOf((request.details as Record<string, unknown> | null)?.invoice),
  ];
  const adminUrl = `${appUrl()}/admin/talepler?no=${encodeURIComponent(request.request_no)}`;
  const createdAt = new Date(request.created_at).toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" });

  const html = emailLayout(subject, `
    <div class="header">
      <h1>Yeni Talep: ${esc(typeLabel)}</h1>
      <p>${esc(request.request_no)} · ${esc(createdAt)}</p>
    </div>
    <div class="body">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:6px 0;color:#6b8f6b;width:150px;">Ad Soyad</td><td style="padding:6px 0;font-weight:600;">${esc(request.contact_name)}</td></tr>
        ${request.company ? `<tr><td style="padding:6px 0;color:#6b8f6b;">Şirket / Kurum</td><td style="padding:6px 0;">${esc(request.company)}</td></tr>` : ""}
        ${request.email ? `<tr><td style="padding:6px 0;color:#6b8f6b;">E-posta</td><td style="padding:6px 0;"><a href="mailto:${esc(request.email)}" style="color:#059669;">${esc(request.email)}</a></td></tr>` : ""}
        ${request.phone ? `<tr><td style="padding:6px 0;color:#6b8f6b;">Telefon</td><td style="padding:6px 0;"><a href="tel:${esc(request.phone)}" style="color:#059669;">${esc(request.phone)}</a></td></tr>` : ""}
        <tr><td style="padding:6px 0;color:#6b8f6b;">Dil</td><td style="padding:6px 0;">${esc(request.locale.toUpperCase())}${request.user_id ? " · üye hesabıyla" : " · misafir"}</td></tr>
      </table>
      <p style="margin:18px 0 4px;color:#6b8f6b;font-size:13px;font-weight:600;">TALEP DETAYI</p>
      ${summaryTable(rows)}
      ${request.message ? `
      <p style="margin:16px 0 4px;color:#6b8f6b;font-size:13px;">Mesaj</p>
      <p style="white-space:pre-wrap;background:#f8faf5;border-radius:8px;padding:14px;font-size:14px;">${esc(request.message)}</p>` : ""}
      <p style="text-align:center;margin-top:24px;">
        <a href="${adminUrl}" class="btn">Yönetim panelinde aç</a>
      </p>
      <p style="color:#94a3b8;font-size:12px;margin-top:16px;">Kayıt kimliği: ${esc(request.id)} · KVKK onayı: ${esc(request.consent_version)}</p>
    </div>
  `);

  try {
    const result = await sendEmail({ to: notifyTo, subject, html, replyTo: request.email ?? undefined });
    await logEmail("service_request_notify", notifyTo, subject, request.id, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail("service_request_notify", notifyTo, subject, request.id, null, errorMessage(e));
    throw e;
  }
}

/** Talep sahibine alındı onayı — e-posta bırakmışsa. Fiyat içermez. */
export async function sendServiceRequestConfirmation({ request, landName, accountLink, preorder }: RequestMailInput) {
  if (!request.email) return { id: "skipped-no-email" } as ResendResponse;

  const loc = mailLocale(request.locale);
  const t: ConfirmText = (preorder ? PREORDER_CONFIRM_TEXT : CONFIRM_TEXT)[loc];
  const typeLabel = REQUEST_TYPE_LABELS[loc][request.type];
  const subject = t.subject(request.request_no);
  const rows = requestSummaryRows(request, loc, landName);
  const registerUrl = `${appUrl()}/auth/register?talep=${encodeURIComponent(request.id)}`;

  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      <p>${t.hello(esc(request.contact_name))}</p>
      <p>${t.intro(esc(typeLabel), esc(request.request_no))}</p>
      <div class="info-box">
        <p style="margin:0 0 6px;color:#166534;font-size:13px;font-weight:700;">${esc(t.summaryTitle)}</p>
        ${summaryTable(rows)}
      </div>
      <p>${esc(t.next)}</p>
      ${accountLink ? `<p style="text-align:center;margin-top:20px;">${t.account(registerUrl)}</p>` : ""}
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(t.contact)}</p>
    </div>
  `);

  try {
    const result = await sendEmail({ to: request.email, subject, html });
    await logEmail("service_request_confirm", request.email, subject, request.id, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail("service_request_confirm", request.email, subject, request.id, null, errorMessage(e));
    throw e;
  }
}

// ═════════════════════════════════════════════════════════════════════
// SİPARİŞ TEYİDİ — ekim siparişi (ürün: kaplamalı tohum ya da tohum topu; metinler ürün tipinden bağımsız) (satış modeli v2)
// ═════════════════════════════════════════════════════════════════════
// İşlemsel e-postadır (izin gerektirmez, tanıtım içermez). Ödeme onaylanınca gider;
// Ön Bilgilendirme Formu, Mesafeli Hizmet Sözleşmesi ve Cayma Formu PDF olarak eklenir —
// mevzuatın aradığı "kalıcı veri saklayıcısı" budur.

export interface OrderConfirmationInput {
  orderId: string;
  orderNo: string;
  locale: "tr" | "en" | "ru";
  email: string;
  firstName: string;
  siteName: string;
  quantity: number;
  totalText: string;
  certificateName: string;
  /** "31 Mart 2027" biçiminde, hazır metin */
  performanceDeadlineText: string;
  withdrawalLastDayText: string;
  /** Belirteçli sipariş sayfası (mutlak adres) */
  orderUrl: string;
  isTest: boolean;
  attachments: { filename: string; content: string }[];
}

const ORDER_TEXT = {
  tr: {
    subject: (no: string) => `Siparişiniz alındı — ${no}`,
    title: "Siparişiniz Alındı",
    sub: "Ödemeniz onaylandı; sözleşmeniz kuruldu",
    hello: (n: string) => `Merhaba <strong>${n}</strong>,`,
    intro: (no: string) =>
      `Tohum ekim siparişiniz kesinleşti. Sipariş numaranız: <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>.`,
    rows: { site: "Proje Uygulama Sahası", quantity: "Adet", total: "Toplam bedel (KDV dâhil)", certificate: "Sertifikadaki ad", deadline: "En geç ekileceği tarih", withdrawal: "Cayma hakkının son günü" },
    next: "Ekim, cayma süresi dolduktan sonra ve yukarıdaki son tarihi aşmadan yapılır. Katılım Sertifikanız ve izleme içeriği sipariş belgelerinde kararlaştırılan sürelerde sunulur. Faturanız vergi mevzuatına uygun yasal sürede düzenlenir ve e-postayla gönderilir.",
    docs: "Ön Bilgilendirme Formu, Mesafeli Hizmet Sözleşmesi, Cayma Formu ve KVKK Aydınlatma Metni bu e-postanın ekindedir. Lütfen saklayın.",
    withdraw: (d: string) => `Cayma hakkınızı ${d} günü sonuna kadar, hiçbir gerekçe göstermeden kullanabilirsiniz; bedelin tamamı 14 gün içinde ödemede kullandığınız araca iade edilir.`,
    cta: "Siparişimi görüntüle",
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
    test: "DENEME SİPARİŞİ — gerçek bir ödeme alınmamıştır.",
  },
  en: {
    subject: (no: string) => `Your order is confirmed — ${no}`,
    title: "Order Confirmed",
    sub: "Your payment is approved and your contract is concluded",
    hello: (n: string) => `Hello <strong>${n}</strong>,`,
    intro: (no: string) =>
      `Your seed release order is confirmed. Your order number is <strong style="font-family:monospace;font-size:16px;color:#059669;">${no}</strong>.`,
    rows: { site: "Project Site", quantity: "Quantity", total: "Total (VAT included)", certificate: "Name on certificate", deadline: "Released no later than", withdrawal: "Last day to withdraw" },
    next: "The release is carried out after the withdrawal period ends and no later than the date above. Your Certificate of Participation and monitoring content are provided within the agreed periods. Your invoice is issued within the statutory period under tax rules and emailed to you.",
    docs: "The Preliminary Information Form, the Distance Service Agreement, the Withdrawal Form and the Personal Data Notice (KVKK) are attached (issued in Turkish). Please keep them.",
    withdraw: (d: string) => `You may withdraw without giving any reason until the end of ${d}; the full amount is refunded to your payment method within 14 days.`,
    cta: "View my order",
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
    test: "TEST ORDER — no real payment has been taken.",
  },
} as const;

export function prepareOrderConfirmation(input: OrderConfirmationInput) {
  const t = ORDER_TEXT[input.locale === "tr" ? "tr" : "en"];
  const subject = (input.isTest ? "[DENEME] " : "") + t.subject(input.orderNo);
  const rows: [string, string][] = [
    [t.rows.site, input.siteName],
    [t.rows.quantity, String(input.quantity)],
    [t.rows.total, input.totalText],
    [t.rows.certificate, input.certificateName],
    [t.rows.deadline, input.performanceDeadlineText],
    [t.rows.withdrawal, input.withdrawalLastDayText],
  ];
  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      ${input.isTest ? `<p style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;border-radius:8px;font-weight:600;">${esc(t.test)}</p>` : ""}
      <p>${t.hello(esc(input.firstName))}</p>
      <p>${t.intro(esc(input.orderNo))}</p>
      <div class="info-box">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${rows
            .map(
              ([k, v]) => `<tr>
            <td style="padding:7px 12px 7px 0;color:#6b8f6b;vertical-align:top;width:190px;">${esc(k)}</td>
            <td style="padding:7px 0;font-weight:600;color:#1e293b;vertical-align:top;">${esc(v)}</td>
          </tr>`
            )
            .join("")}
        </table>
      </div>
      <p>${esc(t.next)}</p>
      <p>${esc(t.withdraw(input.withdrawalLastDayText))}</p>
      <p style="text-align:center;margin:24px 0;"><a href="${esc(input.orderUrl)}" class="btn">${esc(t.cta)}</a></p>
      <p style="color:#64748b;font-size:13px;">${esc(t.docs)}</p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(t.contact)}</p>
    </div>
  `);

  return { to: input.email, subject, html, attachments: input.attachments };
}

/** Şirkete yeni sipariş bildirimi (kişisel veri asgari: ad, tutar, saha). */
export function prepareOrderNotification(input: Pick<OrderConfirmationInput, "orderId" | "orderNo" | "siteName" | "quantity" | "totalText" | "isTest"> & { buyerName: string; buyerType: string }) {
  const to = requestNotifyEmail();
  const subject = `${input.isTest ? "[DENEME] " : ""}[Sipariş] ${input.orderNo} · ${input.siteName} — ${input.quantity} adet`;
  const html = emailLayout(subject, `
    <div class="header"><h1>Yeni Sipariş</h1><p>${esc(input.orderNo)}</p></div>
    <div class="body">
      <p><strong>${esc(input.buyerName)}</strong> (${esc(input.buyerType === "corporate" ? "kurumsal" : "bireysel")}) — ${esc(input.siteName)} sahasına <strong>${input.quantity}</strong> adet, toplam <strong>${esc(input.totalText)}</strong>.</p>
      <p style="text-align:center;margin:24px 0;"><a href="${esc(adminOrderUrl(input.orderNo))}" class="btn">Yönetim panelinde aç</a></p>
    </div>
  `);
  return { to, subject, html };
}

// ═════════════════════════════════════════════════════════════════════
// CAYMA BİLDİRİMİ TEYİDİ
// ═════════════════════════════════════════════════════════════════════
// Mevzuat gereği cayma bildirimi ulaştığında tüketiciye DERHAL teyit gönderilir.
// Vazgeçirmeye yönelik hiçbir ifade içermez.

export interface WithdrawalReceiptInput {
  orderId: string;
  orderNo: string;
  locale: "tr" | "en" | "ru";
  email: string;
  firstName: string;
  totalText: string;
  /** "5 Kasım 2026" biçiminde, hazır metin */
  receivedOnText: string;
  refundDueOnText: string;
  isTest: boolean;
}

const WITHDRAWAL_TEXT = {
  tr: {
    subject: (no: string) => `Cayma bildiriminiz alındı — ${no}`,
    title: "Cayma Bildiriminiz Alındı",
    sub: "İade süreci başlatıldı",
    hello: (n: string) => `Merhaba <strong>${n}</strong>,`,
    intro: (no: string, d: string) =>
      `<strong style="font-family:monospace;">${no}</strong> numaralı siparişiniz için cayma bildiriminiz <strong>${d}</strong> tarihinde tarafımıza ulaşmıştır. Bildiriminiz geçerlidir; sizden başka bir işlem beklenmez.`,
    rows: { total: "İade edilecek tutar", due: "İadenin en geç yapılacağı tarih" },
    refund: "Bedelin tamamı, ödemede kullandığınız araca tek seferde ve masrafsız olarak iade edilir. İadenin hesabınıza yansıma süresi bankanıza göre değişebilir.",
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
    test: "DENEME SİPARİŞİ — gerçek bir ödeme alınmamıştır.",
  },
  en: {
    subject: (no: string) => `Your withdrawal notice has been received — ${no}`,
    title: "Withdrawal Notice Received",
    sub: "The refund process has started",
    hello: (n: string) => `Hello <strong>${n}</strong>,`,
    intro: (no: string, d: string) =>
      `We received your withdrawal notice for order <strong style="font-family:monospace;">${no}</strong> on <strong>${d}</strong>. Your notice is valid; no further action is required from you.`,
    rows: { total: "Amount to be refunded", due: "Refund will be made no later than" },
    refund: "The full amount is refunded in a single payment, free of charge, to the payment method you used. The time it takes to appear in your account may vary by bank.",
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
    test: "TEST ORDER — no real payment has been taken.",
  },
} as const;

export function prepareWithdrawalReceipt(input: WithdrawalReceiptInput) {
  const t = WITHDRAWAL_TEXT[input.locale === "tr" ? "tr" : "en"];
  const subject = (input.isTest ? "[DENEME] " : "") + t.subject(input.orderNo);
  const rows: [string, string][] = [
    [t.rows.total, input.totalText],
    [t.rows.due, input.refundDueOnText],
  ];
  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      ${input.isTest ? `<p style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;border-radius:8px;font-weight:600;">${esc(t.test)}</p>` : ""}
      <p>${t.hello(esc(input.firstName))}</p>
      <p>${t.intro(esc(input.orderNo), esc(input.receivedOnText))}</p>
      <div class="info-box">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${rows
            .map(
              ([k, v]) => `<tr>
            <td style="padding:7px 12px 7px 0;color:#6b8f6b;vertical-align:top;width:220px;">${esc(k)}</td>
            <td style="padding:7px 0;font-weight:600;color:#1e293b;vertical-align:top;">${esc(v)}</td>
          </tr>`
            )
            .join("")}
        </table>
      </div>
      <p>${esc(t.refund)}</p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(t.contact)}</p>
    </div>
  `);

  return { to: input.email, subject, html };
}

/** Şirkete cayma bildirimi: iade 14 gün içinde yapılmalı. */
export function prepareWithdrawalNotification(input: {
  orderId: string;
  orderNo: string;
  buyerName: string;
  siteName: string;
  totalText: string;
  refundDueOnText: string;
  isTest: boolean;
}) {
  const to = requestNotifyEmail();
  const subject = `${input.isTest ? "[DENEME] " : ""}[Cayma] ${input.orderNo} — iade en geç ${input.refundDueOnText}`;
  const html = emailLayout(subject, `
    <div class="header"><h1>Cayma Bildirimi</h1><p>${esc(input.orderNo)}</p></div>
    <div class="body">
      <p><strong>${esc(input.buyerName)}</strong>, ${esc(input.siteName)} sahasındaki siparişinden caydı. İade edilecek tutar: <strong>${esc(input.totalText)}</strong>.</p>
      <p>Bedelin tamamı <strong>en geç ${esc(input.refundDueOnText)}</strong> tarihine kadar, ödemede kullanılan araca tek seferde iade edilmelidir. Sipariş için ayrılan kapasite iade tamamlanınca serbest kalır.</p>
      <p>Müşteriye teyit bildirimi ayrı olarak işlenir. İade, yönetim panelindeki sipariş ekranından yapılır.</p>
      <p style="text-align:center;margin:24px 0;"><a href="${esc(adminOrderUrl(input.orderNo))}" class="btn">Yönetim panelinde aç</a></p>
    </div>
  `);
  return { to, subject, html };
}

// ═════════════════════════════════════════════════════════════════════
// SATICI KAYNAKLI İPTAL ve İADE TAMAMLANDI — müşteri bildirimleri
// ═════════════════════════════════════════════════════════════════════

export interface OrderNoticeInput {
  orderId: string;
  orderNo: string;
  locale: "tr" | "en" | "ru";
  email: string;
  firstName: string;
  totalText: string;
  /** "5 Kasım 2026" biçiminde, hazır metin */
  dateText: string;
  isTest: boolean;
}

const NOTICE_TEXT = {
  cancelled: {
    tr: {
      subject: (no: string) => `Siparişiniz iptal edildi — ${no}`,
      title: "Siparişiniz İptal Edildi",
      sub: "Bedelin tamamı iade edilecek",
      intro: (no: string) =>
        `<strong style="font-family:monospace;">${no}</strong> numaralı siparişinize konu ekim hizmetini sözleşmede belirtilen koşullarda ifa edemeyeceğimiz için siparişiniz tarafımızca iptal edilmiştir. Bu durum için özür dileriz.`,
      rows: { total: "İade edilecek tutar", date: "İadenin en geç yapılacağı tarih" },
      note: "Bedelin tamamı, ödemede kullandığınız araca tek seferde ve masrafsız olarak iade edilir. Sizden herhangi bir işlem beklenmez.",
    },
    en: {
      subject: (no: string) => `Your order has been cancelled — ${no}`,
      title: "Your Order Has Been Cancelled",
      sub: "The full amount will be refunded",
      intro: (no: string) =>
        `As we are unable to perform the release service under order <strong style="font-family:monospace;">${no}</strong> on the terms set out in the contract, we have cancelled your order. We apologise for this.`,
      rows: { total: "Amount to be refunded", date: "Refund will be made no later than" },
      note: "The full amount is refunded in a single payment, free of charge, to the payment method you used. No action is required from you.",
    },
  },
  refunded: {
    tr: {
      subject: (no: string) => `İadeniz yapıldı — ${no}`,
      title: "İadeniz Yapıldı",
      sub: "Bedelin tamamı iade edildi",
      intro: (no: string) => `<strong style="font-family:monospace;">${no}</strong> numaralı siparişinizin bedeli, ödemede kullandığınız araca iade edilmiştir.`,
      rows: { total: "İade edilen tutar", date: "İade tarihi" },
      note: "İadenin hesabınıza ya da kart ekstrenize yansıma süresi bankanıza göre değişebilir.",
    },
    en: {
      subject: (no: string) => `Your refund has been made — ${no}`,
      title: "Your Refund Has Been Made",
      sub: "The full amount has been refunded",
      intro: (no: string) => `The amount for order <strong style="font-family:monospace;">${no}</strong> has been refunded to the payment method you used.`,
      rows: { total: "Amount refunded", date: "Refund date" },
      note: "The time it takes for the refund to appear in your account or card statement may vary by bank.",
    },
  },
} as const;

const NOTICE_COMMON = {
  tr: {
    hello: (n: string) => `Merhaba <strong>${n}</strong>,`,
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
    test: "DENEME SİPARİŞİ — gerçek bir ödeme alınmamıştır.",
  },
  en: {
    hello: (n: string) => `Hello <strong>${n}</strong>,`,
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
    test: "TEST ORDER — no real payment has been taken.",
  },
} as const;

async function sendOrderNotice(kind: keyof typeof NOTICE_TEXT, template: string, input: OrderNoticeInput) {
  const lang = input.locale === "tr" ? "tr" : "en";
  const t = NOTICE_TEXT[kind][lang];
  const c = NOTICE_COMMON[lang];
  const subject = (input.isTest ? "[DENEME] " : "") + t.subject(input.orderNo);
  const rows: [string, string][] = [
    [t.rows.total, input.totalText],
    [t.rows.date, input.dateText],
  ];
  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      ${input.isTest ? `<p style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;border-radius:8px;font-weight:600;">${esc(c.test)}</p>` : ""}
      <p>${c.hello(esc(input.firstName))}</p>
      <p>${t.intro(esc(input.orderNo))}</p>
      <div class="info-box">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${rows
            .map(
              ([k, v]) => `<tr>
            <td style="padding:7px 12px 7px 0;color:#6b8f6b;vertical-align:top;width:220px;">${esc(k)}</td>
            <td style="padding:7px 0;font-weight:600;color:#1e293b;vertical-align:top;">${esc(v)}</td>
          </tr>`
            )
            .join("")}
        </table>
      </div>
      <p>${esc(t.note)}</p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(c.contact)}</p>
    </div>
  `);
  try {
    const result = await sendEmail({ to: input.email, subject, html });
    await logEmail(template, input.email, subject, input.orderId, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail(template, input.email, subject, input.orderId, null, errorMessage(e));
    throw e;
  }
}

/** Satıcı siparişi ifa edemeyecekse müşteriye bildirim (iade en geç bildirimden 14 gün sonra). */
export const sendSellerCancellationNotice = (input: OrderNoticeInput) => sendOrderNotice("cancelled", "release_seller_cancel", input);

/** İade sağlayıcıdan yapıldığında müşteriye bildirim. */
export const sendRefundCompleted = (input: OrderNoticeInput) => sendOrderNotice("refunded", "release_refund_done", input);

// ═════════════════════════════════════════════════════════════════════
// BIRAKMA TAMAMLANDI (Katılım Sertifikası) ve ÇALIŞMA VİDEOSU — müşteri bildirimleri
// ═════════════════════════════════════════════════════════════════════
// Sonuç vaadi içermez: yapılan iş bildirilir (bırakma yapıldı / görüntüler yayımlandı).

export interface ReleaseCertificateInput {
  orderId: string;
  orderNo: string;
  locale: "tr" | "en" | "ru";
  email: string;
  firstName: string;
  certificateName: string;
  siteName: string;
  /** Biçimlendirilmiş adet ("1.000") */
  quantityText: string;
  /** "12 Kasım 2026" biçiminde, hazır metin */
  releasedOnText: string;
  certificateUrl: string;
  orderUrl: string;
  isTest: boolean;
}

const RELEASE_TEXT = {
  tr: {
    subject: (no: string) => `Tohumlarınız ekildi — Katılım Sertifikanız hazır (${no})`,
    title: "Tohumlarınız Ekildi",
    sub: "Katılım Sertifikanız düzenlendi",
    hello: (n: string) => `Merhaba <strong>${n}</strong>,`,
    intro: (no: string) => `<strong style="font-family:monospace;">${no}</strong> numaralı siparişinize konu tohumlar, seçtiğiniz Proje Uygulama Sahasına dronla ekilmiştir.`,
    rows: { site: "Proje Uygulama Sahası", quantity: "Ekilen adet", date: "Ekim tarihi", name: "Sertifikadaki ad" },
    certificate: "Katılım Sertifikanız çevrim içi olarak düzenlendi. Bağlantıyı dilediğiniz kişilerle paylaşabilirsiniz; sertifikada yalnız seçtiğiniz ad görünür.",
    cta: "Sertifikamı görüntüle",
    next: "Faturanız ayrıca e-postayla gönderilir. Saha, izleme döneminde incelenir; çalışmanın görüntüleri yayımlandığında size haber veririz.",
    order: "Sipariş ayrıntıları",
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
    test: "DENEME SİPARİŞİ — gerçek bir ekim yapılmamıştır.",
  },
  en: {
    subject: (no: string) => `Your seeds have been released — your certificate is ready (${no})`,
    title: "Your Seeds Have Been Released",
    sub: "Your Certificate of Participation has been issued",
    hello: (n: string) => `Hello <strong>${n}</strong>,`,
    intro: (no: string) => `The seeds under order <strong style="font-family:monospace;">${no}</strong> have been released by drone at the Project Site you chose.`,
    rows: { site: "Project Site", quantity: "Quantity released", date: "Release date", name: "Name on certificate" },
    certificate: "Your Certificate of Participation has been issued online. You can share the link with anyone you wish; only the name you chose appears on the certificate.",
    cta: "View my certificate",
    next: "Your invoice is sent separately by e-mail. The site is inspected during the monitoring period; we will let you know when footage of the work is published.",
    order: "Order details",
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
    test: "TEST ORDER — no actual release has taken place.",
  },
} as const;

export function prepareReleaseCertificate(input: ReleaseCertificateInput) {
  const t = RELEASE_TEXT[input.locale === "tr" ? "tr" : "en"];
  const subject = (input.isTest ? "[DENEME] " : "") + t.subject(input.orderNo);
  const rows: [string, string][] = [
    [t.rows.site, input.siteName],
    [t.rows.quantity, input.quantityText],
    [t.rows.date, input.releasedOnText],
    [t.rows.name, input.certificateName],
  ];
  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      ${input.isTest ? `<p style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;border-radius:8px;font-weight:600;">${esc(t.test)}</p>` : ""}
      <p>${t.hello(esc(input.firstName))}</p>
      <p>${t.intro(esc(input.orderNo))}</p>
      <div class="info-box">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${rows
            .map(
              ([k, v]) => `<tr>
            <td style="padding:7px 12px 7px 0;color:#6b8f6b;vertical-align:top;width:190px;">${esc(k)}</td>
            <td style="padding:7px 0;font-weight:600;color:#1e293b;vertical-align:top;">${esc(v)}</td>
          </tr>`
            )
            .join("")}
        </table>
      </div>
      <p>${esc(t.certificate)}</p>
      <p style="text-align:center;margin:24px 0;"><a href="${esc(input.certificateUrl)}" class="btn">${esc(t.cta)}</a></p>
      <p>${esc(t.next)}</p>
      <p style="font-size:13px;"><a href="${esc(input.orderUrl)}" style="color:#059669;">${esc(t.order)}</a></p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(t.contact)}</p>
    </div>
  `);
  return { to: input.email, subject, html };
}

export interface VideoPublishedInput {
  orderId: string;
  orderNo: string;
  locale: "tr" | "en" | "ru";
  email: string;
  firstName: string;
  siteName: string;
  releasedOnText: string;
  videoUrl: string;
  /** Saha sayfası (yayındaysa); yoksa null */
  siteUrl: string | null;
  orderUrl: string;
  isTest: boolean;
}

const VIDEO_TEXT = {
  tr: {
    subject: (site: string) => `Çalışmanın görüntüleri yayımlandı — ${site}`,
    title: "Çalışmanın Görüntüleri Yayımlandı",
    sub: "Katıldığınız ekim çalışmasının videosu",
    hello: (n: string) => `Merhaba <strong>${n}</strong>,`,
    intro: (site: string, d: string) => `<strong>${site}</strong> sahasında <strong>${d}</strong> tarihinde yapılan ve sizin de katıldığınız ekim çalışmasının görüntüleri yayımlandı.`,
    cta: "Videoyu izle",
    note: "Video YouTube'da herkese açık yayımlanmıştır; bağlantıyı dilediğiniz kişilerle paylaşabilirsiniz.",
    site: "Saha sayfası",
    order: "Sipariş ayrıntıları",
    contact: "Sorularınız için bu e-postayı yanıtlayabilir veya info@skytechgreen.com adresine yazabilirsiniz.",
    test: "DENEME SİPARİŞİ.",
  },
  en: {
    subject: (site: string) => `Footage of the work has been published — ${site}`,
    title: "Footage of the Work Has Been Published",
    sub: "Video of the release operation you took part in",
    hello: (n: string) => `Hello <strong>${n}</strong>,`,
    intro: (site: string, d: string) => `Footage of the release carried out at <strong>${site}</strong> on <strong>${d}</strong>, in which you took part, has been published.`,
    cta: "Watch the video",
    note: "The video is published publicly on YouTube; you can share the link with anyone you wish.",
    site: "Site page",
    order: "Order details",
    contact: "For questions, reply to this e-mail or write to info@skytechgreen.com.",
    test: "TEST ORDER.",
  },
} as const;

export function prepareVideoPublished(input: VideoPublishedInput) {
  const t = VIDEO_TEXT[input.locale === "tr" ? "tr" : "en"];
  const subject = (input.isTest ? "[DENEME] " : "") + t.subject(input.siteName);
  const html = emailLayout(subject, `
    <div class="header">
      <h1>${esc(t.title)}</h1>
      <p>${esc(t.sub)}</p>
    </div>
    <div class="body">
      ${input.isTest ? `<p style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;border-radius:8px;font-weight:600;">${esc(t.test)}</p>` : ""}
      <p>${t.hello(esc(input.firstName))}</p>
      <p>${t.intro(esc(input.siteName), esc(input.releasedOnText))}</p>
      <p style="text-align:center;margin:24px 0;"><a href="${esc(input.videoUrl)}" class="btn">${esc(t.cta)}</a></p>
      <p>${esc(t.note)}</p>
      <p style="font-size:13px;">
        ${input.siteUrl ? `<a href="${esc(input.siteUrl)}" style="color:#059669;">${esc(t.site)}</a> · ` : ""}<a href="${esc(input.orderUrl)}" style="color:#059669;">${esc(t.order)}</a>
      </p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">${esc(t.contact)}</p>
    </div>
  `);
  return { to: input.email, subject, html };
}

/** Müşteriye giden e-postalardaki bağlantıların kökü: canlıda her zaman asıl alan adı. */
export function publicOrigin(requestOrigin?: string | null): string {
  if (process.env.VERCEL_ENV === "production" || !requestOrigin) return appUrl();
  return requestOrigin;
}

/* ── Personel daveti ──────────────────────────────────────────────────────── */

export interface StaffInvitationInput {
  to: string;
  roleLabel: string;
  inviterName: string;
  acceptUrl: string;
  expiresAt: Date;
}

/**
 * Personel daveti — tek kullanımlık bağlantı. Şifre içermez, oluşturmaz ve göndermez;
 * kişi kendi hesabını kurar. Bağlantı yalnız bu e-postada bulunur.
 */
export async function sendStaffInvitation(input: StaffInvitationInput) {
  const day = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(input.expiresAt);
  const html = emailLayout(
    "Skytech Green yönetim daveti",
    `
      <p style="margin:0 0 12px;">Merhaba,</p>
      <p style="margin:0 0 12px;">${esc(input.inviterName)}, Skytech Green yönetim paneline <strong>${esc(input.roleLabel)}</strong> yetkisiyle katılmanız için sizi davet etti.</p>
      <p style="margin:0 0 20px;">Aşağıdaki bağlantıyla kendi hesabınızı kurabilirsiniz. Bağlantı tek kullanımlıktır ve <strong>${esc(day)}</strong> tarihine kadar geçerlidir.</p>
      <p style="margin:0 0 20px;"><a href="${esc(input.acceptUrl)}" style="background:#2f6b3a;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block;">Daveti kabul et</a></p>
      <p style="margin:0;color:#6b8f6b;font-size:13px;">Bu daveti beklemiyorsanız bağlantıyı kullanmayın; davet kendiliğinden geçersiz olur. Bu e-posta şifre içermez.</p>
    `
  );
  return sendEmail({ to: input.to, subject: "Skytech Green yönetim paneli daveti", html });
}

/** Freeze this exact string before the first network attempt; includes sender and PDF bytes. */
export function notificationBody(params: SendEmailParams): string {
  return JSON.stringify({
    from: process.env.RESEND_FROM_EMAIL || "Skytech Green <noreply@skytechgreen.com>",
    to: [params.to], subject: params.subject, html: params.html,
    ...(params.replyTo ? { reply_to: params.replyTo } : {}),
    ...(params.attachments?.length ? { attachments: params.attachments } : {}),
  });
}

export class NotificationDeliveryError extends Error {
  constructor(public code: string, public permanent = false) { super(code); }
}

export function notificationSenderConfigured(): boolean { return Boolean(process.env.RESEND_API_KEY); }

/** Only the outbox calls this transport, after durable begin + frozen payload. */
export async function sendFrozenNotification(body: string, idempotencyKey: string): Promise<{ id: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new NotificationDeliveryError("not_configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, body,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const concurrent = response.status === 409 && data?.name === "concurrent_idempotent_requests";
    throw new NotificationDeliveryError(`provider_http_${response.status}`, response.status >= 400 && response.status < 500 && response.status !== 429 && !concurrent);
  }
  if (typeof data?.id !== "string" || !data.id.trim() || data.id === SKIPPED_ID) throw new NotificationDeliveryError("invalid_provider_response");
  return { id: data.id };
}

// ═════════════════════════════════════════════════════════════════════
// KURUMSAL HESAP BAŞVURUSU — alındı, ekibe bildirim, onay/ret
// ═════════════════════════════════════════════════════════════════════

interface CorporateApplicationMail {
  userId: string;
  companyTitle: string;
  authorizedPerson: string;
  email: string;
  phone?: string;
  taxId?: string;
  taxOffice?: string;
}

async function sendLogged(template: string, to: string, subject: string, relatedId: string, html: string) {
  try {
    const result = await sendEmail({ to, subject, html });
    await logEmail(template, to, subject, relatedId, result.id || null);
    return result;
  } catch (e: unknown) {
    await logEmail(template, to, subject, relatedId, null, errorMessage(e));
    throw e;
  }
}

/** Başvuru sahibine: başvuru alındı, onaydan sonra panel açılır. */
export async function sendCorporateApplicationReceived(data: CorporateApplicationMail) {
  const subject = `Kurumsal hesap başvurunuz alındı — ${data.companyTitle}`;
  const html = emailLayout(subject, `
    <div class="header"><h1>Başvurunuz Alındı</h1><p>${esc(data.companyTitle)}</p></div>
    <div class="body">
      <p>Sayın <strong>${esc(data.authorizedPerson)}</strong>,</p>
      <p><strong>${esc(data.companyTitle)}</strong> adına kurumsal hesap başvurunuzu aldık. Ekibimiz bilgileri inceleyip hesabınızı onayladığında size e-postayla haber vereceğiz.</p>
      <p>Onaydan sonra kurumsal panelinize giriş yaparak teklif isteyebilirsiniz.</p>
      <p style="color:#64748b;font-size:13px;margin-top:20px;">Sorularınız için bu e-postayı yanıtlayabilir ya da info@skytechgreen.com adresine yazabilirsiniz.</p>
    </div>`);
  return sendLogged("corporate_application_received", data.email, subject, data.userId, html);
}

/** Ekibe: yeni kurumsal başvuru (yönetimde Kurumsal Başvurular). */
export async function sendCorporateApplicationStaffNotice(data: CorporateApplicationMail) {
  const to = requestNotifyEmail();
  const subject = `[Kurumsal başvuru] ${data.companyTitle}`;
  const rows: SummaryRow[] = [
    { label: "Unvan", value: data.companyTitle },
    { label: "VKN / TCKN", value: data.taxId ?? "" },
    { label: "Vergi dairesi", value: data.taxOffice ?? "" },
    { label: "Yetkili", value: data.authorizedPerson },
    { label: "E-posta", value: data.email },
    { label: "Telefon", value: data.phone ?? "" },
  ].filter((r) => r.value);
  const html = emailLayout(subject, `
    <div class="header"><h1>Yeni Kurumsal Başvuru</h1><p>Onay bekliyor</p></div>
    <div class="body">
      ${summaryTable(rows)}
      <p style="text-align:center;margin-top:20px;"><a href="${appUrl()}/admin/kurumsal-hesaplar" class="btn">Başvuruyu incele</a></p>
    </div>`);
  return sendLogged("corporate_application_staff", to, subject, data.userId, html);
}

/** Başvuru sahibine: onaylandı ya da reddedildi. */
export async function sendCorporateDecision(data: CorporateApplicationMail & { approved: boolean; note?: string | null }) {
  const subject = data.approved
    ? `Kurumsal hesabınız onaylandı — ${data.companyTitle}`
    : `Kurumsal hesap başvurunuz hakkında — ${data.companyTitle}`;
  const body = data.approved
    ? `<p><strong>${esc(data.companyTitle)}</strong> kurumsal hesabınız onaylandı. Kurumsal panelinize giriş yaparak teklif isteyebilirsiniz.</p>
       <p style="text-align:center;margin-top:20px;"><a href="${appUrl()}/kurumsal/giris" class="btn">Kurumsal panele giriş</a></p>`
    : `<p><strong>${esc(data.companyTitle)}</strong> adına yaptığınız kurumsal hesap başvurusunu şu an onaylayamadık.</p>
       ${data.note ? `<p><strong>Açıklama:</strong> ${esc(data.note)}</p>` : ""}
       <p>Bilgileri güncelleyip yeniden başvurmak ya da soru sormak için info@skytechgreen.com adresine yazabilirsiniz.</p>`;
  const html = emailLayout(subject, `
    <div class="header"><h1>${data.approved ? "Hesabınız Onaylandı" : "Başvurunuz Hakkında"}</h1><p>${esc(data.companyTitle)}</p></div>
    <div class="body"><p>Sayın <strong>${esc(data.authorizedPerson)}</strong>,</p>${body}</div>`);
  return sendLogged(data.approved ? "corporate_approved" : "corporate_rejected", data.email, subject, data.userId, html);
}

export async function sendLegalMail(input:{to:string|null;staff:boolean;subject:string;text:string;key:string;attachments?:SendEmailParams["attachments"]}) {
  const to=input.staff?requestNotifyEmail():input.to;
  if(!to)throw new Error("missing_recipient");
  const sent=await sendEmail({to,subject:input.subject,html:emailLayout(esc(input.subject),"<p>"+esc(input.text)+"</p>"),
    idempotency:"legal-"+input.key,attachments:input.attachments});
  if(!sent.id||sent.id===SKIPPED_ID)throw new Error("not_sent");
  return sent.id;
}
