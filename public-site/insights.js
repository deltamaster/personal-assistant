(function () {
  const PAGE_SIZE = 10;
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("lang");
    if (fromUrl === "en" || fromUrl === "zh") {
      localStorage.setItem("site-lang", fromUrl);
      return fromUrl;
    }
    const stored = localStorage.getItem("site-lang");
    if (stored === "en" || stored === "zh") return stored;
    return "zh";
  }

  function setMeta(name, content, attr) {
    const selector = attr ? `meta[${attr}="${name}"]` : `meta[name="${name}"]`;
    const el = document.querySelector(selector);
    if (el && content) el.setAttribute("content", content);
  }

  function readHeadI18n() {
    const payload = document.getElementById("insights-head-i18n");
    if (!payload) return null;
    try {
      return JSON.parse(payload.textContent || "{}");
    } catch {
      return null;
    }
  }

  function applyHeadMeta(lang) {
    const i18n = readHeadI18n();
    const primary = i18n?.[lang] || {};
    const fallback = i18n?.[lang === "en" ? "zh" : "en"] || {};
    const title = primary.title || fallback.title;
    const description = primary.description || fallback.description;
    if (title) {
      document.title = title;
      setMeta("og:title", title, "property");
      setMeta("twitter:title", title);
      // Keep the bilingual server title only until this language pass runs.
    }
    if (description) {
      setMeta("description", description);
      setMeta("og:description", description, "property");
    }
    setMeta("og:locale", lang === "en" ? "en_US" : "zh_CN", "property");
  }

  function applyLang(lang) {
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.documentElement.classList.toggle("lang-en", lang === "en");
    applyHeadMeta(lang);
    document.querySelectorAll(".lang-zh").forEach((el) => {
      el.hidden = lang === "en";
    });
    document.querySelectorAll(".lang-en").forEach((el) => {
      el.hidden = lang !== "en";
    });
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const search = document.getElementById("insight-search");
    if (search) {
      search.placeholder = lang === "en" ? "Search title or tag" : "搜索标题或标签";
      search.setAttribute("aria-label", search.placeholder);
    }
    renderList();
    if (window.InsightsUI) window.InsightsUI.refresh(lang);
  }

  function setLang(lang) {
    if (lang !== "zh" && lang !== "en") return;
    localStorage.setItem("site-lang", lang);
    applyLang(lang);
    const url = new URL(window.location.href);
    if (lang === "zh") url.searchParams.delete("lang");
    else url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
  }

  let items = [];
  let visibleCount = PAGE_SIZE;
  let query = "";

  function haystack(item) {
    return [item.title_zh, item.title_en, ...(item.tags || [])].join("\n").toLowerCase();
  }

  function matches(item) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = haystack(item);
    return tokens.every((token) => hay.includes(token));
  }

  function filtered() {
    return items.filter(matches);
  }

  function titleFor(item, lang) {
    if (lang === "en") return item.title_en || item.title_zh || item.slug;
    return item.title_zh || item.title_en || item.slug;
  }

  function excerptFor(item, lang) {
    if (lang === "en") return item.excerpt_en || item.excerpt_zh || "";
    return item.excerpt_zh || item.excerpt_en || "";
  }

  function htmlFor(item, lang) {
    const html = lang === "en" ? item.html_en || item.html_zh || "" : item.html_zh || item.html_en || "";
    if (html) return html;
    const body = lang === "en" ? item.body_en || item.body_zh || "" : item.body_zh || item.body_en || "";
    return body ? `<p>${escapeHtml(body)}</p>` : "";
  }

  function formatDate(iso, lang) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date);
  }

  function cardHtml(item, lang) {
    const href = `/insights/${encodeURIComponent(item.slug)}/`;
    const excerpt = excerptFor(item, lang);
    const tags = (item.tags || [])
      .map(
        (tag) =>
          `<li><a class="tag" href="/insights/?tag=${encodeURIComponent(tag)}">${escapeHtml(tag)}</a></li>`
      )
      .join("");
    return `<article class="insight-card" data-slug="${escapeHtml(item.slug)}">
      <div class="insight-card-head">
        <a class="insight-card-heading" href="${href}">
          <h2 class="insight-card-title">${escapeHtml(titleFor(item, lang))}</h2>
        </a>
        <div class="insight-share-wrap"></div>
      </div>
      <p class="insight-card-date">${escapeHtml(formatDate(item.created_at, lang))}</p>
      <div class="insight-card-copy">
        <p class="insight-card-excerpt">${escapeHtml(excerpt)}</p>
      </div>
      <div class="insight-card-expand">
        <div class="insight-card-full markdown-body">${htmlFor(item, lang)}</div>
      </div>
      ${tags ? `<ul class="tag-list">${tags}</ul>` : ""}
    </article>`;
  }

  function renderList() {
    const list = document.getElementById("insight-list");
    const status = document.getElementById("insight-status");
    const end = document.getElementById("insight-end");
    if (!list) return;
    const lang = localStorage.getItem("site-lang") === "en" ? "en" : "zh";
    const rows = filtered();
    if (!items.length) {
      status.textContent = lang === "en" ? "No published insights yet." : "还没有已发布的洞见。";
      list.innerHTML = "";
      if (end) end.hidden = true;
      return;
    }
    if (!rows.length) {
      status.textContent = lang === "en" ? "No match for this title or tag." : "没有匹配的标题或标签。";
      list.innerHTML = "";
      if (end) end.hidden = true;
      return;
    }
    status.textContent = "";
    const shown = query.trim() ? rows : rows.slice(0, visibleCount);
    list.innerHTML = shown.map((item) => cardHtml(item, lang)).join("");
    if (window.InsightsUI) window.InsightsUI.refresh(lang);
    if (end) {
      end.hidden = Boolean(query.trim()) || shown.length >= rows.length;
      end.textContent = lang === "en" ? "End of list" : "已经到底了";
    }
  }

  function initList() {
    const payload = document.getElementById("insights-payload");
    const search = document.getElementById("insight-search");
    if (!payload || !search) return;
    try {
      items = JSON.parse(payload.textContent || "[]");
    } catch {
      items = [];
    }
    const params = new URLSearchParams(window.location.search);
    const tag = params.get("tag");
    if (tag) {
      query = tag;
      search.value = tag;
    }
    search.addEventListener("input", () => {
      query = search.value;
      visibleCount = PAGE_SIZE;
      renderList();
    });
    const sentinel = document.getElementById("insight-end");
    if (sentinel && "IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (query.trim()) return;
        const total = filtered().length;
        if (visibleCount >= total) return;
        visibleCount += PAGE_SIZE;
        renderList();
      });
      observer.observe(sentinel);
    }
  }

  initList();
  applyLang(getInitialLang());
  if (window.InsightsUI) {
    window.InsightsUI.init({
      getLang: () => (localStorage.getItem("site-lang") === "en" ? "en" : "zh"),
    });
  }
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => setLang(btn.dataset.lang));
  });
})();
