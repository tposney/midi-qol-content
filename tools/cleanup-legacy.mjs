// Legacy data in pack-src, removed or moved to what midi-next reads; idempotent, prints each change.
//   node tools/cleanup-legacy.mjs [--dry]
// - flags.itemacro: a copy shadowed by flags.dae.macro or never called is dropped; a called only copy moves to flags.dae.macro
// - flags.ActiveAuras blocks that are not auras (ActiveAuras' default block), flags.times-up (isPassive is the
//   effect's transfer, which DAE reads)
// - item-level midi flags midi-next doesn't read, once their intent is the activity's: toggleEffect and confirmTargets
//   move to the activities; the rest (otherCondition on the damage activity, magic/concentration as dnd5e properties,
//   default values) are dropped
// - flags of modules that don't apply (betterRolls5e, favtab, scene-packer, cf, a disabled magicitems)
// - an effect's top-level changes with a numeric mode: system.changes with Foundry 14's type
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "pack-src");
const dry = process.argv.includes("--dry");
const MODES = ["custom", "multiply", "add", "downgrade", "upgrade", "override"];
const FOREIGN = ["betterRolls5e", "favtab", "scene-packer", "cf"];
const ITEM_MIDI_DEFAULTS = { criticalThreshold: ["", "20", 20, null], reactionCondition: ["", null], AoETargetType: ["any", "", null],
  AoETargetTypeIncludeSelf: [true, null], effectActivation: [false, null], otherCondition: ["", null] };

const jsonFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? jsonFiles(full) : entry.name.endsWith(".json") && !entry.name.startsWith("_") ? [full] : [];
});
const isEmpty = obj => !obj || (typeof obj === "object" && !Object.keys(obj).length);

/** Problems the script can't settle by itself: reported, the file left */
const problems = [];

function cleanFlags(doc, said) {
  const flags = doc.flags;
  if (!flags || typeof flags !== "object") return;
  const aa = flags.ActiveAuras;
  if (aa) {
    if (aa.isAura) problems.push(`${doc.name}: an ActiveAuras aura (not removed)`);
    else { delete flags.ActiveAuras; said("ActiveAuras (not an aura)"); }
  }
  const tu = flags["times-up"];
  if (tu) {
    if (tu.isPassive && doc.transfer === false) problems.push(`${doc.name}: times-up isPassive on a non-transfer effect (not removed)`);
    else { delete flags["times-up"]; said("times-up"); }
  }
  for (const id of FOREIGN) if (id in flags) { delete flags[id]; said(id); }
  if (flags.magicitems && !flags.magicitems.enabled) { delete flags.magicitems; said("magicitems (disabled)"); }
}

function cleanEffectChanges(effect, said) {
  if (!Array.isArray(effect.changes) || !effect.changes.length) return;
  effect.system ??= {};
  const existing = effect.system.changes ?? [];
  if (existing.length) { problems.push(`${effect.name}: both top-level and system changes (not converted)`); return; }
  effect.system.changes = effect.changes.map(({ mode, ...change }) => ({ ...change, type: change.type ?? MODES[Number(mode)] ?? "add" }));
  delete effect.changes;
  said("effect changes to system.changes");
}

function cleanItem(item, said) {
  const flags = item.flags ?? {};
  // flags.itemacro
  const itemacro = flags.itemacro?.macro;
  if (flags.itemacro) {
    const command = itemacro?.command ?? itemacro?.data?.command ?? "";
    const dae = flags.dae?.macro;
    // Moved only when something still calls the item's macro (a rule, an on-use line, an effect's macro change)
    const { itemacro: _old, ...rest } = flags;
    const called = /ItemMacro/.test(JSON.stringify({ ...item, flags: rest }));
    if (command.trim() && !dae?.command?.trim() && called) {
      flags.dae ??= {};
      flags.dae.macro = { name: itemacro.name ?? itemacro.data?.name ?? item.name, type: itemacro.type ?? itemacro.data?.type ?? "script",
        scope: itemacro.scope ?? itemacro.data?.scope ?? "global", command };
      said("itemacro moved to dae.macro");
    } else said(!command.trim() ? "itemacro (empty)" : dae?.command?.trim() ? "itemacro (shadowed by dae.macro)" : "itemacro (never called)");
    delete flags.itemacro;
  }
  // Item-level midi flags: kept only where their intent isn't carried
  const midi = flags["midi-qol"];
  if (midi) {
    const activities = Object.values(item.system?.activities ?? {});
    for (const [key, defaults] of Object.entries(ITEM_MIDI_DEFAULTS)) {
      if (!(key in midi)) continue;
      const value = midi[key];
      const carried = defaults.includes(value)
        || (key === "otherCondition" && activities.some(a => (a.useConditionText ?? "") === value))
        || (key === "effectActivation" && !activities.some(a => a.effects?.length));
      if (carried) { delete midi[key]; said(`midi-qol.${key}`); }
      else problems.push(`${item.name}: midi-qol.${key} = ${JSON.stringify(value)} not carried (kept)`);
    }
  }
  const props = flags.midiProperties;
  if (props) {
    const activities = Object.values(item.system?.activities ?? {});
    const properties = new Set(item.system?.properties ?? []);
    if (props.toggleEffect) for (const a of activities) if (a.effects?.length) { (a.midiProperties ??= {}).toggleEffect = true; said(`toggleEffect to ${a.name || a._id}`); }
    if (props.confirmTargets && props.confirmTargets !== "default")
      for (const a of activities) if ((a.midiProperties?.confirmTargets ?? "default") === "default") { (a.midiProperties ??= {}).confirmTargets = props.confirmTargets; said(`confirmTargets ${props.confirmTargets} to ${a.name || a._id}`); }
    const magical = item.type === "spell" || properties.has("mgc");
    if ((props.magiceffect || props.magicdam) && !magical) problems.push(`${item.name}: midiProperties magic but not a spell or Magical (flag dropped)`);
    if (props.concentration && !properties.has("concentration") && !activities.some(a => a.duration?.concentration)) problems.push(`${item.name}: midiProperties concentration not carried (flag dropped)`);
    delete flags.midiProperties;
    said("midiProperties");
  }
}

let files = 0;
for (const file of jsonFiles(ROOT)) {
  const raw = fs.readFileSync(file, "utf8");
  let doc;
  try { doc = JSON.parse(raw); } catch { continue; }
  if (!doc || typeof doc !== "object") continue;
  const changes = [];
  const said = what => changes.push(what);
  const visit = (node, depth) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const n of node) visit(n, depth); return; }
    if ("flags" in node || "changes" in node) {
      cleanFlags(node, said);
      if (Array.isArray(node.changes) && ("transfer" in node || "disabled" in node)) cleanEffectChanges(node, said);
      if (node.system?.activities !== undefined || node.type === "spell") cleanItem(node, said);
    }
    for (const [key, value] of Object.entries(node)) if (key !== "flags" && key !== "system") visit(value, depth + 1);
    if (node.system && typeof node.system === "object") visit(node.system.activities, depth + 1);
  };
  visit(doc, 0);
  if (!changes.length) continue;
  files++;
  console.log(`${path.relative(ROOT, file)}: ${[...new Set(changes)].join("; ")}`);
  if (!dry) fs.writeFileSync(file, `${JSON.stringify(doc, null, raw.match(/^\{\n( +)/)?.[1].length ?? 2)}${raw.endsWith("\n") ? "\n" : ""}`);
}
for (const p of problems) console.warn(`NOT CHANGED: ${p}`);
console.log(`${files} file(s) ${dry ? "would change" : "changed"}`);
