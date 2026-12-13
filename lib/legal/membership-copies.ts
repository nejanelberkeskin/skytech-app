import { renderLegalPdf } from "./render-pdf";
import tr from "./site-documents/uyelik-sozlesmesi.json" with { type: "json" };
import en from "./site-documents/en/uyelik-sozlesmesi.json" with { type: "json" };
import { ACCOUNT_TERMS_VERSION } from "./account-version";

export function membershipCopies(version:string) {
  if (version!==ACCOUNT_TERMS_VERSION) throw new Error("unknown_agreement");
  return ([["tr",tr],["en",en]] as const).map(([language,doc])=>({
    filename: "skytech-membership-"+version+"-"+language+".pdf",
    content:renderLegalPdf({kind:"contract",version,language,title:doc.title,meta:[version],
      blocks:doc.blocks.map(b=>({type:b.heading?"heading":"paragraph",text:b.text}))},
      {createdAt:new Date("2026-12-12T00:00:00Z")}).toString("base64"),
  }));
}
