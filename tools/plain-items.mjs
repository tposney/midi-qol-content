// Plain items made from overlays: an overlay that declares `flags.midi-qol.overlay.plain` ({ _id, dir }) is also shipped
// as an ordinary sample item, to drop on a character. Regenerated from the overlay on every compile (and checked by
// test/overlays.test.mjs), so the two never drift: the overlay's activities, effects and rules (its entries) as the
// item's own, the overlay marker gone and overlays switched off for it (overlayMode "disable", as midi's "Make it mine").
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "pack-src");

const jsonFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? jsonFiles(full) : entry.name.endsWith(".json") && !entry.name.startsWith("_") ? [full] : [];
});

/** The overlays that declare a plain item */
export function overlaysWithPlainItems() {
  return jsonFiles(path.join(ROOT, "overlays")).map(file => JSON.parse(fs.readFileSync(file, "utf8")))
    .filter(doc => doc.flags?.["midi-qol"]?.overlay?.plain?._id);
}

/** Where an overlay's plain item is stored, and its content */
export function plainItemOf(overlay) {
  const plain = overlay.flags["midi-qol"].overlay.plain;
  const doc = structuredClone(overlay);
  const id = plain._id;
  doc._id = id;
  doc._key = `!items!${id}`;
  doc.name = overlay.name.replace(/\s*\(overlay\)$/, "");
  const dir = path.join(ROOT, "sampleitems", plain.dir ?? "Features");
  doc.folder = JSON.parse(fs.readFileSync(path.join(dir, "_Folder.json"), "utf8"))._id;
  const midi = doc.flags["midi-qol"];
  delete midi.overlay;
  midi.overlayMode = "disable";
  midi.plainOf = overlay._id;
  doc.system.identifier = overlay.flags["midi-qol"].overlay.identifier;
  for (const effect of doc.effects ?? []) effect._key = `!items.effects!${id}.${effect._id}`;
  const description = doc.system.description?.value ?? "";
  if (plain.description) doc.system.description.value = plain.description;
  else if (description) doc.system.description.value = description
    .replace("<em>Overlay (midi-qol):</em>", "<em>midi-qol:</em>")
    .replace(/\s*It changes no item's data:.*?(?=<\/p>)/s, " The same as the overlay of this name, as an item of its own: drop it on a character (overlays are switched off for it).");
  const file = path.join(dir, `${doc.name.replace(/[^A-Za-z0-9]+/g, "_")}_${id}.json`);
  return { file, doc };
}

/** Every declared plain item written from its overlay; the files written */
export function writePlainItems() {
  return overlaysWithPlainItems().map(overlay => {
    const { file, doc } = plainItemOf(overlay);
    fs.writeFileSync(file, `${JSON.stringify(doc, null, 1)}\n`);
    return file;
  });
}
