// Tiny HTML / markdown cleaners. No external deps.

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

export function stripHtml(input: string): string {
  if (!input) return "";
  let text = input.replace(/<[^>]*>/g, " ");
  text = text.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  for (const [ent, ch] of Object.entries(ENTITIES)) {
    text = text.split(ent).join(ch);
  }
  return text.replace(/\s+/g, " ").trim();
}

// Convert structured/markdown summary text into clean speech for TTS:
// remove bullet glyphs, markdown markers, and stray symbols.
export function toSpeech(lines: string[]): string {
  return lines
    .map((l) =>
      l
        .replace(/[*_`#>]+/g, "")
        .replace(/^[-•\d.)\s]+/, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .join(". ")
    .replace(/\.\./g, ".");
}
