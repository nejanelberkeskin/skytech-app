import type { LegalContext, LegalDocument } from "../types";
import { salesDocument } from "./sales-document";

export function preInfoDocument(ctx: LegalContext): LegalDocument {
  return salesDocument("pre_info", ctx);
}
