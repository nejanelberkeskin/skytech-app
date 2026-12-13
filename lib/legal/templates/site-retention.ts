import policy from "../site-documents/saklama-ve-imha.json" with { type: "json" };

export function websiteRetentionRows(): [string, string][] {
  const rows = policy.blocks.find(block => block.rows?.[0]?.[0] === "Veri Kategorisi / Süreç")?.rows;
  if (!rows) throw new Error("Saklama süreleri tablosu bulunamadı.");
  return rows.slice(1).filter(([category]) =>
    !category.startsWith("Çalışan") && !category.startsWith("İşyeri internet")
  ).map(([category, duration]) => [category, duration]);
}
