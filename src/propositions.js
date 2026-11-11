import { randomUUID } from "node:crypto";

function requiredText(label, statement) {
  const nextLabel = typeof label === "string" ? label.trim() : "";
  const nextStatement = typeof statement === "string" ? statement.trim() : "";
  if (!nextLabel || !nextStatement) throw new Error("label and statement are required");
  return { label: nextLabel, statement: nextStatement };
}

function normalizedSourceId(library, sourceId) {
  if (sourceId == null || sourceId === "") return null;
  const sources = Array.isArray(library.sources) ? library.sources : [];
  if (!sources.some((source) => source && source.id === sourceId)) {
    throw new Error("source not found");
  }
  return sourceId;
}

function normalizedRequires(requires) {
  const list = requires === undefined ? [] : requires;
  if (!Array.isArray(list) || list.some((id) => typeof id !== "string")) {
    throw new Error("requires must be an array of strings");
  }
  const seen = new Set();
  for (const id of list) {
    if (seen.has(id)) throw new Error("duplicate requires");
    seen.add(id);
  }
  return list.slice();
}

function propositionsById(propositions) {
  const byId = new Map();
  for (const item of propositions) {
    if (item && item.id != null && !byId.has(item.id)) byId.set(item.id, item);
  }
  return byId;
}

function assertReachableAcyclic(byId, roots) {
  const visiting = new Set();
  const visited = new Set();

  function walk(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error("proposition cycle");
    const node = byId.get(id);
    if (!node) throw new Error("proposition not found");
    visiting.add(id);
    const deps = Array.isArray(node.requires) ? node.requires : [];
    for (const dep of deps) walk(dep);
    visiting.delete(id);
    visited.add(id);
  }

  for (const id of roots) walk(id);
}

export function addProposition(library, { sourceId, label, statement, requires }, now = new Date()) {
  const text = requiredText(label, statement);
  const nextSourceId = normalizedSourceId(library, sourceId);
  const nextRequires = normalizedRequires(requires);
  const existing = Array.isArray(library.propositions) ? library.propositions : [];
  const byId = propositionsById(existing);
  for (const id of nextRequires) {
    if (!byId.has(id)) throw new Error("proposition not found");
  }
  const id = randomUUID();
  if (nextRequires.includes(id)) throw new Error("proposition cycle");
  assertReachableAcyclic(byId, nextRequires);

  const proposition = {
    id,
    sourceId: nextSourceId,
    label: text.label,
    statement: text.statement,
    requires: nextRequires,
    createdAt: now.toISOString()
  };
  if (library.propositions == null) library.propositions = [];
  library.propositions.push(proposition);
  return proposition;
}
