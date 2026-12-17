import test from "node:test";
import assert from "node:assert/strict";
import { addCheck, answerCheck, suggestFromCheck } from "../src/checks.js";

function proposition(id, requires = []) {
  return { id, label: id, statement: id.toLowerCase(), requires, sourceId: null, createdAt: "t" };
}

test("addCheck throws without creating or changing checks", () => {
  const missingProposition = { propositions: [], plans: [] };
  assert.throws(() => addCheck(missingProposition, {
    propositionId: "missing",
    prompt: "Which?",
    choices: ["a", "b"],
    answerIndex: 0
  }), /proposition not found/);
  assert.equal(missingProposition.checks, undefined);

  const outOfRange = { propositions: [proposition("P")], checks: [{ id: "keep" }] };
  const before = JSON.stringify(outOfRange.checks);
  assert.throws(() => addCheck(outOfRange, {
    propositionId: "P",
    prompt: "Which?",
    choices: ["a", "b"],
    answerIndex: 5
  }), /answer out of range/);
  assert.equal(JSON.stringify(outOfRange.checks), before);

  const missingPlan = { propositions: [proposition("P")], plans: [] };
  assert.throws(() => addCheck(missingPlan, {
    propositionId: "P",
    planId: "missing",
    prompt: "Which?",
    choices: ["a", "b"],
    answerIndex: 0
  }), /plan not found/);
  assert.equal(missingPlan.checks, undefined);

  const outside = {
    propositions: [{ id: "X", label: "X", statement: "x", requires: [], sourceId: null, createdAt: "t" }],
    plans: [{ id: "plan1", goalId: "G", steps: ["A"], heldIds: [], createdAt: "t" }]
  };
  const plansBefore = JSON.stringify(outside.plans);
  assert.throws(() => addCheck(outside, {
    propositionId: "X",
    planId: "plan1",
    prompt: "Which?",
    choices: ["a", "b"],
    answerIndex: 0
  }), /proposition not in plan/);
  assert.equal(outside.checks, undefined);
  assert.equal(JSON.stringify(outside.plans), plansBefore);

  const shortChoices = { propositions: [proposition("P")] };
  assert.throws(() => addCheck(shortChoices, {
    propositionId: "P",
    prompt: "Which?",
    choices: ["only"],
    answerIndex: 0
  }), /choices are required/);
  assert.equal(shortChoices.checks, undefined);
});

test("a plan goal, a plan step, and an omitted plan id are accepted", () => {
  const propositions = [proposition("G"), proposition("A", ["G"])];
  const plans = [{ id: "plan1", goalId: "G", steps: ["A"], heldIds: [], createdAt: "t" }];
  const library = { propositions, plans };
  const before = JSON.stringify({ propositions, plans });
  const goal = addCheck(library, {
    propositionId: "G",
    planId: "plan1",
    prompt: " Reach the goal? ",
    choices: [" no ", "yes"],
    answerIndex: 1
  }, new Date("2026-11-11T00:00:00.000Z"));
  const step = addCheck(library, {
    propositionId: "A",
    planId: "plan1",
    prompt: "Take the step?",
    choices: ["no", "yes"],
    answerIndex: 0
  }, new Date("2026-11-11T00:00:00.000Z"));
  const omitted = addCheck(library, {
    propositionId: "G",
    prompt: "Still the goal?",
    choices: ["no", "yes"],
    answerIndex: 0
  }, new Date("2026-11-11T00:00:00.000Z"));
  const blank = addCheck(library, {
    propositionId: "G",
    planId: "",
    prompt: "Blank plan?",
    choices: ["no", "yes"],
    answerIndex: 0
  }, new Date("2026-11-11T00:00:00.000Z"));

  assert.equal(goal.planId, "plan1");
  assert.equal(goal.propositionId, "G");
  assert.equal(goal.prompt, "Reach the goal?");
  assert.deepEqual(goal.choices, ["no", "yes"]);
  assert.equal(goal.answerIndex, 1);
  assert.equal(goal.response, null);
  assert.equal(goal.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(step.propositionId, "A");
  assert.equal(step.planId, "plan1");
  assert.equal(omitted.planId, null);
  assert.equal(blank.planId, null);
  assert.notEqual(goal.id, step.id);
  assert.equal(JSON.stringify({ propositions, plans }), before);
});

test("a correct choice can stay partial without touching cards or requires", () => {
  const item = proposition("P", ["pre"]);
  const card = { id: "card", ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [card] };
  const check = addCheck(library, {
    propositionId: "P",
    prompt: "Is it true?",
    choices: ["no", "yes"],
    answerIndex: 1
  }, new Date("2026-11-11T00:00:00.000Z"));
  answerCheck(library, check.id, {
    choiceIndex: 1,
    understanding: "partial",
    note: "I guessed"
  }, new Date("2026-11-11T01:00:00.000Z"));

  assert.equal(check.response.correct, true);
  assert.equal(check.response.understanding, "partial");
  assert.equal(check.response.note, "I guessed");
  assert.equal(check.response.answeredAt, "2026-11-11T01:00:00.000Z");
  assert.deepEqual(card, { id: "card", ease: 2.5, interval: 0, reps: 0, due: null });
  assert.deepEqual(item.requires, ["pre"]);
  assert.deepEqual(check.choices, ["no", "yes"]);
});

test("a second answer leaves the first response unchanged", () => {
  const library = { propositions: [proposition("P")] };
  const check = addCheck(library, {
    propositionId: "P",
    prompt: "Which?",
    choices: ["no", "yes"],
    answerIndex: 0
  }, new Date("2026-11-11T00:00:00.000Z"));
  answerCheck(library, check.id, {
    choiceIndex: 0,
    understanding: "met",
    note: "sure"
  }, new Date("2026-11-11T01:00:00.000Z"));
  const first = check.response;
  const snapshot = structuredClone(first);
  assert.throws(() => answerCheck(library, check.id, {
    choiceIndex: 1,
    understanding: "not-met",
    note: "changed"
  }, new Date("2026-11-11T02:00:00.000Z")), /check already answered/);
  assert.equal(check.response, first);
  assert.deepEqual(check.response, snapshot);
});

function answered(library, propositionId, { choiceIndex, answerIndex, understanding, note }) {
  const check = addCheck(library, {
    propositionId,
    prompt: "Which?",
    choices: ["no", "yes"],
    answerIndex
  }, new Date("2026-11-11T00:00:00.000Z"));
  answerCheck(library, check.id, {
    choiceIndex,
    understanding,
    note
  }, new Date("2026-11-11T01:00:00.000Z"));
  return check;
}

test("met and correct with a same-source card grades that card and does not mutate the library", () => {
  const item = { id: "P", label: "P", statement: "p", requires: [], sourceId: "src", createdAt: "t" };
  const card = { id: "card-1", sourceId: "src", ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [card] };
  const check = answered(library, "P", { choiceIndex: 1, answerIndex: 1, understanding: "met", note: "sure" });
  const before = structuredClone(library);
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, "P");
  assert.deepEqual(suggestion.cardGrade, { cardId: "card-1", grade: 4 });
  assert.equal(suggestion.repair, "none");
  assert.deepEqual(library, before);
  assert.deepEqual(library.cards, before.cards);
  assert.deepEqual(library.propositions, before.propositions);
  assert.equal(library.cards[0], card);
  assert.deepEqual(card, { id: "card-1", sourceId: "src", ease: 2.5, interval: 0, reps: 0, due: null });
});

test("met and correct with no related card still holds the proposition", () => {
  const item = proposition("P");
  const decoy = { id: "other", sourceId: null, ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [decoy] };
  const check = answered(library, "P", { choiceIndex: 1, answerIndex: 1, understanding: "met" });
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, "P");
  assert.equal(suggestion.cardGrade, null);
  assert.equal(suggestion.repair, "none");
});

test("not-met with no related card asks to add a card", () => {
  const library = { propositions: [proposition("P")], cards: [] };
  const check = answered(library, "P", { choiceIndex: 0, answerIndex: 1, understanding: "not-met" });
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, null);
  assert.equal(suggestion.cardGrade, null);
  assert.equal(suggestion.repair, "add-card");
  assert.deepEqual(library.cards, []);
});

test("unclear with a related card does not grade or add a card", () => {
  const item = { id: "P", label: "P", statement: "p", requires: [], sourceId: "src", createdAt: "t" };
  const card = { id: "card-1", sourceId: "src", ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [card] };
  const check = answered(library, "P", { choiceIndex: 0, answerIndex: 1, understanding: "unclear" });
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, null);
  assert.equal(suggestion.cardGrade, null);
  assert.equal(suggestion.repair, "none");
});

test("partial stays empty even when the answer is correct and a card exists", () => {
  const item = { id: "P", label: "P", statement: "p", requires: [], sourceId: "src", createdAt: "t" };
  const card = { id: "card-1", propositionId: "P", sourceId: "src", ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [card] };
  const check = answered(library, "P", { choiceIndex: 1, answerIndex: 1, understanding: "partial" });
  const beforeCards = structuredClone(library.cards);
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, null);
  assert.equal(suggestion.cardGrade, null);
  assert.equal(suggestion.repair, "none");
  assert.deepEqual(library.cards, beforeCards);
  assert.equal(library.cards[0], card);
});

test("a propositionId link is related even when sourceId differs", () => {
  const item = { id: "P", label: "P", statement: "p", requires: [], sourceId: "src-a", createdAt: "t" };
  const card = { id: "linked", propositionId: "P", sourceId: "src-b", ease: 2.5, interval: 0, reps: 0, due: null };
  const library = { propositions: [item], cards: [card] };
  const check = answered(library, "P", { choiceIndex: 1, answerIndex: 1, understanding: "met" });
  const suggestion = suggestFromCheck(library, check.id);

  assert.equal(suggestion.heldCandidate, "P");
  assert.deepEqual(suggestion.cardGrade, { cardId: "linked", grade: 4 });
  assert.equal(suggestion.repair, "none");
});

test("a missing check throws and does not create cards", () => {
  const library = { propositions: [proposition("P")] };
  const before = structuredClone(library);
  assert.throws(() => suggestFromCheck(library, "missing"), /check not found/);
  assert.equal(library.cards, undefined);
  assert.deepEqual(library, before);
});
