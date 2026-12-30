const test = require("node:test");
const assert = require("node:assert/strict");
const { handler, listInsights, routeInsightsPath } = require("./index");

test("routeInsightsPath maps list, article, json, sitemap, and unknown paths", () => {
  assert.deepEqual(routeInsightsPath("/insights/"), { kind: "list" });
  assert.deepEqual(routeInsightsPath("/insights"), { kind: "list" });
  assert.deepEqual(routeInsightsPath("/insights/index.html"), { kind: "list" });
  assert.deepEqual(routeInsightsPath("/insights/hello-world/"), { kind: "article", slug: "hello-world" });
  assert.deepEqual(routeInsightsPath("/insights/hello-world/index.html"), { kind: "article", slug: "hello-world" });
  assert.deepEqual(routeInsightsPath("/api/insights"), { kind: "json" });
  assert.deepEqual(routeInsightsPath("/insights/sitemap.xml"), { kind: "sitemap" });
  assert.deepEqual(routeInsightsPath("/songs/"), { kind: "unknown" });
});

test("handler rejects writes before touching OTS", async () => {
  const response = await handler(
    JSON.stringify({ requestContext: { http: { method: "POST", path: "/api/insights" } } })
  );
  assert.equal(response.statusCode, 405);
  assert.deepEqual(JSON.parse(response.body), { error: "method not allowed" });
});

test("handler returns 500 JSON when OTS is not configured", async () => {
  const previous = process.env.OTS_ENDPOINT;
  delete process.env.OTS_ENDPOINT;
  delete process.env.OTS_INSTANCE_NAME;
  try {
    const response = await handler(
      JSON.stringify({ requestContext: { http: { method: "GET", path: "/api/insights" } } })
    );
    assert.equal(response.statusCode, 500);
    assert.equal(JSON.parse(response.body).error, "insights unavailable");
  } finally {
    if (previous !== undefined) process.env.OTS_ENDPOINT = previous;
  }
});

test("listInsights follows the range cursor and publishedInsights is applied by the handler", async () => {
  const pages = [
    {
      rows: [
        {
          primaryKey: [{ name: "insight_id", value: "a" }],
          attributes: [
            { columnName: "slug", columnValue: "draft-note" },
            { columnName: "title_zh", columnValue: "草稿" },
            { columnName: "body_zh", columnValue: "未发布" },
            { columnName: "status", columnValue: "draft" },
            { columnName: "created_at", columnValue: "2026-12-02T00:00:00.000Z" },
          ],
        },
        {
          primaryKey: [{ name: "insight_id", value: "b" }],
          attributes: [
            { columnName: "slug", columnValue: "live-note" },
            { columnName: "title_zh", columnValue: "已发布" },
            { columnName: "body_zh", columnValue: "正文" },
            { columnName: "status", columnValue: "published" },
            { columnName: "created_at", columnValue: "2026-12-01T00:00:00.000Z" },
            { columnName: "tags", columnValue: '["sre"]' },
          ],
        },
      ],
      nextStartPrimaryKey: [{ name: "insight_id", value: "c" }],
    },
    { rows: [] },
  ];
  const client = {
    getRange(params, cb) {
      cb(null, pages.shift());
    },
  };
  const rows = await listInsights(client);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].status, "draft");
  assert.equal(rows[1].slug, "live-note");
});

test("GET article HTML 404s for drafts and unknown slugs", async () => {
  const index = require("./index");
  const originalLoad = index.loadInsights;
  index.loadInsights = async () => [
    {
      id: "d1",
      slug: "only-draft",
      title_zh: "草稿",
      title_en: "",
      body_zh: "秘密",
      body_en: "",
      tags: [],
      status: "draft",
      created_at: "2026-12-01T00:00:00.000Z",
      modified_at: "2026-12-01T00:00:00.000Z",
    },
  ];
  try {
    const draft = await handler({
      requestContext: { http: { method: "GET", path: "/insights/only-draft/" } },
    });
    assert.equal(draft.statusCode, 404);
    assert.match(draft.headers["cache-control"], /max-age=180/);
    assert.equal(draft.headers["content-disposition"], "inline");
    assert.match(draft.body, /未找到这篇洞见/);
    assert.match(draft.body, /<title>Insights \| 洞见 · Not found \| 未找到 · Hansen Hu<\/title>/);
    assert.match(draft.body, /property="og:title" content="Insights \| 洞见 · Not found \| 未找到 · Hansen Hu"/);
    assert.match(draft.body, /"title":"Not found · Insights"/);
    assert.match(draft.body, /insights\.js\?v=36/);
    assert.doesNotMatch(draft.body, /秘密/);
    const draftJson = await handler({
      requestContext: { http: { method: "GET", path: "/api/insights" } },
    });
    assert.equal(draftJson.statusCode, 200);
    assert.doesNotMatch(draftJson.body, /秘密/);
    assert.doesNotMatch(draftJson.body, /only-draft/);

    const missing = await handler({
      requestContext: { http: { method: "GET", path: "/insights/no-such-slug/" } },
    });
    assert.equal(missing.statusCode, 404);
  } finally {
    index.loadInsights = originalLoad;
  }
});

test("GET published article returns both languages in one HTML document", async () => {
  const index = require("./index");
  const originalLoad = index.loadInsights;
  index.loadInsights = async () => [
    {
      id: "p1",
      slug: "live-note",
      title_zh: "已发布",
      title_en: "Published",
      body_zh: "中文正文",
      body_en: "English body",
      tags: ["sre"],
      status: "published",
      created_at: "2026-12-01T00:00:00.000Z",
      modified_at: "2026-12-01T00:00:00.000Z",
    },
  ];
  try {
    const response = await handler({
      requestContext: { http: { method: "GET", path: "/insights/live-note/" } },
    });
    assert.equal(response.statusCode, 200);
    assert.match(response.headers["cache-control"], /max-age=86400/);
    assert.equal(response.headers["content-disposition"], "inline");
    assert.match(response.body, /已发布/);
    assert.match(response.body, /Published/);
    assert.match(response.body, /中文正文/);
    assert.match(response.body, /English body/);
    assert.match(response.body, /insight-share/);
    assert.match(response.body, /insights-ui\.js\?v=36/);
    assert.match(response.body, /insights\.css\?v=36/);
    assert.match(response.body, /<title>Insights \| 洞见 · Published \| 已发布 · Hansen Hu<\/title>/);
    assert.match(response.body, /property="og:title" content="Insights \| 洞见 · Published \| 已发布 · Hansen Hu"/);
    assert.match(response.body, /"title":"Published · Insights"/);
    assert.match(response.body, /id="insights-head-i18n"/);
    assert.match(response.body, /styles\.css\?v=13/);
    assert.match(response.body, /insight-card-date lang-zh/);
    assert.match(response.body, /insight-card-date lang-en" hidden/);
    assert.match(response.body, /insight-share-icon/);
    assert.doesNotMatch(response.body, />分享<\/button>/);
    assert.match(response.body, /data-slug="live-note"/);
    const json = await handler({
      requestContext: { http: { method: "GET", path: "/api/insights" } },
    });
    assert.equal(json.statusCode, 200);
    const payload = JSON.parse(json.body);
    assert.equal(payload.insights.length, 1);
    assert.equal(payload.insights[0].slug, "live-note");
    assert.equal(payload.insights[0].body_zh, "中文正文");
    assert.equal(payload.insights[0].body_en, "English body");
    assert.match(payload.insights[0].html_zh, /中文正文/);
    assert.match(payload.insights[0].html_en, /English body/);

    const list = await handler({
      requestContext: { http: { method: "GET", path: "/insights/" } },
    });
    assert.equal(list.statusCode, 200);
    assert.match(list.body, /insight-card-head/);
    assert.match(list.body, /insight-card-heading/);
    assert.match(list.body, /insight-share/);
    assert.doesNotMatch(list.body, /insight-card-link/);
    assert.match(list.body, /insights.css\?v=36/);
    assert.match(list.body, /<title>Insights \| 洞见 · Hansen Hu<\/title>/);
    assert.match(list.body, /property="og:title" content="Insights \| 洞见 · Hansen Hu"/);
    assert.match(list.body, /"title":"Insights · Hansen Hu"/);
    assert.match(list.body, /insight-share-icon/);
    assert.match(list.body, /insight-card-full/);
    assert.match(list.body, /中文正文/);
    assert.doesNotMatch(list.body, /insight-card-copy" href=/);
    assert.doesNotMatch(list.body, /点击正文展开全文/);
    assert.doesNotMatch(list.body, /Click the text to read the full note/);
    assert.match(list.body, /insight-card-date lang-zh/);
    assert.match(list.body, /insight-card-date lang-en" hidden/);
    assert.match(list.body, /"html_zh":/);
    assert.match(list.body, /"body_zh":"中文正文"/);
  } finally {
    index.loadInsights = originalLoad;
  }
});

test("article server title repeats the available title when one language is missing", async () => {
  const index = require("./index");
  const originalLoad = index.loadInsights;
  const previousAsset = process.env.INSIGHTS_ASSET_VERSION;
  process.env.INSIGHTS_ASSET_VERSION = "29";
  index.loadInsights = async () => [
    {
      id: "zh-only",
      slug: "zh-only",
      title_zh: "只有中文",
      title_en: "",
      body_zh: "正文",
      body_en: "",
      tags: [],
      status: "published",
      created_at: "2026-12-01T00:00:00.000Z",
      modified_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "en-only",
      slug: "en-only",
      title_zh: "",
      title_en: "English only",
      body_zh: "",
      body_en: "Body",
      tags: [],
      status: "published",
      created_at: "2026-12-01T00:00:00.000Z",
      modified_at: "2026-12-01T00:00:00.000Z",
    },
  ];
  try {
    const zhOnly = await handler({
      requestContext: { http: { method: "GET", path: "/insights/zh-only/" } },
    });
    assert.equal(zhOnly.statusCode, 200);
    assert.match(zhOnly.body, /<title>Insights \| 洞见 · 只有中文 \| 只有中文 · Hansen Hu<\/title>/);
    assert.match(zhOnly.body, /property="og:title" content="Insights \| 洞见 · 只有中文 \| 只有中文 · Hansen Hu"/);
    assert.match(zhOnly.body, /insights\.js\?v=36/);

    const enOnly = await handler({
      requestContext: { http: { method: "GET", path: "/insights/en-only/" } },
    });
    assert.equal(enOnly.statusCode, 200);
    assert.match(enOnly.body, /<title>Insights \| 洞见 · English only \| English only · Hansen Hu<\/title>/);
    assert.match(enOnly.body, /property="og:title" content="Insights \| 洞见 · English only \| English only · Hansen Hu"/);
  } finally {
    index.loadInsights = originalLoad;
    if (previousAsset === undefined) delete process.env.INSIGHTS_ASSET_VERSION;
    else process.env.INSIGHTS_ASSET_VERSION = previousAsset;
  }
});
