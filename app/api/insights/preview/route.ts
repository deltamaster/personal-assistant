import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api-auth";
import { renderInsightMarkdown } from "../../../../functions/www-insights/markdown.js";

export async function POST(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  let body: { markdown?: unknown };
  try {
    body = (await request.json()) as { markdown?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  return NextResponse.json({ html: renderInsightMarkdown(body.markdown) });
}
