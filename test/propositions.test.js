import test from "node:test";
import assert from "node:assert/strict";
import { addProposition } from "../src/propositions.js";

const now = new Date("2026-11-11T00:00:00.000Z");

function proposition(id, requires = []) {
  return { id, label: id, statement: id.toLowerCase(), sourceId: null, requires, createdAt: "t" };
}

test("rejects unknown requires, duplicate requires, empty text, and unknown sources", () => {
  const propositions = [proposition("A")];
  const library = {
    sources: [{ id: "s1", title: "Notes", text: "body" }],
    cards: [{ id: "keep" }],
    propositions
  };
  const before = JSON.stringify(propositions);

  assert.throws(
    () => addProposition(library, { label: "C", statement: "c", requires: ["missing"] }, now),
    /proposition not found/
  );
  assert.throws(
    () => addProposition(library, { label: "C", statement: "c", requires: ["A", "A"] }, now),
    /duplicate requires/
  );
  assert.throws(
    () => addProposition(library, { label: "   ", statement: "c", requires: ["A"] }, now),
    /label and statement are required/
  );
  assert.throws(
    () => addProposition(library, { label: "C", statement: "", requires: ["A"] }, now),
    /label and statement are required/
  );
  assert.equal(JSON.stringify(library.propositions), before);
  assert.equal(library.propositions, propositions);
  assert.deepEqual(library.cards, [{ id: "keep" }]);

  const empty = { cards: ["untouched"] };
  assert.throws(
    () => addProposition(empty, { label: "", statement: "c" }, now),
    /label and statement are required/
  );
  assert.throws(
    () => addProposition(empty, { label: "C", statement: "c", requires: ["A", "A"] }, now),
    /duplicate requires/
  );
  assert.throws(
    () => addProposition(empty, { label: "C", statement: "c", requires: ["missing"] }, now),
    /proposition not found/
  );
  assert.throws(
    () => addProposition(empty, { label: "C", statement: "c", sourceId: "missing" }, now),
    /source not found/
  );
  assert.equal(empty.propositions, undefined);
  assert.deepEqual(empty.cards, ["untouched"]);
  assert.equal(empty.sources, undefined);

  const stored = addProposition(library, {
    sourceId: "s1",
    label: "  Direct  ",
    statement: "  claim  "
  }, now);
  assert.equal(stored.sourceId, "s1");
  assert.equal(stored.label, "Direct");
  assert.equal(stored.statement, "claim");
  assert.deepEqual(stored.requires, []);
  assert.equal(stored.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(stored.ease, undefined);
  assert.equal(stored.due, undefined);
  assert.equal(stored.interval, undefined);
  assert.equal(stored.reps, undefined);
  assert.equal(library.propositions.at(-1), stored);
  assert.deepEqual(library.cards, [{ id: "keep" }]);
  assert.equal(library.sources.length, 1);

  const blankSource = { cards: [] };
  const omitted = addProposition(blankSource, { sourceId: "", label: "L", statement: "S" }, now);
  assert.equal(omitted.sourceId, null);
  assert.equal(blankSource.sources, undefined);
});

test("rejects a cycle reachable from the new proposition", () => {
  const propositions = [
    { id: "A", label: "A", statement: "a", sourceId: null, requires: ["B"], createdAt: "t" },
    { id: "B", label: "B", statement: "b", sourceId: null, requires: ["A"], createdAt: "t" }
  ];
  const library = { cards: [{ id: "card" }], propositions };
  const before = JSON.stringify(propositions);
  assert.throws(
    () => addProposition(library, { label: "C", statement: "c", requires: ["A"] }),
    /proposition cycle/
  );
  assert.equal(JSON.stringify(library.propositions), before);
  assert.equal(library.propositions, propositions);
  assert.deepEqual(library.cards, [{ id: "card" }]);
});

test("stores direct requires only and ignores an unrelated cycle", () => {
  const library = { sources: [], cards: [] };
  const a = addProposition(library, { label: "A", statement: "a" }, now);
  const b = addProposition(library, { label: "B", statement: "b", requires: [a.id] }, now);
  const c = addProposition(library, { label: "C", statement: "c", requires: [b.id] }, now);
  assert.deepEqual(c.requires, [b.id]);
  assert.deepEqual(library.cards, []);
  assert.deepEqual(library.sources, []);
  assert.equal(a.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(b.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(c.createdAt, "2026-11-11T00:00:00.000Z");
  assert.equal(a.sourceId, null);
  assert.deepEqual(
    library.propositions.map((item) => item.requires),
    [[], [a.id], [b.id]]
  );

  const both = addProposition(library, {
    label: "D",
    statement: "d",
    requires: [b.id, a.id]
  }, now);
  assert.deepEqual(both.requires, [b.id, a.id]);

  const other = {
    sources: [],
    cards: [],
    propositions: [
      proposition("A", ["B"]),
      proposition("B", ["A"]),
      proposition("Z", [])
    ]
  };
  const added = addProposition(other, { label: "C", statement: "c", requires: ["Z"] }, now);
  assert.equal(added.createdAt, "2026-11-11T00:00:00.000Z");
  assert.deepEqual(added.requires, ["Z"]);
  assert.equal(other.propositions.length, 4);
  assert.equal(other.propositions[0].requires[0], "B");
  assert.equal(other.propositions[1].requires[0], "A");
  assert.deepEqual(other.cards, []);
});
