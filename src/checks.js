import { randomUUID } from "node:crypto";

const UNDERSTANDING = new Set(["met", "partial", "not-met", "unclear"]);

function propositionsOf(library) {
  return library.propositions || [];
}

function plansOf(library) {
  return library.plans || [];
}

function requirePrompt(prompt) {
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("prompt is required");
  return prompt.trim();
}

function requireChoices(choices) {
  if (!Array.isArray(choices) || choices.length < 2) throw new Error("choices are required");
  return choices.map((choice) => {
    if (typeof choice !== "string") throw new Error("choices are required");
    const trimmed = choice.trim();
    if (!trimmed) throw new Error("choices are required");
    return trimmed;
  });
}

function requireIndex(index, length) {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    throw new Error("answer out of range");
  }
}

function storedPlanId(library, propositionId, planId) {
  if (!planId) return null;
  const plan = plansOf(library).find((item) => item.id === planId);
  if (!plan) throw new Error("plan not found");
  const steps = Array.isArray(plan.steps) ? plan.steps : [];
  if (propositionId !== plan.goalId && !steps.includes(propositionId)) {
    throw new Error("proposition not in plan");
  }
  return planId;
}

function requireNote(note) {
  if (note == null) return "";
  if (typeof note !== "string") throw new Error("note must be a string");
  return note;
}

export function addCheck(library, { propositionId, planId, prompt, choices, answerIndex }, now = new Date()) {
  if (!propositionsOf(library).some((item) => item.id === propositionId)) {
    throw new Error("proposition not found");
  }
  const linkedPlanId = storedPlanId(library, propositionId, planId || null);
  const text = requirePrompt(prompt);
  const storedChoices = requireChoices(choices);
  requireIndex(answerIndex, storedChoices.length);
  const check = {
    id: randomUUID(),
    propositionId,
    planId: linkedPlanId,
    prompt: text,
    choices: storedChoices,
    answerIndex,
    createdAt: now.toISOString(),
    response: null
  };
  if (!library.checks) library.checks = [];
  library.checks.push(check);
  return check;
}

export function answerCheck(library, checkId, { choiceIndex, understanding, note }, now = new Date()) {
  const check = (library.checks || []).find((item) => item.id === checkId);
  if (!check) throw new Error("check not found");
  if (check.response !== null) throw new Error("check already answered");
  requireIndex(choiceIndex, check.choices.length);
  if (!UNDERSTANDING.has(understanding)) throw new Error("understanding is required");
  const storedNote = requireNote(note);
  check.response = {
    choiceIndex,
    correct: choiceIndex === check.answerIndex,
    understanding,
    note: storedNote,
    answeredAt: now.toISOString()
  };
  return check;
}

function relatedCard(library, proposition) {
  if (!proposition) return null;
  const cards = library.cards || [];
  return cards.find((card) => {
    if (card.propositionId && card.propositionId === proposition.id) return true;
    return Boolean(proposition.sourceId) && card.sourceId === proposition.sourceId;
  }) || null;
}

function emptySuggestion() {
  return { heldCandidate: null, cardGrade: null, repair: "none" };
}

export function suggestFromCheck(library, checkId) {
  const check = (library.checks || []).find((item) => item.id === checkId);
  if (!check) throw new Error("check not found");
  if (check.response == null) throw new Error("check not answered");

  const proposition = propositionsOf(library).find((item) => item.id === check.propositionId) || null;
  const related = relatedCard(library, proposition);
  const { correct, understanding } = check.response;

  if (correct && understanding === "met") {
    return {
      heldCandidate: check.propositionId,
      cardGrade: related ? { cardId: related.id, grade: 4 } : null,
      repair: "none"
    };
  }
  if (understanding === "not-met" || understanding === "unclear") {
    return {
      heldCandidate: null,
      cardGrade: null,
      repair: related ? "none" : "add-card"
    };
  }
  return emptySuggestion();
}
