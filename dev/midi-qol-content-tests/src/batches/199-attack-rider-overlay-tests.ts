/**
 * 199 - Attack Rider Overlay Tests
 *
 * The overlays that pair a monster's attack with its saving throw (Bite (Werewolf) and the like), each for the item
 * with its two activities. Other Activity Default is None for the batch: nothing pairs without an overlay.
 */
import { resetActors, getActor, getToken, workflowOptions, testMessage, waitFor, actor1Name, target2Name, dropOrphanTokens } from '../helpers.js';

const OVERLAYS = "midi-qol-content.midiqol-overlays";
const ACTORS = "dnd5e.actors24";

export function register199AttackRiderOverlayTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.attackRiderOverlays",
    (context) => {
      const { describe, it, before, after, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      const cleanup: (() => Promise<unknown>)[] = [];
      let was: string;
      let riders: any[] = [];

      const flagOf = (overlay: any) => overlay.flags?.["midi-qol"]?.overlay;
      const paired = (item: any, attack: string) => item.system.activities.get(attack)?.otherActivity?.id ?? null;
      async function imported(name: string) {
        const pack = game.packs!.get(ACTORS) as any;
        const entry = (await pack.getIndex()).find((e: any) => e.name === name);
        const actor: any = await (Actor as any).create({ ...(game.actors as any).fromCompendium(await pack.getDocument(entry._id)), name: `199 ${name}` });
        cleanup.push(async () => { if (game.actors!.get(actor.id)) await actor.delete(); });
        return actor;
      }
      const marked = (item: any) => item.effects.some((e: any) => e.type === "enchantment" && e.getFlag("midi-qol", "overlayPart"));

      describe("199. Attack Rider Overlay Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          was = midi().configSettings().defaultOtherActivity;
          midi().configSettings().defaultOtherActivity = "none";
          const pack = game.packs!.get(OVERLAYS) as any;
          riders = (await pack.getDocuments()).filter((o: any) => flagOf(o)?.hasActivities?.length);
        });
        after(async function () { this.timeout(30000); midi().configSettings().defaultOtherActivity = was; });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(30000);
          for (const undo of cleanup.splice(0).reverse()) await undo();
          // The bites' targets are left hurt (199.4, 199.5): their hit points back, as the batch found them
          for (const token of canvas!.scene!.tokens) {
            const hp = (token.actor as any)?.system.attributes.hp;
            if (hp && hp.value < hp.max) await token.actor!.update({ "system.attributes.hp.value": hp.max } as any);
          }
        });

        it("199.1 each rider overlay names its item's attack and save, and pairs them", async function () {
          await testMessage("199.1", "rider overlays' shape");
          assert.isAtLeast(riders.length, 12, "the rider overlays are in the pack");
          for (const overlay of riders) {
            const flag = flagOf(overlay);
            assert.lengthOf(flag.hasActivities, 2, `${overlay.name}: two activities`);
            assert.deepEqual(flag.changes[0], { key: `system.activities.${flag.hasActivities[0]}.otherActivityId`, value: flag.hasActivities[1], type: "override" }, `${overlay.name}: the attack's other activity is the save`);
          }
        });

        it("199.2 imported lycanthropes: each bite gets its own creature's overlay and pairs its own save, though the bites share an attack activity", async function () {
          await testMessage("199.2", "one overlay per creature's bite");
          this.timeout(60000);
          const bites: Record<string, string> = { Werewolf: "GBKhdBPogHNssDIa", Wererat: "HAz6jK7w7zFU77Wk" };
          for (const [name, save] of Object.entries(bites)) {
            const actor = await imported(name);
            const bite = () => actor.items.find((i: any) => i.system.identifier === "bite");
            assert.isTrue(await waitFor(() => marked(bite()), 8000), `${name}: the overlay's marker is on its bite`);
            assert.equal(bite().effects.find((e: any) => e.type === "enchantment")?.name, `Bite (${name}) (overlay)`);
            assert.isTrue(await waitFor(() => paired(bite(), "xWlMeXFjELfSUWX9") === save, 3000), `${name}: the bite's attack rolls its own save`);
          }
        });

        it("199.3 a monster's attack with a save and no overlay (Otyugh's bite: the save is for a long rest) pairs nothing", async function () {
          await testMessage("199.3", "no overlay, no pairing");
          this.timeout(30000);
          const actor = await imported("Otyugh");
          const bite = actor.items.find((i: any) => i.system.identifier === "bite");
          await new Promise(resolve => setTimeout(resolve, 1500));
          assert.isFalse(marked(bite), "no overlay");
          assert.isNull(paired(bite, "xWlMeXFjELfSUWX9"));
        });

        it("199.4 the Werewolf's bite on another actor: a hit rolls the save in the same use", async function () {
          await testMessage("199.4", "bite hits, save rolled");
          this.timeout(60000);
          const wolf = await imported("Werewolf");
          const a1: any = getActor(actor1Name);
          const [bite] = await a1.createEmbeddedDocuments("Item", [wolf.items.find((i: any) => i.system.identifier === "bite").toObject()], { keepId: true });
          cleanup.push(async () => { if (a1.items.get(bite.id)) await bite.delete(); });
          assert.isTrue(await waitFor(() => paired(a1.items.get(bite.id), "xWlMeXFjELfSUWX9") === "GBKhdBPogHNssDIa", 8000), "the overlay follows the item to another actor");
          const target: any = getToken(target2Name);
          let workflow: any;
          for (let i = 0; i < 8 && !workflow?.hitTargets?.size; i++) {
            const fresh: any = await fromUuid(bite.uuid);
            workflow = await midi().completeActivityUse(fresh.system.activities.get("xWlMeXFjELfSUWX9"),
              { midiOptions: { targetUuids: [target.document.uuid], workflowOptions: { ...workflowOptions, autoRollAttack: true, autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
          }
          assert.equal(workflow.hitTargets.size, 1, "a bite hit in eight tries");
          assert.equal(workflow.otherActivity?.id, "GBKhdBPogHNssDIa", "the use's other activity is the save");
          assert.equal(workflow.saves.size + workflow.failedSaves.size, 1, "the target rolled the save in the bite's use");
        });

        it("199.5 a lycanthrope's bite curses only a Humanoid: another creature rolls no save and gets no curse", async function () {
          await testMessage("199.5", "Humanoid targets only");
          this.timeout(90000);
          const wolf = await imported("Werewolf");
          const a1: any = getActor(actor1Name);
          const [bite] = await a1.createEmbeddedDocuments("Item", [wolf.items.find((i: any) => i.system.identifier === "bite").toObject()], { keepId: true });
          cleanup.push(async () => { if (a1.items.get(bite.id)) await bite.delete(); });
          assert.isTrue(await waitFor(() => !!a1.items.get(bite.id).system.activities.get("GBKhdBPogHNssDIa")?.useCondition, 8000), "the overlay gives the save its condition");
          const target: any = getToken(target2Name);
          const orc: any = target.actor;
          const typeWas = orc.system.details.type.value;
          const cursed = () => orc.statuses.has("cursed");
          // The bite's own effect: what depends on it goes with it
          const uncurse = async () => {
            const applied = orc.effects.filter((e: any) => String(e.origin ?? "").includes(bite.id)).map((e: any) => e.id);
            if (applied.length) await orc.deleteEmbeddedDocuments("ActiveEffect", applied);
            await waitFor(() => !cursed(), 3000);
          };
          cleanup.push(async () => { await orc.update({ "system.details.type.value": typeWas }); await uncurse(); });
          const hit = async () => {
            let workflow: any;
            for (let i = 0; i < 8 && !workflow?.hitTargets?.size; i++) {
              const fresh: any = await fromUuid(bite.uuid);
              workflow = await midi().completeActivityUse(fresh.system.activities.get("xWlMeXFjELfSUWX9"),
                { midiOptions: { targetUuids: [target.document.uuid], workflowOptions: { ...workflowOptions, autoRollAttack: true, autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
            }
            assert.equal(workflow.hitTargets.size, 1, "a bite hit in eight tries");
            return workflow;
          };
          await orc.update({ "system.details.type.value": "humanoid" });
          let workflow = await hit();
          assert.equal(Object.keys(workflow.saveDisplayData ?? {}).length, 1, "a Humanoid rolls the save");
          await uncurse();
          await orc.update({ "system.details.type.value": "undead" });
          workflow = await hit();
          assert.equal(Object.keys(workflow.saveDisplayData ?? {}).length, 0, "an Undead rolls no save");
          await new Promise(resolve => setTimeout(resolve, 800));
          assert.isFalse(cursed(), "and is not cursed");
        });
      });
    },
    { displayName: "199. Attack Rider Overlay Tests" }
  );
}
