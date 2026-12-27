(function () {
  const t = window.GameStrings.t;
  const logic = window.GameLogic;
  const canvas = document.getElementById("canvas");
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
  const connectBtn = document.getElementById("connect-btn");
  const runBtn = document.getElementById("run-btn");
  const resetBtn = document.getElementById("reset-btn");
  const runStatus = document.getElementById("run-status");
  const runLog = document.getElementById("run-log");
  const resultEl = document.getElementById("result");
  const metricsEl = document.getElementById("metrics");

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
  let persisted = loaded.persisted && logic.writeSave(storage, state);
  let connectMode = false;
  let connectFrom = null;
  let running = false;
  let lastFlags = {};
  let selectedWire = null;
  let packetGen = 0;
  const desktop = () => window.matchMedia("(min-width: 901px)").matches;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  saveNote.textContent = persisted ? t("save.ok") : t("save.memory");
  logic.MODEL_ASSUMPTIONS.forEach((line) => {
    const li = document.createElement("li");
    li.textContent = line;
    document.getElementById("model-list").appendChild(li);
  });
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

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    };
  }

  function pcRect() {
    const pos = state.positions.oldPc || logic.DEFAULT_POSITIONS.oldPc;
    return { x: pos.x, y: pos.y, w: 32, h: 62 };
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
    handle.innerHTML = ICONS.oldPc + '<i class="port" data-port="oldPc"></i>';
    handle.addEventListener("pointerdown", (event) => startNodePointer(event, "oldPc"));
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
    let bestDist = 14;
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

  function renderTimeline(sim) {
    const box = document.getElementById("timeline");
    const track = document.getElementById("timeline-track");
    const events = document.getElementById("timeline-events");
    if (!sim) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    track.innerHTML = "";
    sim.frames.forEach((frame) => {
      const cell = document.createElement("i");
      const down = frame.fail > 0;
      cell.className = down ? "down" : "up";
      cell.title = (frame.tick + 1) + " · " + (down ? t("timeline.down") : t("timeline.up"));
      track.appendChild(cell);
    });
    events.innerHTML = "";
    sim.timeline.filter((item) => item.tick > 0).forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item.tick + " · " + item.text;
      events.appendChild(li);
    });
    document.getElementById("timeline-summary").textContent =
      t("incident." + sim.incident + ".name") + " · " + Math.round(sim.availability * 100) + "%";
  }

  function renderWires() {
    wiresEl.innerHTML = "";
    state.connections.forEach((edge) => {
      const a = nodeCenter(edge.from);
      const b = nodeCenter(edge.to);
      if (!a || !b) return;
      const mid = (a.x + b.x) / 2;
      const d = "M " + a.x + " " + a.y + " C " + mid + " " + a.y + ", " + mid + " " + b.y + ", " + b.x + " " + b.y;
      const hit = document.createElementNS("http://www.w3.org/2000/svg", "path");
      hit.setAttribute("d", d);
      hit.setAttribute("class", "wire-hit");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute(
        "class",
        "wire" + (edge.kind === "depend" ? " depend" : "") + (edge.kind === "lookup" ? " lookup" : "") + (selectedWire && selectedWire.from === edge.from && selectedWire.to === edge.to ? " is-hot" : "")
      );
      const cut = () => {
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
    });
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
    inspectorBody.innerHTML = "<h3></h3><p class='role'></p><p class='risk'></p><div class='links'></div>";
    inspectorBody.querySelector("h3").textContent = t("comp." + id + ".name");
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
    window.requestAnimationFrame(renderWires);
    connectBtn.classList.toggle("is-on", connectMode);
    connectBtn.textContent = connectMode ? t("canvas.connectOn") : t("canvas.connect");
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
  function trackPointer(onMove, onEnd) {
    let last = null;
    const move = (ev) => {
      last = ev;
      onMove(ev);
    };
    const end = (ev) => {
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
      }
    );
  }

  function startNodePointer(event, id) {
    if (running) return;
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
    if (port || connectMode) {
      if (event.cancelable) event.preventDefault();
      beginConnect(id);
      trackPointer(
        () => {},
        (ev, cancelled) => {
          const node = nodeAt(ev.clientX, ev.clientY);
          if (node && connectFrom) finishConnect(node.dataset.id);
          else if (cancelled) {
            connectFrom = null;
            connectMode = false;
            render();
          }
        }
      );
      return;
    }
    if (event.cancelable) event.preventDefault();
    const start = canvasPoint(event);
    const origin = { ...(state.positions[id] || logic.DEFAULT_POSITIONS[id]) };
    let moved = false;
    const move = (ev) => {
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
      if (!moved || logic.FIXED.includes(id)) {
        state = { ...state, selectedId: id };
        if (!desktop()) palette.hidden = true;
      }
      persist();
      render();
    });
  }

  function beginConnect(id) {
    if (!connectFrom) {
      connectFrom = id;
      connectMode = true;
      state = { ...state, selectedId: id };
      render();
      return;
    }
    finishConnect(id);
  }

  function finishConnect(id) {
    if (!connectFrom || connectFrom === id) {
      connectFrom = null;
      connectMode = false;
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
    connectMode = false;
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

  connectBtn.addEventListener("click", () => {
    connectMode = !connectMode;
    connectFrom = null;
    showBanner(connectMode ? t("canvas.connectOn") : "", false);
    render();
  });

  canvas.addEventListener("click", (event) => {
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

  resetBtn.addEventListener("click", () => {
    if (running) return;
    state = logic.defaultState();
    lastFlags = {};
    persist();
    resultEl.hidden = true;
    metricsEl.hidden = true;
    runLog.innerHTML = "";
    clearPackets();
    renderTimeline(null);
    runStatus.textContent = t("run.idle");
    showBanner("", false);
    render();
  });

  function clearPackets() {
    packetGen += 1;
    packetsEl.innerHTML = "";
  }

  function animatePacket(path, kind) {
    if (!path || path.length < 2) return;
    const gen = packetGen;
    const dot = document.createElement("div");
    dot.className = "packet" + (kind === "fail" ? " fail" : "");
    packetsEl.appendChild(dot);
    const start = performance.now();
    function frame(now) {
      if (gen !== packetGen || !dot.isConnected) return;
      const points = path.map(nodeCenter);
      if (points.some((point) => !point)) {
        requestAnimationFrame(frame);
        return;
      }
      const tnorm = Math.min(1, (now - start) / 700);
      const segs = points.length - 1;
      const scaled = tnorm * segs;
      const i = Math.min(segs - 1, Math.floor(scaled));
      const local = scaled - i;
      const a = points[i];
      const b = points[i + 1];
      if (!a || !b) {
        dot.remove();
        return;
      }
      dot.style.left = a.x + (b.x - a.x) * local - 4 + "px";
      dot.style.top = a.y + (b.y - a.y) * local - 4 + "px";
      if (tnorm < 1) requestAnimationFrame(frame);
      else dot.remove();
    }
    requestAnimationFrame(frame);
  }

  function showResult(sim) {
    metricsEl.hidden = false;
    document.getElementById("metric-avail").textContent = Math.round(sim.availability * 100) + "%";
    document.getElementById("metric-ok").textContent = String(sim.ok);
    document.getElementById("metric-fail").textContent = String(sim.fail);
    document.getElementById("metric-sec").textContent = String(sim.security);
    resultEl.hidden = false;
    resultEl.innerHTML = "<p class='grade " + sim.grade + "'></p><h3></h3><p class='cause'></p><p class='impact'></p><p class='next'></p><p class='lesson'></p><p class='hint'></p>";
    resultEl.querySelector(".grade").textContent = sim.grade === "pass" ? t("result.pass") : sim.grade === "barely" ? t("result.barely") : t("result.fail");
    resultEl.querySelector("h3").textContent = t("result.postmortem") + " · " + sim.postmortem.title;
    resultEl.querySelector(".cause").textContent = t("result.cause") + "：" + sim.postmortem.cause;
    resultEl.querySelector(".impact").textContent = t("result.impact") + "：" + sim.postmortem.impact;
    resultEl.querySelector(".next").textContent = t("result.next") + "：" + sim.postmortem.next;
    resultEl.querySelector(".lesson").textContent = t("result.lesson") + "：" + sim.postmortem.lesson;
    resultEl.querySelector(".hint").textContent = t("incident." + sim.incident + ".name") + " · seed " + sim.seed;
  }

  runBtn.addEventListener("click", () => {
    if (running) return;
    running = true;
    lastFlags = {};
    clearPackets();
    runLog.innerHTML = "";
    resultEl.hidden = true;
    metricsEl.hidden = true;
    runStatus.textContent = t("run.running");
    state = { ...state, selectedId: null };
    inspector.hidden = true;
    const sim = logic.simulate(state, { seed: logic.newSeed() });
    let index = 0;
    function step() {
      if (index >= sim.frames.length) {
        running = false;
        lastFlags = sim.frames[sim.frames.length - 1].flags;
        render();
        showResult(sim);
        renderTimeline(sim);
        runStatus.textContent = sim.postmortem.title;
        return;
      }
      const frame = sim.frames[index];
      lastFlags = frame.flags;
      frame.packets.forEach((packet) => animatePacket(packet.path, packet.kind));
      const item = sim.timeline.find((entry) => entry.tick === frame.tick);
      if (item) {
        const li = document.createElement("li");
        li.textContent = item.text;
        runLog.appendChild(li);
      }
      renderNodes();
      renderWires();
      index += 1;
      window.setTimeout(step, 160);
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

  window.addEventListener("resize", () => {
    if (desktop()) palette.hidden = false;
    renderWires();
    renderPcBox();
  });
  render();
})();
