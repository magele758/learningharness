#!/usr/bin/env node
import { addCard, addSource, loadLibrary, saveLibrary } from "./store.js";
import { searchSources } from "./retrieve.js";
import { isDue, reviewCard } from "./sm2.js";
import { askWithSources, createGatewayModel } from "./tutor.js";
import { appendDraftCards, draftCardsFromSource } from "./draft-cards.js";
import { addProposition } from "./propositions.js";
import { buildPlan } from "./plan.js";
import { addCheck, answerCheck, suggestFromCheck } from "./checks.js";

function flag(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? "" : process.argv[index + 1] || "";
}

function csvFlag(name) {
  const raw = flag(name);
  if (!raw) return [];
  return raw.split(",").map((part) => part.trim()).filter(Boolean);
}

function choiceFlag(name) {
  const raw = flag(name);
  if (!raw) return [];
  return raw.split("|").map((part) => part.trim());
}

const command = process.argv[2];
const home = process.env.LEARNINGHARNESS_HOME;

if (command === "add-source") {
  const library = await loadLibrary(home);
  const source = addSource(library, { title: flag("--title"), text: flag("--text") });
  await saveLibrary(library, home);
  console.log(source.id);
} else if (command === "add-card") {
  const library = await loadLibrary(home);
  const card = addCard(library, {
    sourceId: flag("--source"),
    front: flag("--front"),
    back: flag("--back")
  });
  await saveLibrary(library, home);
  console.log(card.id);
} else if (command === "retrieve") {
  const library = await loadLibrary(home);
  const hits = searchSources(library.sources, process.argv.slice(3).join(" "));
  for (const hit of hits) console.log(`${hit.score}\t${hit.source.id}\t${hit.source.title}`);
} else if (command === "due") {
  const library = await loadLibrary(home);
  const now = new Date();
  for (const card of library.cards.filter((card) => isDue(card, now))) {
    console.log(`${card.id}\t${card.front}`);
  }
} else if (command === "grade") {
  const library = await loadLibrary(home);
  const id = process.argv[3];
  const card = library.cards.find((item) => item.id === id);
  if (!card) throw new Error("card not found");
  const next = reviewCard(card, process.argv[4], new Date());
  Object.assign(card, next);
  await saveLibrary(library, home);
  console.log(`${card.id}\tdue=${card.due}\tease=${card.ease}\tinterval=${card.interval}`);
} else if (command === "ask") {
  const question = process.argv.slice(3).filter((arg) => !arg.startsWith("--")).join(" ");
  const library = await loadLibrary(home);
  if (process.argv.includes("--retrieve-only")) {
    const hits = searchSources(library.sources, question);
    for (const hit of hits) console.log(`${hit.source.id}\t${hit.source.title}`);
  } else {
    const apiKey = process.env.LEARNINGHARNESS_API_KEY;
    if (!apiKey) throw new Error("LEARNINGHARNESS_API_KEY is required for ask");
    const model = createGatewayModel({
      baseUrl: process.env.LEARNINGHARNESS_BASE_URL || "http://100.77.149.48:3425",
      apiKey,
      model: process.env.LEARNINGHARNESS_MODEL || "grok/grok-4.7"
    });
    const result = await askWithSources({ library, question, model });
    const lines = [];
    for (const hit of result.hits) lines.push(`source\t${hit.source.id}\t${hit.source.title}`);
    lines.push(result.answer);
    if (result.grounded === false) {
      for (const line of lines) console.error(line);
      process.exitCode = 2;
    } else {
      for (const line of lines) console.log(line);
    }
  }
} else if (command === "draft-cards") {
  const library = await loadLibrary(home);
  const source = library.sources.find((item) => item.id === flag("--source"));
  if (!source) throw new Error("source not found");
  const apiKey = process.env.LEARNINGHARNESS_API_KEY;
  if (!apiKey) throw new Error("LEARNINGHARNESS_API_KEY is required for draft-cards");
  const model = createGatewayModel({
    baseUrl: process.env.LEARNINGHARNESS_BASE_URL || "http://100.77.149.48:3425",
    apiKey,
    model: process.env.LEARNINGHARNESS_MODEL || "grok/grok-4.7"
  });
  const drafts = await draftCardsFromSource({ source, model });
  const added = appendDraftCards(library, source.id, JSON.stringify(drafts));
  if (added.length > 0) await saveLibrary(library, home);
  for (const card of added) console.log(card.id);
} else if (command === "add-proposition") {
  const library = await loadLibrary(home);
  const proposition = addProposition(library, {
    sourceId: flag("--source") || null,
    label: flag("--label"),
    statement: flag("--statement"),
    requires: csvFlag("--requires")
  });
  await saveLibrary(library, home);
  console.log(proposition.id);
} else if (command === "propositions") {
  const library = await loadLibrary(home);
  for (const item of library.propositions || []) {
    console.log(`${item.id}\t${item.label}\t${(item.requires || []).join(",")}`);
  }
} else if (command === "plan") {
  const library = await loadLibrary(home);
  const plan = buildPlan(library, { goalId: flag("--goal"), heldIds: csvFlag("--held") });
  await saveLibrary(library, home);
  console.log(plan.id);
  for (const id of plan.steps) {
    const item = (library.propositions || []).find((proposition) => proposition.id === id);
    console.log(`${id}\t${item?.label || ""}`);
  }
} else if (command === "plans") {
  const library = await loadLibrary(home);
  for (const plan of library.plans || []) {
    console.log(`${plan.id}\t${plan.goalId}\t${plan.steps.length}`);
  }
} else if (command === "add-check") {
  const library = await loadLibrary(home);
  const answer = flag("--answer");
  const check = addCheck(library, {
    propositionId: flag("--proposition"),
    planId: flag("--plan") || null,
    prompt: flag("--prompt"),
    choices: choiceFlag("--choices"),
    answerIndex: /^-?\d+$/.test(answer) ? Number(answer) : Number.NaN
  });
  await saveLibrary(library, home);
  console.log(check.id);
} else if (command === "answer-check") {
  const library = await loadLibrary(home);
  const choice = flag("--choice");
  const check = answerCheck(library, process.argv[3], {
    choiceIndex: /^-?\d+$/.test(choice) ? Number(choice) : Number.NaN,
    understanding: flag("--understanding"),
    note: process.argv.includes("--note") ? flag("--note") : ""
  });
  await saveLibrary(library, home);
  console.log(`${check.id}\t${check.response.correct}\t${check.response.understanding}`);
} else if (command === "checks") {
  const library = await loadLibrary(home);
  for (const check of library.checks || []) {
    const state = check.response ? check.response.understanding : "open";
    console.log(`${check.id}\t${check.propositionId}\t${state}`);
  }
} else if (command === "suggest-check") {
  const library = await loadLibrary(home);
  const suggestion = suggestFromCheck(library, process.argv[3]);
  if (process.argv.includes("--apply") && suggestion.cardGrade) {
    const card = (library.cards || []).find((item) => item.id === suggestion.cardGrade.cardId);
    if (card) {
      const next = reviewCard(card, suggestion.cardGrade.grade, new Date());
      card.due = next.due;
      await saveLibrary(library, home);
    }
  }
  console.log(JSON.stringify(suggestion));
} else {
  console.log("commands: add-source, add-card, retrieve, due, grade, ask, draft-cards, add-proposition, propositions, plan, plans, add-check, answer-check, checks, suggest-check");
  process.exitCode = command ? 1 : 0;
}
