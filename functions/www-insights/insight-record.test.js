const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateSlug,
  normalizeTags,
  createInsightRecord,
  applyInsightPatch,
  updateInsightRecord,
  isPublishedInsight,
  insightSlugLocked,
  publishedInsights,
  findPublishedBySlug,
  matchesInsightSearch,
  canPublish,
  pickLocalized,
  rowToInsight,
} = require("./insight-record");

test("validateSlug accepts kebab-case and rejects reserved or illegal values", () => {
  assert.equal(validateSlug("hello-world"), "hello-world");
  assert.equal(validateSlug("  ABC-12  "), "abc-12");
  assert.throws(() => validateSlug(""), /required/);
  assert.throws(() => validateSlug("api"), /reserved/);
  assert.throws(() => validateSlug("-leading"), /lowercase/);
  assert.throws(() => validateSlug("trailing-"), /lowercase/);
  assert.throws(() => validateSlug("has_underscore"), /lowercase/);
  assert.throws(() => validateSlug("a".repeat(81)), /too long/);
});

test("normalizeTags follows the songs-style word rules", () => {
  assert.deepEqual(normalizeTags(["Cloud Native", "cloud-native", "SRE"]), ["cloud-native", "sre"]);
  assert.deepEqual(normalizeTags("平台, 工程"), ["平台", "工程"]);
  assert.throws(() => normalizeTags(["bad/tag"]), /tag must be a word/);
});

test("createInsightRecord requires a unique slug and starts as draft unless published", () => {
  const now = "2026-12-30T04:00:00.000Z";
  const created = createInsightRecord([], { slug: "first-note", title_zh: "草稿" }, now);
  assert.equal(created.status, "draft");
  assert.equal(created.slug, "first-note");
  assert.equal(created.published_at, "");
  assert.match(created.id, /^[0-9a-f-]{36}$/);
  assert.throws(
    () => createInsightRecord([created], { slug: "first-note", title_zh: "重复" }),
    /already exists/
  );
  assert.throws(
    () => createInsightRecord([], { slug: "empty-pub", status: "published" }),
    /title is required/
  );
});

test("draft slug can change until the note is published", () => {
  const now = "2026-12-30T04:00:00.000Z";
  const later = "2026-12-30T05:00:00.000Z";
  const draft = createInsightRecord([], { slug: "keep-me", title_zh: "一", body_zh: "正文" }, now);
  assert.equal(insightSlugLocked(draft), false);
  const renamed = applyInsightPatch(draft, { slug: "renamed-draft" }, later);
  assert.equal(renamed.slug, "renamed-draft");
  assert.equal(renamed.published_at, "");
  const same = applyInsightPatch(renamed, { slug: "renamed-draft", title_en: "One" }, later);
  assert.equal(same.slug, "renamed-draft");
  assert.equal(same.title_en, "One");
  assert.throws(() => applyInsightPatch(draft, { slug: "api" }), /reserved/);
  assert.throws(() => applyInsightPatch(draft, { slug: "has_underscore" }), /lowercase/);
});

test("published slug cannot change, and unpublish keeps it locked", () => {
  const now = "2026-12-30T04:00:00.000Z";
  const later = "2026-12-30T05:00:00.000Z";
  const unpublishedAt = "2026-12-30T06:00:00.000Z";
  const published = createInsightRecord(
    [],
    { slug: "live-note", title_zh: "已发布", body_zh: "正文", status: "published" },
    now
  );
  assert.equal(published.published_at, now);
  assert.equal(insightSlugLocked(published), true);
  assert.throws(() => applyInsightPatch(published, { slug: "renamed-live" }, later), /cannot be changed/);
  const stillLive = applyInsightPatch(published, { slug: "live-note", title_en: "Live" }, later);
  assert.equal(stillLive.slug, "live-note");
  const unpublished = applyInsightPatch(stillLive, { status: "draft" }, unpublishedAt);
  assert.equal(unpublished.status, "draft");
  assert.equal(unpublished.published_at, now);
  assert.equal(insightSlugLocked(unpublished), true);
  assert.throws(
    () => applyInsightPatch(unpublished, { slug: "renamed-after-unpublish" }),
    /cannot be changed/
  );
});

test("legacy published rows lock the slug from status even without published_at", () => {
  const legacyPublished = {
    id: "legacy-live",
    slug: "old-live",
    title_zh: "旧稿",
    title_en: "",
    body_zh: "正文",
    body_en: "",
    tags: [],
    status: "published",
    created_at: "2026-12-01T00:00:00.000Z",
    modified_at: "2026-12-01T00:00:00.000Z",
    published_at: "",
  };
  assert.equal(insightSlugLocked(legacyPublished), true);
  assert.throws(() => applyInsightPatch(legacyPublished, { slug: "new-live" }), /cannot be changed/);
  const unpublished = applyInsightPatch(legacyPublished, { status: "draft" }, "2026-12-30T06:00:00.000Z");
  assert.equal(unpublished.published_at, "2026-12-30T06:00:00.000Z");
  assert.throws(() => applyInsightPatch(unpublished, { slug: "new-live" }), /cannot be changed/);
});

test("updateInsightRecord rejects a draft slug that is already taken", () => {
  const first = createInsightRecord([], { slug: "taken", title_zh: "一" });
  const second = createInsightRecord([first], { slug: "free", title_zh: "二" });
  assert.throws(
    () => updateInsightRecord([first, second], second.id, { slug: "taken" }),
    /already exists/
  );
});

test("publish filter omits drafts and 404s unpublished slugs", () => {
  const now = "2026-12-01T00:00:00.000Z";
  const later = "2026-12-20T00:00:00.000Z";
  const draft = createInsightRecord([], {
    slug: "secret",
    title_zh: "草稿",
    body_zh: "还没写完",
    status: "draft",
  }, now);
  const live = createInsightRecord([draft], {
    slug: "live-piece",
    title_zh: "已发布",
    body_zh: "正文",
    status: "published",
  }, later);
  const olderLive = createInsightRecord([draft, live], {
    slug: "older",
    title_en: "Older",
    body_en: "Body",
    status: "published",
  }, "2026-11-01T00:00:00.000Z");
  const rows = [draft, live, olderLive];
  assert.equal(isPublishedInsight(draft), false);
  assert.equal(isPublishedInsight(live), true);
  const published = publishedInsights(rows);
  assert.deepEqual(
    published.map((row) => row.slug),
    ["live-piece", "older"]
  );
  assert.equal(findPublishedBySlug(rows, "secret"), null);
  assert.equal(findPublishedBySlug(rows, "live-piece")?.id, live.id);
});

test("search matches both titles and tags, not the body", () => {
  const insight = createInsightRecord([], {
    slug: "search-me",
    title_zh: "云原生平台",
    title_en: "Cloud platform",
    body_zh: "密钥 rotation 不应该被搜到",
    tags: ["sre", "platform"],
    status: "published",
  });
  assert.equal(matchesInsightSearch(insight, "云原生"), true);
  assert.equal(matchesInsightSearch(insight, "CLOUD"), true);
  assert.equal(matchesInsightSearch(insight, "sre"), true);
  assert.equal(matchesInsightSearch(insight, "platform cloud"), true);
  assert.equal(matchesInsightSearch(insight, "rotation"), false);
});

test("language fallback uses the other side when one is missing", () => {
  const insight = { title_zh: "中文标题", title_en: "", body_zh: "", body_en: "English body" };
  assert.deepEqual(pickLocalized(insight, "en", "title"), { value: "中文标题", fallback: true });
  assert.deepEqual(pickLocalized(insight, "zh", "body"), { value: "English body", fallback: true });
  assert.equal(canPublish(insight), false);
  assert.equal(canPublish({ ...insight, slug: "ok-note", body_zh: "有正文" }), true);
});

test("rowToInsight maps OTS columns and defaults a bad status to draft", () => {
  const insight = rowToInsight({
    insight_id: "abc",
    slug: "From-OTS",
    title_zh: "题",
    tags: '["SRE","sre"]',
    status: "nope",
  });
  assert.equal(insight.id, "abc");
  assert.equal(insight.slug, "from-ots");
  assert.deepEqual(insight.tags, ["sre"]);
  assert.equal(insight.status, "draft");
  assert.equal(insight.published_at, "");
});

test("rowToInsight maps published_at when present", () => {
  const insight = rowToInsight({
    insight_id: "abc",
    slug: "was-live",
    status: "draft",
    published_at: "2026-12-20T02:00:00.000Z",
  });
  assert.equal(insight.published_at, "2026-12-20T02:00:00.000Z");
  assert.equal(insightSlugLocked(insight), true);
});

test("updateInsightRecord returns null when the id is missing", () => {
  assert.equal(updateInsightRecord([], "missing", { title_zh: "x" }), null);
});
