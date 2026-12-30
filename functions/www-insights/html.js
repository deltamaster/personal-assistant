const { pickLocalized, toPublicInsight, excerptFromMarkdown } = require("./insight-record");

function renderInsightMarkdown(source) {
  try {
    return require("./markdown").renderInsightMarkdown(source);
  } catch (err) {
    console.error("insights markdown unavailable", err && err.message ? err.message : err);
    const text = String(source ?? "").trim();
    if (!text) return "";
    return `<p>${escapeHtml(text)}</p>`;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function publicOrigin() {
  const fromEnv = process.env.WWW_PUBLIC_ORIGIN?.trim() || process.env.WWW_DOMAIN?.trim();
  if (!fromEnv) return "https://www.huhansen.cn";
  if (fromEnv.startsWith("http://") || fromEnv.startsWith("https://")) return fromEnv.replace(/\/$/, "");
  return `https://${fromEnv.replace(/\/$/, "")}`;
}

const CODE_ASSET_VERSION = "36";

function assetVersion() {
  const fromEnv = process.env.INSIGHTS_ASSET_VERSION?.trim() || "";
  if (/^\d+$/.test(fromEnv) && Number(fromEnv) > Number(CODE_ASSET_VERSION)) {
    return fromEnv;
  }
  return CODE_ASSET_VERSION;
}

function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function formatDate(iso, lang) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const locale = lang === "en" ? "en-US" : "zh-CN";
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function langBlock(lang, hidden) {
  return hidden ? ` hidden` : "";
}

function fallbackHint(lang) {
  if (lang === "en") return `<p class="fallback-hint">Original</p>`;
  return `<p class="fallback-hint">原文</p>`;
}

function shareIconSvg() {
  return `<svg class="insight-share-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="2.15"></circle><circle cx="6" cy="12" r="2.15"></circle><circle cx="18" cy="19" r="2.15"></circle><path d="M8.1 11.1 15.9 6.2M8.1 12.9 15.9 17.8"></path></svg>`;
}

function tagList(tags) {
  if (!tags?.length) return "";
  return `<ul class="tag-list">${tags
    .map(
      (tag) =>
        `<li><a class="tag" href="/insights/?tag=${encodeURIComponent(tag)}">${escapeHtml(tag)}</a></li>`
    )
    .join("")}</ul>`;
}

function documentHead({ title, description, canonical, jsonLd, i18n }) {
  const origin = publicOrigin();
  const v = assetVersion();
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <link rel="alternate" hreflang="zh-CN" href="${escapeHtml(canonical)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(`${canonical}?lang=en`)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonical)}" />
    <meta name="theme-color" content="#06070c" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Hansen Hu" />
    <meta property="og:locale" content="zh_CN" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/fonts/fonts.css?v=3" />
    <link rel="stylesheet" href="/styles.css?v=13" />
    <link rel="stylesheet" href="/insights.css?v=${escapeHtml(v)}" />
    ${i18n ? `<script type="application/json" id="insights-head-i18n">${jsonForScript(i18n)}</script>` : ""}
    ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ""}
    <script>
      document.documentElement.classList.add("js-reveal");
      window.setTimeout(function () {
        if (!document.documentElement.classList.contains("js-reveal-ready")) {
          document.documentElement.classList.remove("js-reveal");
        }
      }, 2500);
    </script>
  </head>`;
}

function chrome(inner, { homeLabel = "huhansen.cn" } = {}) {
  return `
  <body class="insights-page">
    <a class="skip-link" href="#main">跳到正文</a>
    <div class="scanlines" aria-hidden="true"></div>
    <div class="grid-floor" aria-hidden="true"></div>
    <header class="site-header insights-header">
      <div class="status-bar">
        <span class="status-dot" aria-hidden="true"></span>
        <span>SYS.ONLINE</span>
        <span class="divider" aria-hidden="true">|</span>
        <a class="home-link" href="/">${escapeHtml(homeLabel)}</a>
        <span class="divider" aria-hidden="true">|</span>
        <div class="lang-switch" role="group" aria-label="语言">
          <button type="button" class="lang-btn is-active" data-lang="zh" aria-pressed="true">中文</button>
          <span class="lang-sep" aria-hidden="true">/</span>
          <button type="button" class="lang-btn" data-lang="en" aria-pressed="false">EN</button>
        </div>
      </div>
    </header>
    <main id="main" class="insights-main">
      ${inner}
    </main>
    <footer class="site-footer">
      <p class="footer-copy">© <span id="year"></span> Hansen Hu</p>
      <p class="footer-icp">
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">沪ICP备2026030261号-1</a>
      </p>
    </footer>
    <script src="/insights-ui.js?v=${escapeHtml(assetVersion())}"></script>
    <script src="/insights.js?v=${escapeHtml(assetVersion())}"></script>
  </body>
</html>`;
}

function localizedTitle(insight, lang) {
  return pickLocalized(insight, lang, "title");
}

function sideTitle(primary, fallback) {
  const value = String(primary ?? "").trim();
  if (value) return value;
  return String(fallback ?? "").trim();
}

function bilingualServerTitle(zhTitle, enTitle) {
  const zh = sideTitle(zhTitle, enTitle);
  const en = sideTitle(enTitle, zhTitle);
  return `Insights | 洞见 · ${en} | ${zh} · Hansen Hu`;
}

function renderedBody(insight, lang) {
  const picked = pickLocalized(insight, lang, "body");
  return `${picked.fallback ? fallbackHint(lang) : ""}${renderInsightMarkdown(picked.value)}`;
}

function publicInsightPayload(insight) {
  const item = toPublicInsight(insight, { includeBody: true });
  item.html_zh = renderedBody(insight, "zh");
  item.html_en = renderedBody(insight, "en");
  return item;
}

function listItemHtml(insight) {
  const href = `/insights/${encodeURIComponent(insight.slug)}/`;
  const zhTitle = localizedTitle(insight, "zh");
  const enTitle = localizedTitle(insight, "en");
  const zhExcerpt = excerptFromMarkdown(insight.body_zh) || excerptFromMarkdown(insight.body_en);
  const enExcerpt = excerptFromMarkdown(insight.body_en) || excerptFromMarkdown(insight.body_zh);
  return `<article class="insight-card" data-slug="${escapeHtml(insight.slug)}" data-created="${escapeHtml(insight.created_at)}">
    <div class="insight-card-head">
      <a class="insight-card-heading" href="${escapeHtml(href)}">
        <h2 class="insight-card-title lang-zh"${langBlock("zh", false)}>${escapeHtml(zhTitle.value)}</h2>
        <h2 class="insight-card-title lang-en"${langBlock("en", true)}>${escapeHtml(enTitle.value)}</h2>
      </a>
      <div class="insight-share-wrap">
        <button type="button" class="insight-share" data-slug="${escapeHtml(insight.slug)}" aria-haspopup="menu" aria-expanded="false" aria-label="分享这篇洞见">${shareIconSvg()}</button>
      </div>
    </div>
    <p class="insight-card-date lang-zh">${escapeHtml(formatDate(insight.created_at, "zh"))}</p>
    <p class="insight-card-date lang-en" hidden>${escapeHtml(formatDate(insight.created_at, "en"))}</p>
    <div class="insight-card-copy">
      <p class="insight-card-excerpt lang-zh">${escapeHtml(zhExcerpt)}</p>
      <p class="insight-card-excerpt lang-en" hidden>${escapeHtml(enExcerpt)}</p>
    </div>
    <div class="insight-card-expand">
      <div class="insight-card-full markdown-body lang-zh">${renderedBody(insight, "zh")}</div>
      <div class="insight-card-full markdown-body lang-en" hidden>${renderedBody(insight, "en")}</div>
    </div>
    ${tagList(insight.tags)}
  </article>`;
}

function renderListPage(insights) {
  const origin = publicOrigin();
  const canonical = `${origin}/insights/`;
  const payload = insights.map((row) => publicInsightPayload(row));
  const inner = `
      <header class="insights-hero">
        <p class="kicker lang-zh">// 洞见</p>
        <p class="kicker lang-en" hidden>// INSIGHTS</p>
        <h1 class="lang-zh">洞见</h1>
        <h1 class="lang-en" hidden>Insights</h1>
        <p class="lead lang-zh">短篇笔记。按标题或标签搜索。</p>
        <p class="lead lang-en" hidden>Short notes. Search by title or tag.</p>
      </header>
      <form class="insights-search" role="search">
        <label class="search-field" for="insight-search">
          <input id="insight-search" class="search" type="search" placeholder="搜索标题或标签" autocomplete="off" enterkeyhint="search" />
        </label>
      </form>
      <p id="insight-status" class="status" role="status"></p>
      <div id="insight-list" class="insight-list">
        ${insights.map(listItemHtml).join("\n")}
      </div>
      <p id="insight-end" class="insight-end" hidden></p>
      <script type="application/json" id="insights-payload">${jsonForScript(payload)}</script>
  `;
  const zhTitle = "洞见 · Hansen Hu";
  const zhDescription = "胡瀚森的洞见：短篇笔记，按标题或标签检索。";
  return (
    documentHead({
      title: "Insights | 洞见 · Hansen Hu",
      description: zhDescription,
      canonical,
      i18n: {
        zh: { title: zhTitle, description: zhDescription },
        en: {
          title: "Insights · Hansen Hu",
          description: "Hansen Hu's insights: short notes, searchable by title or tag.",
        },
      },
    }) + chrome(inner)
  );
}

function renderArticlePage(insight) {
  const origin = publicOrigin();
  const canonical = `${origin}/insights/${encodeURIComponent(insight.slug)}/`;
  const zhTitle = localizedTitle(insight, "zh");
  const enTitle = localizedTitle(insight, "en");
  const zhBody = pickLocalized(insight, "zh", "body");
  const enBody = pickLocalized(insight, "en", "body");
  const zhDescription =
    excerptFromMarkdown(insight.body_zh) || excerptFromMarkdown(insight.body_en) || zhTitle.value;
  const enDescription =
    excerptFromMarkdown(insight.body_en) || excerptFromMarkdown(insight.body_zh) || enTitle.value;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: zhTitle.value || enTitle.value,
    datePublished: insight.created_at,
    dateModified: insight.modified_at || insight.created_at,
    inLanguage: ["zh-CN", "en"],
    url: canonical,
    author: { "@type": "Person", name: "Hansen Hu", url: origin },
  });
  const inner = `
      <nav class="crumb">
        <a href="/insights/" class="lang-zh">← 洞见</a>
        <a href="/insights/" class="lang-en" hidden>← Insights</a>
      </nav>
      <article class="insight-article" data-slug="${escapeHtml(insight.slug)}">
        <header class="insight-article-header">
          <div class="insight-article-head">
            <h1 class="lang-zh">${escapeHtml(zhTitle.value)}</h1>
            <h1 class="lang-en" hidden>${escapeHtml(enTitle.value)}</h1>
            <div class="insight-share-wrap insight-share-wrap--article">
              <button type="button" class="insight-share" data-slug="${escapeHtml(insight.slug)}" aria-haspopup="menu" aria-expanded="false" aria-label="分享这篇洞见">${shareIconSvg()}</button>
            </div>
          </div>
          <p class="insight-card-date lang-zh">${escapeHtml(formatDate(insight.created_at, "zh"))}</p>
          <p class="insight-card-date lang-en" hidden>${escapeHtml(formatDate(insight.created_at, "en"))}</p>
          ${tagList(insight.tags)}
        </header>
        <div class="insight-body lang-zh markdown-body">
          ${zhBody.fallback ? fallbackHint("zh") : ""}
          ${renderInsightMarkdown(zhBody.value)}
        </div>
        <div class="insight-body lang-en markdown-body" hidden>
          ${enBody.fallback ? fallbackHint("en") : ""}
          ${renderInsightMarkdown(enBody.value)}
        </div>
      </article>
  `;
  const zhPageTitle = `${zhTitle.value || enTitle.value} · 洞见`;
  const enPageTitle = `${enTitle.value || zhTitle.value} · Insights`;
  const serverTitle = bilingualServerTitle(insight.title_zh, insight.title_en);
  return (
    documentHead({
      title: serverTitle,
      description: zhDescription,
      canonical,
      jsonLd,
      i18n: {
        zh: { title: zhPageTitle, description: zhDescription },
        en: { title: enPageTitle, description: enDescription },
      },
    }) + chrome(inner)
  );
}

function renderNotFoundPage() {
  const origin = publicOrigin();
  const canonical = `${origin}/insights/`;
  const inner = `
      <header class="insights-hero">
        <h1 class="lang-zh">未找到这篇洞见</h1>
        <h1 class="lang-en" hidden>Insight not found</h1>
        <p class="lead lang-zh">这篇还不存在，或尚未发布。</p>
        <p class="lead lang-en" hidden>This piece does not exist, or is not published.</p>
        <p><a href="/insights/" class="lang-zh">返回洞见列表</a><a href="/insights/" class="lang-en" hidden>Back to Insights</a></p>
      </header>
  `;
  const zhTitle = "未找到 · 洞见";
  const zhDescription = "这篇洞见不存在或尚未发布。";
  return (
    documentHead({
      title: "Insights | 洞见 · Not found | 未找到 · Hansen Hu",
      description: zhDescription,
      canonical,
      i18n: {
        zh: { title: zhTitle, description: zhDescription },
        en: {
          title: "Not found · Insights",
          description: "This piece does not exist, or is not published.",
        },
      },
    }) + chrome(inner)
  );
}

function renderSitemap(insights) {
  const origin = publicOrigin();
  const urls = [
    { loc: `${origin}/insights/`, changefreq: "weekly", priority: "0.7" },
    ...insights.map((row) => ({
      loc: `${origin}/insights/${encodeURIComponent(row.slug)}/`,
      lastmod: (row.modified_at || row.created_at || "").slice(0, 10),
      changefreq: "monthly",
      priority: "0.6",
    })),
  ];
  const body = urls
    .map((item) => {
      const lastmod = item.lastmod ? `<lastmod>${escapeHtml(item.lastmod)}</lastmod>` : "";
      return `  <url>
    <loc>${escapeHtml(item.loc)}</loc>
    ${lastmod}
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

module.exports = {
  escapeHtml,
  publicOrigin,
  renderListPage,
  renderArticlePage,
  renderNotFoundPage,
  renderSitemap,
  publicInsightPayload,
};
