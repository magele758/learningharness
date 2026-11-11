import test from "node:test";
import assert from "node:assert/strict";
import { addCheck, answerCheck } from "../src/checks.js";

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
