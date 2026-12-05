export const normalizeSearch = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');

// Levenshtein with adjacent transpositions: "arorz" also matches "arroz".
export function editDistance(a, b) {
  let previousPrevious;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        current[j] = Math.min(current[j], previousPrevious[j - 2] + 1);
    }
    previousPrevious = previous; previous = current;
  }
  return previous[b.length];
}

export function searchFoods(items, query, getName = item => item.name) {
  const normalized = normalizeSearch(query).slice(0, 120);
  if (!normalized) return items.map(item => ({ item, approximate: false, score: 0 }));
  const terms = normalized.split(' ').filter(Boolean);
  return items.flatMap((item, index) => {
    const name = normalizeSearch(getName(item));
    if (name === normalized) return [{ item, approximate: false, score: -10, index }];
    const words = name.split(' ');
    let score = 0, approximate = false;
    for (const term of terms) {
      let best = Infinity;
      for (const word of words) {
        if (word === term) { best = 0; break; }
        if (word.startsWith(term)) { best = Math.min(best, .6 + (word.length - term.length) / 100); continue; }
        if (term.length >= 3 && word.includes(term)) best = Math.min(best, 1.4);
        if (term.length < 3 || Math.abs(term.length - word.length) > 2) continue;
        const distance = editDistance(term, word);
        if (distance <= (term.length < 5 ? 1 : 2) && distance / Math.max(term.length, word.length) <= .34)
          best = Math.min(best, 3 + distance);
      }
      if (!Number.isFinite(best)) return [];
      score += best; approximate ||= best >= 3;
    }
    if (name.startsWith(normalized)) score -= .2;
    return [{ item, approximate, score, index }];
  }).sort((a, b) => Number(a.approximate) - Number(b.approximate) || a.score - b.score || a.index - b.index);
}
