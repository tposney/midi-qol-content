import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// The plan table registers as any module would: no imports, no reaching into midi, in midi-qol.registerServices
test("multiattack.mjs registers through midi's public route only", () => {
  const source = readFileSync(new URL("../scripts/multiattack.mjs", import.meta.url), "utf8");
  assert.deepEqual([...source.matchAll(/^\s*import\s[^;]*;/gm)].map(m => m[0]), []);
  assert.doesNotMatch(source, /\bimport\s*\(/);
  assert.doesNotMatch(source, /globalThis\.MidiQOL|game\.modules\.get\(["']midi-qol["']\)/);
  assert.match(source, /Hooks\.once\("midi-qol\.registerServices"/);
});

test("every pack the index lists has its plan file", () => {
  const dir = new URL("../data/multiattack/", import.meta.url);
  const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  const files = readdirSync(dir);
  for (const pack of index.packs) assert.ok(files.includes(`${pack}.json`), pack);
});
