import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { overlaysWithPlainItems, plainItemOf } from "../tools/plain-items.mjs";

const ROOT = join(import.meta.dirname, "..", "pack-src");
const jsonFiles = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? jsonFiles(path) : name.endsWith(".json") ? [path] : [];
});
const overlayOf = file => JSON.parse(readFileSync(file, "utf8"))?.flags?.["midi-qol"]?.overlay;

// An overlay's data part is replaced on the world's items only when its version changes, and a compiled pack has no
// modified time to fall back on
test("each shipped overlay has a version", () => {
  const overlays = jsonFiles(join(ROOT, "overlays")).filter(file => overlayOf(file)?.identifier);
  assert.ok(overlays.length > 0);
  assert.deepEqual(overlays.filter(file => !overlayOf(file).version), []);
});

test("overlays are in the overlays pack, never the sample items, and say so in their name", () => {
  assert.deepEqual(jsonFiles(join(ROOT, "sampleitems")).filter(file => overlayOf(file)?.identifier), []);
  const unnamed = jsonFiles(join(ROOT, "overlays")).filter(file => overlayOf(file)?.identifier && !/\(overlay\)$/.test(JSON.parse(readFileSync(file, "utf8")).name ?? ""));
  assert.deepEqual(unnamed, []);
});

test("nothing names midi's old compendiums", () => {
  assert.deepEqual(jsonFiles(ROOT).filter(file => /Compendium\.midi-qol\.midiqol/.test(readFileSync(file, "utf8"))), []);
});

// An overlay shipped as a plain item too: its file in the sample items is the one the compile writes from the overlay
test("each overlay's plain item is in step with its overlay", () => {
  const overlays = overlaysWithPlainItems();
  for (const overlay of overlays) {
    const { file, doc } = plainItemOf(overlay);
    assert.equal(doc._id.length, 16, `${overlay.name}: a 16-character id`);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), doc, `${file} differs from its overlay: npm run compilePacks`);
    assert.equal(doc.flags["midi-qol"].overlayMode, "disable", "overlays switched off for it");
  }
});

// CAT offers an automation when its version is above the copy's: one stamped above this module's version would never
// be offered again after a change released under a lower one
test("no CAT automation is stamped above the module's version", () => {
  const version = JSON.parse(readFileSync(join(ROOT, "..", "package.json"), "utf8")).version;
  const parts = v => v.split(".").map(Number);
  const above = (a, b) => { const [x, y] = [parts(a), parts(b)]; for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
  const stamped = jsonFiles(ROOT).map(file => [file, JSON.parse(readFileSync(file, "utf8"))?.flags?.cat?.automation?.version])
    .filter(([, v]) => typeof v === "string" && above(v, version));
  assert.deepEqual(stamped, []);
});

// Legacy data tools/cleanup-legacy.mjs removed: none of it comes back
test("no legacy flags or change format in pack-src", () => {
  const found = [];
  const visit = (node, file) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const n of node) visit(n, file); return; }
    const flags = node.flags ?? {};
    for (const key of ["itemacro", "ActiveAuras", "times-up", "midiProperties", "betterRolls5e", "favtab", "scene-packer", "cf"]) if (key in flags) found.push(`${file}: ${key}`);
    if (flags.magicitems && !flags.magicitems.enabled) found.push(`${file}: magicitems`);
    for (const key of ["otherCondition", "effectActivation", "criticalThreshold", "reactionCondition", "AoETargetType", "AoETargetTypeIncludeSelf"])
      if (flags["midi-qol"] && key in flags["midi-qol"]) found.push(`${file}: midi-qol.${key}`);
    if (Array.isArray(node.changes) && node.changes.some(c => "mode" in c)) found.push(`${file}: top-level changes with mode`);
    for (const [key, value] of Object.entries(node)) if (key !== "flags") visit(value, file);
  };
  for (const file of jsonFiles(ROOT)) visit(JSON.parse(readFileSync(file, "utf8")), file.slice(ROOT.length + 1));
  assert.deepEqual(found, []);
});
