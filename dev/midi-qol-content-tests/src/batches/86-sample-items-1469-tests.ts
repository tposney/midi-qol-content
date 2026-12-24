/**
 * 86 - Sample Items 14.6.9 Tests (not selected by default: run on request)
 *
 * The sample items added in midi-qol 14.6.9: the 2024 Bearded Devil's Infernal Glaive and Horned Devil's Infernal Tail,
 * which give an infernal wound through CAT (shared macro infernal-wound): HP lost at the start of each turn, closed by a
 * Medicine check (the wounded creature or one within 5 ft, targeting it) or by a spell restoring hit points; one wound
 * at a time. actor1 uses them on Orc2, 5 ft away. Also the 2024 Nature's Ward (86.7).
 */

import { resetActors, getActor, getToken, workflowOptions, testMessage, waitFor, busyWait, actor1Name, target2Name, dropOrphanTokens } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const SCENE = "Ha0MAUFx9RWCQmui";

export function register86SampleItems1469Tests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.sampleItems1469",
    (context) => {
      const { describe, it, before, afterEach } = context;
      const assert: any = context.assert;
      let a1: any, orc: any, a1Token: any, orcToken: any, combat: any;
      const created: any[] = [];

      const wounds = () => orc.effects.filter((e: any) => e.getFlag("midi-qol", "infernalWound"));
      const hp = () => orc.system.attributes.hp.value;
      async function add(id: string) {
        const data = (await fromUuid(`${PACK}.${id}`) as any).toObject();
        const [item] = await a1.createEmbeddedDocuments("Item", [data]);
        created.push(item);
        return item;
      }
      async function use(item: any, type: string) {
        return globalThis.MidiQOL.completeActivityUse(item.system.activities.find((a: any) => a.type === type),
          { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions: { ...workflowOptions, autoRollAttack: true, autoRollDamage: "always", fastForwardAttack: true, fastForwardDamage: true } } },
          { configure: false }, {});
      }
      /** Orc2 hit and failing its saves */
      async function vulnerable() {
        await orc.update({ "system.attributes.ac.override": 1, "system.abilities.con.save.roll.max": 1, "system.abilities.dex.save.roll.max": 1 });
        // A natural 1 would miss even AC 1
        await a1.setFlag("midi-qol", "noFumble.all", true);
      }

      describe("86. Sample Items 14.6.9 Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name);
          orc = getActor(target2Name);
          a1Token = getToken(actor1Name);
          orcToken = getToken(target2Name);
        });

        afterEach(async function () {

          dropOrphanTokens();
          this.timeout(30000);
          if (combat) await combat.delete();
          combat = undefined;
          const ids = wounds().map((e: any) => e.id);
          if (ids.length) await orc.deleteEmbeddedDocuments("ActiveEffect", ids);
          await orc.update({ "system.attributes.ac.override": null, "system.abilities.con.save.roll.max": null, "system.abilities.dex.save.roll.max": null });
          await a1.update({ "system.skills.med.roll.min": null });
          for (const item of created.splice(0)) if (a1.items.get(item.id)) await item.delete();
          game.user?.targets.forEach((t: any) => t.setTarget(false, { releaseOthers: false }));
          await resetActors();
        });

        it("86.1 Infernal Glaive: a creature hit makes the wound save; failing, it is wounded with the configured loss, duration and Medicine DC", async function () {
          await testMessage("86.1", "Infernal Glaive wounds on a failed save");
          this.timeout(40000);
          const glaive = await add("mqsInfernalGlaiv");
          await vulnerable();
          await use(glaive, "attack");
          await waitFor(() => wounds().length, 8000);
          assert.lengthOf(wounds(), 1, "one wound");
          const wound = wounds()[0];
          assert.deepEqual(wound.getFlag("midi-qol", "infernalWound"), { formula: "1d10" }, "1d10 a turn");
          assert.deepEqual(wound.getFlag("midi-qol", "stanch"), { dc: 12, skill: "med", range: 5, healing: "spell" }, "Medicine DC 12");
          assert.equal(wound._source.duration.value, 10, "1 minute");
        });

        it("86.2 Infernal Glaive: a wounded creature hit again makes no save and gets no second wound", async function () {
          await testMessage("86.2", "Infernal Glaive does not stack");
          this.timeout(40000);
          const glaive = await add("mqsInfernalGlaiv");
          await vulnerable();
          await use(glaive, "attack");
          await waitFor(() => wounds().length, 8000);
          const saves = () => game.messages!.contents.filter((m: any) => m.type === "save" && m.speaker?.token === orcToken.id).length;
          const before = saves();
          await use(glaive, "attack");
          await new Promise(r => setTimeout(r, 1500));
          assert.equal(saves(), before, "no wound save");
          assert.lengthOf(wounds(), 1, "still one wound");
        });

        it("86.3 the wound costs its hit points at the start of the creature's turn, with no damage type", async function () {
          await testMessage("86.3", "infernal wound hit point loss");
          this.timeout(40000);
          const glaive = await add("mqsInfernalGlaiv");
          await vulnerable();
          await use(glaive, "attack");
          await waitFor(() => wounds().length, 8000);
          const Combat: any = getDocumentClass("Combat");
          combat = await Combat.create({ scene: SCENE, active: true });
          await combat.createEmbeddedDocuments("Combatant", [{ tokenId: a1Token.id, sceneId: SCENE, initiative: 20 }, { tokenId: orcToken.id, sceneId: SCENE, initiative: 10 }]);
          await combat.startCombat();
          const before = hp();
          await combat.nextTurn();
          await waitFor(() => hp() < before, 8000);
          const lost = before - hp();
          assert.isAtLeast(lost, 1, "hit points lost");
          assert.isAtMost(lost, 10, "1d10");
        });

        it("86.4 a Medicine check by a creature within 5 ft targeting the wounded creature closes the wound", async function () {
          await testMessage("86.4", "Medicine stanches the infernal wound");
          this.timeout(40000);
          const glaive = await add("mqsInfernalGlaiv");
          await vulnerable();
          await use(glaive, "attack");
          await waitFor(() => wounds().length, 8000);
          await a1.update({ "system.skills.med.roll.min": 20 });
          orcToken.setTarget(true, { releaseOthers: true });
          await a1.rollSkill({ skill: "med" }, { configure: false });
          await waitFor(() => !wounds().length, 5000);
          assert.lengthOf(wounds(), 0, "the wound is closed");
        });

        it("86.5 a spell restoring hit points closes the wound", async function () {
          await testMessage("86.5", "healing spell closes the infernal wound");
          this.timeout(40000);
          const glaive = await add("mqsInfernalGlaiv");
          await vulnerable();
          await use(glaive, "attack");
          await waitFor(() => wounds().length, 8000);
          await orc.update({ "system.attributes.hp.value": Math.max(1, hp() - 20) });
          await use(a1.items.getName("Cure Wounds"), "heal");
          await waitFor(() => !wounds().length, 8000);
          assert.lengthOf(wounds(), 0, "the wound is closed");
        });

        it("86.6 Infernal Tail: a failed save deals the damage and wounds a creature without a wound, once", async function () {
          await testMessage("86.6", "Infernal Tail wounds once");
          this.timeout(40000);
          const tail = await add("mqsInfernalTail0");
          await vulnerable();
          const first: any = await use(tail, "save");
          await waitFor(() => wounds().length, 8000);
          assert.isAbove(first?.damageTotal ?? 0, 0, "the tail's damage");
          const dc = 8 + a1.system.abilities.str.mod + a1.system.attributes.prof;
          assert.deepEqual(wounds()[0].getFlag("midi-qol", "infernalWound"), { formula: "3d6" }, "3d6 a turn");
          assert.equal(wounds()[0].getFlag("midi-qol", "stanch")?.dc, dc, "Medicine DC 8 + Str + proficiency");
          const second: any = await use(tail, "save");
          assert.isAbove(second?.damageTotal ?? 0, 0, "damage again");
          assert.lengthOf(wounds(), 1, "still one wound");
        });

        it("86.7 Nature's Ward: Poisoned immunity; a land's resistance replaces the previous land's and lasts through a long rest", async function () {
          await testMessage("86.7", "Nature's Ward");
          this.timeout(40000);
          const druid: any = await Actor.create({ name: "86.7 Druid", type: "character" } as any);
          try {
            const data = (await fromUuid(`${PACK}.A6fVeyfHvnmYVONs`) as any).toObject();
            const [ward] = await druid.createEmbeddedDocuments("Item", [data]);
            const choose = async (land: string) => {
              await globalThis.MidiQOL.completeActivityUse(ward.system.activities.find((a: any) => a.name === `${land} Land`),
                { midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
            };
            const resists = () => [...druid.system.traits.dr.value];
            assert.include([...druid.system.traits.ci.value], "poisoned", "immune to the Poisoned condition");
            assert.isEmpty(resists(), "no resistance before a land is chosen");
            await choose("Arid");
            assert.ok(await waitFor(() => resists().includes("fire"), 5000), "Arid: fire resistance");
            await choose("Polar");
            assert.ok(await waitFor(() => resists().includes("cold"), 5000), "Polar: cold resistance");
            assert.notInclude(resists(), "fire", "replacing Arid's");
            await druid.longRest({ dialog: false, chat: false });
            await busyWait(500);
            assert.sameMembers(resists(), ["cold"], "a long rest keeps the land's resistance");
            assert.include([...druid.system.traits.ci.value], "poisoned", "the immunity stays");
          } finally {
            await druid.delete();
          }
        });
      });
    },
    { displayName: "86. Sample Items 14.6.9 Tests", preSelected: false }
  );
}
