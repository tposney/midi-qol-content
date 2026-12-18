import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/* The shipped recipes (pack-src/recipes): each is a recipe Midi QOL Editor can attach */

const ROOT = path.join(import.meta.dirname, "..", "pack-src", "recipes");
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(dir, entry.name)) : entry.name.endsWith(".json") ? [path.join(dir, entry.name)] : []);
const all = files(ROOT).map(file => ({ file, data: JSON.parse(fs.readFileSync(file, "utf8")) }));
const recipes = all.filter(({ file }) => path.basename(file) !== "_Folder.json");
const folders = all.filter(({ file }) => path.basename(file) === "_Folder.json");
const ID = /^[A-Za-z0-9]{16}$/;
const rulesOf = item => [...(item.flags["midi-qol"].entries ?? []), ...Object.values(item.system.activities ?? {}).flatMap(a => a.flags?.["midi-qol"]?.entries ?? []),
  ...(item.effects ?? []).flatMap(e => e.flags?.["midi-qol"]?.entries ?? [])];

test("every recipe has an id of its own, a version and a place to attach", () => {
  assert.ok(recipes.length > 0);
  const seen = new Set();
  for (const { file, data } of recipes) {
    const flag = data.flags?.["midi-qol"]?.recipe;
    assert.ok(flag, `${file}: flags.midi-qol.recipe`);
    assert.match(flag.id, /^[a-z0-9-]+$/, `${file}: id`);
    assert.ok(!seen.has(flag.id), `${file}: id ${flag.id} twice`);
    seen.add(flag.id);
    assert.ok(String(flag.version), `${file}: version`);
    assert.ok(["item", "activity", "effect"].includes(flag.attach), `${file}: attach`);
    assert.match(data._id, ID, `${file}: _id`);
    assert.equal(data._key, `!items!${data._id}`, `${file}: _key`);
    assert.ok(path.basename(file).endsWith(`_${data._id}.json`), `${file}: file named by its id`);
    assert.ok(data.system?.description?.value, `${file}: a description to browse`);
  }
});

test("every recipe is in a folder of the pack", () => {
  const ids = new Set(folders.map(({ data }) => data._id));
  for (const { data } of folders) { assert.match(data._id, ID); assert.equal(data._key, `!folders!${data._id}`); }
  for (const { file, data } of recipes) assert.ok(ids.has(data.folder), `${file}: folder`);
});

test("a recipe's rules name parts through its settings, and each setting they read is declared", () => {
  for (const { file, data } of recipes) {
    const spec = data.flags["midi-qol"].configSpec ?? [];
    const keys = new Set([...spec.map(field => field.key), "host"]);
    const parts = new Set([...Object.keys(data.system.activities ?? {}), ...(data.effects ?? []).map(e => e._id)]);
    for (const field of spec) if (field.bring) { assert.ok(parts.has(field.bring), `${file}: ${field.key} brings a part the recipe has`); assert.match(field.bring, ID); }
    const text = JSON.stringify(rulesOf(data));
    for (const [, key] of text.matchAll(/@?config\.([A-Za-z0-9_]+)/g)) assert.ok(keys.has(key), `${file}: setting ${key} is declared`);
    for (const id of parts) assert.ok(!text.includes(id), `${file}: a rule names the part ${id} by id`);
    const ids = rulesOf(data).map(rule => rule.id);
    assert.equal(new Set(ids).size, ids.length, `${file}: rule ids`);
  }
});
