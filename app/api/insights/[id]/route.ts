import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api-auth";
import { isOtsConfigured } from "@/lib/ots-config";
import { deleteInsight, listInsights, updateInsight } from "@/lib/ots/insights";
import { purgeInsightUrls } from "@/lib/cdn-purge";
import {
  deleteDummyInsight,
  shouldUseInsightsDummyData,
  updateDummyInsight,
} from "@/lib/insights-dummy-data";
import type { Insight, InsightInput } from "@/lib/types/insight";

type RouteContext = { params: { id: string } };

function insightError(e: unknown, fallback: string) {
  const message = e instanceof Error ? e.message : fallback;
  const status = /already exists|cannot be changed/.test(message)
    ? 409
    : /required|too long|reserved|must be|too many tags|tag |status must|a title|a body|At least one field/.test(
          message
        )
      ? 400
      : 500;
  return NextResponse.json({ error: message }, { status });
}

function shouldPurge(before: Insight | null, after: Insight | null): string | undefined {
  if (after?.status === "published") return after.slug;
  if (before?.status === "published") return before.slug;
  return undefined;
}

export async function PUT(request: Request, context: RouteContext) {
  const { error } = await requireSession();
  if (error) return error;

  const id = decodeURIComponent(context.params.id);
  let body: InsightInput;
  try {
    body = (await request.json()) as InsightInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    if (shouldUseInsightsDummyData()) {
      const updated = updateDummyInsight(id, body);
      if (!updated) return NextResponse.json({ error: "Insight not found" }, { status: 404 });
      return NextResponse.json(updated);
    }
    if (!isOtsConfigured()) {
      return NextResponse.json({ error: "OTS is not configured" }, { status: 503 });
    }
    const existing = await listInsights();
    const before = existing.find((row) => row.id === id) ?? null;
    const insight = await updateInsight(id, body);
    if (!insight) {
      return NextResponse.json({ error: "Insight not found" }, { status: 404 });
    }
    const slug = shouldPurge(before, insight);
    if (slug) await purgeInsightUrls(slug);
    return NextResponse.json(insight);
  } catch (e) {
    console.error(`PUT /api/insights/${id}`, e);
    return insightError(e, "Failed to update insight");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { error } = await requireSession();
  if (error) return error;

  const id = decodeURIComponent(context.params.id);

  try {
    if (shouldUseInsightsDummyData()) {
      const deleted = deleteDummyInsight(id);
      if (!deleted) return NextResponse.json({ error: "Insight not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
    if (!isOtsConfigured()) {
      return NextResponse.json({ error: "OTS is not configured" }, { status: 503 });
    }
    const deleted = await deleteInsight(id);
    if (!deleted) {
      return NextResponse.json({ error: "Insight not found" }, { status: 404 });
    }
    if (deleted.status === "published") await purgeInsightUrls(deleted.slug);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(`DELETE /api/insights/${id}`, e);
    return insightError(e, "Failed to delete insight");
  }
}
