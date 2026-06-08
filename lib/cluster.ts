import { TOPICS } from "./topics";
import type { SourceName, Topic, TopicId } from "./types";

// Heuristic keyword clustering. Each item is scored against every topic's
// keyword set (title weighted higher than body) and assigned to the best match
// above a minimum threshold. Acceptable for an MVP per spec.
//
// The clustering LOGIC is unchanged from before; only the INPUT changed:
// for AI pipelines it now receives full article text as `content`, not an RSS
// blurb. Items without `content` (e.g. the homepage's lightweight URL index)
// cluster on the headline alone.

export interface Clusterable {
  title: string;
  content?: string;
  source: SourceName;
  publishedAt: string | null;
}

function scoreItem(item: Clusterable, topic: Topic): number {
  const title = item.title.toLowerCase();
  const body = (item.content ?? "").toLowerCase();
  let score = 0;
  for (const kw of topic.keywords) {
    if (title.includes(kw)) score += 3;
    if (body.includes(kw)) score += 1;
  }
  return score;
}

export interface ClusterResult<T> {
  byTopic: Record<TopicId, T[]>;
  unassigned: number;
}

export function clusterArticles<T extends Clusterable>(
  items: T[]
): ClusterResult<T> {
  const byTopic = Object.fromEntries(
    TOPICS.map((t) => [t.id, [] as T[]])
  ) as Record<TopicId, T[]>;

  let unassigned = 0;

  for (const item of items) {
    let best: { topic: TopicId; score: number } | null = null;
    for (const topic of TOPICS) {
      const score = scoreItem(item, topic);
      if (score > 0 && (!best || score > best.score)) {
        best = { topic: topic.id, score };
      }
    }
    // Threshold: require at least one title hit (3) or two body hits (2).
    if (best && best.score >= 2) {
      byTopic[best.topic].push(item);
    } else {
      unassigned++;
    }
  }

  // Sort each topic's items newest-first.
  for (const id of Object.keys(byTopic) as TopicId[]) {
    byTopic[id].sort((a, b) => {
      const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return tb - ta;
    });
  }

  return { byTopic, unassigned };
}
