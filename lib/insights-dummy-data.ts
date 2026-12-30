import {
  createInsightRecord,
  sortByModifiedDesc,
  updateInsightRecord,
} from "../functions/www-insights/insight-record.js";
import type { Insight, InsightInput } from "@/lib/types/insight";

/** Dev/QA sample data — QA_DUMMY_DATA (any env) or INSIGHTS_DUMMY_DATA=1 (dev only). */
export function shouldUseInsightsDummyData(): boolean {
  if (process.env.QA_DUMMY_DATA === "1") return true;
  if (process.env.NODE_ENV !== "development") return false;
  return process.env.INSIGHTS_DUMMY_DATA === "1";
}

const dummyInsights: Insight[] = [
  {
    id: "dummy-insight-published",
    slug: "why-pay-per-use",
    title_zh: "为什么个人站点要按量计费",
    title_en: "Why a personal site should bill on usage",
    body_zh:
      "固定小时费用会在零流量时继续收钱。函数计算按次调用、对象存储按流量，更适合一个人的站点。\n\n```js\nconst minInstances = 0;\n```\n",
    body_en:
      "Hourly fees keep charging at zero traffic. Pay-per-invocation functions and traffic-priced storage fit a one-person site.\n\n```js\nconst minInstances = 0;\n```\n",
    tags: ["cost", "serverless"],
    status: "published",
    created_at: "2026-12-20T02:00:00.000Z",
    modified_at: "2026-12-21T08:00:00.000Z",
    published_at: "2026-12-20T02:00:00.000Z",
  },
  {
    id: "dummy-insight-bilingual",
    slug: "language-fallback",
    title_zh: "语言可以缺一边",
    title_en: "",
    body_zh: "发布不要求中英都齐。缺的一侧回退到另一侧，并标「原文」。",
    body_en: "",
    tags: ["i18n"],
    status: "published",
    created_at: "2026-12-18T02:00:00.000Z",
    modified_at: "2026-12-18T02:00:00.000Z",
    published_at: "2026-12-18T02:00:00.000Z",
  },
  {
    id: "dummy-insight-draft",
    slug: "still-a-draft",
    title_zh: "还没写完",
    title_en: "Not ready",
    body_zh: "草稿不会出现在 www 上。",
    body_en: "Drafts stay off the public site.",
    tags: ["draft"],
    status: "draft",
    created_at: "2026-12-22T02:00:00.000Z",
    modified_at: "2026-12-22T02:00:00.000Z",
    published_at: "",
  },
];

function clone(insight: Insight): Insight {
  return { ...insight, tags: [...insight.tags] };
}

export function listDummyInsights(): Insight[] {
  return dummyInsights.map(clone).sort(sortByModifiedDesc);
}

export function createDummyInsight(input: InsightInput): Insight {
  const created = createInsightRecord(dummyInsights, input);
  dummyInsights.push(created);
  return clone(created);
}

export function updateDummyInsight(id: string, patch: InsightInput): Insight | null {
  const updated = updateInsightRecord(dummyInsights, id, patch);
  if (!updated) return null;
  const index = dummyInsights.findIndex((row) => row.id === id);
  dummyInsights[index] = updated;
  return clone(updated);
}

export function deleteDummyInsight(id: string): Insight | null {
  const index = dummyInsights.findIndex((row) => row.id === id);
  if (index < 0) return null;
  const [removed] = dummyInsights.splice(index, 1);
  return clone(removed);
}
