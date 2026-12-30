import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api-auth";
import { isOtsConfigured } from "@/lib/ots-config";
import { createInsight, listInsights } from "@/lib/ots/insights";
import { purgeInsightUrls } from "@/lib/cdn-purge";
import {
  createDummyInsight,
  listDummyInsights,
  shouldUseInsightsDummyData,
} from "@/lib/insights-dummy-data";
import { sortByModifiedDesc } from "../../../functions/www-insights/insight-record.js";
import type { InsightInput } from "@/lib/types/insight";

function insightError(e: unknown, fallback: string) {
  const message = e instanceof Error ? e.message : fallback;
  const status = /already exists|cannot be changed/.test(message)
    ? 409
    : /required|too long|reserved|must be|too many tags|tag |status must|a title|a body/.test(message)
      ? 400
      : 500;
  return NextResponse.json({ error: message }, { status });
}

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  if (shouldUseInsightsDummyData()) {
    return NextResponse.json({ insights: listDummyInsights() });
  }

  if (!isOtsConfigured()) {
    if (process.env.NODE_ENV === "development") {
      return NextResponse.json({ insights: [] });
    }
    return NextResponse.json({ error: "OTS is not configured" }, { status: 503 });
  }

  try {
    const insights = (await listInsights()).slice().sort(sortByModifiedDesc);
    return NextResponse.json({ insights });
  } catch (e) {
    console.error("GET /api/insights", e);
    return insightError(e, "Failed to list insights");
  }
}

export async function POST(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  let body: InsightInput;
  try {
    body = (await request.json()) as InsightInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const insight = shouldUseInsightsDummyData()
      ? createDummyInsight(body)
      : isOtsConfigured()
        ? await createInsight(body)
        : null;
    if (!shouldUseInsightsDummyData() && !isOtsConfigured()) {
      return NextResponse.json(
        { error: "OTS is not configured — add Alibaba credentials to .env.local" },
        { status: 503 }
      );
    }
    if (!insight) {
      return NextResponse.json({ error: "Failed to create insight" }, { status: 500 });
    }
    if (insight.status === "published") await purgeInsightUrls(insight.slug);
    return NextResponse.json(insight, { status: 201 });
  } catch (e) {
    console.error("POST /api/insights", e);
    return insightError(e, "Failed to create insight");
  }
}
