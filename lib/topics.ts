import type { Topic, TopicId } from "./types";

// The fixed, intentionally minimal set of topics for the MVP.
// Keywords drive heuristic clustering (see lib/cluster.ts).
export const TOPICS: Topic[] = [
  {
    id: "iran-middle-east",
    title: "Iran / Middle East conflict",
    blurb: "Iran, Israel, Gaza, and the wider regional conflict.",
    keywords: [
      "iran", "tehran", "israel", "israeli", "gaza", "hamas", "hezbollah",
      "lebanon", "beirut", "west bank", "idf", "netanyahu", "middle east",
      "houthi", "yemen", "strait of hormuz", "nuclear deal", "ayatollah",
      "revolutionary guard", "irgc", "rafah", "ceasefire",
    ],
  },
  {
    id: "russia-ukraine",
    title: "Russia / Ukraine war",
    blurb: "The war in Ukraine and Russia's military and political moves.",
    keywords: [
      "ukraine", "ukrainian", "russia", "russian", "kremlin", "putin",
      "zelensky", "zelenskyy", "kyiv", "kiev", "moscow", "donetsk", "luhansk",
      "donbas", "crimea", "kharkiv", "kherson", "bakhmut", "wagner",
      "nato", "drone strike", "offensive", "front line",
    ],
  },
  {
    id: "global-economy",
    title: "Global economy / fuel & oil prices",
    blurb: "Oil, fuel, inflation, central banks, and global markets.",
    keywords: [
      "oil", "crude", "brent", "wti", "opec", "fuel", "gas price",
      "gasoline", "petrol", "inflation", "interest rate", "federal reserve",
      "central bank", "recession", "gdp", "stock market", "wall street",
      "commodity", "energy price", "barrel", "economy", "tariff",
    ],
  },
  {
    id: "us-politics",
    title: "US political developments",
    blurb: "US elections, Congress, the White House, and policy.",
    keywords: [
      "white house", "congress", "senate", "house of representatives",
      "biden", "trump", "republican", "democrat", "supreme court",
      "washington", "capitol", "election", "primary", "campaign",
      "governor", "u.s. politics", "us politics", "filibuster", "impeach",
      "state of the union",
    ],
  },
  {
    id: "global-crises",
    title: "Major international crises / disasters",
    blurb: "Earthquakes, floods, outbreaks, and humanitarian emergencies.",
    keywords: [
      "earthquake", "flood", "wildfire", "hurricane", "typhoon", "cyclone",
      "tsunami", "famine", "drought", "outbreak", "epidemic", "pandemic",
      "evacuat", "humanitarian", "disaster", "landslide", "volcano",
      "death toll", "displaced", "refugee", "aid", "rescue",
    ],
  },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id) as TopicId[];

export function getTopic(id: string): Topic | undefined {
  return TOPICS.find((t) => t.id === id);
}
