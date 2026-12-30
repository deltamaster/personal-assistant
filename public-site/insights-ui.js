(function (global) {
  const COPY = {
    zh: {
      share: "分享",
      shareAria: "分享这篇洞见",
      copy: "复制链接",
      copied: "已复制",
      linkedin: "LinkedIn",
      x: "X",
      facebook: "Facebook",
      weibo: "微博",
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
      x: "X",
      facebook: "Facebook",
      weibo: "Weibo",
      wechat: "WeChat",
      wechatHint: "Link copied. Paste it into WeChat or Moments.",
      expand: "Show full note",
      collapse: "Show less",
    },
  };

  const SHARE_MENU_ITEMS = [
    { kind: "link", id: "linkedin" },
    { kind: "link", id: "x" },
    { kind: "link", id: "facebook" },
    { kind: "link", id: "weibo" },
    { kind: "button", action: "copy" },
    { kind: "button", action: "wechat" },
  ];

  let openMenu = null;
  let tooltipTimer = null;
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
    const url = new URL(`/insights/${encodeURIComponent(slug)}/`, window.location.origin);
    if (activeLang === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    return url.href;
  }

  function isTruncatedText(value) {
    const t = String(value || "").trim();
    return /…\s*$/.test(t) || /\.{3}\s*$/.test(t);
  }

  function excerptEndsEllipsis(excerpt) {
    return Boolean(excerpt && isTruncatedText(excerpt.textContent));
  }

  function fullBodyPlain(card) {
    const full = visibleFull(card);
    if (!full) return "";
    let text = normalizePlain(full);
    if (full.querySelector(".fallback-hint")) {
      text = text.replace(/^Original\s*/i, "").replace(/^原文\s*/, "").trim();
    }
    return text;
  }

  function excerptBodyPlain(card) {
    const excerpt = visibleExcerpt(card);
    return excerpt ? normalizePlain(excerpt) : "";
  }

  function noteTextsMatch(excerptPlain, fullPlain) {
    if (!excerptPlain || !fullPlain) return false;
    if (excerptPlain === fullPlain) return true;
    const excerptCore = excerptPlain.replace(/…\s*$|\.{3}\s*$/u, "").trim();
    const fullCore = fullPlain.replace(/[.!?]\s*$/u, "").trim();
    return excerptCore === fullCore;
  }

  function plainNoteVisibleInExcerpt(excerptPlain, fullPlain) {
    if (!excerptPlain || !fullPlain) return false;
    if (noteTextsMatch(excerptPlain, fullPlain)) return true;
    const soften = (s) =>
      s
        .toLowerCase()
        .replace(/[\s\-–—]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    return soften(excerptPlain) === soften(fullPlain);
  }

  function inlineCodeMissingFromExcerpt(excerpt, full) {
    if (!excerpt || !full) return false;
    const excerptText = normalizePlain(excerpt);
    return [...full.querySelectorAll("code")].some((code) => {
      const value = normalizePlain(code);
      return value.length > 0 && !excerptText.includes(value);
    });
  }

  function fullHasStructuralMarkdown(full) {
    if (!full) return false;
    return Boolean(full.querySelector("pre, h1, h2, h3, h4, ul, ol, blockquote, table"));
  }

  function normalizePlain(el) {
    return String(el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function measureVisibleCopyHeight(card) {
    const copy = card.querySelector(".insight-card-copy");
    const excerpt = visibleExcerpt(card);
    if (!copy) return 0;
    const wasHidden = copy.hidden;
    copy.hidden = false;
    const top = visibleTextTop(excerpt || copy);
    const bottom = visibleTextBottom(excerpt || copy);
    const height = top && bottom ? Math.ceil(bottom - top) : Math.ceil(copy.scrollHeight);
    copy.hidden = wasHidden;
    return height;
  }

  function measureFullBodyHeight(card) {
    const expand = card.querySelector(".insight-card-expand");
    const full = visibleFull(card);
    if (!expand || !full) return 0;
    const state = {
      expandHidden: expand.hidden,
      expandMax: expand.style.maxHeight,
      expandHeight: expand.style.height,
      expandOverflow: expand.style.overflow,
    };
    expand.hidden = false;
    full.hidden = false;
    expand.style.maxHeight = "none";
    expand.style.height = "auto";
    expand.style.overflow = "visible";
    void full.offsetHeight;
    const top = visibleTextTop(full);
    const bottom = visibleTextBottom(full);
    const height =
      top && bottom
        ? Math.ceil(bottom - top)
        : Math.ceil(Math.max(full.scrollHeight, full.getBoundingClientRect().height));
    expand.hidden = state.expandHidden;
    expand.style.maxHeight = state.expandMax;
    expand.style.height = state.expandHeight;
    expand.style.overflow = state.expandOverflow;
    return height;
  }

  function visibleTextBottom(node) {
    const lines = lineRects(node);
    if (!lines.length) return 0;
    return lines[lines.length - 1].bottom;
  }

  function visibleTextTop(node) {
    const lines = lineRects(node);
    if (!lines.length) return 0;
    return lines[0].top;
  }

  function cardNeedsExpansion(card) {
    if (!cardHasFullText(card)) return false;
    if (!card.querySelector(".insight-card-expand")) return false;
    const full = visibleFull(card);
    const excerpt = visibleExcerpt(card);
    if (!full) return false;

    const excerptPlain = excerptBodyPlain(card);
    const fullPlain = fullBodyPlain(card);

    if (full.querySelector(".fallback-hint")) return false;

    if (fullHasStructuralMarkdown(full)) return true;

    if (excerptEndsEllipsis(excerpt)) return true;

    if (inlineCodeMissingFromExcerpt(excerpt, full)) return true;

    if (plainNoteVisibleInExcerpt(excerptPlain, fullPlain)) return false;

    if (excerptPlain && fullPlain) {
      const stem = excerptPlain.replace(/…\s*$|\.{3}\s*$/u, "").trim();
      if (stem && fullPlain.startsWith(stem) && fullPlain.length > stem.length) {
        const tail = fullPlain.slice(stem.length)
          .replace(/^[\s.,;:!?'"，。；：、\-–—]+/u, "")
          .trim();
        if (tail.length > 0) return true;
      }
    }

    const copyHeight = measureVisibleCopyHeight(card);
    const fullHeight = measureFullBodyHeight(card);

    if (fullHeight > 0 && fullHeight <= copyHeight + 3) return false;

    if (noteTextsMatch(excerptPlain, fullPlain)) return false;

    return fullHeight > copyHeight + 3;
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

  function shareLinkFor(id, slug) {
    const encoded = encodeURIComponent(insightUrl(slug));
    switch (id) {
      case "linkedin":
        return `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`;
      case "x":
        return `https://twitter.com/intent/tweet?url=${encoded}`;
      case "facebook":
        return `https://www.facebook.com/sharer/sharer.php?u=${encoded}`;
      case "weibo":
        return `https://service.weibo.com/share/share.php?url=${encoded}`;
      default:
        return "";
    }
  }

  function shareMenuItemMarkup(item, slug) {
    const L = labels();
    if (item.kind === "link") {
      const label = L[item.id] || item.id;
      const href = shareLinkFor(item.id, slug);
      return `<a class="insight-share-item" role="menuitem" href="${href}" target="_blank" rel="noopener noreferrer" data-share-network="${item.id}">${label}</a>`;
    }
    const label = item.action === "wechat" ? L.wechat : L.copy;
    return `<button type="button" class="insight-share-item" role="menuitem" data-share-action="${item.action}">${label}</button>`;
  }

  function renderShareMenu(menu, slug) {
    menu.innerHTML = SHARE_MENU_ITEMS.map((item) => shareMenuItemMarkup(item, slug)).join("");
  }

  function menuHtml(slug) {
    const items = SHARE_MENU_ITEMS.map((item) => shareMenuItemMarkup(item, slug)).join("");
    return `<div class="insight-share-menu" role="menu" hidden>${items}</div>`;
  }

  function showShareTooltip(wrap, message) {
    let tip = wrap.querySelector(".insight-share-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "insight-share-tooltip";
      tip.setAttribute("role", "status");
      wrap.appendChild(tip);
    }
    if (tooltipTimer) {
      window.clearTimeout(tooltipTimer);
      tooltipTimer = null;
    }
    tip.textContent = message;
    tip.classList.remove("is-visible", "is-fading");
    void tip.offsetWidth;
    tip.classList.add("is-visible");
    const reduce = prefersReducedMotion();
    const visibleMs = reduce ? 1400 : 2200;
    const fadeMs = reduce ? 0 : 380;
    tooltipTimer = window.setTimeout(() => {
      tooltipTimer = null;
      if (fadeMs <= 0) {
        tip.classList.remove("is-visible");
        tip.textContent = "";
        return;
      }
      tip.classList.add("is-fading");
      window.setTimeout(() => {
        tip.classList.remove("is-visible", "is-fading");
        tip.textContent = "";
      }, fadeMs);
    }, visibleMs);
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
    wrap.querySelector(".insight-share-hint")?.remove();
    const existingMenu = wrap.querySelector(".insight-share-menu");
    if (preferNativeShare()) {
      if (existingMenu) existingMenu.remove();
      return;
    }
    if (!existingMenu) {
      wrap.insertAdjacentHTML("beforeend", menuHtml(slug));
      return;
    }
    const wasHidden = existingMenu.hidden;
    renderShareMenu(existingMenu, slug);
    existingMenu.hidden = wasHidden;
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
    const target = expanded ? Math.max(full, clip) : Math.max(clip, 1);
    if (reduce) {
      expand.style.height = `${target}px`;
      expand.style.maxHeight = `${target}px`;
      return;
    }
    const current = expand.getBoundingClientRect().height;
    expand.style.height = `${Math.max(current, 1)}px`;
    expand.style.maxHeight = `${Math.max(current, 1)}px`;
    void expand.offsetHeight;
    expand.style.height = `${target}px`;
    expand.style.maxHeight = `${target}px`;
  }

  function ensureCue(card) {
    const truncated = cardNeedsExpansion(card);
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
    const truncated = cardNeedsExpansion(card);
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
    const truncated = cardNeedsExpansion(card);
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
    if (!card.classList.contains("is-truncated") && !cardNeedsExpansion(card)) return;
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

  async function onMenuAction(action, slug, wrap) {
    const L = labels();
    await copyText(insightUrl(slug));
    announce(L.copied);
    closeMenu();
    if (wrap) showShareTooltip(wrap, L.copied);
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
      if (slug) onMenuAction(menuItem.getAttribute("data-share-action"), slug, wrap);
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
    document.querySelectorAll(".insight-card[data-slug]").forEach((card) => {
      const wasExpanded = card.classList.contains("is-expanded");
      card.dataset.insightClip = "";
      markExpandable(card);
      if (!cardNeedsExpansion(card)) {
        setExpandedFlag(card, false, false);
        return;
      }
      setExpandedFlag(card, wasExpanded, false);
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
