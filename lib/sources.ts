import type { SourceName } from "./types";

export interface FeedSource {
  source: SourceName;
  // Multiple feeds per outlet improve topic coverage. All are public RSS.
  feeds: string[];
}

// Public RSS feeds only. No paywalled or scraped content.
export const SOURCES: FeedSource[] = [
  {
    source: "Reuters",
    feeds: [
      // Reuters' own feeds are intermittent; Google News RSS scoped to
      // reuters.com is a reliable public mirror of Reuters headlines.
      "https://news.google.com/rss/search?q=when:2d%20site:reuters.com&hl=en-US&gl=US&ceid=US:en",
    ],
  },
  {
    source: "BBC",
    feeds: [
      "https://feeds.bbci.co.uk/news/world/rss.xml",
      "https://feeds.bbci.co.uk/news/business/rss.xml",
    ],
  },
  {
    source: "AP",
    feeds: [
      "https://news.google.com/rss/search?q=when:2d%20site:apnews.com&hl=en-US&gl=US&ceid=US:en",
    ],
  },
  {
    source: "CNN",
    feeds: [
      "http://rss.cnn.com/rss/edition_world.rss",
      // Top stories (politics + business). NOTE: CNN's old money_*.rss feeds
      // are defunct (they return dead 2017 money.cnn.com links), so we use the
      // general edition feed which carries live cnn.com article URLs.
      "http://rss.cnn.com/rss/edition.rss",
    ],
  },
];
