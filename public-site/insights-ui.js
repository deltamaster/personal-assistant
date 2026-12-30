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

  const CUE_HTML =
    '<span class="insight-expand-cue-bar" aria-hidden="true"></span>' +
    '<svg class="insight-expand-cue-arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
    '<path d="M3.2 5.6 8 10.4l4.8-4.8"></path>' +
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

  function visibleExcerpt(card) {
    const excerpts = [...card.querySelectorAll(".insight-card-excerpt")];
    return excerpts.find((node) => !node.hidden) || excerpts[0] || null;
  }

  function lineHeightOf(node) {
    if (!node) return 27;
    const style = window.getComputedStyle(node);
    const line = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(line) && line > 0) return line;
    const size = Number.parseFloat(style.fontSize);
    return Number.isFinite(size) && size > 0 ? size * 1.7 : 27;
  }

  function lineRects(node) {
    if (!node) return [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const lines = [];
    while (walker.nextNode()) {
      const textNode = walker.currentNode;
      if (!String(textNode.nodeValue || "").trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      for (const rect of range.getClientRects()) {
        if (rect.width < 1 || rect.height < 2) continue;
        const existing = lines.find((line) => Math.abs(line.top - rect.top) < 2);
        if (existing) {
          existing.top = Math.min(existing.top, rect.top);
          existing.bottom = Math.max(existing.bottom, rect.bottom);
        } else {
          lines.push({ top: rect.top, bottom: rect.bottom });
        }
      }
    }
    lines.sort((a, b) => a.top - b.top);
    return lines;
  }

  function excerptLineCount(card) {
    const copy = card.querySelector(".insight-card-copy");
    const excerpt = visibleExcerpt(card);
    const copyWasHidden = Boolean(copy?.hidden);
    if (copy) copy.hidden = false;
    const count = Math.max(1, lineRects(excerpt || copy).length);
    if (copy) copy.hidden = copyWasHidden;
    return count;
  }

  function measureCollapsedClip(card) {
    const expand = card.querySelector(".insight-card-expand");
    const full = visibleFull(card);
    if (!expand || !full) return 48;
    const linesWanted = excerptLineCount(card);
    const previousMax = expand.style.maxHeight;
    const previousOverflow = expand.style.overflow;
    expand.style.maxHeight = "none";
    expand.style.overflow = "visible";
    const boxes = lineRects(full);
    const expandTop = expand.getBoundingClientRect().top;
    const line = lineHeightOf(full);
    const fullHeight = Math.ceil(Math.max(full.scrollHeight, expand.scrollHeight));
    expand.style.maxHeight = previousMax;
    expand.style.overflow = previousOverflow;
    if (!boxes.length) return Math.ceil(line);
    const index = Math.min(linesWanted, boxes.length) - 1;
    const last = boxes[index];
    const lineBoxBottom = Math.max(last.bottom, last.top + line);
    let clip = Math.ceil(lineBoxBottom - expandTop + 1);
    const next = boxes[index + 1];
    if (next) {
      const nextGlyphTop = next.top - expandTop;
      if (clip > nextGlyphTop - 1) clip = Math.max(Math.ceil(last.bottom - expandTop + 1), Math.floor(nextGlyphTop - 1));
    }
    return Math.min(Math.max(clip, Math.ceil(last.bottom - expandTop + 1)), fullHeight || clip);
  }

  function collapsedClip(card) {
    const stored = Number(card.dataset.insightClip || 0);
    if (stored > 0 && card.dataset.insightClipWidth === String(card.clientWidth)) return stored;
    const clip = measureCollapsedClip(card);
    card.dataset.insightClip = String(clip);
    card.dataset.insightClipWidth = String(card.clientWidth);
    return clip;
  }

  function setExpandClip(card, expanded, animate) {
    const expand = card.querySelector(".insight-card-expand");
    if (!expand) return;
    const reduce = !animate || prefersReducedMotion();
    const clip = collapsedClip(card);
    const full = Math.ceil(expand.scrollHeight);
    expand.style.transition = reduce ? "none" : "";
    expand.style.opacity = "1";
    expand.style.overflow = "hidden";
    if (expanded) {
      if (reduce) {
        expand.style.maxHeight = `${Math.max(full, clip)}px`;
        return;
      }
      expand.style.maxHeight = `${Math.max(clip, 1)}px`;
      void expand.offsetHeight;
      expand.style.maxHeight = `${Math.max(full, clip)}px`;
      return;
    }
    if (expand.style.maxHeight === "none" || !expand.style.maxHeight) {
      expand.style.maxHeight = `${Math.max(full, clip)}px`;
      void expand.offsetHeight;
    }
    expand.style.maxHeight = `${Math.max(clip, 1)}px`;
  }

  function ensureCue(card) {
    const truncated = cardIsTruncated(card) && cardHasFullText(card);
    let cue = card.querySelector(".insight-expand-cue");
    card.querySelectorAll(".insight-expand-hint, .insight-collapse-hint").forEach((el) => el.remove());
    if (!truncated) {
      if (cue) cue.remove();
      return;
    }
    if (!cue) {
      cue = document.createElement("div");
      cue.className = "insight-expand-cue";
      cue.setAttribute("aria-hidden", "true");
      cue.innerHTML = CUE_HTML;
      const expand = card.querySelector(".insight-card-expand");
      if (expand && expand.parentNode) expand.parentNode.insertBefore(cue, expand.nextSibling);
      else card.appendChild(cue);
    }
    cue.classList.toggle("is-open", card.classList.contains("is-expanded"));
  }

  function setExpandedFlag(card, on, animate) {
    const expand = card.querySelector(".insight-card-expand");
    const copy = card.querySelector(".insight-card-copy");
    const truncated = cardIsTruncated(card) && cardHasFullText(card);
    card.classList.toggle("is-truncated", truncated);
    card.classList.toggle("is-expanded", Boolean(truncated && on));
    card.querySelectorAll("[data-insight-expand]").forEach((el) => {
      el.setAttribute("aria-expanded", String(Boolean(truncated && on)));
      el.setAttribute("aria-label", truncated && on ? labels().collapse : labels().expand);
    });
    if (truncated) {
      if (copy) copy.hidden = false;
      if (!on || !card.dataset.insightClip) {
        card.dataset.insightClip = "";
        collapsedClip(card);
      }
      if (copy) copy.hidden = true;
      if (expand) {
        expand.hidden = false;
        expand.setAttribute("aria-hidden", "false");
      }
      setExpandClip(card, Boolean(on), animate);
    } else {
      if (copy) copy.hidden = false;
      if (expand) {
        expand.hidden = true;
        expand.setAttribute("aria-hidden", "true");
        expand.style.maxHeight = "0px";
        expand.style.opacity = "1";
      }
    }
    ensureCue(card);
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
    ensureCue(card);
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
      ".insight-card-copy, .insight-card-expand, .insight-card-full, .insight-expand-cue"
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

  function reclipCollapsedCards() {
    document.querySelectorAll(".insight-card.is-truncated:not(.is-expanded)").forEach((card) => {
      card.dataset.insightClip = "";
      const copy = card.querySelector(".insight-card-copy");
      if (copy) copy.hidden = false;
      collapsedClip(card);
      if (copy) copy.hidden = true;
      setExpandClip(card, false, false);
    });
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onDocumentKey);
    window.addEventListener("resize", reclipCollapsedCards);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => reclipCollapsedCards()).catch(() => {});
    }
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
