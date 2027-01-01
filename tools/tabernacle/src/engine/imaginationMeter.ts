export interface ItemImaginationScore {
  readonly id: string;
  readonly text: number;
  readonly referenced: number;
  readonly imagined: number;
  readonly rationale: string;
  readonly sources: readonly string[];
}

export interface ScoreValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export function validateItemScore(score: ItemImaginationScore): ScoreValidationResult {
  const errors: string[] = [];
  if (!score.id || typeof score.id !== "string") {
    errors.push("Missing item id");
  }
  for (const [key, val] of [
    ["text", score.text],
    ["referenced", score.referenced],
    ["imagined", score.imagined]
  ] as const) {
    if (!Number.isInteger(val) || val < 0 || val > 100) {
      errors.push(`${score.id}: ${key} must be an integer 0..100 (got ${val})`);
    }
  }
  const sum = score.text + score.referenced + score.imagined;
  if (sum !== 100) {
    errors.push(`${score.id}: text + referenced + imagined must equal 100 (got ${sum})`);
  }
  return { valid: errors.length === 0, errors };
}

export function parseItemScoresJsonl(raw: string): {
  readonly scores: ReadonlyMap<string, ItemImaginationScore>;
  readonly errors: readonly string[];
} {
  const map = new Map<string, ItemImaginationScore>();
  const errors: string[] = [];
  const lines = raw.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as Partial<ItemImaginationScore>;
      const score: ItemImaginationScore = {
        id: String(parsed.id ?? ""),
        text: Number(parsed.text),
        referenced: Number(parsed.referenced),
        imagined: Number(parsed.imagined),
        rationale: String(parsed.rationale ?? ""),
        sources: Array.isArray(parsed.sources) ? parsed.sources.map(String) : []
      };
      const check = validateItemScore(score);
      if (!check.valid) {
        errors.push(...check.errors);
      } else {
        map.set(score.id, score);
      }
    } catch (err) {
      errors.push(`Line ${i + 1}: invalid JSON (${String(err)})`);
    }
  }

  return { scores: map, errors };
}

/**
 * Attempts to load optional research/item-scores.jsonl from public assets.
 * Returns an empty map cleanly when the theologian's scores file has not landed yet
 * so items show an explicit "Unscored" state with zero fabricated numbers.
 */
export async function loadItemScores(baseUrl = "./"): Promise<ReadonlyMap<string, ItemImaginationScore>> {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  try {
    const res = await fetch(`${normalizedBase}assets/research/item-scores.jsonl`);
    if (!res.ok) return new Map();
    const text = await res.text();
    const { scores } = parseItemScoresJsonl(text);
    return scores;
  } catch {
    return new Map();
  }
}
