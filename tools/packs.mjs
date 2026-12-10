// Compiles and extracts the module's compendiums: node tools/packs.mjs compile | extract
// Compile only with every world that has this module shut down: a server keeps the databases it opened.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { compilePack, extractPack } from "@foundryvtt/foundryvtt-cli";
import { writePlainItems } from "./plain-items.mjs";

process.chdir(path.join(import.meta.dirname, ".."));
const PACKAGE = JSON.parse(fs.readFileSync("package.json", "utf8"));
const plog = message => console.log(message);
// name: [pack-src and packs directory, document type]
const PACKS = { sampleitems: "Item", srditems: "Item", overlays: "Item", activeeffects: "ActiveEffect" };

/**
 * Strip ID suffixes from folder directory names created by extractPack.
 * extractPack generates "Name_ID" directories; this renames them to just "Name".
 * Processes directories bottom-up so child renames happen before parent renames.
 */
function cleanPackFolderNames(packSrcDir) {
  const entries = fs.readdirSync(packSrcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const fullPath = path.join(packSrcDir, entry.name);
    // Recurse into subdirectories first (bottom-up)
    cleanPackFolderNames(fullPath);
    // Check if directory contains _Folder.json — if so, it's a pack folder
    const folderJsonPath = path.join(fullPath, "_Folder.json");
    if (!fs.existsSync(folderJsonPath)) continue;
    const folderData = JSON.parse(fs.readFileSync(folderJsonPath, "utf8"));
    // Use the folder name from _Folder.json, replacing spaces with underscores to avoid path issues
    const cleanName = folderData.name.replace(/ /g, " ");
    if (cleanName !== entry.name) {
      const newPath = path.join(packSrcDir, cleanName);
      fs.renameSync(fullPath, newPath);
      console.log(`Renamed: ${entry.name} -> ${cleanName}`);
    }
  }
}

/**
 * Generate a random Foundry-style ID (16 alphanumeric characters)
 */
function generateFoundryId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let i = 0; i < 16; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

/**
 * Process pack-src JSON files to ensure they have _id and _key
 * Also handles embedded documents (effects, activities)
 * Recursively scans subdirectories for nested folder structures.
 */
/**
 * pack-src files that differ from the last release (the newest tag of this module's major.minor reachable from HEAD, or
 * of any earlier version when that minor has none yet), or are new. Undefined, with a warning, when git can't tell: then only missing versions are set.
 */
const MOVED_FROM_MIDI = "f1c11cd";

function changedSinceRelease(packSrcDir) {
    const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
  const [major, minor] = PACKAGE.version.split(".");
  try {
    // The first build of a minor version has no release of its own yet: compare with the last release before it.
    let release;
    try { [release] = git("describe", "--tags", "--abbrev=0", "--match", `v${major}.${minor}.*`); }
    catch {
      // No release of this module yet: the commit that moved the content out of midi-qol, as midi last released it
      try { [release] = git("describe", "--tags", "--abbrev=0", "--match", "v*"); }
      catch { release = MOVED_FROM_MIDI; }
    }
    // Paths relative to the working directory, as ensurePackIds compares them.
    const files = [...git("diff", "--name-only", "--relative", release, "--", packSrcDir), ...git("ls-files", "--others", "--exclude-standard", "--", packSrcDir)];
    plog(`CAT versions: ${files.length} file(s) in ${packSrcDir} changed since ${release}`);
    return new Set(files);
  } catch (err) {
    console.warn(`CAT versions: no release to compare ${packSrcDir} with (${err.message.split("\n")[0]}); only missing versions are set`);
  }
}

async function ensurePackIds(packSrcDir, { documentType = "Item" } = {}) {
  let modified = 0;
  const contentVersion = PACKAGE.version;
  const keyPrefix = { Item: "items", ActiveEffect: "effects", Actor: "actors" }[documentType];

  const changedFiles = changedSinceRelease(packSrcDir);

  function processDirectory(dir, folderId) {
    // Check if this directory has a _Folder.json to determine its folder ID
    const folderJsonPath = path.join(dir, "_Folder.json");
    if (fs.existsSync(folderJsonPath)) {
      const folderData = JSON.parse(fs.readFileSync(folderJsonPath, "utf8"));
      folderId = folderData._id || null;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        processDirectory(fullPath, folderId);
      } else if (entry.name.endsWith(".json") && entry.name !== "_Folder.json") {
        const content = fs.readFileSync(fullPath, "utf8");
        const item = JSON.parse(content);
        let changed = false;

        // Generate _id if missing
        if (!item._id) {
          item._id = generateFoundryId();
          changed = true;
          console.log(`Generated _id for ${entry.name}: ${item._id}`);
        }

        // Generate or fix _key if missing/wrong
        const expectedKey = `!${keyPrefix}!${item._id}`;
        if (!item._key || item._key !== expectedKey) {
          item._key = expectedKey;
          changed = true;
          console.log(`Set _key for ${entry.name}: ${item._key}`);
        }

        // Set folder from directory structure
        const expectedFolder = folderId || null;
        if (item.folder !== expectedFolder) {
          console.log(`Set folder for ${entry.name}: ${item.folder || "null"} -> ${expectedFolder || "null"}`);
          item.folder = expectedFolder;
          changed = true;
        }

        // Handle embedded effects
        if (Array.isArray(item.effects)) {
          for (const effect of item.effects) {
            if (!effect._id) {
              effect._id = generateFoundryId();
              changed = true;
            }
            const effectKey = `!${keyPrefix}.effects!${item._id}.${effect._id}`;
            if (!effect._key || effect._key !== effectKey) {
              effect._key = effectKey;
              changed = true;
            }
          }
        }

        // Handle embedded activities (dnd5e 5.x)
        if (item.system?.activities && typeof item.system.activities === "object") {
          for (const [actId, activity] of Object.entries(item.system.activities)) {
            if (activity && typeof activity === "object") {
              if (!activity._id) {
                activity._id = actId; // Use the key as ID if missing
                changed = true;
              }
            }
          }
        }

        // CAT's automation version: set when missing, midi's version when the file changed since the last release
        // (bumped when package.json is). Only items marked as automations (flags.cat.automation); demos and legacy
        // copies carry none.
        const automation = item.flags?.cat?.automation;
        if (automation && typeof automation === "object") {
          const changedSinceRelease = changedFiles?.has(path.relative(process.cwd(), fullPath)) ?? false;
          if ((!automation.version || changedSinceRelease) && automation.version !== contentVersion) {
            console.log(`CAT version updated for ${entry.name}: ${automation.version || "none"} -> ${contentVersion}`);
            automation.version = contentVersion;
            changed = true;
          }
        }

        if (changed) {
          fs.writeFileSync(fullPath, JSON.stringify(item, null, 2));
          modified++;
        }
      }
    }
  }

  // Ensure _Folder.json files have correct _id, _key, and parent folder from directory nesting
  function ensureFolderIds(dir, parentFolderId) {
    const folderJsonPath = path.join(dir, "_Folder.json");
    let currentFolderId = parentFolderId;

    if (!fs.existsSync(folderJsonPath) && dir !== packSrcDir) {
      // Auto-create _Folder.json for subdirectories that don't have one
      const folderId = generateFoundryId();
      const folder = {
        name: path.basename(dir),
        sorting: "a",
        folder: parentFolderId || null,
        type: documentType,
        _id: folderId,
        _key: `!folders!${folderId}`
      };
      fs.writeFileSync(folderJsonPath, JSON.stringify(folder, null, 2));
      console.log(`Auto-created _Folder.json for ${path.basename(dir)} (${folderId})`);
      modified++;
      currentFolderId = folderId;
    } else if (fs.existsSync(folderJsonPath)) {
      const content = fs.readFileSync(folderJsonPath, "utf8");
      const folder = JSON.parse(content);
      let changed = false;

      if (!folder._id) {
        folder._id = generateFoundryId();
        changed = true;
        console.log(`Generated _id for _Folder.json in ${dir}: ${folder._id}`);
      }
      const expectedKey = `!folders!${folder._id}`;
      if (!folder._key || folder._key !== expectedKey) {
        folder._key = expectedKey;
        changed = true;
      }
      // Set parent folder from directory nesting
      const expectedParent = parentFolderId || null;
      if (folder.folder !== expectedParent) {
        console.log(`Set parent folder for ${folder.name}: ${folder.folder || "null"} -> ${expectedParent || "null"}`);
        folder.folder = expectedParent;
        changed = true;
      }
      if (changed) {
        fs.writeFileSync(folderJsonPath, JSON.stringify(folder, null, 2));
        modified++;
      }
      currentFolderId = folder._id;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        ensureFolderIds(path.join(dir, entry.name), currentFolderId);
      }
    }
  }

  // First pass: ensure all folder IDs exist and parent folders are correct (items reference them)
  ensureFolderIds(packSrcDir, null);
  // Second pass: process items and set folder from directory structure
  processDirectory(packSrcDir, null);

  if (modified > 0) {
    console.log(`Updated ${modified} file(s) with generated IDs`);
  }
}

const NOTES_BLOCK = '<div class="cat-description">';
// The notes macro is this module's (scripts/cat/automationNotes.mjs, registered with CAT by scripts/midi-qol-content.mjs)
const AUTOMATION_NOTES_MACRO = { source: PACKAGE.name, rules: "all", identifier: "automation-notes" };

/** The notes block (the description's final cat-description div) as plain text for CAT's medkit. */
function notesText(description) {
  const start = description.lastIndexOf(NOTES_BLOCK);
  if (start < 0) return undefined;
  const text = description.slice(start + NOTES_BLOCK.length).replace(/<\/div>\s*$/, "")
    .replace(/<\/p>/g, " ").replace(/<[^>]*>/g, "")
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return text.replace(/\s+/g, " ").trim() || undefined;
}

const automationCounts = new Map();
const automationKey = doc => `${doc.type}|${doc.system?.identifier}|${doc.system?.source?.rules}`;
function countAutomations(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) countAutomations(fullPath);
    else if (entry.name.endsWith(".json") && !entry.name.startsWith("_")) {
      const doc = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (doc.flags?.cat?.automation) automationCounts.set(automationKey(doc), (automationCounts.get(automationKey(doc)) ?? 0) + 1);
    }
  }
}

/**
 * Compiled pack only (pack-src unchanged, so versions aren't bumped): an automation lists the automation-notes macro,
 * which re-adds its notes block when CAT's medkit applies it over an item's own description, carries the block as
 * plain-text notes for the medkit, and names this module as its source when its identifier is its only automation.
 */
function addCatAutomationData(doc) {
  const automation = doc.flags?.cat?.automation;
  if (!doc._key?.startsWith("!items!") || !automation || typeof automation !== "object") return;
  const description = doc.system?.description?.value ?? "";
  const blockStart = description.lastIndexOf(NOTES_BLOCK);
  if (/midi-qol:|requires Coven/.test(blockStart < 0 ? description : description.slice(0, blockStart)))
    console.warn(`${doc.name}: midi-qol notes outside the cat-description block`);
  // As CPR's items: CAT reads the applied automation of a copy dragged from the pack from its source. Not where
  // several automations share an identifier (creature copies): by source CAT would resolve them all to one.
  if (automationCounts.get(automationKey(doc)) === 1) automation.source = PACKAGE.name;
  else delete automation.source;
  const notes = notesText(description);
  if (notes) automation.notes = notes;
  const itemMacros = (doc.flags.cat.macros ??= {}).item ??= [];
  if (!itemMacros.some(m => m.source === AUTOMATION_NOTES_MACRO.source && m.identifier === AUTOMATION_NOTES_MACRO.identifier))
    itemMacros.push({ ...AUTOMATION_NOTES_MACRO });
}


async function compile() {
  // Overlays shipped as plain items too: written from their overlay before the sample items are compiled
  for (const file of writePlainItems()) plog(`Plain item from its overlay: ${path.relative("pack-src", file)}`);
  for (const [name, documentType] of Object.entries(PACKS)) {
    fs.rmSync(`packs/${name}`, { recursive: true, force: true });
    await ensurePackIds(`pack-src/${name}`, { documentType });
    const options = { recursive: true };
    // Sample items are CAT automations; overlays are registered as rules, never CAT automations
    if (name === "sampleitems") {
      automationCounts.clear();
      countAutomations(`pack-src/${name}`);
      options.transformEntry = addCatAutomationData;
    }
    await compilePack(`pack-src/${name}`, `packs/${name}`, options);
    plog(`Compiled pack-src/${name} to packs/${name}`);
  }
}

async function extract() {
  for (const name of Object.keys(PACKS)) {
    if (!fs.existsSync(`packs/${name}`)) continue;
    fs.rmSync(`pack-src/${name}`, { recursive: true, force: true });
    await extractPack(`packs/${name}`, `pack-src/${name}`, { folders: true });
    cleanPackFolderNames(`pack-src/${name}`);
    plog(`Extracted packs/${name} to pack-src/${name}`);
  }
}

const task = { compile, extract }[process.argv[2]];
if (!task) { console.error("usage: node tools/packs.mjs compile | extract"); process.exit(1); }
await task();
