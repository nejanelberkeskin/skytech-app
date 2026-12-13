import en0 from "./en/uyelik-sozlesmesi.json";
import en1 from "./en/acik-riza.json";
import en2 from "./en/ticari-elektronik-ileti.json";
import en3 from "./en/ilgili-kisi-basvuru-formu.json";
import en4 from "./en/saklama-ve-imha.json";
import en5 from "./en/hediye-sertifikasi.json";
import en6 from "./en/arazi-sahibi-sozlesmesi.json";
import doc0 from "./uyelik-sozlesmesi.json";
import doc1 from "./acik-riza.json";
import doc2 from "./ticari-elektronik-ileti.json";
import doc3 from "./ilgili-kisi-basvuru-formu.json";
import doc4 from "./saklama-ve-imha.json";
import doc5 from "./hediye-sertifikasi.json";
import doc6 from "./arazi-sahibi-sozlesmesi.json";

type Block = { text: string; heading?: boolean } | { rows: string[][] };
const turkish: Record<string, { title: string; blocks: Block[] }> = {
  "uyelik-sozlesmesi": doc0,
  "acik-riza": doc1,
  "ticari-elektronik-ileti": doc2,
  "ilgili-kisi-basvuru-formu": doc3,
  "saklama-ve-imha": doc4,
  "hediye-sertifikasi": doc5,
  "arazi-sahibi-sozlesmesi": doc6,
};

const english: typeof turkish = {
  "uyelik-sozlesmesi": en0,
  "acik-riza": en1,
  "ticari-elektronik-ileti": en2,
  "ilgili-kisi-basvuru-formu": en3,
  "saklama-ve-imha": en4,
  "hediye-sertifikasi": en5,
  "arazi-sahibi-sozlesmesi": en6,
};

export function siteDocuments(locale: string) {
  return locale === "en" ? english : turkish;
}
