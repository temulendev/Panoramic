import { NextResponse } from "next/server";
import { getTopicAnalysis, getTopicArticles } from "@/lib/analyze";
import { getTopic } from "@/lib/topics";
import type { TopicId } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const topic = getTopic(params.id);
  if (!topic) {
    return NextResponse.json({ error: "Unknown topic" }, { status: 404 });
  }
  try {
    const [analysis, articles] = await Promise.all([
      getTopicAnalysis(topic.id as TopicId),
      getTopicArticles(topic.id as TopicId),
    ]);
    return NextResponse.json({ topic, analysis, articles });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
