// JavaScript port of docchat/retrieval.py and loader.readable from rag-document-chatbot.
export const CANDIDATES = 20;
export const TOP_K = 4;
const RRF_K = 60;
const STOPWORDS = new Set(('a an and are as at be been but by can do does for from had has have how in is it ' +
  'its of on or that the their these this those to was were what when where which who why will with').split(' '));

export function tokenize(text) {
  const joined = text.normalize('NFKC').replace(/(?<=[\p{L}\p{N}_])-\s*\n\s*(?=[\p{L}\p{N}_])/gu, '');
  return (joined.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []).filter((t) => !STOPWORDS.has(t));
}

export function readable(text) {
  return text.replace(/(?<=[\p{L}\p{N}_])-[ \t]*\n\s*(?=[\p{L}\p{N}_])/gu, '-').split(/\s+/).filter(Boolean).join(' ');
}

// BM25Okapi as implemented in rank-bm25 0.2.2 (k1=1.5, b=0.75, epsilon=0.25).
export function bm25Index(texts) {
  const docs = texts.map((t) => {
    const tokens = tokenize(t);
    const freq = new Map();
    for (const w of tokens) freq.set(w, (freq.get(w) || 0) + 1);
    return { length: tokens.length, freq };
  });
  const N = docs.length;
  const average = docs.reduce((a, d) => a + d.length, 0) / N;
  const containing = new Map();
  for (const d of docs) for (const w of d.freq.keys()) containing.set(w, (containing.get(w) || 0) + 1);
  const idf = new Map();
  for (const [w, n] of containing) idf.set(w, Math.log(N - n + 0.5) - Math.log(n + 0.5));
  const floor = 0.25 * ([...idf.values()].reduce((a, b) => a + b, 0) / idf.size);
  for (const [w, v] of idf) if (v < 0) idf.set(w, floor);

  return function rank(query, n = CANDIDATES) {
    const terms = tokenize(query);
    if (!terms.length) return [];
    const scored = docs.map((d, i) => {
      let s = 0;
      for (const w of terms) {
        const f = d.freq.get(w) || 0;
        s += (idf.get(w) || 0) * (f * 2.5) / (f + 1.5 * (0.25 + 0.75 * d.length / average));
      }
      return [i, s];
    });
    return scored.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n)
      .filter(([i]) => terms.some((w) => docs[i].freq.has(w)));
  };
}

export function fuse(rankings) {
  const scores = new Map();
  for (const ranking of rankings) {
    ranking.forEach(([id], i) => scores.set(id, (scores.get(id) || 0) + 1 / (RRF_K + i + 1)));
  }
  return [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}
