const test = require("node:test");
const assert = require("node:assert/strict");
const logic = require("./game-logic");

const t = (key) => key;

function wireKit() {
  let state = logic.defaultState();
  state = logic.placeComponent(state, "firewall");
  state = logic.placeComponent(state, "backup");
  state = logic.placeComponent(state, "https");
  state = logic.placeComponent(state, "ddnsClient");
  state = logic.disconnect(state, "ont", "web");
  state = logic.tryConnect(state, "ont", "firewall", t).state;
  state = logic.tryConnect(state, "firewall", "web", t).state;
  state = logic.tryConnect(state, "https", "web", t).state;
  state = logic.tryConnect(state, "backup", "web", t).state;
  state = logic.tryConnect(state, "ddnsClient", "ddns", t).state;
  return state;
}

test("default path reaches the website service", () => {
  const state = logic.defaultState();
  assert.equal(logic.inspectModel(state).reaches, true);
  assert.equal(logic.inspectModel(state).firewalled, false);
});

test("placing a firewall does not auto-wire it", () => {
  const state = logic.placeComponent(logic.defaultState(), "firewall");
  assert.equal(state.connections.some((edge) => edge.from === "firewall" || edge.to === "firewall"), false);
  assert.equal(logic.inspectModel(state).firewalled, false);
});

test("manual firewall wiring protects the path", () => {
  let state = logic.placeComponent(logic.defaultState(), "firewall");
  state = logic.disconnect(state, "ont", "web");
  state = logic.tryConnect(state, "ont", "firewall", t).state;
  state = logic.tryConnect(state, "firewall", "web", t).state;
  assert.equal(logic.inspectModel(state).firewalled, true);
});

test("placed components can be removed with their wires", () => {
  let state = logic.placeComponent(logic.defaultState(), "backup");
  state = logic.tryConnect(state, "backup", "web", t).state;
  state = logic.removeComponent(state, "backup");
  assert.deepEqual(state.placed, []);
  assert.equal(state.connections.some((edge) => edge.from === "backup" || edge.to === "backup"), false);
});

test("DNS cannot connect directly to the website", () => {
  const state = logic.defaultState();
  assert.equal(logic.whyIllegal(state, "ddns", "web", t), "why.dnsDirectPc");
});

test("scan without firewall fails", () => {
  const result = logic.simulate(logic.defaultState(), { incident: "scan", seed: 1 });
  assert.equal(result.grade, "fail");
  assert.ok(result.availability < 0.9);
});

test("wired kit survives scan", () => {
  const result = logic.simulate(wireKit(), { incident: "scan", seed: 7 });
  assert.equal(result.grade, "pass");
});

test("blocked scan without backup does not claim a breach", () => {
  let state = logic.placeComponent(logic.defaultState(), "firewall");
  state = logic.disconnect(state, "ont", "web");
  state = logic.tryConnect(state, "ont", "firewall", t).state;
  state = logic.tryConnect(state, "firewall", "web", t).state;
  const result = logic.simulate(state, { incident: "scan", seed: 5 });
  assert.notEqual(result.grade, "pass");
  assert.doesNotMatch(result.postmortem.phenomenon, /改掉/);
  assert.doesNotMatch(result.postmortem.phenomenon + result.postmortem.cause, /备份|防火墙|下一步|这一课/);
});

test("power outage cannot be cleared in Level 0", () => {
  const result = logic.simulate(wireKit(), { incident: "power", seed: 3 });
  assert.equal(result.incident, "power");
  assert.equal(result.frames.filter((frame) => frame.flags.powerDown).length, 1);
  assert.ok(result.availability < 1);
  assert.equal(result.grade, "pass");
  assert.match(result.postmortem.phenomenon, /亮/);
  assert.match(result.postmortem.cause, /停电/);
  assert.equal(result.postmortem.next, undefined);
  assert.equal(result.postmortem.lesson, undefined);
  assert.doesNotMatch(result.postmortem.phenomenon + result.postmortem.cause, /上云|下一步|这一课/);
});

test("random incident uses the provided seed", () => {
  const a = logic.simulate(logic.defaultState(), { seed: 11 });
  const b = logic.simulate(logic.defaultState(), { seed: 11 });
  const c = logic.simulate(logic.defaultState(), { seed: 99 });
  assert.equal(a.incident, b.incident);
  assert.equal(a.seed, 11);
  assert.ok(logic.INCIDENTS.includes(c.incident));
});

test("save roundtrip keeps schemaVersion 2", () => {
  const memory = {
    data: {},
    getItem(key) {
      return this.data[key] || null;
    },
    setItem(key, value) {
      this.data[key] = value;
    },
  };
  const state = logic.placeComponent(logic.defaultState(), "https");
  assert.equal(logic.writeSave(memory, state), true);
  const loaded = logic.loadSave(memory);
  assert.equal(loaded.state.schemaVersion, 2);
  assert.deepEqual(loaded.state.placed, ["https"]);
});

test("the same direction again removes only that wire", () => {
  const state = logic.defaultState();
  const result = logic.tryConnect(state, "ddns", "ont", t);
  assert.equal(result.ok, true);
  assert.equal(result.removed, true);
  assert.equal(result.state.connections.some((edge) => edge.from === "ddns" && edge.to === "ont"), false);
  assert.equal(result.state.connections.some((edge) => edge.from === "visitor" && edge.to === "ont"), true);
});

test("the opposite direction adds a second wire", () => {
  const state = logic.defaultState();
  const added = logic.tryConnect(state, "ont", "ddns", t);
  assert.equal(added.ok, true);
  assert.equal(added.removed, undefined);
  assert.equal(added.state.connections.some((edge) => edge.from === "ddns" && edge.to === "ont"), true);
  assert.equal(added.state.connections.some((edge) => edge.from === "ont" && edge.to === "ddns"), true);
  const cut = logic.disconnect(added.state, "ont", "ddns");
  assert.equal(cut.connections.some((edge) => edge.from === "ont" && edge.to === "ddns"), false);
  assert.equal(cut.connections.some((edge) => edge.from === "ddns" && edge.to === "ont"), true);
});

test("a wire back out to the modem is rejected", () => {
  let state = logic.placeComponent(logic.defaultState(), "firewall");
  const webToOnt = logic.tryConnect(state, "web", "ont", t);
  assert.equal(webToOnt.ok, false);
  assert.equal(webToOnt.reason, "why.outward");
  const fwToOnt = logic.tryConnect(state, "firewall", "ont", t);
  assert.equal(fwToOnt.ok, false);
  assert.equal(state.connections.some((edge) => edge.to === "ont" && edge.from !== "visitor" && edge.from !== "ddns"), false);
});

test("firewall and HTTPS may point at each other", () => {
  let state = logic.placeComponent(logic.defaultState(), "firewall");
  state = logic.placeComponent(state, "https");
  const forward = logic.tryConnect(state, "firewall", "https", t);
  assert.equal(forward.ok, true);
  const back = logic.tryConnect(forward.state, "https", "firewall", t);
  assert.equal(back.ok, true);
  assert.equal(back.state.connections.some((edge) => edge.from === "firewall" && edge.to === "https"), true);
  assert.equal(back.state.connections.some((edge) => edge.from === "https" && edge.to === "firewall"), true);
});

test("the website does not start a request wire", () => {
  let state = logic.placeComponent(logic.defaultState(), "firewall");
  const toFirewall = logic.tryConnect(state, "web", "firewall", t);
  assert.equal(toFirewall.ok, false);
  assert.equal(toFirewall.reason, "why.webSource");
  state = logic.placeComponent(state, "ddnsClient");
  const domainBack = logic.tryConnect(state, "ddns", "ddnsClient", t);
  assert.equal(domainBack.ok, false);
  assert.equal(domainBack.reason, "why.ddnsUpdate");
  assert.equal(logic.tryConnect(state, "ddnsClient", "ddns", t).ok, true);
});

test("loading drops a saved wire that points back at the modem", () => {
  const loaded = logic.deserialize({
    schemaVersion: 2,
    placed: ["firewall"],
    connections: [
      { from: "visitor", to: "ddns", kind: "traffic" },
      { from: "ddns", to: "ont", kind: "link" },
      { from: "visitor", to: "ont", kind: "traffic" },
      { from: "ont", to: "web", kind: "traffic" },
      { from: "web", to: "ont", kind: "traffic" },
      { from: "firewall", to: "ont", kind: "traffic" },
    ],
    positions: {},
    requestLine: true,
  });
  assert.equal(loaded.connections.some((edge) => edge.from === "web" && edge.to === "ont"), false);
  assert.equal(loaded.connections.some((edge) => edge.from === "firewall" && edge.to === "ont"), false);
  assert.equal(loaded.connections.some((edge) => edge.from === "ont" && edge.to === "web"), true);
  assert.equal(logic.inspectModel(loaded).reaches, true);
});

test("optical modem cannot move and DNS links straight to it", () => {
  const state = logic.defaultState();
  assert.equal(logic.LOCKED.includes("publicIp"), false);
  assert.deepEqual(logic.moveComponent(state, "ont", { x: 10, y: 10 }).positions.ont, state.positions.ont);
  assert.equal(state.connections.some((edge) => edge.from === "ddns" && edge.to === "ont" && edge.kind === "link"), true);
  assert.equal(state.connections.some((edge) => edge.from === "visitor" && edge.to === "ont" && edge.kind === "traffic"), true);
  assert.equal(logic.tryConnect(logic.disconnect(state, "visitor", "ont"), "visitor", "ont", t).ok, true);
  const loaded = logic.deserialize({
    schemaVersion: 2,
    placed: [],
    connections: [
      { from: "ddns", to: "publicIp", kind: "traffic" },
      { from: "publicIp", to: "ont", kind: "traffic" },
    ],
    positions: { ont: { x: 5, y: 80 }, publicIp: { x: 20, y: 20 } },
  });
  assert.deepEqual(loaded.positions.ont, logic.DEFAULT_POSITIONS.ont);
  assert.equal(loaded.positions.publicIp, undefined);
  assert.deepEqual(loaded.connections, [
    { from: "visitor", to: "ont", kind: "traffic" },
    { from: "ddns", to: "ont", kind: "link" },
  ]);
});

test("simulation frames report availability for the timeline", () => {
  const result = logic.simulate(logic.defaultState(), { incident: "disk", seed: 2 });
  assert.equal(result.frames.length, logic.TICKS);
  assert.equal(result.frames.every((frame) => frame.ok + frame.fail > 0), true);
  assert.equal(result.frames.some((frame) => frame.fail > 0), true);
});

test("clearing connections removes every link on a component", () => {
  const state = logic.clearConnections(logic.defaultState(), "ont");
  assert.equal(state.connections.some((edge) => edge.from === "ont" || edge.to === "ont"), false);
  assert.equal(state.placed.length, 0);
});

test("old PC is a boundary and DDNS updates the domain on a solid line", () => {
  let state = logic.placeComponent(logic.defaultState(), "ddnsClient");
  state = logic.placeComponent(state, "backup");
  assert.equal(logic.whyIllegal(state, "backup", "oldPc", t), "why.pcBoundary");
  assert.equal(logic.whyIllegal(state, "visitor", "oldPc", t), "why.pcBoundary");
  const cut = logic.disconnect(logic.defaultState(), "visitor", "ont");
  const memory = { data: {}, getItem(key) { return this.data[key] || null; }, setItem(key, value) { this.data[key] = value; } };
  logic.writeSave(memory, cut);
  assert.equal(logic.loadSave(memory).state.connections.some((edge) => edge.from === "visitor" && edge.to === "ont"), false);
  assert.equal(logic.tryConnect(state, "ddnsClient", "ddns", t).state.connections.some((edge) => edge.from === "ddnsClient" && edge.to === "ddns" && edge.kind === "traffic"), true);
  assert.equal(logic.tryConnect(state, "backup", "web", t).state.connections.some((edge) => edge.from === "backup" && edge.to === "web" && edge.kind === "link"), true);
});

test("a random 90-day run repeats scans and DNS changes", () => {
  const result = logic.simulate(logic.defaultState(), { seed: 11 });
  const count = (text) => result.timeline.filter((item) => item.text === text).length;
  assert.equal(result.frames.length, 180);
  assert.ok(count("公网上出现针对家庭宽带常见端口的扫描。") >= 2);
  assert.ok(count("宽带重拨，公网 IP 变了，或域名记录失效。") >= 2);
  const again = logic.simulate(logic.defaultState(), { seed: 11 });
  assert.deepEqual(again.timeline, result.timeline);
});

test("every random run includes each fault at least once", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const result = logic.simulate(logic.defaultState(), { seed });
    for (const name of logic.INCIDENTS) assert.ok(result.incidents.includes(name), seed + " missing " + name);
    const count = (text) => result.timeline.filter((item) => item.text === text).length;
    assert.ok(count("公网上出现针对家庭宽带常见端口的扫描。") >= 1);
    assert.ok(count("客厅电脑的系统盘开始读失败。") >= 1);
    assert.ok(count("家里跳闸，客厅断电。") >= 1);
    assert.ok(count("宽带重拨，公网 IP 变了，或域名记录失效。") >= 1);
  }
});

test("a wired kit can pass a full run that includes a power outage", () => {
  const result = logic.simulate(wireKit(), { seed: 11 });
  assert.equal(result.incidents.includes("power"), true);
  assert.equal(result.incidents.includes("disk"), true);
  assert.equal(result.frames.some((frame) => frame.flags.restored), true);
  assert.equal(result.frames.filter((frame) => frame.flags.powerDown).length >= 1, true);
  assert.ok(result.availability >= 0.9);
  assert.equal(result.grade, "pass");
});

test("a wired backup restores within one cycle", () => {
  const result = logic.simulate(wireKit(), { incident: "disk", seed: 4 });
  const down = result.frames.filter((frame) => frame.flags.diskDead).length;
  assert.equal(down, 1);
  assert.equal(result.frames.some((frame) => frame.flags.restored), true);
});

test("old schema resets", () => {
  const memory = {
    getItem() {
      return JSON.stringify({ schemaVersion: 1, placed: ["ups"] });
    },
    setItem() {},
  };
  assert.deepEqual(logic.loadSave(memory).state.placed, []);
});
