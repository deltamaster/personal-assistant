function wwwOrigin() {
  const raw = process.env.WWW_PUBLIC_ORIGIN?.trim() || process.env.WWW_DOMAIN?.trim();
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw.replace(/\/$/, "");
  return `https://${raw.replace(/\/$/, "")}`;
}

function insightPurgeUrls(slug) {
  const origin = wwwOrigin();
  if (!origin) return [];
  const urls = [`${origin}/insights/`, `${origin}/api/insights`, `${origin}/insights/sitemap.xml`];
  if (slug) urls.unshift(`${origin}/insights/${encodeURIComponent(slug)}/`);
  return urls;
}

module.exports = { wwwOrigin, insightPurgeUrls };
