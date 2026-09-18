// Smarter teacher name search: token-aware, initials-aware, subsequence-aware,
// typo-tolerant. Returns ranked suggestions even for badly typed input.

const HONORIFIC_RX = /^(mr|mrs|ms|dr|shri|smt)\.?\s+/i;

export function normalizeName(s: string): string {
  return s.toLowerCase().replace(HONORIFIC_RX, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(s: string): string[] {
  return normalizeName(s).split(" ").filter(Boolean);
}

// Damerau-Levenshtein-ish (capped)
function dist(a: string, b: string, cap = 4): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > cap) return cap + 1;
  if (!m) return n; if (!n) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    let row = Infinity;
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      row = Math.min(row, dp[i][j]);
    }
    if (row > cap) return cap + 1;
  }
  return dp[m][n];
}

function isSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (let j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++;
  return i === needle.length;
}

export interface Scored<T> { item: T; score: number; }

// Lower score = better match. 0 = perfect.
export function scoreName(query: string, name: string): number {
  const q = normalizeName(query);
  if (!q) return 999;
  const n = normalizeName(name);
  if (!n) return 999;
  if (n === q) return 0;
  if (n.startsWith(q)) return 0.2;
  if (n.includes(q)) return 0.5;

  const qTokens = tokens(query);
  const nTokens = tokens(name);
  const initials = nTokens.map((t) => t[0]).join("");

  // Initials match: "bks" → "B K Sharma"
  if (q.length >= 2 && q.length <= 5 && initials.includes(q.replace(/\s/g, ""))) return 0.6;

  // Per-token: best edit distance for any token
  let bestTok = Infinity;
  for (const qt of qTokens) {
    for (const nt of nTokens) {
      if (nt.startsWith(qt)) { bestTok = Math.min(bestTok, 0.3); continue; }
      if (nt.includes(qt)) { bestTok = Math.min(bestTok, 0.6); continue; }
      const d = dist(qt, nt, 3);
      const rel = d / Math.max(qt.length, nt.length);
      if (d <= 1) bestTok = Math.min(bestTok, 0.8 + rel);
      else if (d <= 2) bestTok = Math.min(bestTok, 1.4 + rel);
      else if (d <= 3) bestTok = Math.min(bestTok, 2.0 + rel);
    }
  }

  // Whole-string fuzzy
  const dFull = dist(q.replace(/\s/g, ""), n.replace(/\s/g, ""), 4);
  const fullScore = dFull <= 4 ? 1.5 + dFull * 0.4 : 99;

  // Subsequence bonus
  const sub = isSubsequence(q.replace(/\s/g, ""), n.replace(/\s/g, "")) ? 1.2 : 99;

  return Math.min(bestTok, fullScore, sub);
}

export function rankCandidates<T>(query: string, items: T[], getName: (t: T) => string, max = 6): Scored<T>[] {
  if (!query.trim()) return [];
  return items
    .map((item) => ({ item, score: scoreName(query, getName(item)) }))
    .filter((x) => x.score < 3.5)
    .sort((a, b) => a.score - b.score)
    .slice(0, max);
}

// Returns ALL items that "match" (for filtering the list), sorted by relevance.
export function searchCandidates<T>(query: string, items: T[], getName: (t: T) => string): T[] {
  const q = query.trim();
  if (!q) return items;
  const ranked = items
    .map((item) => ({ item, score: scoreName(q, getName(item)) }))
    .filter((x) => x.score < 1.6) // substring/prefix/initials/strong fuzzy
    .sort((a, b) => a.score - b.score);
  return ranked.map((x) => x.item);
}
