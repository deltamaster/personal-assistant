(function () {
  const t = window.GameStrings.t;
  const logic = window.GameLogic;
  const canvas = document.getElementById("canvas");
  const world = document.getElementById("world");
  const nodesEl = document.getElementById("nodes");
  const wiresEl = document.getElementById("wires");
  const packetsEl = document.getElementById("packets");
  const pcBox = document.getElementById("pc-box");
  const palette = document.getElementById("palette");
  const paletteList = document.getElementById("palette-list");
  const inspector = document.getElementById("inspector");
  const inspectorBody = document.getElementById("inspector-body");
  const banner = document.getElementById("banner");
  const saveNote = document.getElementById("save-note");
  const runBtn = document.getElementById("run-btn");
  const resetBtn = document.getElementById("reset-btn");
  const runStatus = document.getElementById("run-status");
  const runHud = document.getElementById("run-hud");
  const resultEl = document.getElementById("result");
  const reviewAgain = document.getElementById("review-again");
  let lastSim = null;

  const ICONS = {
    visitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="3"/><path d="M5 19c1.5-3 4-4.5 7-4.5S17.5 16 19 19"/></svg>',
    ddns: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.8 2.5 13.2 0 16M12 4c-2.5 2.8-2.5 13.2 0 16"/></svg>',
    publicIp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="6" width="16" height="12"/><path d="M8 12h8"/></svg>',
    ont: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="8" width="18" height="9"/><path d="M7 8V5m10 3V5M8 12.5h2m4 0h2"/></svg>',
    oldPc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="12"/><path d="M8 20h8M12 16v4"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="5" width="16" height="14"/><path d="M4 9h16M8 13h8"/></svg>',
    firewall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/></svg>',
    https: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="11" width="12" height="9"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/></svg>',
    backup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v10c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/></svg>',
    ddnsClient: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12a8 8 0 0 1 13.5-5.8L20 8"/><path d="M20 12a8 8 0 0 1-13.5 5.8L4 16"/><path d="M20 4v4h-4M4 20v-4h4"/></svg>',
  };

  let storage = null;
  try {
    storage = window.localStorage;
    storage.getItem(logic.SAVE_KEY);
  } catch (err) {
    storage = null;
  }

  const loaded = logic.loadSave(storage);
  let state = loaded.state;
  let persisted = loaded.persisted;
  let connectFromPointer = false;
  let connectFrom = null;
  let wirePreview = null;
  let running = false;
  let lastFlags = {};
  let selectedWire = null;
  let packetGen = 0;
  const desktop = () => window.matchMedia("(min-width: 901px)").matches;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  saveNote.textContent = persisted ? t("save.ok") : t("save.memory");
  if (desktop()) palette.hidden = false;

  function persist() {
    persisted = logic.writeSave(storage, state);
    saveNote.textContent = persisted ? t("save.ok") : t("save.memory");
  }

  let bannerTimer = 0;
  function showBanner(text, bad) {
    window.clearTimeout(bannerTimer);
    banner.hidden = !text;
    banner.textContent = text || "";
    banner.style.borderColor = bad ? "var(--magenta)" : "var(--cyan)";
    if (text) bannerTimer = window.setTimeout(() => { banner.hidden = true; }, 3000);
  }

  const WORLD = { w: 920, h: 620 };
  state = keepPcHome(state);
  persisted = persisted && logic.writeSave(storage, state);
  const view = { x: 0, y: 0, scale: 1 };

  function applyView() {
    world.style.transform = "translate(" + view.x + "px, " + view.y + "px) scale(" + view.scale + ")";
  }

  function fitView() {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const fit = Math.min(cw / WORLD.w, ch / WORLD.h);
    // Phones start closer in, otherwise icons shrink too far to tap; pan shows the rest.
    view.scale = cw < 700 ? Math.max(fit, 0.78) : fit;
    // Phones cannot fit the world at a tappable scale; start on the visitor side so the request path is on screen.
    view.x = cw < 700 ? 12 : (cw - WORLD.w * view.scale) / 2;
    view.y = (ch - WORLD.h * view.scale) / 2;
    applyView();
  }

  function zoomAt(clientX, clientY, nextScale) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(0.35, Math.min(2.4, nextScale));
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const wx = (px - view.x) / view.scale;
    const wy = (py - view.y) / view.scale;
    view.scale = scale;
    view.x = px - wx * scale;
    view.y = py - wy * scale;
    applyView();
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left - view.x) / view.scale;
    const y = (event.clientY - rect.top - view.y) / view.scale;
    return {
      x: (x / WORLD.w) * 100,
      y: (y / WORLD.h) * 100,
    };
  }

  function pcRect() {
    const pos = state.positions.oldPc || logic.DEFAULT_POSITIONS.oldPc;
    return { x: pos.x, y: pos.y, w: 32, h: 62 };
  }

  // 家里 is the magenta box: left 40% of the world, inset 8px on the other sides.
  function homeRect() {
    const insetX = (8 / WORLD.w) * 100;
    const insetY = (8 / WORLD.h) * 100;
    return { x: 40, y: insetY, w: 100 - 40 - insetX, h: 100 - insetY * 2 };
  }

  function clampPc(pos) {
    const home = homeRect();
    const box = { w: 32, h: 62 };
    return {
      x: Math.max(home.x, Math.min(home.x + home.w - box.w, pos.x)),
      y: Math.max(home.y, Math.min(home.y + home.h - box.h, pos.y)),
    };
  }

  function keepPcHome(nextState) {
    const cur = nextState.positions.oldPc || logic.DEFAULT_POSITIONS.oldPc;
    const next = clampPc(cur);
    if (next.x === cur.x && next.y === cur.y) return nextState;
    const dx = next.x - cur.x;
    const dy = next.y - cur.y;
    const positions = { ...nextState.positions, oldPc: next };
    ["web"].concat(nextState.placed.filter((item) => logic.PC_HOSTED.includes(item))).forEach((child) => {
      const at = positions[child] || logic.DEFAULT_POSITIONS[child];
      positions[child] = { x: at.x + dx, y: at.y + dy };
    });
    return { ...nextState, positions };
  }

  function insidePc(pos) {
    const box = pcRect();
    return pos.x >= box.x && pos.x <= box.x + box.w - 6 && pos.y >= box.y + 6 && pos.y <= box.y + box.h - 8;
  }

  function nodeCenter(id) {
    const el = nodesEl.querySelector('[data-id="' + id + '"]');
    if (!el) return null;
    return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 };
  }

  function renderPcBox() {
    const box = pcRect();
    pcBox.style.left = box.x + "%";
    pcBox.style.top = box.y + "%";
    pcBox.style.width = box.w + "%";
    pcBox.style.height = box.h + "%";
  }

  function renderPalette() {
    paletteList.innerHTML = "";
    logic.PLACEABLE.forEach((id) => {
      const placed = state.placed.includes(id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (placed ? " is-placed" : "");
      btn.dataset.id = id;
      btn.disabled = placed;
      btn.innerHTML = ICONS[id] + "<span></span>";
      btn.querySelector("span").textContent = t("comp." + id + ".name");
      btn.addEventListener("pointerdown", (event) => startPaletteDrag(event, id));
      paletteList.appendChild(btn);
    });
  }

  function renderNodes() {
    nodesEl.innerHTML = "";
    logic.presentIds(state.placed).forEach((id) => {
      if (id === "oldPc") return;
      const pos = state.positions[id] || logic.DEFAULT_POSITIONS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "node" + (logic.isSoftware(id) ? " is-soft" : "") + (logic.FIXED.includes(id) ? " is-fixed" : "");
      btn.style.left = pos.x + "%";
      btn.style.top = pos.y + "%";
      btn.dataset.id = id;
      btn.title = t("comp." + id + ".name");
      btn.setAttribute("aria-label", t("comp." + id + ".name"));
      if (state.selectedId === id) btn.classList.add("is-selected");
      if (lastFlags.compromised && (id === "web" || id === "oldPc")) btn.classList.add("is-bad");
      if (lastFlags.diskDead && id === "web") btn.classList.add("is-bad");
      if (lastFlags.powerDown && (id === "web" || id === "ont")) btn.classList.add("is-bad");
      if (lastFlags.dnsBroken && id === "ddns") btn.classList.add("is-bad");
      btn.innerHTML = ICONS[id] + '<i class="port" data-port="' + id + '"></i>';
      if (state.selectedId === id && logic.PLACEABLE.includes(id)) {
        const close = document.createElement("i");
        close.className = "kill";
        close.dataset.kill = id;
        close.textContent = "×";
        btn.appendChild(close);
      }
      btn.addEventListener("pointerdown", (event) => startNodePointer(event, id));
      btn.addEventListener("click", (event) => onNodeClick(event, id));
      btn.addEventListener("contextmenu", (event) => openMenu(event, id));
      nodesEl.appendChild(btn);
    });
    const pc = state.positions.oldPc;
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "node";
    handle.style.left = pc.x + "%";
    handle.style.top = pc.y + 8 + "%";
    handle.dataset.id = "oldPc";
    handle.title = t("comp.oldPc.name");
    handle.setAttribute("aria-label", t("comp.oldPc.name"));
    if (state.selectedId === "oldPc") handle.classList.add("is-selected");
    if (lastFlags.powerDown || lastFlags.diskDead) handle.classList.add("is-bad");
    handle.innerHTML = ICONS.oldPc;
    handle.addEventListener("pointerdown", (event) => startNodePointer(event, "oldPc"));
    handle.addEventListener("click", (event) => onNodeClick(event, "oldPc"));
    handle.addEventListener("contextmenu", (event) => openMenu(event, "oldPc"));
    nodesEl.appendChild(handle);
  }

  const menu = document.getElementById("ctx-menu");

  function openMenu(event, id) {
    event.preventDefault();
    event.stopPropagation();
    menu.innerHTML = "";
    const cut = document.createElement("button");
    cut.type = "button";
    cut.textContent = t("menu.cutAll");
    cut.addEventListener("click", () => {
      state = logic.clearConnections(state, id);
      persist();
      hideMenu();
      showBanner(t("banner.cut"), false);
      render();
    });
    menu.appendChild(cut);
    if (logic.PLACEABLE.includes(id) && state.placed.includes(id)) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = t("menu.remove");
      remove.addEventListener("click", () => {
        state = logic.removeComponent(state, id);
        persist();
        hideMenu();
        render();
      });
      menu.appendChild(remove);
    }
    menu.hidden = false;
    const x = Math.min(event.clientX, window.innerWidth - 180);
    const y = Math.min(event.clientY, window.innerHeight - 90);
    menu.style.left = Math.max(8, x) + "px";
    menu.style.top = Math.max(8, y) + "px";
  }

  function hideMenu() {
    menu.hidden = true;
  }

  // Ports stick out past the node box and wires cross over nodes, so fall back to
  // the nearest node within a few pixels of the release point.
  function nodeAt(x, y) {
    const target = document.elementFromPoint(x, y);
    const direct = target && target.closest("[data-id]");
    if (direct && nodesEl.contains(direct)) return direct;
    let best = null;
    let bestDist = 28;
    nodesEl.querySelectorAll("[data-id]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = el;
      }
    });
    return best;
  }

  function renderTimeline(sim, upto) {
    const box = document.getElementById("timeline");
    const track = document.getElementById("timeline-track");
    const events = document.getElementById("timeline-events");
    if (!sim) {
      box.hidden = true;
      return;
    }
    const shown = upto == null ? sim.frames.length : upto;
    box.hidden = false;
    track.innerHTML = "";
    for (let i = 0; i < sim.frames.length; i += 1) {
      const cell = document.createElement("i");
      if (i >= shown) cell.className = "pending";
      else {
        const down = sim.frames[i].fail > 0;
        cell.className = down ? "down" : "up";
        cell.title = sim.frames[i].tick + " · " + (down ? t("timeline.down") : t("timeline.up"));
      }
      track.appendChild(cell);
    }
    const tick = shown > 0 ? sim.frames[shown - 1].tick : 0;
    events.innerHTML = "";
    sim.timeline.filter((item) => item.tick > 0 && item.tick <= tick).forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item.tick + " · " + item.text;
      events.appendChild(li);
    });
    let ok = 0;
    let fail = 0;
    sim.frames.slice(0, shown).forEach((frame) => {
      ok += frame.ok;
      fail += frame.fail;
    });
    showHud(runStatus.textContent || t("run.running"), ok, fail);
    track.setAttribute("aria-label", t("timeline.title") + " " + shown + " / " + sim.frames.length);
    document.getElementById("timeline-summary").textContent =
      shown >= sim.frames.length
        ? (sim.incidents || [sim.incident]).map((name) => t("incident." + name + ".name")).join("、")
        : "";
  }

  function showHud(status, ok, fail) {
    runHud.hidden = false;
    runStatus.textContent = status || "";
    const total = ok + fail;
    document.getElementById("metric-avail").textContent = total ? Math.round((ok / total) * 100) + "%" : "—";
    document.getElementById("metric-ok").textContent = String(ok);
    document.getElementById("metric-fail").textContent = String(fail);
  }

  // Opposite wires share endpoints, so each bows to its own left.
  const PAIR_BOW = 16;

  function wireBow(from, to) {
    return state.connections.some((item) => item.from === to && item.to === from) ? PAIR_BOW : 0;
  }

  function wireControls(a, b, bow) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (-dy / len) * bow;
    const oy = (dx / len) * bow;
    const mid = (a.x + b.x) / 2;
    return [{ x: mid + ox, y: a.y + oy }, { x: mid + ox, y: b.y + oy }];
  }

  function wireCurve(a, b, bow) {
    const [c1, c2] = wireControls(a, b, bow);
    return "M " + a.x + " " + a.y + " C " + c1.x + " " + c1.y + ", " + c2.x + " " + c2.y + ", " + b.x + " " + b.y;
  }

  function addArrow(path, kind) {
    const len = path.getTotalLength();
    if (len < 1) return;
    // Sit on the open stretch of the wire, clear of the nodes and their ports.
    const at = len * (kind === "preview" ? 0.8 : 0.55);
    const tip = path.getPointAtLength(Math.min(len, at + 6));
    const back = path.getPointAtLength(Math.max(0, at - 6));
    const angle = Math.atan2(tip.y - back.y, tip.x - back.x);
    const size = 13;
    const left = angle + Math.PI * 0.84;
    const right = angle - Math.PI * 0.84;
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    arrow.setAttribute("points", [
      tip.x + "," + tip.y,
      tip.x + Math.cos(left) * size + "," + (tip.y + Math.sin(left) * size),
      tip.x + Math.cos(right) * size + "," + (tip.y + Math.sin(right) * size),
    ].join(" "));
    arrow.setAttribute("class", "wire-arrow" + (kind ? " " + kind : ""));
    if (path.dataset.from) {
      arrow.dataset.from = path.dataset.from;
      arrow.dataset.to = path.dataset.to;
    }
    wiresEl.appendChild(arrow);
  }

  function renderWires() {
    wiresEl.innerHTML = "";
    state.connections.forEach((edge) => {
      const a = nodeCenter(edge.from);
      const b = nodeCenter(edge.to);
      if (!a || !b) return;
      const link = edge.kind === "link" || edge.kind === "depend" || edge.kind === "lookup";
      const d = wireCurve(a, b, wireBow(edge.from, edge.to));
      const hit = document.createElementNS("http://www.w3.org/2000/svg", "path");
      hit.setAttribute("d", d);
      hit.setAttribute("class", "wire-hit");
      hit.dataset.from = edge.from;
      hit.dataset.to = edge.to;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.dataset.from = edge.from;
      path.dataset.to = edge.to;
      path.setAttribute(
        "class",
        "wire" + (link ? " link" : "") + (selectedWire && selectedWire.from === edge.from && selectedWire.to === edge.to ? " is-hot" : "")
      );
      const cut = () => {
        if (panMoved || Date.now() < pinchQuietUntil) return;
        state = logic.disconnect(state, edge.from, edge.to);
        selectedWire = null;
        persist();
        showBanner(t("banner.cut"), false);
        render();
      };
      hit.addEventListener("click", cut);
      path.addEventListener("click", cut);
      wiresEl.appendChild(hit);
      wiresEl.appendChild(path);
      addArrow(path, link ? "link" : "");
    });
    if (wirePreview) {
      const a = nodeCenter(wirePreview.from);
      if (a) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", wireCurve(a, { x: wirePreview.x, y: wirePreview.y }, 0));
        path.setAttribute("class", "wire preview");
        wiresEl.appendChild(path);
        addArrow(path, "preview");
      }
    }
  }

  function renderInspector() {
    const id = state.selectedId;
    if (!id) {
      inspector.hidden = true;
      inspectorBody.innerHTML = "";
      return;
    }
    inspector.hidden = false;
    const links = state.connections.filter((edge) => edge.from === id || edge.to === id);
    inspectorBody.innerHTML = "<div class='inspector-head'><h3></h3><button type='button' class='btn inspector-close'></button></div><p class='role'></p><p class='risk'></p><div class='links'></div>";
    inspectorBody.querySelector("h3").textContent = t("comp." + id + ".name");
    inspectorBody.querySelector(".inspector-close").textContent = t("inspector.close");
    inspectorBody.querySelector(".inspector-close").addEventListener("click", () => {
      state = { ...state, selectedId: null };
      persist();
      render();
    });
    inspectorBody.querySelector(".role").textContent = t("comp." + id + ".role");
    inspectorBody.querySelector(".risk").textContent = t("comp." + id + ".risk");
    const box = inspectorBody.querySelector(".links");
    if (!links.length) box.textContent = t("inspector.none");
    links.forEach((edge) => {
      const row = document.createElement("div");
      row.className = "link-row";
      row.innerHTML = "<span></span><button type='button' class='btn'></button>";
      row.querySelector("span").textContent = t("comp." + edge.from + ".name") + " → " + t("comp." + edge.to + ".name");
      row.querySelector("button").textContent = t("inspector.cut");
      row.querySelector("button").addEventListener("click", () => {
        state = logic.disconnect(state, edge.from, edge.to);
        persist();
        render();
      });
      box.appendChild(row);
    });
    if (logic.PLACEABLE.includes(id) && state.placed.includes(id)) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn";
      remove.textContent = t("inspector.remove");
      remove.addEventListener("click", () => {
        state = logic.removeComponent(state, id);
        persist();
        render();
      });
      inspectorBody.appendChild(remove);
    }
  }

  function render() {
    renderPcBox();
    renderPalette();
    renderNodes();
    renderInspector();
    window.requestAnimationFrame(() => {
      renderWires();
      syncCoach();
    });
  }

  function placeAt(id, pos) {
    if (running || state.placed.includes(id)) return;
    if (logic.PC_HOSTED.includes(id) && !insidePc(pos)) {
      showBanner(t("banner.needPc"), true);
      return;
    }
    state = logic.placeComponent(state, id, pos);
    persist();
    if (!desktop()) palette.hidden = true;
    render();
  }

  // Touch drags end with pointercancel when the browser claims the gesture, so the
  // last pointermove position is what decides the drop.
  function trackPointer(onMove, onEnd, source) {
    let last = null;
    const id = source ? source.pointerId : null;
    const move = (ev) => {
      if (id != null && ev.pointerId !== id) return;
      last = ev;
      onMove(ev);
    };
    const end = (ev) => {
      if (id != null && ev.pointerId !== id) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      const point = ev.type === "pointercancel" && last ? last : ev;
      onEnd(point, ev.type === "pointercancel");
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  }

  function startPaletteDrag(event, id) {
    if (state.placed.includes(id) || running) return;
    if (event.cancelable) event.preventDefault();
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.innerHTML = ICONS[id];
    document.body.appendChild(ghost);
    const placeGhost = (ev) => {
      ghost.style.left = ev.clientX + "px";
      ghost.style.top = ev.clientY + "px";
    };
    placeGhost(event);
    trackPointer(
      (ev) => {
        canvas.classList.add("is-drop");
        placeGhost(ev);
      },
      (ev) => {
        ghost.remove();
        canvas.classList.remove("is-drop");
        const rect = canvas.getBoundingClientRect();
        if (ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
          placeAt(id, canvasPoint(ev));
        }
      },
      event
    );
  }

  function selectFromClick(event, id) {
    if (running || panMoved) return;
    if (event.target.closest(".kill, .port")) return;
    state = { ...state, selectedId: id };
    if (!desktop()) palette.hidden = true;
    render();
  }

  function onNodeClick(event, id) {
    if (Date.now() < pinchQuietUntil) return;
    // Pointer wiring already ran for this gesture. A click-only tap still has to start or finish the wire.
    if (connectFromPointer) {
      connectFromPointer = false;
      return;
    }
    selectFromClick(event, id);
  }

  function startNodePointer(event, id) {
    if (running || pinching()) return;
    if (event.button === 2) return;
    const kill = event.target.closest(".kill");
    if (kill) {
      event.preventDefault();
      event.stopPropagation();
      state = logic.removeComponent(state, kill.dataset.kill);
      persist();
      render();
      return;
    }
    const port = event.target.closest(".port");
    if (port) {
      if (event.cancelable) event.preventDefault();
      connectFromPointer = true;
      const selectedBefore = state.selectedId;
      beginConnect(id);
      const source = nodesEl.querySelector('[data-id="' + id + '"]');
      if (source) source.classList.add("is-wiring");
      const gesture = gestureId;
      trackPointer(
        (ev) => {
          if (gesture !== gestureId) return;
          const point = canvasPoint(ev);
          wirePreview = {
            from: id,
            x: (point.x / 100) * WORLD.w,
            y: (point.y / 100) * WORLD.h,
          };
          nodesEl.querySelectorAll(".is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));
          const over = nodeAt(ev.clientX, ev.clientY);
          if (over && over.dataset.id !== id) over.classList.add("is-drop-target");
          renderWires();
        },
        (ev) => {
          wirePreview = null;
          nodesEl.querySelectorAll(".is-drop-target, .is-wiring").forEach((el) => el.classList.remove("is-drop-target", "is-wiring"));
          if (gesture !== gestureId) state = { ...state, selectedId: selectedBefore };
          const node = gesture === gestureId ? nodeAt(ev.clientX, ev.clientY) : null;
          if (node && connectFrom && node.dataset.id !== connectFrom) finishConnect(node.dataset.id);
          else {
            connectFrom = null;
            render();
          }
          window.setTimeout(() => { connectFromPointer = false; }, 0);
        },
        event
      );
      return;
    }
    if (event.cancelable) event.preventDefault();
    const start = canvasPoint(event);
    const origin = { ...(state.positions[id] || logic.DEFAULT_POSITIONS[id]) };
    let moved = false;
    const gesture = gestureId;
    const before = state.positions;
    const move = (ev) => {
      if (gesture !== gestureId) return;
      const now = canvasPoint(ev);
      const dx = now.x - start.x;
      const dy = now.y - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.6) moved = true;
      if (!moved) return;
      let next = { x: origin.x + dx, y: origin.y + dy };
      if (logic.FIXED.includes(id)) return;
      if (logic.PC_HOSTED.includes(id) || id === "web") {
        const box = pcRect();
        next = {
          x: Math.max(box.x + 1, Math.min(box.x + box.w - 8, next.x)),
          y: Math.max(box.y + 8, Math.min(box.y + box.h - 10, next.y)),
        };
      }
      if (id === "oldPc") {
        next = clampPc(next);
        const dxPc = next.x - state.positions.oldPc.x;
        const dyPc = next.y - state.positions.oldPc.y;
        const positions = { ...state.positions, oldPc: next };
        ["web"].concat(state.placed.filter((item) => logic.PC_HOSTED.includes(item))).forEach((child) => {
          const cur = positions[child] || logic.DEFAULT_POSITIONS[child];
          positions[child] = { x: cur.x + dxPc, y: cur.y + dyPc };
        });
        state = { ...state, positions };
      } else {
        state = logic.moveComponent(state, id, next);
      }
      renderPcBox();
      renderNodes();
      renderWires();
    };
    trackPointer(move, () => {
      if (gesture !== gestureId) {
        if (moved) state = { ...state, positions: before };
        render();
        return;
      }
      if (!moved || logic.FIXED.includes(id)) {
        state = { ...state, selectedId: id };
        if (!desktop()) palette.hidden = true;
      }
      persist();
      render();
    }, event);
  }

  function beginConnect(id) {
    connectFrom = id;
    state = { ...state, selectedId: id };
  }

  function finishConnect(id) {
    if (!connectFrom || connectFrom === id) {
      connectFrom = null;
      render();
      return;
    }
    const result = logic.tryConnect(state, connectFrom, id, t);
    if (!result.ok) showBanner(t("banner.illegal") + "：" + result.reason, true);
    else {
      state = result.state;
      persist();
      showBanner(result.removed ? t("banner.cut") : t("banner.legal"), false);
    }
    connectFrom = null;
    render();
  }

  document.getElementById("palette-toggle").addEventListener("click", () => {
    palette.hidden = !palette.hidden;
    if (!palette.hidden) {
      state = { ...state, selectedId: null };
      render();
    }
  });
  document.getElementById("palette-close").addEventListener("click", () => {
    palette.hidden = true;
  });

  canvas.addEventListener("click", (event) => {
    if (Date.now() < pinchQuietUntil) return;
    if (event.target === canvas || event.target.classList.contains("zone") || event.target === pcBox) {
      state = { ...state, selectedId: null };
      render();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (running) return;
    if ((event.key === "Delete" || event.key === "Backspace") && state.selectedId) {
      if (logic.PLACEABLE.includes(state.selectedId)) {
        state = logic.removeComponent(state, state.selectedId);
        persist();
        render();
      }
    }
  });

  const resetConfirm = document.getElementById("reset-confirm");

  function closeResetConfirm() {
    resetConfirm.hidden = true;
  }

  function applyReset() {
    state = logic.defaultState();
    lastFlags = {};
    persist();
    resultEl.hidden = true;
    lastSim = null;
    reviewAgain.hidden = true;
    runHud.hidden = true;
    clearPackets();
    renderTimeline(null);
    runStatus.textContent = t("run.idle");
    showBanner("", false);
    closeResetConfirm();
    restartCoach();
    render();
  }

  resetBtn.addEventListener("click", () => {
    if (running) return;
    resetConfirm.hidden = false;
  });
  document.getElementById("reset-cancel").addEventListener("click", closeResetConfirm);
  document.getElementById("reset-ok").addEventListener("click", () => {
    if (running) return;
    applyReset();
  });
  resetConfirm.addEventListener("click", (event) => {
    if (event.target === resetConfirm) closeResetConfirm();
  });

  function clearPackets() {
    packetGen += 1;
    packetsEl.innerHTML = "";
  }

  // Same curve as renderWires. Reversing a and b traces the same wire backwards.
  function curvePoint(a, b, u) {
    const [c1, c2] = wireControls(a, b, a.id && b.id ? wireBow(a.id, b.id) : 0);
    const v = 1 - u;
    return {
      x: v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x,
      y: v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y,
    };
  }

  function curveLength(a, b) {
    let total = 0;
    let prev = a;
    for (let s = 1; s <= 16; s += 1) {
      const next = curvePoint(a, b, s / 16);
      total += Math.hypot(next.x - prev.x, next.y - prev.y);
      prev = next;
    }
    return total;
  }

  // World px per second. One dot is emitted every 128 ms, so at this speed the dots sit
  // about 190 px apart, far more than the ~25 px a dot travels per frame. That keeps each
  // dot paired with its own previous position instead of reading as reverse flow.
  const PACKET_SPEED = 1500;

  function animatePacket(path, kind) {
    if (!path || path.length < 2) return;
    const gen = packetGen;
    const dot = document.createElement("div");
    dot.className = "packet" + (kind === "fail" ? " fail" : "");
    packetsEl.appendChild(dot);
    const start = performance.now();
    function frame(now) {
      if (gen !== packetGen || !dot.isConnected) return;
      const points = path.map((id) => {
        const center = nodeCenter(id);
        return center && { ...center, id };
      });
      if (points.some((point) => !point)) {
        dot.remove();
        return;
      }
      const lengths = points.slice(1).map((point, i) => curveLength(points[i], point));
      let travelled = ((now - start) / 1000) * PACKET_SPEED;
      let i = 0;
      while (i < lengths.length && travelled > lengths[i]) {
        travelled -= lengths[i];
        i += 1;
      }
      if (i >= lengths.length) {
        dot.remove();
        return;
      }
      const u = lengths[i] ? travelled / lengths[i] : 1;
      const head = curvePoint(points[i], points[i + 1], u);
      const back = curvePoint(points[i], points[i + 1], Math.max(0, u - 0.02));
      const angle = Math.atan2(head.y - back.y, head.x - back.x);
      dot.style.left = head.x + "px";
      dot.style.top = head.y + "px";
      dot.style.transform = "translate(-100%, -50%) rotate(" + angle + "rad)";
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function showResult(sim) {
    lastSim = sim;
    reviewAgain.hidden = false;
    resultEl.hidden = false;
    const card = resultEl.querySelector(".review-card");
    card.className = "review-card " + sim.grade;
    resultEl.querySelector(".review-grade").textContent = t("result." + sim.grade);
    resultEl.querySelector(".review-phenomenon").textContent = sim.postmortem.phenomenon;
    resultEl.querySelector(".review-cause").textContent = sim.postmortem.cause;
  }

  function hideResult() {
    resultEl.hidden = true;
  }

  document.getElementById("review-close").addEventListener("click", hideResult);
  reviewAgain.addEventListener("click", () => {
    if (lastSim) showResult(lastSim);
  });
  resultEl.addEventListener("click", (event) => {
    if (event.target === resultEl) hideResult();
  });

  runBtn.addEventListener("click", () => {
    if (running) return;
    running = true;
    lastFlags = {};
    clearPackets();
    resultEl.hidden = true;
    runStatus.className = "run-status";
    showHud(t("run.running"), 0, 0);
    state = { ...state, selectedId: null };
    inspector.hidden = true;
    const sim = logic.simulate(state, { seed: logic.newSeed() });
    let index = 0;
    renderTimeline(sim, 0);
    syncCoach();
    function step() {
      if (index >= sim.frames.length) {
        running = false;
        lastFlags = sim.frames[sim.frames.length - 1].flags;
        render();
        showResult(sim);
        runStatus.className = "run-status " + sim.grade;
        runStatus.textContent = t("result." + sim.grade);
        renderTimeline(sim);
        noteCoachRun();
        return;
      }
      const frame = sim.frames[index];
      lastFlags = frame.flags;
      // One dot every few cycles keeps the stream readable at 32 ms per cycle.
      if (index % 4 === 0 && frame.packets.length) {
        const shown = frame.packets.find((packet) => packet.kind === "fail") || frame.packets[0];
        animatePacket(shown.path, shown.kind);
      }
      renderNodes();
      renderWires();
      renderTimeline(sim, index + 1);
      index += 1;
      window.setTimeout(step, 32);
    }
    step();
  });

  document.addEventListener("contextmenu", (event) => {
    if (event.target.closest("#canvas")) event.preventDefault();
  });
  document.addEventListener("pointerdown", (event) => {
    const el = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!menu.hidden && !(el && el.closest("#ctx-menu"))) hideMenu();
  }, true);
  document.addEventListener("click", (event) => {
    const el = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!menu.hidden && !(el && el.closest("#ctx-menu"))) hideMenu();
  }, true);
  document.addEventListener("selectstart", (event) => {
    const el = event.target instanceof Element ? event.target : event.target.parentElement;
    if (el && el.closest("main, .top")) event.preventDefault();
  });
  ["gesturestart", "gesturechange"].forEach((name) => {
    document.addEventListener(name, (event) => event.preventDefault());
  });

  // Touch points on the canvas, followed on window so a re-rendered node cannot drop them.
  const touches = new Map();
  let pinch = null;
  let gestureId = 0;
  let pinchQuietUntil = 0;
  let pinchFrame = 0;

  function pinching() {
    return pinch != null || touches.size > 1 || Date.now() < pinchQuietUntil;
  }

  function pinchSample() {
    const [a, b] = [...touches.values()];
    return {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
  }

  function beginPinch() {
    gestureId += 1;
    pinchQuietUntil = Infinity;
    if (wirePreview) {
      wirePreview = null;
      connectFrom = null;
      renderWires();
    }
    const sample = pinchSample();
    const rect = canvas.getBoundingClientRect();
    pinch = {
      dist: sample.dist,
      scale: view.scale,
      left: rect.left,
      top: rect.top,
      wx: (sample.x - rect.left - view.x) / view.scale,
      wy: (sample.y - rect.top - view.y) / view.scale,
    };
  }

  function applyPinch() {
    pinchFrame = 0;
    if (!pinch || touches.size < 2) return;
    const sample = pinchSample();
    const next = Math.max(0.35, Math.min(2.4, pinch.scale * (sample.dist / pinch.dist)));
    view.scale = next;
    view.x = sample.x - pinch.left - pinch.wx * next;
    view.y = sample.y - pinch.top - pinch.wy * next;
    applyView();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    if (event.isPrimary) {
      touches.clear();
      pinch = null;
      pinchQuietUntil = 0;
    }
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size >= 2) beginPinch();
  }, true);
  window.addEventListener("pointermove", (event) => {
    const point = touches.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX;
    point.y = event.clientY;
    // Both fingers report separately; apply once per frame so the scale never sees half a move.
    if (pinch && !pinchFrame) pinchFrame = window.requestAnimationFrame(applyPinch);
  }, true);
  function endTouch(event) {
    if (!touches.has(event.pointerId)) return;
    if (pinchFrame) {
      window.cancelAnimationFrame(pinchFrame);
      applyPinch();
    }
    touches.delete(event.pointerId);
    if (touches.size >= 2) beginPinch();
    else {
      pinch = null;
      if (pinchQuietUntil === Infinity && touches.size === 0) pinchQuietUntil = Date.now() + 350;
    }
  }
  window.addEventListener("pointerup", endTouch, true);
  window.addEventListener("pointercancel", endTouch, true);
  canvas.addEventListener("touchmove", (event) => {
    if (event.touches.length > 1 && event.cancelable) event.preventDefault();
  }, { passive: false });

  let panMoved = false;
  function startPan(event) {
    if (pinching()) return;
    if (event.button && event.button !== 0) return;
    if (event.target.closest(".node, .banner, .review, .view-tools, .kill, .port")) return;
    const origin = { x: event.clientX, y: event.clientY, vx: view.x, vy: view.y };
    const gesture = gestureId;
    panMoved = false;
    trackPointer(
      (ev) => {
        if (gesture !== gestureId) return;
        const dx = ev.clientX - origin.x;
        const dy = ev.clientY - origin.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) panMoved = true;
        if (!panMoved) return;
        view.x = origin.vx + dx;
        view.y = origin.vy + dy;
        applyView();
      },
      () => {
        if (gesture !== gestureId) {
          panMoved = false;
          return;
        }
        if (!panMoved) {
          state = { ...state, selectedId: null };
          render();
          return;
        }
        window.setTimeout(() => { panMoved = false; }, 400);
      },
      event
    );
  }

  canvas.addEventListener("pointerdown", startPan);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    zoomAt(event.clientX, event.clientY, view.scale * factor);
  }, { passive: false });

  document.getElementById("zoom-in").addEventListener("click", () => {
    const rect = canvas.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, view.scale * 1.15);
  });
  document.getElementById("zoom-out").addEventListener("click", () => {
    const rect = canvas.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, view.scale * 0.87);
  });
  document.getElementById("zoom-reset").addEventListener("click", fitView);

  let viewWidth = canvas.clientWidth;
  window.addEventListener("resize", () => {
    if (desktop()) palette.hidden = false;
    // Mobile browser chrome changes only the height; keep the player's zoom then.
    if (desktop() || canvas.clientWidth !== viewWidth) {
      viewWidth = canvas.clientWidth;
      fitView();
    }
    renderWires();
    renderPcBox();
  });
  const COACH_KEY = logic.SAVE_KEY + ".coach";
  const coachEl = document.getElementById("coach");
  let coach = loadCoach();

  function progressIsZero() {
    if (state.placed.length) return false;
    const def = logic.defaultConnections();
    if (state.connections.length !== def.length) return false;
    return def.every((edge) => state.connections.some((item) => item.from === edge.from && item.to === edge.to));
  }

  function loadCoach() {
    try {
      const raw = storage && storage.getItem(COACH_KEY);
      if (raw) return JSON.parse(raw);
    } catch (err) {
      /* ignore broken tutorial state */
    }
    return { active: false, skipped: false, runs: 0 };
  }

  function saveCoach() {
    try {
      if (storage) storage.setItem(COACH_KEY, JSON.stringify(coach));
    } catch (err) {
      /* tutorial state is optional */
    }
  }

  function restartCoach() {
    coach = { active: true, skipped: false, runs: 0 };
    saveCoach();
  }

  function linkedPair(a, b) {
    return state.connections.some((edge) => edge.from === a && edge.to === b);
  }

  function coachStep() {
    if (!coach.active || coach.skipped) return null;
    if (coach.runs < 1) return running ? "wait" : "run1";
    if (!state.placed.includes("firewall")) return "firewall";
    if (linkedPair("ont", "web")) return "cut";
    if (!linkedPair("ont", "firewall")) return "wireOnt";
    if (!linkedPair("firewall", "web")) return "wireWeb";
    if (coach.runs < 2) return running ? "wait" : "run2";
    return "done";
  }

  function noteCoachRun() {
    if (!coach.active || coach.skipped) return;
    if (coach.runs < 1) coach.runs = 1;
    else if (!linkedPair("ont", "web") && linkedPair("ont", "firewall") && linkedPair("firewall", "web")) coach.runs = 2;
    saveCoach();
    syncCoach();
  }

  let coachFramed = "";

  function frameCoach(step) {
    if (desktop() || coachFramed === step) return;
    coachFramed = step;
    const pair = step === "cut" ? ["ont", "web"] : step === "wireOnt" ? ["ont", "firewall"] : step === "wireWeb" ? ["firewall", "web"] : null;
    if (!pair) return;
    const centers = pair.map(nodeCenter);
    if (centers.some((center) => !center)) {
      coachFramed = "";
      return;
    }
    const minX = Math.min(centers[0].x, centers[1].x) - 36;
    const maxX = Math.max(centers[0].x, centers[1].x) + 52;
    const cw = canvas.clientWidth;
    const span = Math.max(1, maxX - minX);
    if (span * view.scale > cw - 16) view.scale = Math.max(0.52, (cw - 16) / span);
    view.x = (cw - span * view.scale) / 2 - minX * view.scale;
    applyView();
  }

  function syncCoach() {
    if (!coach.active && !coach.skipped && progressIsZero()) {
      coach.active = true;
      saveCoach();
    }
    const step = coachStep();
    document.querySelectorAll(".is-coach").forEach((el) => el.classList.remove("is-coach"));
    if (!step || step === "done") {
      if (step === "done") {
        coach.active = false;
        saveCoach();
      }
      coachFramed = "";
      coachEl.hidden = true;
      return;
    }
    coachEl.hidden = false;
    const order = { run1: 1, wait: coach.runs < 1 ? 1 : 5, firewall: 2, cut: 3, wireOnt: 4, wireWeb: 4, run2: 5 };
    document.getElementById("coach-step").textContent = (order[step] || 1) + " / 5";
    let text = t("coach." + step);
    if (step === "firewall" && !desktop()) text = t("coach.firewall");
    else if (step === "firewall") text = t("coach.firewallDesktop");
    document.getElementById("coach-text").textContent = text;
    const mark = (el) => { if (el) el.classList.add("is-coach"); };
    if (step === "run1" || step === "run2") mark(runBtn);
    if (step === "firewall") {
      if (!desktop() && palette.hidden) mark(document.getElementById("palette-toggle"));
      else mark(paletteList.querySelector('[data-id="firewall"]'));
    }
    if (step === "cut") mark(wiresEl.querySelector('.wire[data-from="ont"][data-to="web"]'));
    if (step === "wireOnt") mark(document.querySelector('[data-port="ont"]'));
    if (step === "wireWeb") mark(document.querySelector('[data-port="firewall"]'));
    frameCoach(step);
  }

  document.getElementById("coach-skip").addEventListener("click", () => {
    coach.skipped = true;
    coach.active = false;
    saveCoach();
    syncCoach();
  });

  render();
  fitView();
  syncCoach();
})();
