import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));

function runCli(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], {
      env: { ...process.env, ...env }
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

async function emptyHome() {
  const home = await mkdtemp(path.join(tmpdir(), "learningharness-"));
  return { home, file: path.join(home, "library.json") };
}

test("proposition, plan, and check commands keep understanding off the cards", async () => {
  const { home, file } = await emptyHome();
  const env = { LEARNINGHARNESS_HOME: home };
  const source = await runCli(["add-source", "--title", "SM-2", "--text", "ease interval"], env);
  const sourceId = source.stdout.trim();

  const a = await runCli(["add-proposition", "--source", sourceId, "--label", "A", "--statement", "a"], env);
  const b = await runCli(["add-proposition", "--label", "B", "--statement", "b"], env);
  const c = await runCli([
    "add-proposition", "--label", "C", "--statement", "c",
    "--requires", `${a.stdout.trim()},${b.stdout.trim()}`
  ], env);
  const g = await runCli([
    "add-proposition", "--label", "G", "--statement", "g",
    "--requires", c.stdout.trim()
  ], env);
  const x = await runCli(["add-proposition", "--label", "X", "--statement", "x"], env);
  assert.equal(a.status, 0);
  assert.equal(g.status, 0);

  const listed = await runCli(["propositions"], env);
  assert.match(listed.stdout, new RegExp(`${a.stdout.trim()}\\tA\\t$`, "m"));
  assert.match(listed.stdout, new RegExp(`${c.stdout.trim()}\\tC\\t${a.stdout.trim()},${b.stdout.trim()}`));

  const planned = await runCli(["plan", "--goal", g.stdout.trim(), "--held", b.stdout.trim()], env);
  assert.equal(planned.status, 0);
  const lines = planned.stdout.trim().split("\n");
  assert.deepEqual(lines.slice(1), [
    `${a.stdout.trim()}\tA`,
    `${c.stdout.trim()}\tC`,
    `${g.stdout.trim()}\tG`
  ]);
  assert.equal(lines.slice(1).some((line) => line.startsWith(x.stdout.trim())), false);
  assert.equal(lines.slice(1).some((line) => line.startsWith(b.stdout.trim())), false);

  const check = await runCli([
    "add-check",
    "--proposition", g.stdout.trim(),
    "--plan", lines[0],
    "--prompt", "Is G the goal?",
    "--choices", "no|yes",
    "--answer", "1"
  ], env);
  const answered = await runCli([
    "answer-check", check.stdout.trim(),
    "--choice", "1",
    "--understanding", "partial",
    "--note", "I guessed"
  ], env);
  assert.equal(answered.status, 0);
  assert.match(answered.stdout, /\ttrue\tpartial/);

  const again = await runCli([
    "answer-check", check.stdout.trim(),
    "--choice", "0",
    "--understanding", "met"
  ], env);
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /check already answered/);

  const shown = await runCli(["checks"], env);
  assert.match(shown.stdout, new RegExp(`${check.stdout.trim()}\\t${g.stdout.trim()}\\tpartial`));
  assert.doesNotMatch(shown.stdout, /yes/);

  const stored = JSON.parse(await readFile(file, "utf8"));
  assert.equal(stored.cards.length, 0);
  assert.equal(stored.checks[0].response.understanding, "partial");
  assert.equal(stored.checks[0].response.correct, true);
  assert.equal(stored.checks[0].answerIndex, 1);
  const goal = stored.propositions.find((item) => item.id === g.stdout.trim());
  assert.deepEqual(goal.requires, [c.stdout.trim()]);
});

test("a missing plan goal leaves the library file untouched", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "learningharness-"));
  const file = path.join(home, "library.json");
  const original = JSON.stringify({ sources: [], cards: [], propositions: [] }, null, 2);
  await writeFile(file, original);
  const result = await runCli(["plan", "--goal", "missing"], { LEARNINGHARNESS_HOME: home });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /proposition not found/);
  assert.equal(await readFile(file, "utf8"), original);
});
