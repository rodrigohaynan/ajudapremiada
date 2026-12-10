import type { Config } from "@netlify/edge-functions";

const SITE_URL = "https://ajudeeganhe.com.br";
const STATIC_PAGES = ["/", "/explorar", "/como-funciona"];

const xmlEscape = (value: string) => value
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const entry = (path: string, lastmod?: string) =>
  "  <url><loc>" + xmlEscape(SITE_URL + path) + "</loc>" +
  (lastmod ? "<lastmod>" + lastmod.slice(0, 10) + "</lastmod>" : "") + "</url>";

export default async () => {
  const urls = STATIC_PAGES.map(path => entry(path));
  const backend = Netlify.env.get("VITE_SUPABASE_URL");
  const apikey = Netlify.env.get("VITE_SUPABASE_PUBLISHABLE_KEY");

  if (backend && apikey) {
    try {
      const search = new URL(backend + "/rest/v1/campaigns");
      search.searchParams.set("select", "slug,updated_at");
      search.searchParams.set("status", "eq.active");
      search.searchParams.set("order", "updated_at.desc");
      search.searchParams.set("limit", "1000");
      const api = await fetch(search.toString(), {
        headers: { apikey, Accept: "application/json" },
        signal: AbortSignal.timeout(4000)
      });
      if (api.ok) {
        const campaigns = await api.json();
        for (const c of Array.isArray(campaigns) ? campaigns : []) {
          if (typeof c?.slug === "string" && c.slug) {
            urls.push(entry("/campanha/" + encodeURIComponent(c.slug), c.updated_at));
          }
        }
      }
    } catch (_) {
      // Sem acesso ao banco, o mapa sai só com as páginas fixas.
    }
  }

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join("\n") + "\n</urlset>\n";
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600"
    }
  });
};

export const config: Config = { path: "/sitemap.xml" };
