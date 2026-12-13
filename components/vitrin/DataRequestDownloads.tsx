export default function DataRequestDownloads({ locale }: { locale: string }) {
  const en = locale === "en";
  const file = en ? "data-subject-application-form" : "ilgili-kisi-basvuru-formu";
  return <div className="space-y-3">
    <p>{en ? "Applications must be submitted in Turkish. You may also apply without using this form." : "Başvuru Türkçe yapılır. Gerekli bilgileri içeren başvurunuzu bu formu kullanmadan da iletebilirsiniz."}</p>
    <div className="flex flex-wrap gap-5 font-semibold text-green-900 underline">
      <a download href={`/formlar/${file}.docx`}>{en ? "Application form (Word)" : "Başvuru formu (Word)"}</a>
      <a download href={`/formlar/${file}.pdf`}>{en ? "Application form (PDF)" : "Başvuru formu (PDF)"}</a>
      {en && <a download href="/formlar/ilgili-kisi-basvuru-formu.docx">Turkish form (Word)</a>}
    </div>
  </div>;
}
