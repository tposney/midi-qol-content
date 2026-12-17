// Midi QOL Content test suite (Quench): the batches that verify the sample items and overlays, moved from the midi-qol
// test suite with their batch and test numbers. Runs on "test scene" of the quench test world, with or without
// midi-qol-tests active; the set-up below is what that suite does before registering its batches.
import { initMidiQOLReferences, applySettings, getActor, getToken, actor1Name, actor2Name, target1Name, target2Name, guardAssertionDiffs } from './helpers.js';
import { register76SampleAutomationTests } from './batches/76-sample-automation-tests.js';
import { register77SampleItemTests } from './batches/77-sample-item-tests.js';
import { register78DetectMagicTests } from './batches/78-detect-magic-tests.js';
import { register83SampleItems1466Tests } from './batches/83-sample-items-1466-tests.js';
import { register86SampleItems1469Tests } from './batches/86-sample-items-1469-tests.js';
import { register98SampleItemMacroTests } from './batches/98-sample-item-macro-tests.js';
import { register148EntrySampleItemsTests } from './batches/148-entry-sample-items-tests.js';
import { register199AttackRiderOverlayTests } from './batches/199-attack-rider-overlay-tests.js';
import { register212MovementSampleTests } from './batches/212-movement-sample-tests.js';
import { register216SpellOverlayRulesTests } from './batches/216-spell-overlay-rules-tests.js';
import { register218SrdSpellTests } from './batches/218-srd-spell-tests.js';
import { register219ExtraAttackOverlayTests } from './batches/219-extra-attack-overlay-tests.js';

const LOG = "midi-qol-content-tests |";
let testsRegistered = false;

function setupTests(): boolean {
  if (!game.user?.isGM) return false;
  if (!initMidiQOLReferences()) return false;
  try {
    return !!(getActor(actor1Name) && getActor(actor2Name) && getToken(target1Name) && getToken(target2Name));
  } catch (err) {
    console.warn(LOG, "test setup failed:", err);
    return false;
  }
}

function registerAllTests() {
  if (testsRegistered) return;
  testsRegistered = true;

  globalThis.MidiQOL.fetchParams();

  // A world setting can't be saved before the game is ready (quenchReady comes first), so then on ready.
  if (game.ready) void applySettings("FullAuto");
  else Hooks.once("ready", () => applySettings("FullAuto"));

  // Requests keep their own dialogs (the hub's inbox would answer them while it runs)
  (CONFIG.debug as any).midiInbox = false;

  // What midi's creature knowledge learns from the tests' combats is put back when a run ends. midi keeps it as a flag
  // on an entry of a world compendium (lib/creatureKnowledge.ts); the active GM writes it a little after a combat.
  const knowledgeEntry = async () => (await game.packs?.get("world.midi-qol-creature-knowledge")?.getDocument("midiKnowledge000")) as any;
  // undefined: not read yet; null: nothing recorded before the run
  let knowledge: unknown;
  const readKnowledge = async () => { knowledge = foundry.utils.deepClone((await knowledgeEntry())?.getFlag("midi-qol", "knowledge") ?? null); };
  if (game.ready) void readKnowledge(); else Hooks.once("ready", () => void readKnowledge());
  Hooks.on("quenchReports" as any, () => {
    if (!game.user?.isGM || knowledge === undefined) return;
    setTimeout(async () => {
      const entry = await knowledgeEntry();
      if (!entry) return;
      // Unset first: an update would merge, keeping what the run added
      await entry.unsetFlag("midi-qol", "knowledge");
      if (knowledge) await entry.setFlag("midi-qol", "knowledge", knowledge);
    }, 2500);
  });

  const configSettings = globalThis.MidiQOL?.configSettings?.() ?? globalThis.MidiQOL?.currentConfigSettings;
  if (configSettings?.optionalRules) configSettings.optionalRules.checkFlanking = "off";

  register76SampleAutomationTests();
  register77SampleItemTests();
  register78DetectMagicTests();
  register83SampleItems1466Tests();
  register86SampleItems1469Tests();
  register98SampleItemMacroTests();
  register148EntrySampleItemsTests();
  register199AttackRiderOverlayTests();
  register212MovementSampleTests();
  register216SpellOverlayRulesTests();
  register218SrdSpellTests();
  register219ExtraAttackOverlayTests();
  console.log(LOG, "test batches registered");
}

async function tryRegisterTests(source: string, maxRetries = 5, delayMs = 1000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (canvas.ready && canvas.scene && setupTests()) {
      guardAssertionDiffs();
      registerAllTests();
      return;
    }
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
  console.warn(LOG, `${source}: no tests registered. Ensure the test scene is active with its tokens.`);
}

Hooks.once("quenchReady" as any, () => void tryRegisterTests("quenchReady"));

// Also on canvasReady, in case the scene loads after quench
Hooks.on("canvasReady", () => {
  if (globalThis.quench && globalThis.MidiQOL && !testsRegistered) void tryRegisterTests("canvasReady", 3, 500);
});
