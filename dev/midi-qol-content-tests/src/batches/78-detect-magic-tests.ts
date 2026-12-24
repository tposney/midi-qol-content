/**
 * 78 - Detect Magic Tests
 *
 * midi's sample Detect Magic (CAT macro): the caster is whispered the magic within 30 feet that walls blocking sight
 * don't hide: creatures' magic items by kind, magical effects, and magical regions (made by a spell or a magic item, or
 * marked in the region editor), and unseen creatures as unseen. actor1 casts; Orc2 is 5 feet south of it.
 */

import { resetActors, getActor, getToken, completeActivityUse, workflowOptions, testMessage, waitFor, waitForHook, updateUserTargets, restoreActors, actor1Name, actor2Name, target2Name, dropOrphanTokens } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const SCENE = "Ha0MAUFx9RWCQmui";

export function register78DetectMagicTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.detectMagic",
    (context) => {
      const { describe, it, before, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      let a1: any, a2: any, orc: any;
      const created: { actor: any, id: string }[] = [];
      let regionsBefore = new Set<string>();
      let start = 0;

      const scene = () => game.scenes!.get(SCENE) as any;
      // An Enchantment spell that puts an effect (Bravery) on its target, with no save
      const HEROISM = "Compendium.dnd5e.spells24.Item.phbsplHeroism000";
      async function add(owner: any, id: string) {
        const [item] = await owner.createEmbeddedDocuments("Item", [(await fromUuid(`${PACK}.${id}`) as any).toObject()]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      async function addData(owner: any, data: any) {
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      function use(item: any, activity: string | undefined, targets: any[]) {
        return (async () => {
          const fresh = await fromUuid(item.uuid) as any;
          const chosen = activity ? fresh.system.activities.find((a: any) => a.name === activity) : fresh.system.activities.contents[0];
          return completeActivityUse(chosen, { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions }, consume: { spellSlot: false } }, { configure: false }, {});
        })();
      }

      describe("78. Detect Magic Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name); a2 = getActor(actor2Name);
          orc = (getToken(target2Name) as any).actor;
        });
        beforeEach(function () {
          updateUserTargets([]);
          regionsBefore = new Set(scene().regions.map((r: any) => r.id));
          start = Date.now();
        });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(60000);
          updateUserTargets([]);
          await restoreActors([a1, a2, orc], (e: any) => !e.transfer && (e._stats?.createdTime ?? 0) > start);
          for (const { actor, id } of created.splice(0)) if (actor.items.has(id)) await actor.deleteEmbeddedDocuments("Item", [id]).catch(() => null);
          const newRegions = scene().regions.filter((r: any) => !regionsBefore.has(r.id)).map((r: any) => r.id);
          if (newRegions.length) await scene().deleteEmbeddedDocuments("Region", newRegions);
        });

        // Detect Magic: what the caster is whispered.
        // Reported through Sense Magic by default: casting would end another concentration spell (and its effects) first.
        async function detectMagic(act?: () => Promise<unknown>, activity = "Sense Magic") {
          const item = await add(a1, "mqsDetectMagic00");
          await act?.();
          let content = "";
          const told = waitForHook("createChatMessage", (m: any) => { if (!m.content?.includes("Detect Magic")) return false; content = m.content; return true; });
          await use(item, activity, []);
          assert.isTrue(await told, "the caster is told");
          return { item, content };
        }
        const glowRing = () => addData(orc, { name: "zz Glow Ring", type: "equipment", system: { properties: ["mgc"], type: { value: "ring" } } });

        it("78.1 Detect Magic: a creature's magic items are reported by kind, not by name", async function () {
          await testMessage("78.1", "Detect Magic items by kind");
          this.timeout(30000);
          const { content } = await detectMagic(glowRing);
          assert.include(content, "a ring", "the ring is reported as a ring");
          assert.notInclude(content, "zz Glow Ring", "its name isn't given");
          assert.include(content, "Orc2", "on Orc2");
        });

        it("78.2 Detect Magic: a creature the caster can't see is reported as unseen", async function () {
          await testMessage("78.2", "Detect Magic unseen creature");
          this.timeout(30000);
          const { content } = await detectMagic(async () => { await glowRing(); await orc.toggleStatusEffect("invisible", { active: true }); });
          assert.include(content, "An unseen creature radiates magic", "reported as an unseen creature radiating magic");
          assert.notInclude(content, "Orc2", "without its name");
          assert.notInclude(content, "a ring", "and without what it carries");
        });

        it("78.3 Detect Magic: a wall that blocks sight hides the magic behind it", async function () {
          await testMessage("78.3", "Detect Magic blocked by walls");
          this.timeout(30000);
          const [wall] = await scene().createEmbeddedDocuments("Wall", [{ c: [3550, 1900, 3750, 1900] }]);
          try {
            const { content } = await detectMagic(glowRing);
            assert.notInclude(content, "a ring", "the ring behind the wall isn't sensed");
          } finally { await wall.delete(); }
        });

        it("78.4 Detect Magic: a spell's area is reported as magical, with the spell's school", async function () {
          await testMessage("78.4", "Detect Magic regions");
          this.timeout(30000);
          const { content } = await detectMagic(async () => {
            const spell = await addData(a2, { name: "zz Thunderwave", type: "spell", system: { level: 1, school: "evo" } });
            await scene().createEmbeddedDocuments("Region", [
              { name: "zz Thunderwave", shapes: [{ type: "rectangle", x: 3800, y: 1700, width: 200, height: 200 }], flags: { dnd5e: { item: spell.uuid } } },
              { name: "zz Marked", shapes: [{ type: "rectangle", x: 3300, y: 1700, width: 100, height: 100 }], flags: { "midi-qol": { magical: true, magicSchool: "abj" } } }]);
          });
          assert.include(content, "A magical area (Evocation)", "Thunderwave's region, with its school");
          assert.include(content, "A magical area (Abjuration)", "a region marked magical, with its school");
        });

        it("78.5 Detect Magic: the region editor marks a region magical, with a school", async function () {
          await testMessage("78.5", "Region editor Magical and Magic School");
          this.timeout(30000);
          const [region] = await scene().createEmbeddedDocuments("Region", [{ name: "zz Zone", shapes: [{ type: "rectangle", x: 3300, y: 1700, width: 100, height: 100 }] }]);
          const sheet: any = region.sheet;
          await sheet.render({ force: true });
          await waitFor(() => sheet.element?.querySelector('[name="flags.midi-qol.magical"]'), 5000);
          const magical = sheet.element.querySelector('[name="flags.midi-qol.magical"]') as HTMLInputElement;
          const school = sheet.element.querySelector('[name="flags.midi-qol.magicSchool"]') as HTMLSelectElement;
          assert.ok(magical && school, "Magical and Magic School are in the editor");
          magical.checked = true; school.value = "abj";
          const saved = waitForHook("updateRegion", (r: any) => r.id === region.id);
          await sheet.submit();
          assert.isTrue(await saved, "saved");
          assert.isTrue(region.getFlag("midi-qol", "magical"), "marked magical");
          assert.equal(region.getFlag("midi-qol", "magicSchool"), "abj", "Abjuration");
          await sheet.close();
        });

        it("78.6 Detect Magic: an effect from a spell is a magical effect, with the spell's school, though dnd5e doesn't mark it magical", async function () {
          await testMessage("78.6", "Detect Magic spell effects");
          this.timeout(30000);
          const { content } = await detectMagic(async () => {
            const heroism = await addData(a1, (await fromUuid(HEROISM) as any).toObject());
            await use(heroism, undefined, [getToken(target2Name) as any]);
            await waitFor(() => orc.effects.find((e: any) => e.name === "Bravery"), 5000);
            const bravery = orc.effects.find((e: any) => e.name === "Bravery");
            assert.ok(bravery, "Orc2 has Heroism's Bravery");
            // dnd5e's Heroism marks its effect magical: unmarked, it is still sensed from the spell it came from
            if (bravery.system.magical) await bravery.update({ "system.magical": false });
            assert.isNotTrue(bravery.system.magical, "not marked magical");
          });
          assert.include(content, "a magical effect (Enchantment)", `Heroism's Bravery, with its school: ${content.replace(/<[^>]+>/g, " ")}`);
          assert.notInclude(content, "Bravery", "never by name");
          assert.notInclude(content, "Concentrating", "the caster's concentration isn't reported");
        });

        it("78.7 Detect Magic: Sense Magic is a look around: no usage dialog, no spell slot", async function () {
          await testMessage("78.7", "Detect Magic Sense Magic");
          this.timeout(30000);
          const item = await add(a1, "mqsDetectMagic00");
          assert.equal(item.system.activities.get("dnd5eactivity000").name, "Cast", "the casting activity is labelled Cast");
          const slots = a1.system.spells.spell1.value;
          let dialog = false;
          const hook = Hooks.on("renderApplicationV2" as any, (app: any) => { if (app.constructor.name.endsWith("ActivityUsageDialog")) { dialog = true; app.close(); } });
          const told = waitForHook("createChatMessage", (m: any) => m.content?.includes("Detect Magic"));
          try {
            const fresh = await fromUuid(item.uuid) as any;
            // As a player uses it: dialogs allowed.
            await completeActivityUse(fresh.system.activities.get("epDetMagicSense0"), { midiOptions: { workflowOptions } }, {}, {});
          } finally { Hooks.off("renderApplicationV2" as any, hook); }
          assert.isTrue(await told, "the caster is told what it senses");
          assert.isFalse(dialog, "no usage dialog");
          assert.equal(a1.system.spells.spell1.value, slots, "no spell slot spent");
        });

        it("78.8 Detect Magic: casting only senses whether magic is near; Sense Magic gives the specifics", async function () {
          await testMessage("78.8", "Detect Magic cast vs Sense Magic");
          this.timeout(30000);
          const { content } = await detectMagic(glowRing, "Cast");
          assert.include(content, "you sense magic within 30 feet", "magic is sensed");
          assert.notInclude(content, "a ring", "but not what or where");
          assert.notInclude(content, "Orc2", "or on whom");
        });

        // Detect Magic (Vision): Sense Magic gives the caster Magic Sight.
        async function magicSight(prepare?: () => Promise<unknown>) {
          const item = await add(a1, "mqsDetectMagicVi");
          await prepare?.();
          const created = waitForHook("createActiveEffect", (e: any) => e.parent?.uuid === a1.uuid && !!e.flags?.["midi-qol"]?.magicSight);
          await use(item, "Sense Magic", []);
          assert.isTrue(await created, "the caster gains Magic Sight");
          return a1.effects.find((e: any) => e.flags?.["midi-qol"]?.magicSight);
        }
        const ringsFor = (effect: any, uuid: string) => effect.flags["midi-qol"].magicSight.entries.find((e: any) => (e.tokenUuid ?? e.regionUuid) === uuid)?.rings;

        it("78.9 Detect Magic (Vision): Magic Sight rings each visible creature and area, one ring per colour, the brightest inside", async function () {
          await testMessage("78.9", "Magic Sight rings");
          this.timeout(40000);
          const orcToken = getToken(target2Name) as any;
          const a2Token = getToken(actor2Name) as any;
          let region: any;
          const effect = await magicSight(async () => {
            await addData(orc, { name: "zz Rare Ring", type: "equipment", system: { properties: ["mgc"], rarity: "rare", type: { value: "ring" } } });
            const heroism = await addData(a1, (await fromUuid(HEROISM) as any).toObject());
            await use(heroism, undefined, [orcToken]);
            await waitFor(() => orc.effects.find((e: any) => e.name === "Bravery"), 5000);
            await addData(a2, { name: "zz Hidden Ring", type: "equipment", system: { properties: ["mgc"], type: { value: "ring" } } });
            await a2.toggleStatusEffect("invisible", { active: true });
            const spell = await addData(a2, { name: "zz Thunderwave", type: "spell", system: { level: 1, school: "evo" } });
            [region] = await scene().createEmbeddedDocuments("Region", [{ name: "zz Thunderwave", shapes: [{ type: "rectangle", x: 3800, y: 1700, width: 200, height: 200 }], flags: { dnd5e: { item: spell.uuid, spellLevel: 3 } } }]);
          });
          assert.deepEqual(ringsFor(effect, orcToken.document.uuid), [{ color: 0x40e0d0, level: 5 }, { color: 0xff6ec7, level: 1 }], "Orc2: a rare item (turquoise, 5) inside an enchantment (pink, 1)");
          assert.notOk(ringsFor(effect, a2Token.document.uuid), "no ring on the unseen actor2");
          assert.deepEqual(ringsFor(effect, region.uuid), [{ color: 0xff4d4d, level: 3 }], "the Thunderwave area: evocation red at the level it was cast");
        });

        it("78.10 Detect Magic (Vision): the rings are drawn for the GM, and go when Magic Sight ends", async function () {
          await testMessage("78.10", "Magic Sight drawn");
          this.timeout(30000);
          const effect = await magicSight(async () => { await addData(orc, { name: "zz Glow Ring", type: "equipment", system: { properties: ["mgc"], type: { value: "ring" } } }); });
          await waitFor(() => MidiQOL.drawnMagicSight()[effect.uuid], 3000);
          assert.ok(MidiQOL.drawnMagicSight()[effect.uuid]?.tokens >= 1, "rings drawn around Orc2");
          await effect.delete();
          await waitFor(() => !MidiQOL.drawnMagicSight()[effect.uuid], 3000);
          assert.notOk(MidiQOL.drawnMagicSight()[effect.uuid], "and removed");
        });

        it("78.11 Detect Magic (Vision): Magic Sight ends at the end of the turn, or after 15 seconds (its CAT configuration default)", async function () {
          await testMessage("78.11", "Magic Sight duration");
          this.timeout(50000);
          const Combat: any = getDocumentClass("Combat");
          const a1Token = getToken(actor1Name) as any;
          const combat = await Combat.create({ scene: SCENE, active: true });
          try {
            await combat.createEmbeddedDocuments("Combatant", [{ tokenId: a1Token.id, sceneId: SCENE, actorId: a1Token.document.actorId, initiative: 20 },
              { tokenId: (getToken(target2Name) as any).id, sceneId: SCENE, actorId: (getToken(target2Name) as any).document.actorId, initiative: 10 }]);
            await combat.startCombat();
            const inCombat = await magicSight();
            const ended = waitForHook("deleteActiveEffect", (e: any) => e.id === inCombat.id, 8000);
            await combat.nextTurn();
            assert.isTrue(await ended, "the end of the caster's turn ends it");
          } finally { await combat.delete(); }
          const outOfCombat = await magicSight();
          const start = Date.now();
          assert.isTrue(await waitForHook("deleteActiveEffect", (e: any) => e.id === outOfCombat.id, 20000), "out of combat it ends on its own");
          assert.isAtLeast(Date.now() - start, 13000, "after about 15 seconds");
        });
      });
    },
    { displayName: "78. Detect Magic Tests" }
  );
}
