import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan } from "../src/plan.js";

const now = new Date("2026-11-11T00:00:00.000Z");

function prop(id, label, requires = []) {
  return { id, label, statement: label, sourceId: null, requires, createdAt: "t" };
}

function diamondLibrary() {
  return {
    propositions: [
      prop("A", "A"),
      prop("B", "B"),
      prop("C", "C", ["A", "B"]),
      prop("G", "G", ["C"]),
      prop("X", "X")
    ],
    cards: [{ id: "card", ease: 2.5 }]
  };
}

test("a diamond plan skips held and unrelated propositions", () => {
  const library = diamondLibrary();
  const cardsBefore = JSON.stringify(library.cards);
  const propsBefore = JSON.stringify(library.propositions);
  const heldIds = ["B"];
  const plan = buildPlan(library, { goalId: "G", heldIds }, now);

  assert.deepEqual(plan.steps, ["A", "C", "G"]);
  assert.deepEqual(plan.heldIds, ["B"]);
  assert.equal(plan.goalId, "G");
  assert.equal(plan.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(plan.steps.includes("X"), false);
  assert.equal(plan.steps.includes("B"), false);
  assert.equal(JSON.stringify(library.cards), cardsBefore);
  assert.equal(JSON.stringify(library.propositions), propsBefore);
  assert.equal(library.plans[0], plan);
  assert.notEqual(plan.heldIds, heldIds);
});

test("a held goal still writes a plan with no steps", () => {
  const library = diamondLibrary();
  const cardsBefore = JSON.stringify(library.cards);
  const propsBefore = JSON.stringify(library.propositions);
  const plan = buildPlan(library, { goalId: "G", heldIds: ["G"] }, now);

  assert.deepEqual(plan.steps, []);
  assert.equal(plan.goalId, "G");
  assert.deepEqual(plan.heldIds, ["G"]);
  assert.equal(library.plans[0], plan);
  assert.equal(JSON.stringify(library.cards), cardsBefore);
  assert.equal(JSON.stringify(library.propositions), propsBefore);
});

test("an unknown goal does not create plans", () => {
  const library = { propositions: [prop("A", "A")], cards: [{ id: "card", ease: 2.5 }] };
  const before = JSON.stringify(library);
  assert.throws(() => buildPlan(library, { goalId: "missing" }, now), /proposition not found/);
  assert.equal(library.plans, undefined);
  assert.equal(JSON.stringify(library), before);
});

test("an unknown held id does not push a plan", () => {
  const plans = [];
  const library = { propositions: [prop("A", "A")], plans, cards: [] };
  assert.throws(() => buildPlan(library, { goalId: "A", heldIds: ["missing"] }, now), /proposition not found/);
  assert.equal(library.plans, plans);
  assert.equal(plans.length, 0);
});

test("a cycle does not append a plan", () => {
  const plans = [{ id: "keep" }];
  const library = {
    propositions: [prop("A", "A", ["B"]), prop("B", "B", ["A"])],
    plans
  };
  const before = JSON.stringify(library.propositions);
  assert.throws(() => buildPlan(library, { goalId: "A" }, now), /proposition cycle/);
  assert.equal(library.plans, plans);
  assert.equal(plans.length, 1);
  assert.equal(JSON.stringify(library.propositions), before);
});

test("a dangling requirement does not create a plan", () => {
  const library = { propositions: [prop("G", "G", ["missing"])] };
  assert.throws(() => buildPlan(library, { goalId: "G" }, now), /proposition not found/);
  assert.equal(library.plans, undefined);

  const plans = [];
  const existing = { propositions: [prop("G", "G", ["missing"])], plans };
  assert.throws(() => buildPlan(existing, { goalId: "G" }, now), /proposition not found/);
  assert.equal(existing.plans, plans);
  assert.equal(plans.length, 0);
});

test("roots in the same layer sort by label", () => {
  const quark = prop("P", "Quark");
  const apple = prop("Q", "Apple");
  delete apple.requires;
  delete quark.requires;
  const library = {
    propositions: [quark, apple, prop("G", "G", ["P", "Q"])],
    cards: [{ id: "card", ease: 2.5 }]
  };
  const plan = buildPlan(library, { goalId: "G" }, now);
  assert.equal(plan.steps[0], apple.id);
  assert.equal(plan.steps[1], quark.id);
  assert.equal(plan.steps[2], "G");
  assert.deepEqual(plan.heldIds, []);
});

test("held ids keep first-seen order and are copied", () => {
  const library = diamondLibrary();
  const heldIds = ["B", "A", "B"];
  const plan = buildPlan(library, { goalId: "G", heldIds }, now);
  assert.deepEqual(plan.heldIds, ["B", "A"]);
  assert.deepEqual(plan.steps, ["C", "G"]);
  heldIds.push("C");
  heldIds[0] = "Z";
  assert.deepEqual(plan.heldIds, ["B", "A"]);
});

test("equal labels break ties by id", () => {
  const library = {
    propositions: [
      prop("m", "Same"),
      prop("a", "Same"),
      prop("G", "Goal", ["m", "a"])
    ]
  };
  const plan = buildPlan(library, { goalId: "G", heldIds: [] }, now);
  assert.deepEqual(plan.steps, ["a", "m", "G"]);
});

test("a newly ready node is ordered before later roots", () => {
  const library = {
    propositions: [
      prop("b", "Bravo"),
      prop("c", "Charlie"),
      prop("a", "Alpha", ["b"]),
      prop("g", "Goal", ["a", "c"])
    ]
  };
  const plan = buildPlan(library, { goalId: "g", heldIds: [] }, now);
  assert.deepEqual(plan.steps, ["b", "a", "c", "g"]);
});
