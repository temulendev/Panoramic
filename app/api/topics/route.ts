import { NextResponse } from "next/server";
import { getTopicPreviews } from "@/lib/analyze";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const previews = await getTopicPreviews();
    return NextResponse.json({ previews });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message, previews: [] },
      { status: 500 }
    );
  }
}
