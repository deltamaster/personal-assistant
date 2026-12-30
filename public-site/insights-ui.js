(function (global) {
  const COPY = {
    zh: {
      share: "分享",
      shareAria: "分享这篇洞见",
      copy: "复制链接",
      copied: "已复制",
      linkedin: "LinkedIn",
      wechat: "微信",
      wechatHint: "链接已复制，可粘贴到微信或朋友圈",
      expand: "展开全文",
      collapse: "收起全文",
    },
    en: {
      share: "Share",
      shareAria: "Share this insight",
      copy: "Copy link",
      copied: "Copied",
      linkedin: "LinkedIn",
      wechat: "WeChat",
      wechatHint: "Link copied. Paste it into WeChat or Moments.",
      expand: "Show full note",
      collapse: "Show less",
    },
  };

  const bodyCache = new Map();
  let openMenu = null;
  let activeLang = "zh";
  let getLang = () => (localStorage.getItem("site-lang") === "en" ? "en" : "zh");
  let bound = false;

  function labels() {
    return COPY[activeLang] || COPY.zh;
  }

  const SHARE_ICON =
    '<svg class="insight-share-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<circle cx="18" cy="5" r="2.15"></circle>' +
    '<circle cx="6" cy="12" r="2.15"></circle>' +
    '<circle cx="18" cy="19" r="2.15"></circle>' +
    '<path d="M8.1 11.1 15.9 6.2M8.1 12.9 15.9 17.8"></path>' +
    "</svg>";

  function insightUrl(slug) {
    return new URL(`/insights/${encodeURIComponent(slug)}/`, window.location.origin).href;
  }

  function isTruncatedText(value) {
    return /…\s*$/.test(String(value || "").trim());
  }

  function cardIsTruncated(card) {
    const excerpts = [...card.querySelectorAll(".insight-card-excerpt")];
    const visible = excerpts.filter((node) => !node.hidden);
    return (visible.length ? visible : excerpts).some((node) => isTruncatedText(node.textContent));
  }

  function preferNativeShare() {
    if (typeof navigator.share !== "function") return false;
    try {
      if (window.matchMedia("(pointer: coarse)").matches) return true;
    } catch {
      /* ignore */
    }
    return navigator.maxTouchPoints > 1 && window.innerWidth < 900;
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }

  function ensureLiveRegion() {
    let live = document.getElementById("insight-share-live");
    if (live) return live;
    live = document.createElement("div");
    live.id = "insight-share-live";
    live.className = "sr-only";
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    document.body.appendChild(live);
    return live;
  }

  function announce(message) {
    const live = ensureLiveRegion();
    live.textContent = "";
    window.setTimeout(() => {
      live.textContent = message;
    }, 20);
  }

  function closeMenu() {
    if (!openMenu) return;
    openMenu.menu.hidden = true;
    openMenu.button.setAttribute("aria-expanded", "false");
    openMenu = null;
  }

  function menuHtml(slug) {
    const L = labels();
    const linkedin = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(insightUrl(slug))}`;
    return `<div class="insight-share-menu" role="menu" hidden>
      <a class="insight-share-item" role="menuitem" href="${linkedin}" target="_blank" rel="noopener noreferrer">${L.linkedin}</a>
      <button type="button" class="insight-share-item" role="menuitem" data-share-action="copy">${L.copy}</button>
      <button type="button" class="insight-share-item" role="menuitem" data-share-action="wechat">${L.wechat}</button>
      <p class="insight-share-hint" hidden></p>
    </div>`;
  }

  function fillShareControl(wrap, slug) {
    const L = labels();
    let button = wrap.querySelector(".insight-share");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "insight-share";
      wrap.appendChild(button);
    }
    button.dataset.slug = slug;
    button.setAttribute("aria-haspopup", preferNativeShare() ? "false" : "menu");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", L.shareAria);
    button.innerHTML = SHARE_ICON;
    const existingMenu = wrap.querySelector(".insight-share-menu");
    if (preferNativeShare()) {
      if (existingMenu) existingMenu.remove();
      return;
    }
    if (!existingMenu) {
      wrap.insertAdjacentHTML("beforeend", menuHtml(slug));
      return;
    }
    const linkedin = existingMenu.querySelector("a.insight-share-item");
    if (linkedin) {
      linkedin.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(insightUrl(slug))}`;
      linkedin.textContent = L.linkedin;
    }
    const copyBtn = existingMenu.querySelector('[data-share-action="copy"]');
    const wechatBtn = existingMenu.querySelector('[data-share-action="wechat"]');
    if (copyBtn) copyBtn.textContent = L.copy;
    if (wechatBtn) wechatBtn.textContent = L.wechat;
  }

  function ensureShare(host, slug) {
    const isArticle = host.classList.contains("insight-article");
    const head = isArticle
      ? host.querySelector(".insight-article-head") || host.querySelector(".insight-article-header")
      : host.querySelector(".insight-card-head");
    let wrap = host.querySelector(".insight-share-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = isArticle ? "insight-share-wrap insight-share-wrap--article" : "insight-share-wrap";
    }
    if (head && wrap.parentNode !== head) head.appendChild(wrap);
    else if (!wrap.parentNode) host.appendChild(wrap);
    fillShareControl(wrap, slug);
  }

  async function loadArticleBodies(slug) {
    if (bodyCache.has(slug)) return bodyCache.get(slug);
    const pending = fetch(`/insights/${encodeURIComponent(slug)}/`, { cache: "no-store" }).then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      return {
        zh: doc.querySelector(".insight-body.lang-zh") || doc.querySelector(".insight-body"),
        en: doc.querySelector(".insight-body.lang-en") || doc.querySelector(".insight-body"),
      };
    });
    bodyCache.set(slug, pending);
    try {
      return await pending;
    } catch (err) {
      bodyCache.delete(slug);
      throw err;
    }
  }

  function cloneBody(source) {
    if (!source) return null;
    const clone = source.cloneNode(true);
    clone.hidden = false;
    clone.removeAttribute("hidden");
    clone.classList.remove("lang-zh", "lang-en", "insight-body");
    clone.classList.add("insight-card-full", "markdown-body");
    return clone;
  }

  function setCopyHidden(card, hidden) {
    card.querySelectorAll(".insight-card-copy").forEach((el) => {
      el.hidden = hidden;
    });
  }

  function setExpandedFlag(card, on) {
    card.classList.toggle("is-expanded", on);
    card.querySelectorAll("[data-insight-expand]").forEach((el) => {
      el.setAttribute("aria-expanded", String(on));
      el.setAttribute("aria-label", on ? labels().collapse : labels().expand);
    });
    const full = card.querySelector(".insight-card-full");
    if (full) full.hidden = !on;
    setCopyHidden(card, on);
  }

  async function expandCard(card) {
    const slug = card.dataset.slug;
    if (!slug) return;
    let full = card.querySelector(".insight-card-full");
    if (!full) {
      full = document.createElement("div");
      full.className = "insight-card-full markdown-body";
      const copy = card.querySelector(".insight-card-copy");
      if (copy && copy.parentNode) copy.parentNode.insertBefore(full, copy.nextSibling);
      else card.appendChild(full);
    }
    full.hidden = false;
    full.setAttribute("aria-busy", "true");
    try {
      const bodies = await loadArticleBodies(slug);
      const source = activeLang === "en" ? bodies.en || bodies.zh : bodies.zh || bodies.en;
      const clone = cloneBody(source);
      if (!clone) throw new Error("missing body");
      full.replaceWith(clone);
      setExpandedFlag(card, true);
      markExpandable(card);
    } catch {
      full.removeAttribute("aria-busy");
      full.hidden = true;
      setExpandedFlag(card, false);
    }
  }

  function collapseCard(card) {
    setExpandedFlag(card, false);
  }

  function markExpandable(card) {
    const truncated = cardIsTruncated(card);
    card.classList.toggle("is-truncated", truncated);
    card.querySelectorAll(".insight-card-heading, .insight-card-copy, .insight-card-full").forEach((el) => {
      if (truncated) {
        el.setAttribute("data-insight-expand", "true");
        el.setAttribute("aria-expanded", card.classList.contains("is-expanded") ? "true" : "false");
        if (el.classList.contains("insight-card-full")) {
          el.setAttribute("tabindex", "0");
          el.setAttribute("role", "button");
        }
        el.setAttribute("aria-label", card.classList.contains("is-expanded") ? labels().collapse : labels().expand);
      } else {
        el.removeAttribute("data-insight-expand");
        el.removeAttribute("aria-expanded");
        el.removeAttribute("aria-label");
        if (el.classList.contains("insight-card-full")) {
          el.removeAttribute("tabindex");
          el.removeAttribute("role");
        }
      }
    });
  }

  async function toggleCard(card) {
    if (!card.classList.contains("is-truncated") && !cardIsTruncated(card)) return;
    if (card.classList.contains("is-expanded")) collapseCard(card);
    else await expandCard(card);
  }

  async function nativeShare(slug, title) {
    const url = insightUrl(slug);
    try {
      await navigator.share({ title: title || document.title, url });
    } catch (err) {
      if (err && err.name === "AbortError") return;
      await copyText(url);
      announce(labels().copied);
    }
  }

  function hostTitle(host) {
    const titleEl =
      host.querySelector(".insight-card-title:not([hidden]), .insight-article-header h1:not([hidden])") ||
      host.querySelector(".insight-card-title, h1");
    return titleEl ? titleEl.textContent.trim() : "";
  }

  function onShareClick(button) {
    const wrap = button.closest(".insight-share-wrap");
    const host = button.closest(".insight-card, .insight-article");
    const slug = button.dataset.slug || host?.dataset.slug;
    if (!slug || !wrap) return;
    if (preferNativeShare()) {
      nativeShare(slug, host ? hostTitle(host) : "");
      return;
    }
    const menu = wrap.querySelector(".insight-share-menu");
    if (!menu) return;
    const same = openMenu && openMenu.menu === menu;
    closeMenu();
    if (same) return;
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    openMenu = { menu, button, wrap };
    const first = menu.querySelector("[role='menuitem']");
    if (first) first.focus();
  }

  async function onMenuAction(action, slug, hintEl) {
    const L = labels();
    await copyText(insightUrl(slug));
    const message = action === "wechat" ? L.wechatHint : L.copied;
    announce(message);
    if (hintEl) {
      hintEl.hidden = false;
      hintEl.textContent = message;
    }
  }

  function enhanceCard(card) {
    const slug = card.dataset.slug;
    if (!slug) return;
    markExpandable(card);
    ensureShare(card, slug);
  }

  function enhanceArticle() {
    const article = document.querySelector(".insight-article");
    if (!article) return;
    const match = window.location.pathname.match(/^\/insights\/([^/]+)\/?$/);
    const slug = article.dataset.slug || (match ? decodeURIComponent(match[1]) : "");
    if (!slug || slug === "insights") return;
    article.dataset.slug = slug;
    ensureShare(article, slug);
  }

  function refresh(lang) {
    activeLang = lang === "en" ? "en" : "zh";
    document.querySelectorAll(".insight-card[data-slug]").forEach((card) => {
      const wasExpanded = card.classList.contains("is-expanded");
      enhanceCard(card);
      if (wasExpanded) expandCard(card);
    });
    enhanceArticle();
    closeMenu();
  }

  function onDocumentClick(event) {
    const shareBtn = event.target.closest(".insight-share");
    if (shareBtn) {
      event.preventDefault();
      event.stopPropagation();
      onShareClick(shareBtn);
      return;
    }
    const menuItem = event.target.closest(".insight-share-menu [data-share-action]");
    if (menuItem) {
      event.preventDefault();
      const wrap = menuItem.closest(".insight-share-wrap");
      const slug = wrap && wrap.querySelector(".insight-share") && wrap.querySelector(".insight-share").dataset.slug;
      const hint = wrap && wrap.querySelector(".insight-share-hint");
      if (slug) onMenuAction(menuItem.getAttribute("data-share-action"), slug, hint);
      return;
    }
    if (openMenu && !event.target.closest(".insight-share-wrap")) closeMenu();

    const expandTarget = event.target.closest("[data-insight-expand]");
    if (!expandTarget) return;
    const card = expandTarget.closest(".insight-card");
    if (!card) return;
    event.preventDefault();
    toggleCard(card);
  }

  function onDocumentKey(event) {
    if (event.key === "Escape" && openMenu) {
      const btn = openMenu.button;
      closeMenu();
      btn.focus();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const full = event.target.closest(".insight-card-full[data-insight-expand]");
    if (!full) return;
    const card = full.closest(".insight-card");
    if (!card) return;
    event.preventDefault();
    toggleCard(card);
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onDocumentKey);
  }

  function init(options) {
    if (options && typeof options.getLang === "function") getLang = options.getLang;
    activeLang = getLang() === "en" ? "en" : "zh";
    bind();
    refresh(activeLang);
  }

  global.InsightsUI = {
    init,
    refresh,
    insightUrl,
    isTruncatedText,
  };
})(window);
