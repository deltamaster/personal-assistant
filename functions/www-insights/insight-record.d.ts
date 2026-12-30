export const TABLE: string;
export const PK: string;
export const MAX_SLUG_LENGTH: number;
export const RESERVED_SLUGS: Set<string>;

export type InsightStatus = "draft" | "published";

export type InsightRecord = {
  id: string;
  slug: string;
  title_zh: string;
  title_en: string;
  body_zh: string;
  body_en: string;
  tags: string[];
  status: InsightStatus;
  created_at: string;
  modified_at: string;
  published_at: string;
};

export type InsightInput = {
  id?: string;
  slug?: string;
  title_zh?: string;
  title_en?: string;
  body_zh?: string;
  body_en?: string;
  tags?: unknown;
  status?: string;
};

export function normalizeTags(value: unknown): string[];
export function normalizeSlug(value: unknown): string;
export function validateSlug(value: unknown): string;
export function normalizeStatus(value: unknown, fallback?: InsightStatus): InsightStatus;
export function excerptFromMarkdown(source: unknown, max?: number): string;
export function isPublishedInsight(insight: { status?: string } | null | undefined): boolean;
export function insightHasBeenPublished(
  insight: { status?: string; published_at?: string } | null | undefined
): boolean;
export function insightSlugLocked(
  insight: { status?: string; published_at?: string } | null | undefined
): boolean;
export function canPublish(insight: Partial<InsightRecord> | null | undefined): boolean;
export function assertPublishable(insight: Partial<InsightRecord>): void;
export function pickLocalized(
  insight: Partial<InsightRecord> | null | undefined,
  lang: string,
  field: "title" | "body" | "excerpt"
): { value: string; fallback: boolean };
export function matchesInsightSearch(insight: InsightRecord, query: unknown): boolean;
export function sortByCreatedDesc(a: InsightRecord, b: InsightRecord): number;
export function sortByModifiedDesc(a: InsightRecord, b: InsightRecord): number;
export function generateId(existing: Set<string> | string[]): string;
export function rowToInsight(raw: Record<string, unknown>): InsightRecord | null;
export function toPublicInsight(
  insight: InsightRecord,
  options?: { includeBody?: boolean }
): {
  id: string;
  slug: string;
  title_zh: string;
  title_en: string;
  tags: string[];
  created_at: string;
  modified_at: string;
  excerpt_zh: string;
  excerpt_en: string;
  body_zh?: string;
  body_en?: string;
};
export function slugTaken(existing: InsightRecord[], slug: string, exceptId?: string): boolean;
export function createInsightRecord(
  existing: InsightRecord[],
  input: InsightInput,
  now?: string
): InsightRecord;
export function applyInsightPatch(
  current: InsightRecord,
  patch: InsightInput,
  now?: string
): InsightRecord;
export function updateInsightRecord(
  existing: InsightRecord[],
  id: string,
  patch: InsightInput,
  now?: string
): InsightRecord | null;
export function publishedInsights(rows: InsightRecord[]): InsightRecord[];
export function findPublishedBySlug(rows: InsightRecord[], slug: unknown): InsightRecord | null;
