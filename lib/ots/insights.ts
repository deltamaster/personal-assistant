import { getOtsClient, nextStartPrimaryKey, rowToObject, toAttributeColumns } from "@/lib/ots";
import { otsCall, TableStore } from "@/lib/ots-client";
import {
  TABLE,
  createInsightRecord,
  rowToInsight,
  updateInsightRecord,
  type InsightRecord,
} from "../../functions/www-insights/insight-record.js";
import type { InsightInput } from "@/lib/types/insight";

const TABLE_NAME = process.env.INSIGHTS_TABLE?.trim() || TABLE;

function fromRow(row: Parameters<typeof rowToObject>[0]): InsightRecord | null {
  return rowToInsight(rowToObject(row));
}

export async function listInsights(): Promise<InsightRecord[]> {
  const client = await getOtsClient();
  const insights: InsightRecord[] = [];
  let startKey: Record<string, unknown>[] = [{ insight_id: TableStore.INF_MIN }];
  let done = false;

  while (!done) {
    const result = await otsCall<{
      rows?: unknown[];
      nextStartPrimaryKey?: { name: string; value: unknown }[];
    }>(client.getRange.bind(client), {
      tableName: TABLE_NAME,
      direction: TableStore.Direction.FORWARD,
      inclusiveStartPrimaryKey: startKey,
      exclusiveEndPrimaryKey: [{ insight_id: TableStore.INF_MAX }],
      limit: 100,
    });

    for (const row of result.rows ?? []) {
      const insight = fromRow(row as Parameters<typeof rowToObject>[0]);
      if (insight) insights.push(insight);
    }

    const next = result.nextStartPrimaryKey;
    if (next?.length) {
      startKey = nextStartPrimaryKey(next);
    } else {
      done = true;
    }
  }

  return insights;
}

async function putInsight(insight: InsightRecord): Promise<void> {
  const client = await getOtsClient();
  await otsCall(client.putRow.bind(client), {
    tableName: TABLE_NAME,
    condition: new TableStore.Condition(TableStore.RowExistenceExpectation.IGNORE, null),
    primaryKey: [{ insight_id: insight.id }],
    attributeColumns: toAttributeColumns({
      slug: insight.slug,
      title_zh: insight.title_zh,
      title_en: insight.title_en,
      body_zh: insight.body_zh,
      body_en: insight.body_en,
      tags: JSON.stringify(insight.tags),
      status: insight.status,
      created_at: insight.created_at,
      modified_at: insight.modified_at,
      published_at: insight.published_at ?? "",
    }),
  });
}

export async function createInsight(input: InsightInput): Promise<InsightRecord> {
  const existing = await listInsights();
  const created = createInsightRecord(existing, input);
  await putInsight(created);
  return created;
}

export async function updateInsight(id: string, patch: InsightInput): Promise<InsightRecord | null> {
  const existing = await listInsights();
  const updated = updateInsightRecord(existing, id, patch);
  if (!updated) return null;
  await putInsight(updated);
  return updated;
}

export async function deleteInsight(id: string): Promise<InsightRecord | null> {
  const existing = await listInsights();
  const current = existing.find((row) => row.id === id);
  if (!current) return null;

  const client = (await getOtsClient()) as unknown as {
    deleteRow: (
      params: Record<string, unknown>,
      callback: (err: Error | null, data?: unknown) => void
    ) => void;
  };
  await otsCall(client.deleteRow.bind(client), {
    tableName: TABLE_NAME,
    condition: new TableStore.Condition(TableStore.RowExistenceExpectation.IGNORE, null),
    primaryKey: [{ insight_id: id }],
  });
  return current;
}
