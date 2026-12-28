(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.GameLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SCHEMA_VERSION = 2;
  const SAVE_KEY = "huhansen.game.architectureEvolve";
  // One run is 90 days. Two cycles make one day, so a cycle is 12 hours.
  const TICKS = 180;
  const CYCLES_PER_DAY = 2;
  const INCIDENTS = ["scan", "disk", "power", "dns"];
  // Durations at 12 hours per cycle. Sub-cycle realities round up to one cycle.
  const RESTORE_CYCLES = 1; // copying a small static site back takes well under half a day
  const OUTAGE_CYCLES = 1; // a city outage is usually minutes to a few hours
  // Mean gap between repeats, in cycles. Real rates are lower; these are raised so a run stays tense.
  // Scans hit an exposed home IP constantly; a wave that can break in is modeled about every 9 days.
  // A dynamic home IP often changes every few weeks; about every 18 days here.
  const SCAN_GAP = [14, 22];
  const DNS_GAP = [28, 44];
  // Every run includes at least one of each fault, even though a home disk rarely dies in a quarter.
  // A second outage stays uncommon. Each outage lasts one cycle.
  const SECOND_POWER_CHANCE = 0.15;

  const LOCKED = ["visitor", "ddns", "ont", "oldPc", "web"];
  const PLACEABLE = ["firewall", "https", "backup", "ddnsClient"];
  const SOFTWARE = ["web", "firewall", "https", "ddnsClient"];
  const PC_HOSTED = ["firewall", "https", "ddnsClient"];
  // 光猫 sits on the home/public boundary; the public IP lives on it. Neither moves.
  const FIXED = ["ont"];

  const DEFAULT_POSITIONS = {
    visitor: { x: 4, y: 42 },
    ddns: { x: 18, y: 16 },
    ont: { x: 39, y: 40 },
    oldPc: { x: 62, y: 18 },
    web: { x: 66, y: 48 },
    firewall: { x: 78, y: 28 },
    https: { x: 78, y: 48 },
    ddnsClient: { x: 66, y: 68 },
    backup: { x: 84, y: 78 },
  };

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rng() {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newSeed() {
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  function hasEdge(list, from, to) {
    return list.some((edge) => edge.from === from && edge.to === to);
  }

  function presentIds(placed) {
    return LOCKED.concat(placed.filter((id) => PLACEABLE.includes(id)));
  }

  function defaultConnections() {
    return [
      { from: "visitor", to: "ddns", kind: "traffic" },
      { from: "ddns", to: "ont", kind: "link" },
      { from: "visitor", to: "ont", kind: "traffic" },
      { from: "ont", to: "web", kind: "traffic" },
    ];
  }

  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      placed: [],
      connections: defaultConnections(),
      positions: { ...DEFAULT_POSITIONS },
      selectedId: null,
    };
  }

  function placeComponent(state, id, position) {
    if (!PLACEABLE.includes(id) || state.placed.includes(id)) return state;
    const positions = { ...state.positions };
    if (position) positions[id] = clampPos(position);
    else if (!positions[id]) positions[id] = { ...DEFAULT_POSITIONS[id] };
    return {
      ...state,
      placed: state.placed.concat([id]),
      positions,
      selectedId: id,
    };
  }

  function removeComponent(state, id) {
    if (!PLACEABLE.includes(id)) return state;
    return {
      ...state,
      placed: state.placed.filter((item) => item !== id),
      connections: state.connections.filter((edge) => edge.from !== id && edge.to !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    };
  }

  function clearConnections(state, id) {
    return {
      ...state,
      connections: state.connections.filter((edge) => edge.from !== id && edge.to !== id),
    };
  }

  function moveComponent(state, id, position) {
    if (FIXED.includes(id)) return state;
    if (!presentIds(state.placed).includes(id) && id !== "oldPc") return state;
    return {
      ...state,
      positions: { ...state.positions, [id]: clampPos(position) },
    };
  }

  function clampPos(position) {
    return {
      x: Math.max(1, Math.min(92, Number(position.x) || 0)),
      y: Math.max(4, Math.min(86, Number(position.y) || 0)),
    };
  }

  function isSoftware(id) {
    return SOFTWARE.includes(id);
  }

  function whyIllegal(state, from, to, t) {
    const present = presentIds(state.placed);
    if (from === to) return t("why.same");
    if (!present.includes(from) || !present.includes(to)) return t("why.missing");
    // The same direction toggled off is handled by tryConnect. The opposite direction is a new wire.
    const pair = [from, to];
    const has = (id) => pair.includes(id);

    // 旧电脑 is the boundary. Wires land on the components inside it, not on the box.
    if (has("oldPc")) return t("why.pcBoundary");
    if (has("ddns") && (has("web") || has("firewall") || has("https"))) {
      return t("why.dnsDirectPc");
    }
    if (has("visitor") && (has("web") || has("firewall") || has("https"))) {
      return t("why.visitorLan");
    }
    if (has("backup") && !has("web")) return t("why.backupNotOrigin");
    if (has("https") && (has("ddns") || has("visitor"))) return t("why.httpsOnDns");
    if (has("firewall") && (has("ddns") || has("visitor"))) return t("why.firewallDns");
    if (has("ddnsClient") && !(has("ddns") || has("web"))) return t("why.ddnsClient");
    if (to === "visitor") return t("why.reverse");

    // Requests enter the home through the modem. A request wire back out to it carries nothing.
    // The domain link is an association and may still point either way.
    if (to === "ont" && from !== "visitor" && from !== "ddns") return t("why.outward");
    if (from === "web" && (to === "firewall" || to === "https")) return t("why.webSource");
    if (from === "ddns" && to === "ddnsClient") return t("why.ddnsUpdate");

    const trafficPairs = [
      ["visitor", "ddns"],
      ["visitor", "ont"],
      ["ont", "web"],
      ["ont", "firewall"],
      ["ont", "https"],
      ["firewall", "web"],
      ["firewall", "https"],
      ["https", "web"],
      ["https", "firewall"],
      ["ddnsClient", "ddns"],
    ];
    // Yellow dashes: a logical association, not a request crossing the wire.
    const linkPairs = [
      ["ddns", "ont"],
      ["web", "backup"],
      ["web", "ddnsClient"],
    ];
    // A request has one direction. A logical link is an association and may be drawn either way.
    const directed = trafficPairs.some((item) => item[0] === from && item[1] === to);
    const undirected = linkPairs.some(
      (item) => (item[0] === from && item[1] === to) || (item[0] === to && item[1] === from)
    );
    if (directed || undirected) return null;
    return t("why.generic");
  }

  function edgeKind(from, to) {
    const pair = [from, to];
    const linked = (a, b) => pair.includes(a) && pair.includes(b);
    if (linked("ddns", "ont") || linked("web", "backup") || linked("web", "ddnsClient")) {
      return "link";
    }
    return "traffic";
  }

  function tryConnect(state, from, to, t) {
    if (from !== to && hasEdge(state.connections, from, to)) {
      return { ok: true, removed: true, reason: null, state: disconnect(state, from, to) };
    }
    const reason = whyIllegal(state, from, to, t);
    if (reason) return { ok: false, reason, state };
    return {
      ok: true,
      reason: null,
      state: {
        ...state,
        connections: state.connections.concat([{ from, to, kind: edgeKind(from, to) }]),
      },
    };
  }

  function disconnect(state, from, to) {
    return {
      ...state,
      connections: state.connections.filter((edge) => !(edge.from === from && edge.to === to)),
    };
  }

  function neighbors(connections, id) {
    return connections
      .filter((edge) => edge.kind === "traffic" && edge.from === id)
      .map((edge) => edge.to);
  }

  function trafficPaths(connections) {
    const paths = [];
    function walk(node, path, seen) {
      if (node === "web") {
        paths.push(path.concat([node]));
        return;
      }
      neighbors(connections, node).forEach((next) => {
        if (seen.has(next)) return;
        const nextSeen = new Set(seen);
        nextSeen.add(next);
        walk(next, path.concat([node]), nextSeen);
      });
    }
    walk("visitor", [], new Set(["visitor"]));
    return paths;
  }

  function linked(state, a, b) {
    return state.connections.some(
      (edge) => (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a)
    );
  }

  function inspectModel(state) {
    const paths = trafficPaths(state.connections);
    // Page traffic is solid. The name still has to resolve: visitor asks DNS, and DNS points at the modem.
    const named = linked(state, "visitor", "ddns") && linked(state, "ddns", "ont");
    const reaches = paths.length > 0 && named;
    const firewalled =
      reaches &&
      state.placed.includes("firewall") &&
      paths.every((path) => path.includes("firewall"));
    const httpsOn =
      state.placed.includes("https") &&
      (linked(state, "https", "web") || paths.some((path) => path.includes("https")));
    const backup =
      state.placed.includes("backup") && linked(state, "backup", "web");
    const ddnsGuard =
      state.placed.includes("ddnsClient") &&
      (linked(state, "ddnsClient", "ddns") || linked(state, "ddnsClient", "web"));
    return { reaches, firewalled, httpsOn, backup, ddnsGuard, paths };
  }

  function gap(rng, range) {
    return range[0] + Math.floor(rng() * (range[1] - range[0] + 1));
  }

  // Events keyed by cycle. Scans and DNS changes repeat. Disk and power each happen at least once.
  function scheduleEvents(rng, forced) {
    const at = {};
    const add = (tick, name) => {
      if (tick < 1 || tick > TICKS) return;
      (at[tick] || (at[tick] = [])).push(name);
    };
    if (forced && INCIDENTS.includes(forced)) {
      if (forced === "scan") add(24, "scan");
      else if (forced === "dns") add(30, "dns");
      else if (forced === "disk") {
        add(40, "disk");
        add(40 + RESTORE_CYCLES, "restore");
      } else if (forced === "power") {
        add(50, "power-start");
        add(50 + OUTAGE_CYCLES, "power-end");
      }
      return at;
    }
    for (let tick = 6 + Math.floor(rng() * 8); tick <= TICKS; tick += gap(rng, SCAN_GAP)) add(tick, "scan");
    for (let tick = 12 + Math.floor(rng() * 12); tick <= TICKS; tick += gap(rng, DNS_GAP)) add(tick, "dns");
    const diskAt = 20 + Math.floor(rng() * (TICKS - 24));
    add(diskAt, "disk");
    add(diskAt + RESTORE_CYCLES, "restore");
    const first = 16 + Math.floor(rng() * (TICKS - 20));
    add(first, "power-start");
    add(first + OUTAGE_CYCLES, "power-end");
    if (rng() < SECOND_POWER_CHANCE) {
      let second = 16 + Math.floor(rng() * (TICKS - 20));
      if (Math.abs(second - first) < 3) second = Math.min(TICKS - 1, first + 6);
      add(second, "power-start");
      add(second + OUTAGE_CYCLES, "power-end");
    }
    return at;
  }

  function simulate(state, options) {
    const opts = options || {};
    const seed = opts.seed == null ? newSeed() : opts.seed >>> 0;
    const rng = mulberry32(seed);
    const model = inspectModel(state);
    const schedule = scheduleEvents(rng, opts.incident);
    const incidents = INCIDENTS.filter((name) =>
      Object.keys(schedule).some((tick) => schedule[tick].includes(name === "power" ? "power-start" : name))
    );
    const incident = incidents[0] || "scan";
    const frames = [];
    let ok = 0;
    let fail = 0;
    let compromised = false;
    let diskDead = false;
    let restored = false;
    let dnsBroken = false;
    let powerDown = false;
    const timeline = [];

    function note(tick, text) {
      timeline.push({ tick, text });
    }

    note(0, "开始：这一段是 90 天，访客按域名访问客厅博客。");

    for (let tick = 1; tick <= TICKS; tick += 1) {
      const events = schedule[tick] || [];
      if (events.includes("scan")) note(tick, "公网上出现针对家庭宽带常见端口的扫描。");
      if (events.includes("disk")) note(tick, "客厅电脑的系统盘开始读失败。");
      if (events.includes("power-start")) note(tick, "家里跳闸，客厅断电。");
      if (events.includes("power-end")) note(tick, "电力恢复。");
      if (events.includes("dns")) note(tick, "宽带重拨，公网 IP 变了，或域名记录失效。");

      if (events.includes("scan")) {
        if (compromised) note(tick, "网站已经失陷，这一波扫描没有再改变局面。");
        else if (!model.reaches) note(tick, "扫描打到了暴露的地址，但访客路径本来就不通。");
        else if (model.firewalled) note(tick, "电脑上的防火墙丢掉了扫描包。");
        else {
          compromised = true;
          note(tick, "光猫把端口映射出去后，没有主机防火墙丢弃探测，网站服务被写入了陌生页面。");
        }
      }

      if (events.includes("disk") && !diskDead) {
        diskDead = true;
        note(tick, model.backup ? "磁盘损坏。已接上的备份还在，开始把博客文件拷回电脑。" : "磁盘损坏。没有接上备份，静态文件一起消失。");
      }
      if (events.includes("restore") && diskDead && model.backup) {
        diskDead = false;
        restored = true;
        note(tick, "从备份恢复完成，博客重新可读。");
      }

      if (events.includes("power-start")) {
        powerDown = true;
        note(tick, "光猫和电脑都靠家里的市电。停电期间网站一起停。");
      }
      if (events.includes("power-end")) powerDown = false;

      if (events.includes("dns")) {
        if (model.ddnsGuard) {
          dnsBroken = false;
          note(tick, "电脑上的 DDNS 客户端把域名改到了新的公网 IP。");
        } else if (!dnsBroken) {
          dnsBroken = true;
          note(tick, "没有在电脑上运行 DDNS 更新。域名仍指向旧地址。");
        }
      }

      const arrivals = 2 + (rng() > 0.65 ? 1 : 0);
      let tickOk = 0;
      let tickFail = 0;
      const packets = [];
      for (let i = 0; i < arrivals; i += 1) {
        const blocked = !model.reaches || compromised || diskDead || powerDown || dnsBroken;
        if (blocked) {
          tickFail += 1;
          packets.push({ kind: "fail", path: model.paths[0] || ["visitor", "ddns"] });
        } else {
          tickOk += 1;
          packets.push({ kind: "ok", path: model.paths[0] });
        }
      }
      ok += tickOk;
      fail += tickFail;
      frames.push({
        tick,
        ok: tickOk,
        fail: tickFail,
        packets,
        flags: { compromised, diskDead, restored, dnsBroken, powerDown, scan: events.includes("scan") },
      });
    }

    const total = ok + fail;
    const availability = total ? ok / total : 0;
    // A power outage always happens and Level 0 cannot prevent it. It costs one
    // cycle, which still leaves room to stay at or above 90% if the kit holds.
    const survivedIncident = incidents.every((name) => {
      if (name === "power") return true;
      if (name === "scan") return !compromised;
      if (name === "disk") return restored;
      return !dnsBroken;
    });
    const failedIncident =
      incidents.find((name) => {
        if (name === "scan") return compromised;
        if (name === "disk") return !restored;
        if (name === "dns") return dnsBroken;
        return false;
      }) || (incidents.includes("power") ? "power" : incident);
    const passed =
      model.reaches &&
      model.backup &&
      model.firewalled &&
      availability >= 0.9 &&
      survivedIncident;

    let grade = "fail";
    if (passed) grade = "pass";
    else if (model.reaches && availability >= 0.45) grade = "barely";

    return {
      seed,
      incident,
      incidents,
      ticks: TICKS,
      ok,
      fail,
      total,
      availability,
      grade,
      model,
      frames,
      timeline,
      postmortem: buildPostmortem({ incident: failedIncident, model, availability, compromised, restored, dnsBroken, grade }),
    };
  }

  function buildPostmortem(ctx) {
    const { incident, model, availability, compromised, restored, dnsBroken, grade } = ctx;
    const pct = Math.round(availability * 100) + "%";
    const gap = !model.firewalled
      ? "防火墙还没接在光猫到网站的通路上。"
      : !model.backup
        ? "备份还没放上，或没接到网站。"
        : "可用性还没到 90%。";
    if (grade === "pass") {
      return {
        title: "这次抽到的故障被挡住了",
        cause: "访客路径完整，主机防火墙接在流量上，备份也接上了。",
        impact: "可用性 " + pct + "。房子、电和这一台电脑仍是单点。",
        next: "家里停电时这套架构仍会停。下一关才考虑把网站搬离客厅，这次试玩还不包含上云。",
        lesson: "能跑只说明此刻是通的。备份和暴露面要在事故前就接进图里。",
      };
    }
    if (!model.reaches) {
      return {
        title: "访客到不了网站服务",
        cause: "当前连线没有形成「访客 → 域名 → 光猫 → 网站服务」的通路。",
        impact: "可用性 " + pct + "。组件放上画布还不够，线要自己接。",
        next: "把缺的那一跳接上。DNS 不能直接连电脑里的网站服务。",
        lesson: "对外服务先要有一条说得清的入口路径。",
      };
    }
    if (incident === "scan" && !compromised) {
      return {
        title: "扫描被防火墙挡住了，但还没过关",
        cause: "光猫映射进来的探测被电脑上的防火墙丢掉了。",
        impact: "可用性 " + pct + "。",
        next: gap,
        lesson: "挡住这一次不等于准备好了。下一次抽到的可能是坏盘。",
      };
    }
    if (incident === "scan") {
      return {
        title: "扫描打穿了客厅网站",
        cause: model.firewalled
          ? "仍有绕过防火墙的连线。"
          : "光猫端口映射把服务暴露在公网 IP 上，电脑里没有接上防火墙。",
        impact: "网站服务被改写后，后续请求失败。可用性 " + pct + "。",
        next: "把防火墙放进旧电脑，并让光猫过来的流量经过它。HTTPS 不代替防火墙。",
        lesson: "能打开不等于能对外。暴露面本身就是代价。",
      };
    }
    if (incident === "disk") {
      return {
        title: restored ? "硬盘坏过，但备份救回来了" : "硬盘坏了，博客一起没了",
        cause: restored ? "单盘故障发生了。备份已接线，文件被拷回。" : "静态文件只在这一块盘上，备份没放上或没接到电脑。",
        impact: "可用性 " + pct + "。",
        next: restored ? gap : "放入备份并接到网站服务。",
        lesson: "备份的意义是你真的能恢复。",
      };
    }
    if (incident === "power") {
      return {
        title: "家里断电，网站一起熄灯",
        cause: "光猫和旧电脑都靠这户的市电。客厅里没有第二路电，也没有第二台机器。",
        impact: "可用性 " + pct + "。停电的那几个时段，外面完全打不开。",
        next: "这不是再买一台家用电器能从根上解决的。要把网站搬离这间屋子，才是下一关要面对的事。",
        lesson: "单点不只是电脑本身。房子和供电也是单点，所以上云会变成下一步。",
      };
    }
    return {
      title: dnsBroken ? "名字找不到家了" : "解析还在，其他缺口仍在",
      cause: dnsBroken ? "公网 IP 变了，电脑上没有接好 DDNS 更新客户端。" : "DDNS 客户端跟上了地址变化。",
      impact: "可用性 " + pct + "。",
      next: dnsBroken ? "把 DDNS 更新放进旧电脑，并接到域名或网站。" : gap,
      lesson: "访客先问域名。名字错了，后面的架构都不会被访问到。",
    };
  }

  function rewritePcWires(connections) {
    const next = [];
    const has = (from, to) => next.some((edge) => edge.from === from && edge.to === to) ||
      connections.some((edge) => edge.from === from && edge.to === to);
    connections.forEach((edge) => {
      if (edge.from !== "oldPc" && edge.to !== "oldPc") {
        next.push({ from: edge.from, to: edge.to, kind: edgeKind(edge.from, edge.to) });
        return;
      }
      const other = edge.from === "oldPc" ? edge.to : edge.from;
      // A wire that ended on the box now lands on the component inside it.
      if (other === "ont" && !has("ont", "web")) next.push({ from: "ont", to: "web", kind: "traffic" });
      if (other === "backup" && !has("backup", "web") && !has("web", "backup")) {
        next.push({ from: "backup", to: "web", kind: "link" });
      }
      if ((other === "firewall" || other === "https" || other === "ddnsClient") && !has(other, "web") && !has("web", other)) {
        next.push({ from: other, to: "web", kind: edgeKind(other, "web") });
      }
    });
    const seen = new Set();
    return next.filter((edge) => {
      const key = edge.from + ">" + edge.to;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function serialize(state) {
    return {
      schemaVersion: SCHEMA_VERSION,
      placed: state.placed.slice(),
      connections: state.connections.map((edge) => ({ from: edge.from, to: edge.to, kind: edge.kind })),
      requestLine: true,
      positions: state.positions,
      selectedId: state.selectedId || null,
    };
  }

  function deserialize(raw) {
    if (!raw || raw.schemaVersion !== SCHEMA_VERSION) return defaultState();
    const placed = Array.isArray(raw.placed) ? raw.placed.filter((id) => PLACEABLE.includes(id)) : [];
    let connections = Array.isArray(raw.connections)
      ? raw.connections.filter((edge) => edge && typeof edge.from === "string" && typeof edge.to === "string")
      : defaultConnections();
    // Saves from before the solid visitor-to-modem request line.
    const hasRequestLine = connections.some(
      (edge) => (edge.from === "visitor" && edge.to === "ont") || (edge.from === "ont" && edge.to === "visitor")
    );
    const looksLikeOldDefault = connections.some(
      (edge) => edge.from === "ddns" && (edge.to === "ont" || edge.to === "publicIp")
    );
    // Saves written after the solid request line keep an intentional cut.
    if (!raw.requestLine && !hasRequestLine && looksLikeOldDefault) {
      connections.push({ from: "visitor", to: "ont", kind: "traffic" });
    }
    // Older saves routed DNS through a separate public IP node.
    if (connections.some((edge) => edge.from === "publicIp" || edge.to === "publicIp")) {
      connections = connections.filter((edge) => edge.from !== "publicIp" && edge.to !== "publicIp");
      if (!connections.some((edge) => (edge.from === "ddns" && edge.to === "ont") || (edge.from === "ont" && edge.to === "ddns"))) {
        connections.push({ from: "ddns", to: "ont", kind: "link" });
      }
    }
    connections = rewritePcWires(connections);
    // A saved wire whose direction has no meaning is dropped on load.
    const identity = (key) => key;
    connections = connections.filter((edge) => !whyIllegal({ placed, connections }, edge.from, edge.to, identity));
    const positions = { ...DEFAULT_POSITIONS, ...(raw.positions || {}), ont: { ...DEFAULT_POSITIONS.ont } };
    delete positions.publicIp;
    return {
      schemaVersion: SCHEMA_VERSION,
      placed,
      connections,
      positions,
      selectedId: raw.selectedId || null,
    };
  }

  function loadSave(storage) {
    if (!storage) return { state: defaultState(), persisted: false, reason: "memory" };
    try {
      const text = storage.getItem(SAVE_KEY);
      if (!text) return { state: defaultState(), persisted: true };
      return { state: deserialize(JSON.parse(text)), persisted: true };
    } catch (err) {
      return { state: defaultState(), persisted: false, reason: "memory" };
    }
  }

  function writeSave(storage, state) {
    if (!storage) return false;
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(serialize(state)));
      return true;
    } catch (err) {
      return false;
    }
  }

  return {
    SCHEMA_VERSION,
    SAVE_KEY,
    TICKS,
    INCIDENTS,
    LOCKED,
    PLACEABLE,
    SOFTWARE,
    PC_HOSTED,
    FIXED,
    DEFAULT_POSITIONS,
    defaultState,
    defaultConnections,
    placeComponent,
    removeComponent,
    clearConnections,
    moveComponent,
    whyIllegal,
    tryConnect,
    disconnect,
    trafficPaths,
    inspectModel,
    scheduleEvents,
    simulate,
    serialize,
    deserialize,
    loadSave,
    writeSave,
    presentIds,
    isSoftware,
    newSeed,
    CYCLES_PER_DAY,
  };
});
