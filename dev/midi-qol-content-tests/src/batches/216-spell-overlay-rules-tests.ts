/**
 * 216 - Spell Overlay Rules Tests
 *
 * Overlays written as rules for items outside the SRD, applied to plain items of their identifier as a world's copy
 * would be: Agonizing Blast (a remembered choice of cantrips) and Compelled Duel (effects that last while the caster
 * concentrates, its endings, and the target's own moves stopped 30 feet from the caster).
 */
import { resetActors, getActor, getToken, testMessage, waitFor, actor1Name, actor2Name, target1Name, target2Name } from '../helpers.js';

const SAVE = "t216save00000000";
const STRIKE = "t216strike000000";

export function register216SpellOverlayRulesTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol-content.spellOverlayRules",
    (context) => {
      const { describe, it, before, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      const cleanup: (() => unknown)[] = [];
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
      const options = (target: any) => ({ midiOptions: { targetUuids: [target.document.uuid], workflowOptions: {
        targetConfirmation: "none", autoRollAttack: true, autoFastAttack: true, autoRollDamage: "always", fastForwardDamage: true } } });

      /** Items made for the test, removed after it */
      async function made(actor: any, data: object[], keepId = false): Promise<any[]> {
        const items = await actor.createEmbeddedDocuments("Item", data, { keepId });
        for (const item of items) cleanup.push(() => actor.items.get(item.id)?.delete());
        return items;
      }
      async function use(item: any, activityId: string, target: any): Promise<any> {
        const activity = ((await fromUuid(item.uuid)) as any).system.activities.get(activityId);
        const workflow = await midi().completeActivityUse(activity, options(target), { configure: false }, {});
        await wait(800);
        return workflow;
      }
      /** The d20s land high (a hit), restored after */
      function highRolls() {
        const random = CONFIG.Dice.randomUniform;
        CONFIG.Dice.randomUniform = () => 0.02;
        cleanup.push(() => { CONFIG.Dice.randomUniform = random; });
      }
      const strikeData = (damage = "1") => ({ name: "216 Strike", type: "feat", img: "icons/svg/target.svg", system: { activities: { [STRIKE]: {
        _id: STRIKE, type: "attack", activation: { type: "action" }, range: { value: "150", units: "ft" }, target: { affects: { type: "creature" } },
        attack: { ability: "str", type: { value: "ranged", classification: "weapon" } },
        damage: { parts: damage ? [{ custom: { enabled: true, formula: damage }, types: ["bludgeoning"] }] : [] } } } } });
      const duelData = (dc: number) => ({ name: "Compelled Duel", type: "spell", img: "icons/svg/sword.svg",
        system: { level: 1, school: "enc", identifier: "compelled-duel", source: { rules: "2024" }, properties: ["vocal", "concentration"],
          duration: { value: "1", units: "minute" }, activities: { [SAVE]: { _id: SAVE, type: "save", activation: { type: "bonus" }, range: { value: "30", units: "ft" },
            target: { affects: { type: "creature", count: "1" } }, save: { ability: ["wis"], dc: { calculation: "", formula: String(dc) } }, damage: { parts: [] } } } } });

      const caster = () => getActor(actor1Name) as any;
      const duelled = () => getToken(target2Name)!.actor as any;
      const state = () => ({
        concentrating: !!caster().effects.find((e: any) => e.statuses.has("concentrating")),
        compelled: !!duelled().effects.find((e: any) => e.name === "Compelled Duel: Compelled"),
        dueling: !!caster().effects.find((e: any) => e.name === "Compelled Duel: Dueling")
      });
      const dueling = { concentrating: true, compelled: true, dueling: true };
      const ended = { concentrating: false, compelled: false, dueling: false };
      async function duel(dc = 40): Promise<any> {
        const [spell] = await made(caster(), [duelData(dc)], true);
        cleanup.push(async () => {
          for (const e of caster().effects.filter((e: any) => e.statuses.has("concentrating") || e.name.startsWith("Compelled Duel"))) await e.delete().catch(() => undefined);
          for (const e of duelled().effects.filter((e: any) => e.name.startsWith("Compelled Duel"))) await e.delete().catch(() => undefined);
        });
        assert.deepEqual(midi().rules.for(caster().items.get(spell.id)), { source: "midi-qol-content", identifier: "compelled-duel" }, "the overlay applies");
        // The overlay adds its effects to a new item after it is created
        assert.isTrue(await waitFor(() => ["Compelled Duel: Compelled", "Compelled Duel: Dueling"].every(n => caster().items.get(spell.id)?.effects.some((e: any) => e.name === n)), 5000), "the overlay's effects are on the item");
        await use(spell, SAVE, getToken(target2Name));
        return spell;
      }

      describe("216. Spell Overlay Rules Tests", function () {
        before(async function () { await resetActors(); });
        afterEach(async function () {
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch { /* gone */ } }
          for (const name of [target1Name, target2Name]) {
            const actor: any = getToken(name)?.actor;
            await actor?.update({ "system.attributes.hp.value": actor.system.attributes.hp.max });
          }
        });

        it("216.1 Agonizing Blast: Charisma on the chosen cantrip's damage, only once chosen", async function () {
          await testMessage("216.1", "Agonizing Blast's remembered cantrips");
          this.timeout(60000);
          const actor = caster();
          const cha = actor.system.abilities.cha.value;
          await actor.update({ "system.abilities.cha.value": 16 });
          cleanup.push(() => actor.update({ "system.abilities.cha.value": cha }));
          const [invocation, blast] = await made(actor, [
            (await fromUuid("Compendium.dnd5e.classes24.Item.phbinvAgonizingB") as any).toObject(),
            (await fromUuid("Compendium.dnd5e.spells24.Item.phbsplEldritchBl") as any).toObject()]);
          assert.deepEqual(midi().rules.for(actor.items.get(invocation.id)), { source: "midi-qol-content", identifier: "agonizing-blast" }, "the overlay applies");
          highRolls();
          const attack = () => actor.items.get(blast.id).system.activities.contents.find((a: any) => a.type === "attack").id;
          const without = await use(blast, attack(), getToken(target2Name));
          assert.notInclude(without.damageRolls.map((r: any) => r.formula).join(" "), "Agonizing Blast", "not chosen: no bonus");
          await actor.items.get(invocation.id).setFlag("midi-qol", "config", { cantrips: ["eldritch-blast"] });
          const chosen = await use(blast, attack(), getToken(target2Name));
          assert.include(chosen.damageRolls.map((r: any) => r.formula).join(" "), "+ 3[Agonizing Blast]", "chosen: + Charisma");
        });

        it("216.2 Compelled Duel: a failed save starts the duel, a passed one ends the spell", async function () {
          await testMessage("216.2", "Compelled Duel starts");
          this.timeout(60000);
          await duel(1);
          assert.deepEqual(state(), ended, "saved: concentration ends");
          for (const undo of cleanup.splice(0).reverse()) await undo();
          await duel();
          assert.deepEqual(state(), dueling, "failed: Compelled on the target, Dueling on the caster");
        });

        it("216.3 Compelled Duel: the target has disadvantage against others, not against the caster", async function () {
          await testMessage("216.3", "Compelled Duel's disadvantage");
          this.timeout(60000);
          await duel();
          const [strike] = await made(duelled(), [strikeData("")]);
          const other = await use(strike, STRIKE, getToken(actor2Name));
          assert.isTrue(!!other.disadvantage, "against someone else");
          const me = await use(strike, STRIKE, getToken(actor1Name));
          assert.isFalse(!!me.disadvantage, "against the caster");
          assert.deepEqual(state(), dueling, "the duel goes on");
        });

        it("216.4 Compelled Duel ends: the caster attacks another creature, not the duelled one", async function () {
          await testMessage("216.4", "Compelled Duel: the caster's attacks");
          this.timeout(60000);
          highRolls();
          await duel();
          const [strike] = await made(caster(), [strikeData("")]);
          await use(strike, STRIKE, getToken(target2Name));
          assert.deepEqual(state(), dueling, "attacking the duelled creature");
          await use(strike, STRIKE, getToken(target1Name));
          assert.deepEqual(state(), ended, "attacking another creature");
        });

        it("216.5 Compelled Duel ends: an ally of the caster damages the target", async function () {
          await testMessage("216.5", "Compelled Duel: an ally's damage");
          this.timeout(60000);
          highRolls();
          await duel();
          const [strike] = await made(getActor(actor2Name), [strikeData("1")]);
          await use(strike, STRIKE, getToken(target2Name));
          assert.isTrue(await waitFor(() => !state().concentrating, 5000), "concentration ends");
          assert.deepEqual(state(), ended);
        });

        it("216.6 Compelled Duel: the target's own move stops 30 feet from the caster", async function () {
          await testMessage("216.6", "Compelled Duel: can't willingly move away");
          this.timeout(60000);
          const me: any = getToken(actor1Name)!.document, orc: any = getToken(target2Name)!.document;
          const g = canvas!.grid!.size;
          const displace = (doc: any, to: { x: number, y: number }) =>
            doc.update(to, { animate: false, movement: { [doc.id]: { waypoints: [{ ...to, action: "displace" }] } } });
          const homes = [[me, { x: me._source.x, y: me._source.y }], [orc, { x: orc._source.x, y: orc._source.y }]] as const;
          cleanup.push(async () => { for (const [doc, home] of homes) await displace(doc, home); });
          await displace(me, { x: 20 * g, y: 20 * g });
          await displace(orc, { x: 21 * g, y: 20 * g });
          await duel();
          const before = `${orc.x},${orc.y}`;
          await orc.move([{ x: 31 * g, y: 20 * g, action: "walk" }]);
          await waitFor(() => `${orc.x},${orc.y}` !== before, 3000);
          await wait(1500);
          assert.equal(midi().getDistance(getToken(actor1Name), getToken(target2Name)), 30, "stopped at 30 feet");
          assert.deepEqual(state(), dueling, "the duel goes on");
        });
      });
    },
    { displayName: "216. Spell Overlay Rules Tests" }
  );
}
