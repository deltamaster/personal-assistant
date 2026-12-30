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
      hint: "点击正文展开全文",
      collapseHint: "点击正文收起",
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
      hint: "Click the text to read the full note",
      collapseHint: "Click the text to collapse",
    },
  };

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

  function visibleFull(card) {
    const nodes = [...card.querySelectorAll(".insight-card-full")];
    return nodes.find((node) => !node.hidden) || nodes[0] || null;
  }

  function cardHasFullText(card) {
    const full = visibleFull(card);
    return Boolean(full && String(full.textContent || "").trim());
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  function setRegionMotion(region, open, animate) {
    if (!region) return;
    const reduce = !animate || prefersReducedMotion();
    region.style.transition = reduce ? "none" : "";
    if (open) {
      region.style.maxHeight = `${Math.max(region.scrollHeight, 0)}px`;
      region.style.opacity = "1";
      if (reduce) {
        region.style.maxHeight = "none";
      } else {
        const done = (event) => {
          if (event && event.target !== region) return;
          if (region.style.maxHeight !== "0px") region.style.maxHeight = "none";
          region.removeEventListener("transitionend", done);
        };
        region.addEventListener("transitionend", done);
      }
      return;
    }
    const current = region.style.maxHeight;
    if (!current || current === "none") {
      region.style.maxHeight = `${Math.max(region.scrollHeight, region.offsetHeight, 0)}px`;
      void region.offsetHeight;
    }
    region.style.maxHeight = "0px";
    region.style.opacity = "0";
  }

  function ensureHint(card) {
    const copy = card.querySelector(".insight-card-copy");
    const expand = card.querySelector(".insight-card-expand");
    if (!copy) return;
    const truncated = cardIsTruncated(card) && cardHasFullText(card);
    const expanded = card.classList.contains("is-expanded");
    copy.querySelectorAll(".insight-expand-hint").forEach((el) => {
      el.hidden = !truncated || expanded;
    });
    if (!truncated) {
      if (expand) {
        expand.querySelectorAll(".insight-collapse-hint").forEach((el) => {
          el.hidden = true;
        });
      }
      return;
    }
    let hint =
      copy.querySelector(".insight-expand-hint:not(.lang-zh):not(.lang-en)") ||
      copy.querySelector(".insight-expand-hint:not([hidden])") ||
      copy.querySelector(".insight-expand-hint");
    if (!hint) {
      hint = document.createElement("p");
      hint.className = "insight-expand-hint";
      copy.appendChild(hint);
    }
    hint.hidden = expanded;
    hint.textContent = labels().hint;
    if (!expand) return;
    let collapseHint = expand.querySelector(".insight-collapse-hint");
    if (!collapseHint) {
      collapseHint = document.createElement("p");
      collapseHint.className = "insight-collapse-hint";
      expand.appendChild(collapseHint);
    }
    collapseHint.hidden = !expanded;
    collapseHint.textContent = labels().collapseHint;
  }

  function setExpandedFlag(card, on, animate) {
    card.classList.toggle("is-expanded", on);
    card.querySelectorAll("[data-insight-expand]").forEach((el) => {
      el.setAttribute("aria-expanded", String(on));
      el.setAttribute("aria-label", on ? labels().collapse : labels().expand);
    });
    const expand = card.querySelector(".insight-card-expand");
    const copy = card.querySelector(".insight-card-copy");
    if (expand) expand.setAttribute("aria-hidden", on ? "false" : "true");
    ensureHint(card);
    setRegionMotion(copy, !on, animate);
    setRegionMotion(expand, on, animate);
  }

  function expandCard(card, animate) {
    if (!cardHasFullText(card)) return;
    setExpandedFlag(card, true, animate !== false);
    markExpandable(card);
  }

  function collapseCard(card, animate) {
    setExpandedFlag(card, false, animate !== false);
    markExpandable(card);
  }

  function markExpandable(card) {
    const truncated = cardIsTruncated(card) && cardHasFullText(card);
    card.classList.toggle("is-truncated", truncated);
    card.querySelectorAll(".insight-card-heading").forEach((el) => {
      el.removeAttribute("data-insight-expand");
      el.removeAttribute("aria-expanded");
      el.removeAttribute("aria-label");
    });
    card.querySelectorAll(".insight-card-copy, .insight-card-expand, .insight-card-full").forEach((el) => {
      if (truncated) {
        el.setAttribute("data-insight-expand", "true");
        el.setAttribute("aria-expanded", card.classList.contains("is-expanded") ? "true" : "false");
        el.setAttribute("tabindex", "0");
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", card.classList.contains("is-expanded") ? labels().collapse : labels().expand);
      } else {
        el.removeAttribute("data-insight-expand");
        el.removeAttribute("aria-expanded");
        el.removeAttribute("aria-label");
        el.removeAttribute("tabindex");
        el.removeAttribute("role");
      }
    });
    ensureHint(card);
  }

  function toggleCard(card) {
    if (!card.classList.contains("is-truncated") && !(cardIsTruncated(card) && cardHasFullText(card))) return;
    if (card.classList.contains("is-expanded")) collapseCard(card);
    else expandCard(card);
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
    if (card.classList.contains("is-expanded") && cardHasFullText(card)) setExpandedFlag(card, true, false);
    else setExpandedFlag(card, false, false);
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
      if (wasExpanded && cardHasFullText(card)) expandCard(card, false);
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

    const bodyTarget = event.target.closest(
      ".insight-card-copy, .insight-card-expand, .insight-card-full, .insight-expand-hint, .insight-collapse-hint"
    );
    if (!bodyTarget) return;
    const card = bodyTarget.closest(".insight-card");
    if (!card) return;
    const link = event.target.closest("a");
    if (link && card.contains(link) && !link.classList.contains("insight-card-heading")) return;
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
    const body = event.target.closest(
      ".insight-card-copy[data-insight-expand], .insight-card-expand[data-insight-expand], .insight-card-full[data-insight-expand]"
    );
    if (!body) return;
    const card = body.closest(".insight-card");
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
