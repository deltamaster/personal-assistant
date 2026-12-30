(function () {
  const panel = document.getElementById("insights");
  const nav = document.getElementById("nav-insights");
  const footer = document.getElementById("footer-insights");
  const list = document.getElementById("insight-home-list");
  if (!panel || !list) return;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function lang() {
    return localStorage.getItem("site-lang") === "en" ? "en" : "zh";
  }

  function titleFor(item) {
    if (lang() === "en") return item.title_en || item.title_zh || item.slug;
    return item.title_zh || item.title_en || item.slug;
  }

  function excerptFor(item) {
    if (lang() === "en") return item.excerpt_en || item.excerpt_zh || "";
    return item.excerpt_zh || item.excerpt_en || "";
  }

  function htmlFor(item) {
    const html = lang() === "en" ? item.html_en || item.html_zh || "" : item.html_zh || item.html_en || "";
    if (html) return html;
    const body = lang() === "en" ? item.body_en || item.body_zh || "" : item.body_zh || item.body_en || "";
    return body ? `<p>${escapeHtml(body)}</p>` : "";
  }

  function hintHtml(excerpt) {
    if (!/…\s*$/.test(String(excerpt || "").trim())) return "";
    return lang() === "en"
      ? `<p class="insight-expand-hint">Click the text to read the full note</p>`
      : `<p class="insight-expand-hint">点击正文展开全文</p>`;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(lang() === "en" ? "en-US" : "zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date);
  }

  function show(on) {
    panel.hidden = !on;
    if (nav) nav.hidden = !on;
    if (footer) footer.hidden = !on;
  }

  function render(items) {
    const latest = items.slice(0, 3);
    list.innerHTML = latest
      .map((item) => {
        const href = `/insights/${encodeURIComponent(item.slug)}/`;
        const excerpt = excerptFor(item);
        const tags = (item.tags || [])
          .map((tag) => `<li><span class="tag">${escapeHtml(tag)}</span></li>`)
          .join("");
        return `<article class="insight-card" data-slug="${escapeHtml(item.slug)}">
          <div class="insight-card-head">
            <a class="insight-card-heading" href="${href}">
              <h3 class="insight-card-title">${escapeHtml(titleFor(item))}</h3>
            </a>
            <div class="insight-share-wrap"></div>
          </div>
          <p class="insight-card-date">${escapeHtml(formatDate(item.created_at))}</p>
          <div class="insight-card-copy">
            <p class="insight-card-excerpt">${escapeHtml(excerpt)}</p>
            ${hintHtml(excerpt)}
          </div>
          <div class="insight-card-expand">
            <div class="insight-card-full markdown-body">${htmlFor(item)}</div>
          </div>
          ${tags ? `<ul class="tag-list">${tags}</ul>` : ""}
        </article>`;
      })
      .join("");
    list.removeAttribute("aria-busy");
    if (window.InsightsUI) window.InsightsUI.refresh(lang());
  }

  let latest = [];

  fetch("/api/insights", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((body) => {
      const items = Array.isArray(body.insights) ? body.insights : Array.isArray(body) ? body : [];
      if (!items.length) {
        latest = [];
        list.innerHTML = "";
        list.removeAttribute("aria-busy");
        show(false);
        return;
      }
      items.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
      latest = items;
      render(latest);
      show(true);
    })
    .catch(() => {
      latest = [];
      list.innerHTML = "";
      list.removeAttribute("aria-busy");
      show(false);
    });

  if (window.InsightsUI) {
    window.InsightsUI.init({ getLang: lang });
  }

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (latest.length) render(latest);
    });
  });
})();
