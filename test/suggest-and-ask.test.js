import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));

function runCli(args, env, unset = []) {
  return new Promise((resolve, reject) => {
    const childEnv = { ...process.env, ...env };
    for (const key of unset) delete childEnv[key];
    const child = spawn(process.execPath, [cli, ...args], {
      env: childEnv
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

async function writeLibrary(library) {
  const home = await mkdtemp(path.join(tmpdir(), "learningharness-"));
  const file = path.join(home, "library.json");
  const original = JSON.stringify(library, null, 2);
  await writeFile(file, original);
  return { home, file, original };
}

function card(id, sourceId, extra = {}) {
  return {
    id,
    sourceId,
    front: `${id} front`,
    back: `${id} back`,
    ease: 2.5,
    interval: 4,
    reps: 3,
    due: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...extra
  };
}

function answeredCheck(id, propositionId, understanding) {
  return {
    id,
    propositionId,
    planId: "plan1",
    prompt: "Does SM-2 store ease?",
    choices: ["no", "yes"],
    answerIndex: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    response: {
      choiceIndex: 1,
      correct: true,
      understanding,
      note: "",
      answeredAt: "2026-01-02T00:00:00.000Z"
    }
  };
}

function studyLibrary(understanding, checkId) {
  return {
    sources: [{ id: "s1", title: "SM-2", text: "ease interval", createdAt: "2026-01-01T00:00:00.000Z" }],
    cards: [
      card("c1", "s1"),
      card("c2", "s2", {
        front: "Other card",
        back: "unrelated",
        ease: 2.1,
        interval: 2,
        reps: 1,
        due: "2026-03-01T00:00:00.000Z",
        createdAt: "2026-01-02T00:00:00.000Z"
      })
    ],
    propositions: [
      {
        id: "p-req",
        sourceId: null,
        label: "Req",
        statement: "a required fact",
        requires: [],
        createdAt: "2026-01-01T00:00:00.000Z"
      },
      {
        id: "p-met",
        sourceId: "s1",
        label: "Met",
        statement: "SM-2 stores ease",
        requires: ["p-req"],
        createdAt: "2026-01-01T00:00:00.000Z"
      }
    ],
    plans: [
      {
        id: "plan1",
        goalId: "p-met",
        heldIds: ["p-req"],
        steps: ["p-met"],
        createdAt: "2026-01-01T00:00:00.000Z"
      }
    ],
    checks: [answeredCheck(checkId, "p-met", understanding)]
  };
}

test("suggest-check without --apply reports a met grade and does not write the library", async () => {
  const { home, file, original } = await writeLibrary(studyLibrary("met", "chk-met"));
  const result = await runCli(["suggest-check", "chk-met"], { LEARNINGHARNESS_HOME: home });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    heldCandidate: "p-met",
    cardGrade: { cardId: "c1", grade: 4 },
    repair: "none"
  });
  assert.equal(await readFile(file, "utf8"), original);
  const stored = JSON.parse(original);
  const after = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(after.cards, stored.cards);
  assert.deepEqual(after.propositions, stored.propositions);
  assert.deepEqual(after.plans[0].heldIds, stored.plans[0].heldIds);
});

test("suggest-check --apply changes only the suggested card due", async () => {
  const { home, file, original } = await writeLibrary(studyLibrary("met", "chk-met"));
  const before = JSON.parse(original);
  const result = await runCli(["suggest-check", "chk-met", "--apply"], { LEARNINGHARNESS_HOME: home });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    heldCandidate: "p-met",
    cardGrade: { cardId: "c1", grade: 4 },
    repair: "none"
  });
  const after = JSON.parse(await readFile(file, "utf8"));
  const beforeCard = before.cards.find((item) => item.id === "c1");
  const afterCard = after.cards.find((item) => item.id === "c1");
  const { due, ...afterRest } = afterCard;
  const { due: beforeDue, ...beforeRest } = beforeCard;
  assert.deepEqual(afterRest, beforeRest);
  for (const key of ["ease", "interval", "reps", "front", "back", "sourceId", "id", "createdAt"]) {
    assert.equal(afterCard[key], beforeCard[key]);
  }
  assert.equal(typeof due, "string");
  assert.ok(due);
  assert.notEqual(due, beforeDue);
  assert.deepEqual(after.cards.find((item) => item.id === "c2"), before.cards.find((item) => item.id === "c2"));
  assert.deepEqual(after.propositions, before.propositions);
  assert.deepEqual(after.plans, before.plans);
  assert.deepEqual(after.plans[0].heldIds, before.plans[0].heldIds);
});

test("partial understanding suggests nothing and --apply does not save", async () => {
  const { home, file, original } = await writeLibrary(studyLibrary("partial", "chk-partial"));
  const before = JSON.parse(original);
  const result = await runCli(["suggest-check", "chk-partial", "--apply"], { LEARNINGHARNESS_HOME: home });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    heldCandidate: null,
    cardGrade: null,
    repair: "none"
  });
  assert.equal(await readFile(file, "utf8"), original);
  const after = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(after.cards, before.cards);
  assert.deepEqual(after.propositions, before.propositions);
});

test("ask writes a cited hit to stdout and ungrounded answers to stderr", async () => {
  let content = "";
  let requests = 0;
  const server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      requests += 1;
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const askLibrary = () => ({
    sources: [{ id: "s-hit", title: "SM-2", text: "ease interval repetitions" }],
    cards: [card("c-keep", "s-hit", { due: "2026-04-01T00:00:00.000Z" })]
  });
  try {
    const citedHome = await writeLibrary(askLibrary());
    content = "Stores ease and interval [s-hit].";
    requests = 0;
    const cited = await runCli(["ask", "ease", "interval"], {
      LEARNINGHARNESS_HOME: citedHome.home,
      LEARNINGHARNESS_API_KEY: "test-key",
      LEARNINGHARNESS_BASE_URL: baseUrl
    });
    const citedRequests = requests;
    assert.equal(cited.status, 0, cited.stderr);
    assert.match(cited.stdout, /s-hit/);
    assert.match(cited.stdout, /Stores ease and interval \[s-hit\]\./);
    assert.equal(await readFile(citedHome.file, "utf8"), citedHome.original);
    assert.ok(citedRequests >= 1);

    const uncitedHome = await writeLibrary(askLibrary());
    content = "See [not-a-hit] only.";
    requests = 0;
    const uncited = await runCli(["ask", "ease", "interval"], {
      LEARNINGHARNESS_HOME: uncitedHome.home,
      LEARNINGHARNESS_API_KEY: "test-key",
      LEARNINGHARNESS_BASE_URL: baseUrl
    });
    assert.equal(uncited.status, 2, uncited.stderr);
    assert.equal(uncited.stdout, "");
    assert.match(uncited.stderr, /See \[not-a-hit\] only\./);
    assert.equal(await readFile(uncitedHome.file, "utf8"), uncitedHome.original);
    assert.equal(requests, citedRequests);

    const emptyHome = await writeLibrary(askLibrary());
    content = "No idea [s-hit].";
    requests = 0;
    const empty = await runCli(["ask", "zzzz-no-match-token"], {
      LEARNINGHARNESS_HOME: emptyHome.home,
      LEARNINGHARNESS_API_KEY: "test-key",
      LEARNINGHARNESS_BASE_URL: baseUrl
    });
    assert.equal(empty.status, 2, empty.stderr);
    assert.equal(empty.stdout, "");
    assert.match(empty.stderr, /No idea \[s-hit\]\./);
    assert.equal(await readFile(emptyHome.file, "utf8"), emptyHome.original);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("ask --retrieve-only with no API key stays status 0", async () => {
  let requests = 0;
  const server = createServer((request, response) => {
    requests += 1;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "should not run" } }] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const { home } = await writeLibrary({
      sources: [{ id: "s-hit", title: "SM-2", text: "ease interval repetitions" }],
      cards: []
    });
    const retrieved = await runCli(["ask", "--retrieve-only", "zzzz-no-match-token"], {
      LEARNINGHARNESS_HOME: home,
      LEARNINGHARNESS_BASE_URL: `http://127.0.0.1:${port}`
    }, ["LEARNINGHARNESS_API_KEY"]);
    assert.equal(retrieved.status, 0, retrieved.stderr);
    assert.notEqual(retrieved.status, 2);
    assert.equal(retrieved.stdout, "");
    assert.equal(requests, 0);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
