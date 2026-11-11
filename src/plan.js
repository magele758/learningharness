import { randomUUID } from "node:crypto";

function propositionsById(library) {
  const byId = new Map();
  for (const item of library.propositions || []) {
    if (item && item.id != null && !byId.has(item.id)) byId.set(item.id, item);
  }
  return byId;
}

function requiresOf(node) {
  return Array.isArray(node.requires) ? node.requires : [];
}

function acceptedHeldIds(heldIds, byId) {
  const accepted = [];
  const seen = new Set();
  for (const id of heldIds) {
    if (!byId.has(id)) throw new Error("proposition not found");
    if (seen.has(id)) continue;
    seen.add(id);
    accepted.push(id);
  }
  return accepted;
}

function collectAncestors(goalId, byId) {
  const ancestors = new Set();
  const visiting = new Set();
  const visited = new Set();

  function walk(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error("proposition cycle");
    const node = byId.get(id);
    if (!node) throw new Error("proposition not found");
    visiting.add(id);
    for (const dep of requiresOf(node)) walk(dep);
    visiting.delete(id);
    visited.add(id);
    ancestors.add(id);
  }

  walk(goalId);
  return ancestors;
}

function compareNodes(a, b, byId) {
  const byLabel = byId.get(a).label.localeCompare(byId.get(b).label);
  if (byLabel !== 0) return byLabel;
  return a.localeCompare(b);
}

function orderedSteps(ancestors, heldSet, byId) {
  const included = new Set();
  for (const id of ancestors) {
    if (!heldSet.has(id)) included.add(id);
  }

  const indegree = new Map();
  for (const id of included) {
    let degree = 0;
    for (const dep of requiresOf(byId.get(id))) {
      if (included.has(dep)) degree += 1;
    }
    indegree.set(id, degree);
  }

  const remaining = new Set(included);
  const steps = [];
  while (remaining.size > 0) {
    const ready = [];
    for (const id of remaining) {
      if (indegree.get(id) === 0) ready.push(id);
    }
    if (ready.length === 0) throw new Error("proposition cycle");
    ready.sort((a, b) => compareNodes(a, b, byId));
    const next = ready[0];
    steps.push(next);
    remaining.delete(next);
    for (const id of remaining) {
      for (const dep of requiresOf(byId.get(id))) {
        if (dep === next) indegree.set(id, indegree.get(id) - 1);
      }
    }
  }
  return steps;
}

export function buildPlan(library, { goalId, heldIds = [] } = {}, now = new Date()) {
  const byId = propositionsById(library);
  if (!byId.has(goalId)) throw new Error("proposition not found");

  const accepted = acceptedHeldIds(heldIds, byId);
  const ancestors = collectAncestors(goalId, byId);
  const steps = accepted.includes(goalId) ? [] : orderedSteps(ancestors, new Set(accepted), byId);
  const plan = {
    id: randomUUID(),
    goalId,
    heldIds: accepted.slice(),
    steps,
    createdAt: now.toISOString()
  };
  if (!Array.isArray(library.plans)) library.plans = [];
  library.plans.push(plan);
  return plan;
}
