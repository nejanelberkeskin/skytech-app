import type { ProjectSite, SiteLocale } from "@/lib/sites/types";
import SiteCard from "@/components/vitrin/sahalar/SiteCard";

export default function ProjectsGrid({sites, locale}: {sites: ProjectSite[]; locale: SiteLocale}) {
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {sites.map(site => <SiteCard key={site.id} site={site} locale={locale} />)}
    </div>
  );
}
