import test from "node:test";
import assert from "node:assert/strict";
import { searchSources } from "../src/retrieve.js";

test("search ranks the source that contains more query terms", () => {
  const hits = searchSources([
    { id: "a", title: "SM-2", text: "ease interval repetitions" },
    { id: "b", title: "other", text: "unrelated note" }
  ], "ease interval");
  assert.equal(hits[0].source.id, "a");
  assert.equal(hits[0].score, 2);
});

test("empty and whitespace queries return no hits", () => {
  const sources = [
    { id: "a", title: "SM-2", text: "ease interval repetitions" }
  ];
  assert.deepEqual(searchSources(sources, ""), []);
  assert.deepEqual(searchSources(sources, "   "), []);
  assert.deepEqual(searchSources(sources, "\n\t"), []);
});

test("title match on 简易度 ranks ahead of a body-only incidental match", () => {
  const hits = searchSources([
    { id: "body", title: "other note", text: "复习时看简易提示" },
    { id: "title", title: "简易度", text: "unrelated" }
  ], "简易度");
  assert.equal(hits[0].source.id, "title");
  assert.ok(hits[0].score > hits.find((hit) => hit.source.id === "body").score);
});
