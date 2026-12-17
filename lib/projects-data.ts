import { siteOperation } from "./sites/operations";
import type { ProjectSite } from "./sites/types";

export function isCompletedSite(site: ProjectSite) {
  return siteOperation(site.slug, site.id)?.completed === true || site.phase === "released" || site.phase === "monitoring";
}

export function projectMapEntries(sites: ProjectSite[]) {
  return sites.flatMap(site => site.province ? [{
    id: site.id,
    province: site.province,
    region: site.name,
    status: isCompletedSite(site) ? "completed" as const : site.acceptsOrders ? "active" as const : "pilot" as const,
  }] : []);
}
