const crypto = require("crypto");

const TABLE = "www_insights";
const PK = "insight_id";
const MAX_SLUG_LENGTH = 80;
const MAX_TAGS = 16;
const MAX_TAG_LENGTH = 32;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_SLUGS = new Set(["api"]);
const STATUSES = new Set(["draft", "published"]);

function normalizeTag(value) {
  const tag = String(value).trim().toLowerCase().replace(/\s+/g, "-");
  if (!tag) return "";
  if (tag.length > MAX_TAG_LENGTH) {
    throw new Error("tag is too long");
  }
  if (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(tag)) {
    throw new Error("tag must be a word");
  }
  return tag;
}

function normalizeTags(value) {
  let items = [];
  if (Array.isArray(value)) {
    items = value;
  } else if (value == null || value === "") {
    items = [];
  } else {
    const text = String(value).trim();
    if (text.startsWith("[")) {
      try {
        const parsed = JSON.parse(text);
        items = Array.isArray(parsed) ? parsed : text.split(/[,，]/);
      } catch {
        items = text.split(/[,，]/);
      }
    } else {
      items = text.split(/[,，]/);
    }
  }
  const tags = [];
  const seen = new Set();
  for (const item of items) {
    const tag = normalizeTag(item);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  if (tags.length > MAX_TAGS) {
    throw new Error("too many tags");
  }
  return tags;
}

function normalizeSlug(value) {
  return String(value ?? "").trim().toLowerCase();
}

function validateSlug(value) {
  const slug = normalizeSlug(value);
  if (!slug) throw new Error("slug is required");
  if (slug.length > MAX_SLUG_LENGTH) throw new Error("slug is too long");
  if (RESERVED_SLUGS.has(slug)) throw new Error("slug is reserved");
  if (!SLUG_RE.test(slug)) {
    throw new Error("slug must be lowercase letters, numbers, and hyphens");
  }
  return slug;
}

function normalizeStatus(value, fallback = "draft") {
  if (value == null || value === "") return fallback;
  const status = String(value).trim().toLowerCase();
  if (!STATUSES.has(status)) throw new Error("status must be draft or published");
  return status;
}

function normalizeText(value) {
  if (value == null) return "";
  return String(value);
}

function trimText(value) {
  return normalizeText(value).trim();
}

function hasText(value) {
  return trimText(value).length > 0;
}

function excerptFromMarkdown(source, max = 120) {
  const text = normalizeText(source)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

function isPublishedInsight(insight) {
  return insight?.status === "published";
}

function normalizePublishedAt(value) {
  if (value == null) return "";
  return String(value).trim();
}

function insightHasBeenPublished(insight) {
  if (!insight) return false;
  if (normalizePublishedAt(insight.published_at)) return true;
  return insight.status === "published";
}

function insightSlugLocked(insight) {
  return insightHasBeenPublished(insight);
}

function firstPublishedAt(current, nextStatus, now) {
  const existing = normalizePublishedAt(current?.published_at);
  if (existing) return existing;
  if (current?.status === "published" || nextStatus === "published") return now;
  return "";
}

function canPublish(insight) {
  if (!insight) return false;
  try {
    validateSlug(insight.slug);
  } catch {
    return false;
  }
  const hasTitle = hasText(insight.title_zh) || hasText(insight.title_en);
  const hasBody = hasText(insight.body_zh) || hasText(insight.body_en);
  return hasTitle && hasBody;
}

function assertPublishable(insight) {
  validateSlug(insight.slug);
  if (!hasText(insight.title_zh) && !hasText(insight.title_en)) {
    throw new Error("a title is required to publish");
  }
  if (!hasText(insight.body_zh) && !hasText(insight.body_en)) {
    throw new Error("a body is required to publish");
  }
}

function pickLocalized(insight, lang, field) {
  const primaryKey = `${field}_${lang === "en" ? "en" : "zh"}`;
  const fallbackKey = lang === "en" ? `${field}_zh` : `${field}_en`;
  const primary = insight?.[primaryKey];
  if (hasText(primary)) return { value: String(primary), fallback: false };
  const other = insight?.[fallbackKey];
  if (hasText(other)) return { value: String(other), fallback: true };
  return { value: "", fallback: false };
}

function searchHaystack(insight) {
  return [insight.title_zh, insight.title_en, ...(insight.tags ?? [])]
    .filter((part) => part != null && part !== "")
    .join("\n")
    .toLowerCase();
}

function matchesInsightSearch(insight, query) {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const hay = searchHaystack(insight);
  return tokens.every((token) => hay.includes(token));
}

function sortByCreatedDesc(a, b) {
  return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
}

function sortByModifiedDesc(a, b) {
  return String(b.modified_at ?? "").localeCompare(String(a.modified_at ?? ""));
}

function generateId(existing) {
  const ids = existing instanceof Set ? existing : new Set(existing);
  let id;
  do {
    id = crypto.randomUUID();
  } while (ids.has(id));
  ids.add(id);
  return id;
}

function rowToInsight(raw) {
  const id = raw.insight_id != null ? String(raw.insight_id).trim() : raw.id != null ? String(raw.id).trim() : "";
  if (!id) return null;
  let tags = [];
  try {
    tags = normalizeTags(raw.tags);
  } catch {
    tags = [];
  }
  let status = "draft";
  try {
    status = normalizeStatus(raw.status);
  } catch {
    status = "draft";
  }
  return {
    id,
    slug: normalizeSlug(raw.slug),
    title_zh: normalizeText(raw.title_zh),
    title_en: normalizeText(raw.title_en),
    body_zh: normalizeText(raw.body_zh),
    body_en: normalizeText(raw.body_en),
    tags,
    status,
    created_at: raw.created_at != null ? String(raw.created_at) : "",
    modified_at: raw.modified_at != null ? String(raw.modified_at) : "",
    published_at: normalizePublishedAt(raw.published_at),
  };
}

function toPublicInsight(insight, { includeBody = false } = {}) {
  const item = {
    id: insight.id,
    slug: insight.slug,
    title_zh: insight.title_zh,
    title_en: insight.title_en,
    tags: [...(insight.tags ?? [])],
    created_at: insight.created_at,
    modified_at: insight.modified_at,
    excerpt_zh: excerptFromMarkdown(insight.body_zh),
    excerpt_en: excerptFromMarkdown(insight.body_en),
  };
  if (includeBody) {
    item.body_zh = insight.body_zh;
    item.body_en = insight.body_en;
  }
  return item;
}

function slugTaken(existing, slug, exceptId) {
  const wanted = normalizeSlug(slug);
  return existing.some((row) => row.slug === wanted && row.id !== exceptId);
}

function normalizeInsightInput(input, { requireSlug = true } = {}) {
  const slug = requireSlug || hasText(input.slug) ? validateSlug(input.slug) : "";
  return {
    slug,
    title_zh: normalizeText(input.title_zh),
    title_en: normalizeText(input.title_en),
    body_zh: normalizeText(input.body_zh),
    body_en: normalizeText(input.body_en),
    tags: normalizeTags(input.tags),
    status: normalizeStatus(input.status, "draft"),
  };
}

function createInsightRecord(existing, input, now = new Date().toISOString()) {
  const normalized = normalizeInsightInput(input, { requireSlug: true });
  if (slugTaken(existing, normalized.slug)) {
    throw new Error("slug already exists");
  }
  if (normalized.status === "published") assertPublishable(normalized);
  const ids = new Set(existing.map((row) => row.id));
  return {
    id: input.id ? String(input.id).trim() : generateId(ids),
    ...normalized,
    created_at: now,
    modified_at: now,
    published_at: normalized.status === "published" ? now : "",
  };
}

function applyInsightPatch(current, patch, now = new Date().toISOString()) {
  const has = (key) => Object.prototype.hasOwnProperty.call(patch, key);
  if (
    !has("title_zh") &&
    !has("title_en") &&
    !has("body_zh") &&
    !has("body_en") &&
    !has("tags") &&
    !has("status") &&
    !has("slug")
  ) {
    throw new Error("At least one field is required");
  }
  let slug = current.slug;
  if (has("slug") && normalizeSlug(patch.slug) !== current.slug) {
    if (insightSlugLocked(current)) {
      throw new Error("slug cannot be changed");
    }
    slug = validateSlug(patch.slug);
  }
  const next = {
    id: current.id,
    slug,
    title_zh: has("title_zh") ? normalizeText(patch.title_zh) : current.title_zh,
    title_en: has("title_en") ? normalizeText(patch.title_en) : current.title_en,
    body_zh: has("body_zh") ? normalizeText(patch.body_zh) : current.body_zh,
    body_en: has("body_en") ? normalizeText(patch.body_en) : current.body_en,
    tags: has("tags") ? normalizeTags(patch.tags) : [...(current.tags ?? [])],
    status: has("status") ? normalizeStatus(patch.status, current.status) : current.status,
    created_at: current.created_at,
    modified_at: now,
    published_at: "",
  };
  next.published_at = firstPublishedAt(current, next.status, now);
  if (next.status === "published") assertPublishable(next);
  return next;
}

function updateInsightRecord(existing, id, patch, now = new Date().toISOString()) {
  const current = existing.find((row) => row.id === id);
  if (!current) return null;
  const next = applyInsightPatch(current, patch, now);
  if (slugTaken(existing, next.slug, id)) {
    throw new Error("slug already exists");
  }
  return next;
}

function publishedInsights(rows) {
  return rows.filter(isPublishedInsight).slice().sort(sortByCreatedDesc);
}

function findPublishedBySlug(rows, slug) {
  const wanted = normalizeSlug(slug);
  if (!wanted) return null;
  return publishedInsights(rows).find((row) => row.slug === wanted) ?? null;
}

module.exports = {
  TABLE,
  PK,
  MAX_SLUG_LENGTH,
  RESERVED_SLUGS,
  normalizeTags,
  normalizeSlug,
  validateSlug,
  normalizeStatus,
  excerptFromMarkdown,
  isPublishedInsight,
  insightHasBeenPublished,
  insightSlugLocked,
  canPublish,
  assertPublishable,
  pickLocalized,
  matchesInsightSearch,
  sortByCreatedDesc,
  sortByModifiedDesc,
  generateId,
  rowToInsight,
  toPublicInsight,
  slugTaken,
  createInsightRecord,
  applyInsightPatch,
  updateInsightRecord,
  publishedInsights,
  findPublishedBySlug,
};
