import type { LegalContext, LegalDocument } from "../types";
import { salesDocument } from "./sales-document";

export function contractDocument(ctx: LegalContext): LegalDocument {
  return salesDocument("contract", ctx);
}
