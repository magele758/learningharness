const CJK = /[\u4e00-\u9fff]/;

function tokenize(text) {
  const raw = String(text ?? "").toLowerCase();
  const tokens = new Set();
  for (const word of raw.match(/[a-z0-9]+/g) || []) tokens.add(word);
  let run = "";
  const flush = () => {
    if (!run) return;
    for (let i = 0; i < run.length; i++) tokens.add(run[i]);
    for (let i = 0; i < run.length - 1; i++) tokens.add(run.slice(i, i + 2));
    run = "";
  };
  for (const ch of raw) {
    if (CJK.test(ch)) run += ch;
    else flush();
  }
  flush();
  return tokens;
}

function scoreField(fieldTokens, queryTokens, weight) {
  let score = 0;
  for (const term of queryTokens) {
    if (fieldTokens.has(term)) score += weight;
  }
  return score;
}

export function searchSources(sources, query, limit = 3) {
  const queryTokens = tokenize(query);
  if (queryTokens.size === 0) return [];
  return sources
    .map((source) => {
      const titleScore = scoreField(tokenize(source?.title || ""), queryTokens, 3);
      const bodyScore = scoreField(tokenize(source?.text || ""), queryTokens, 1);
      return { source, score: titleScore + bodyScore };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || String(a.source?.title || "").localeCompare(String(b.source?.title || "")))
    .slice(0, limit);
}
