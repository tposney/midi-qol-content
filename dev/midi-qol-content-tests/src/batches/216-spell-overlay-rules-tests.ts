/**
 * 216 - Spell Overlay Rules Tests
 *
 * Overlays written as rules for items outside the SRD, applied to plain items of their identifier as a world's copy
 * would be: Agonizing Blast (a remembered choice of cantrips) and Compelled Duel (effects that last while the caster
 * concentrates, its endings, and the target's own moves stopped 30 feet from the caster) and Mass Heal (an allocation of
 * up to 700 hit points among its targets, each healed by its share). Also dnd5e's own items with overlays: Dimension
 * Door (from a spell scroll, through the spell copy dnd5e adds), Cloak of Displacement and Stunning Strike.
 */
import { resetActors, getActor, getToken, testMessage, waitFor, actor1Name, actor2Name, actor3Name, target1Name, target2Name, dropOrphanTokens, expectNotification } from '../helpers.js';

const SAVE = "t216save00000000";
const STRIKE = "t216strike000000";

export function register216SpellOverlayRulesTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.spellOverlayRules",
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
        const created: any[] = await actor.createEmbeddedDocuments("Item", data, { keepId });
        for (const item of created) cleanup.push(() => actor.items.get(item.id)?.delete());
        // In the order asked for: Foundry returns created documents in no fixed order
        const left = [...created];
        return data.map((d: any) => left.splice(Math.max(0, left.findIndex(item => item.name === d.name)), 1)[0]);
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
        before(async function () { this.timeout(30000); await resetActors(); });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(30000);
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
          // Created together, returned in any order: found by name
          const both = await made(actor, [
            (await fromUuid("Compendium.dnd5e.classes24.Item.phbinvAgonizingB") as any).toObject(),
            (await fromUuid("Compendium.dnd5e.spells24.Item.phbsplEldritchBl") as any).toObject()]);
          const invocation = both.find((i: any) => i.name === "Agonizing Blast"), blast = both.find((i: any) => i.name === "Eldritch Blast");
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

        /** dnd5e's Mass Heal on actor1, actor2 and actor3 wounded (actor2 Blinded); the use's targets: both */
        async function massHeal(): Promise<{ spell: any, a2: any, a3: any, notBlinded: () => void }> {
          const [spell] = await made(caster(), [(await fromUuid("Compendium.dnd5e.spells24.Item.phbsplMassHeal00") as any).toObject()]);
          assert.deepEqual(midi().rules.for(caster().items.get(spell.id)), { source: "midi-qol-content", identifier: "mass-heal" }, "the overlay applies");
          const a2: any = getActor(actor2Name), a3: any = getActor(actor3Name);
          for (const [actor, missing] of [[a2, 10], [a3, 25]] as const) {
            const hp = actor.system.attributes.hp;
            await actor.update({ "system.attributes.hp.value": hp.max - missing });
            cleanup.push(() => actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max }));
          }
          const attackMode = () => a2.system.rolls?.attack?.mode ?? 0;
          const sighted = attackMode();
          await a2.toggleStatusEffect("blinded", { active: true });
          const blinded = a2.effects.get("dnd5eblinded0000");
          assert.isAbove(blinded?.system.changes.length ?? 0, 0, "the Blinded effect carries the condition's changes");
          assert.notEqual(attackMode(), sighted, "Blinded: actor2 attacks with Disadvantage");
          // Should a run leave it: its attackers' Advantage changed every later attack on actor2 in the session
          cleanup.push(() => midi().queueActorEffects(a2, async () => {
            const ids = a2.effects.filter((e: any) => e.id === "dnd5eblinded0000" || e.statuses.has("blinded")).map((e: any) => e.id);
            if (ids.length) await a2.deleteEmbeddedDocuments("ActiveEffect", ids);
          }));
          /** The condition is ended with its effect: the status, the effect and what the effect did */
          const notBlinded = () => {
            assert.isFalse(a2.statuses.has("blinded"), "actor2, healed: no longer Blinded");
            assert.deepEqual(a2.effects.filter((e: any) => e.id === "dnd5eblinded0000" || e.statuses.has("blinded")).map((e: any) => e.name), [], "no Blinded effect is left");
            assert.equal(attackMode(), sighted, "its attacks no longer have Disadvantage");
            assert.notOk(foundry.utils.getProperty(a2, "flags.midi-qol.grants.advantage.attack.all"), "its attackers no longer have Advantage");
          };
          return { spell, a2, a3, notBlinded };
        }
        const massHealUse = (spell: any, choices?: object) => midi().completeActivityUse(caster().items.get(spell.id).system.activities.contents[0], {
          consume: { spellSlot: false }, midiOptions: { targetUuids: [getToken(actor2Name)!.document.uuid, getToken(actor3Name)!.document.uuid],
            workflowOptions: { targetConfirmation: "none", autoRollDamage: "always", fastForwardDamage: true, ...(choices ? { choices } : {}) } } }, { configure: false }, {});

        it("216.7 Mass Heal: each target healed by its share of the 700 (not dnd5e's 700 each); conditions end only on those healed", async function () {
          await testMessage("216.7", "Mass Heal shares");
          this.timeout(60000);
          const { spell, a2, a3, notBlinded } = await massHeal();
          const before3 = a3.system.attributes.hp.value;
          await massHealUse(spell, { pool: { [getToken(actor2Name)!.document.uuid]: 10, [getToken(actor3Name)!.document.uuid]: 0 } });
          assert.isTrue(await waitFor(() => a2.system.attributes.hp.value === a2.system.attributes.hp.max, 8000), `actor2 healed by its 10 (${a2.system.attributes.hp.value}/${a2.system.attributes.hp.max})`);
          notBlinded();
          await wait(1000);
          assert.equal(a3.system.attributes.hp.value, before3, "actor3, given no share: not healed");
        });

        it("216.8 Mass Heal: the form starts each target at its missing hit points; confirmed, both are healed to full", async function () {
          await testMessage("216.8", "Mass Heal form");
          this.timeout(60000);
          const { spell, a2, a3, notBlinded } = await massHeal();
          const use = massHealUse(spell);
          let shares: number[] = [];
          const asked = await waitFor(() => {
            const app = [...foundry.applications.instances.values()].find((a: any) => a.element?.isConnected && a.element.querySelector('input[name^="choice-0-"]'));
            if (!app) return false;
            shares = [...(app as any).element.querySelectorAll('input[name^="choice-0-"]')].map((input: any) => Number(input.value));
            (app as any).element.querySelector('button[data-action="ok"]')?.click();
            return true;
          }, 10000);
          assert.isTrue(asked, "the form is asked");
          assert.deepEqual(shares, [10, 25], "each target starts at its missing hit points");
          await use;
          assert.isTrue(await waitFor(() => a2.system.attributes.hp.value === a2.system.attributes.hp.max && a3.system.attributes.hp.value === a3.system.attributes.hp.max, 8000), "both healed to full");
          notBlinded();
        });

        it("216.9 Dimension Door from dnd5e's spell scroll: its spell copy has the overlay, and the caster teleports alone", async function () {
          await testMessage("216.9", "Dimension Door scroll");
          this.timeout(60000);
          const actor = caster(), token: any = getToken(actor1Name);
          const home = { x: token.document.x, y: token.document.y };
          cleanup.push(() => token.document.update(home, { animate: false, isUndo: true }));
          const scroll: any = await (CONFIG.Item.documentClass as any).createScrollFromCompendiumSpell("Compendium.dnd5e.spells24.Item.phbsplDimensionD", { dialog: false });
          const [item] = await made(actor, [scroll.toObject()]);
          cleanup.push(() => { for (const i of actor.items.filter((i: any) => i.flags.dnd5e?.cachedFor?.includes(item.id))) i.delete().catch(() => undefined); });
          // dnd5e adds the scroll's spell to the spellbook as the scroll is created; the overlay's changes follow
          const copy = () => actor.items.find((i: any) => i.flags.dnd5e?.cachedFor?.includes(item.id));
          assert.isTrue(await waitFor(() => copy()?.system.activities.get("hCOnUZIondeOKxE5")?.midiTeleport?.movers === "casterAndTargets", 5000), "the spell copy has the overlay's teleport settings");
          assert.deepEqual(midi().rules.for(copy()), { source: "midi-qol-content", identifier: "dimension-door" });
          assert.isTrue(copy().system.activities.get("dnd5eactivity000").midiProperties.automationOnly, "its Damage activity is midi's");
          const before = new Set(game.messages!.keys());
          const cast = actor.items.get(item.id).system.activities.find((a: any) => a.type === "cast");
          await midi().completeActivityUse(cast, { midiOptions: { targetUuids: [], workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          let card: any;
          assert.isTrue(await waitFor(() => (card = game.messages!.contents.find((m: any) => !before.has(m.id) && m.system?.buttons?.some((b: any) => b.action === "planTeleport"))), 8000), "the spell's card has the Teleport button");
          const workflow = midi().Workflow.findWorkflow(card.uuid);
          const dest = { x: home.x, y: home.y - 3 * canvas!.grid!.size };
          workflow.workflowOptions.teleport = { destinations: { [token.document.uuid]: dest } };
          await midi().planTeleport(workflow.activity, { workflow });
          assert.isTrue(await waitFor(() => token.document.x === dest.x && token.document.y === dest.y, 5000), "the caster teleported");
        });

        it("216.10 Cloak of Displacement: attacks against the wearer have Disadvantage until it takes damage, then not until its next turn", async function () {
          await testMessage("216.10", "Cloak of Displacement");
          this.timeout(60000);
          const wearer = caster();
          const data: any = (await fromUuid("Compendium.dnd5e.equipment24.Item.dmgCloakOfDispla") as any).toObject();
          data.system.equipped = true;
          data.system.attuned = true;
          const [cloak] = await made(wearer, [data]);
          const hp = wearer.system.attributes.hp.value;
          cleanup.push(() => wearer.update({ "system.attributes.hp.value": hp }));
          cleanup.push(async () => { for (const e of wearer.effects.filter((e: any) => e.name === "Displacement Suppressed")) await e.delete().catch(() => undefined); });
          assert.deepEqual(midi().rules.for(wearer.items.get(cloak.id)), { source: "midi-qol-content", identifier: "cloak-of-displacement" }, "the overlay applies");
          const orc: any = getToken(target2Name)!.actor;
          const weapon = orc.items.find((i: any) => i.type === "weapon" && i.system.activities.some((a: any) => a.type === "attack" && a.attack?.type?.value === "melee"));
          const attackId = weapon.system.activities.find((a: any) => a.type === "attack").id;
          const first = await use(weapon, attackId, getToken(actor1Name));
          assert.equal(first.attackRoll?.options?.advantageMode, -1, "Disadvantage while displaced");
          await midi().applyTokenDamage([{ damage: 1, type: "fire" }], 1, new Set([getToken(actor1Name)]), null, new Set(), {});
          let suppressed: any;
          assert.isTrue(await waitFor(() => (suppressed = wearer.appliedEffects.find((e: any) => e.name === "Displacement Suppressed")), 5000), "taking damage suppresses it");
          assert.equal(suppressed._source.duration.expiry, "turnStart", "until the start of the wearer's turn");
          const second = await use(weapon, attackId, getToken(actor1Name));
          assert.equal(second.attackRoll?.options?.advantageMode, 0, "a normal attack while suppressed");
          await suppressed.delete();
          const third = await use(weapon, attackId, getToken(actor1Name));
          assert.equal(third.attackRoll?.options?.advantageMode, -1, "Disadvantage again once it ends");
        });

        it("216.11 Stunning Strike: a Monk weapon's hit offers it once a turn for 1 Focus Point; saved, the target is Slowed and Off Guard (the next attack has Advantage, then it ends)", async function () {
          await testMessage("216.11", "Stunning Strike");
          this.timeout(60000);
          const monk = caster(), orcToken: any = getToken(target2Name), orc = orcToken.actor;
          const [stun, focus, club] = await made(monk, [
            (await fromUuid("Compendium.dnd5e.classes24.Item.phbmnkStunningSt") as any).toObject(),
            { name: "216 Monk's Focus", type: "feat", system: { identifier: "monks-focus", uses: { max: "4", spent: 0 } } },
            { name: "216 Club", type: "weapon", img: "icons/svg/sword.svg", system: { type: { value: "simpleM" }, equipped: true, damage: { base: { number: 1, denomination: 4, types: ["bludgeoning"] } },
              activities: { t216ClubAttack00: { _id: "t216ClubAttack00", type: "attack", activation: { type: "action" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] } } } } }
          ]).then(items => ["Stunning Strike", "216 Monk's Focus", "216 Club"].map(name => items.find((i: any) => i.name === name)));
          assert.deepEqual(midi().rules.for(monk.items.get(stun.id)), { source: "midi-qol-content", identifier: "stunning-strike" }, "the overlay applies");
          assert.isTrue(await waitFor(() => monk.items.get(stun.id)?.effects.some((e: any) => e.name === "Stunning Strike: Off Guard"), 5000), "the overlay's Off Guard effect is on the item");
          const ac = foundry.utils.duplicate(orc._source.system.attributes.ac);
          await orc.update({ "system.attributes.ac.calc": "flat", "system.attributes.ac.flat": 0 });
          cleanup.push(() => orc.update({ "system.attributes.ac": ac }));
          // In combat, on the monk's turn: "once a turn" counts there
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any) as any[];
          cleanup.push(() => combat.delete());
          // Run before the combat goes (cleanups run last first): dnd5e ends these effects as their source leaves it
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => /^(Slowed|Stunned|Stunning Strike)/.test(e.name))) await e.delete().catch(() => undefined); });
          await combat.createEmbeddedDocuments("Combatant", [[getToken(actor1Name), 20], [orcToken, 5]].map(([t, initiative]: any) => ({ tokenId: t.id, sceneId: canvas!.scene!.id, actorId: t.document.actorId, initiative })));
          await combat.startCombat();
          await wait(500);
          // The rolls high: the club hits and the orc makes its save
          highRolls();
          const offers: string[][] = [];
          const hook = Hooks.on("renderDialogV2", (app: any) => {
            const list = app.element?.querySelector(".midi-qol-entry-offers");
            if (!list) return;
            setTimeout(() => {
              const labels = Array.from(list.querySelectorAll("label")) as HTMLElement[];
              offers.push(labels.map(l => l.textContent!.trim()));
              const input = labels.find(l => l.textContent!.includes("Stunning Strike"))?.querySelector("input") as HTMLInputElement | undefined;
              if (input) input.checked = true;
              app.element.querySelector('button[data-action="use"]')?.click();
            }, 200);
          });
          cleanup.push(async () => { Hooks.off("renderDialogV2", hook); });
          const spent = () => monk.items.get(focus.id).system.uses.spent;
          await use(club, "t216ClubAttack00", orcToken);
          assert.isTrue(offers.some(o => o.some(l => l.includes("Stunning Strike"))), `offered on the hit: ${JSON.stringify(offers)}`);
          assert.isTrue(await waitFor(() => spent() === 1, 5000), "1 Focus Point spent");
          assert.isTrue(await waitFor(() => ["Slowed", "Stunning Strike: Off Guard"].every(n => orc.effects.some((e: any) => e.name === n)), 8000), "saved: Slowed and Off Guard");
          assert.isFalse(orc.statuses.has("stunned"), "not Stunned");
          const asked = offers.length;
          const second = await use(club, "t216ClubAttack00", orcToken);
          assert.equal(offers.filter((o, i) => i >= asked && o.some(l => l.includes("Stunning Strike"))).length, 0, "not offered again this turn");
          assert.equal(spent(), 1, "no more Focus spent");
          assert.equal(second.attackRoll?.options?.advantageMode, 1, "the next attack has Advantage");
          assert.isTrue(await waitFor(() => !orc.effects.some((e: any) => e.name === "Stunning Strike: Off Guard"), 5000), "Off Guard ends with it");
          assert.isTrue(orc.effects.some((e: any) => e.name === "Slowed"), "Slowed lasts");
        });

        it("216.12 Empowered Strikes: an Unarmed Strike's damage asks Force or its normal type (dnd5e's damage icons); Force retypes it", async function () {
          await testMessage("216.12", "Empowered Strikes");
          this.timeout(60000);
          const monk = caster(), orcToken: any = getToken(target2Name), orc = orcToken.actor;
          // The answers are remembered on the monk (offered first next time): put back as they were
          const rememberedWas = foundry.utils.deepClone(monk.getFlag("midi-qol", "rememberedChoices"));
          cleanup.push(() => rememberedWas === undefined ? monk.unsetFlag("midi-qol", "rememberedChoices") : monk.setFlag("midi-qol", "rememberedChoices", rememberedWas));
          const [empowered, unarmed] = await made(monk, [
            (await fromUuid("Compendium.dnd5e.classes24.Item.phbmnkEmpoweredS") as any).toObject(),
            { name: "216 Unarmed Strike", type: "weapon", img: "icons/svg/sword.svg", system: { identifier: "unarmed-strike", type: { value: "simpleM" }, equipped: true,
              damage: { base: { number: 1, denomination: 4, types: ["bludgeoning"] } },
              activities: { t216Unarmed00000: { _id: "t216Unarmed00000", type: "attack", activation: { type: "action" }, attack: { ability: "str", type: { value: "melee", classification: "unarmed" } }, damage: { includeBase: true, parts: [] } } } } }
          ]).then(items => ["Empowered Strikes", "216 Unarmed Strike"].map(name => items.find((i: any) => i.name === name)));
          assert.deepEqual(midi().rules.for(monk.items.get(empowered.id)), { source: "midi-qol-content", identifier: "empowered-strikes" }, "the overlay applies");
          const ac = foundry.utils.duplicate(orc._source.system.attributes.ac);
          await orc.update({ "system.attributes.ac.calc": "flat", "system.attributes.ac.flat": 0 });
          cleanup.push(() => orc.update({ "system.attributes.ac": ac }));
          highRolls();
          const asked: { options: string[], imgs: number }[] = [];
          const answer = (value: string) => Hooks.on("renderDialogV2", (app: any) => {
            const select = app.element?.querySelector('select[name="choice-0"]') as HTMLSelectElement | null;
            if (!select) return;
            asked.push({ options: Array.from(select.options).map(o => o.value), imgs: select.querySelectorAll("option img").length });
            setTimeout(() => { select.value = value; app.element.querySelector('button[data-action="ok"]')?.click(); }, 200);
          });
          let hook = answer("force");
          cleanup.push(async () => { Hooks.off("renderDialogV2", hook); });
          const forced = await use(unarmed, "t216Unarmed00000", orcToken);
          assert.deepEqual(asked[0]?.options, ["normal", "force"], "Force or its normal type");
          assert.equal(asked[0]?.imgs, 1, "Force with dnd5e's icon");
          const typeOf = (w: any) => (w.damageRolls ?? []).map((r: any) => r.options?.type);
          assert.include(typeOf(forced), "force", `retyped: ${typeOf(forced)}`);
          Hooks.off("renderDialogV2", hook);
          hook = answer("normal");
          const normal = await use(unarmed, "t216Unarmed00000", orcToken);
          assert.include(typeOf(normal), "bludgeoning", `kept: ${typeOf(normal)}`);
          assert.notInclude(typeOf(normal), "force");
        });

        it("216.13 Monk's Focus: Flurry of Blows grants two Unarmed Strikes; Patient Defense (Focus Point) Disengages and Dodges; Step of the Wind Dashes", async function () {
          await testMessage("216.13", "Monk's Focus");
          this.timeout(60000);
          const monk = caster();
          const [focus] = await made(monk, [(await fromUuid("Compendium.dnd5e.classes24.Item.phbmnkMonksFocus") as any).toObject()]);
          await monk.items.get(focus.id).update({ "system.uses.max": "5", "system.uses.spent": 0 });
          assert.deepEqual(midi().rules.for(monk.items.get(focus.id)), { source: "midi-qol-content", identifier: "monks-focus" }, "the overlay applies");
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any) as any[];
          cleanup.push(() => combat.delete());
          await combat.createEmbeddedDocuments("Combatant", [{ tokenId: getToken(actor1Name).id, sceneId: canvas!.scene!.id, actorId: monk.id, initiative: 20 }]);
          await combat.startCombat();
          await wait(500);
          // Flurry of Blows at the orc; Patient Defense and Step of the Wind on the monk itself
          const useOne = async (id: string, targeted = false) => { await midi().completeActivityUse((await fromUuid(monk.items.get(focus.id).uuid) as any).system.activities.get(id),
            { midiOptions: { ...(targeted ? { targetUuids: [getToken(target2Name).document.uuid] } : {}), workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {}); await wait(800); };
          const reset = async () => { for (const kind of ["action", "bonus"]) await midi().economy.reset(monk, kind); };
          cleanup.push(reset);
          // Before the combat goes: the Dodging, Disengaged and Dashing it gave
          cleanup.push(async () => { for (const e of monk.effects.filter((e: any) => /Dodging|Disengaged|Dashing/.test(e.name) || ["dodging", "disengaged", "dashing"].some(id => e.statuses.has(id)))) await e.delete().catch(() => undefined); });
          await useOne("2ghJTBhilLrFn9xT", true);
          assert.deepEqual(midi().economy.grantedAttacks(monk).map((g: any) => [g.kind, g.filter, g.count]), [["bonus", "unarmed", 2]], "two Unarmed Strikes on the bonus action");
          await reset();
          await useOne("7xj7b6e8tDznDSrE");
          assert.isTrue(midi().economy.isDisengaged(monk), "Disengaged");
          assert.isTrue(monk.statuses.has("dodging"), "Dodging");
          await reset();
          const dashesBefore = midi().economy.movement(monk)?.dashes ?? 0;
          await useOne("0MuRZ0Ur95xQTKFq");
          assert.equal(midi().economy.movement(monk)?.dashes, dashesBefore + 1, "a Dash: another speed of movement");

        });

        it("216.14 Shadow Arts: casting Darkness (its own cost 1 Focus Point) gives the monk sight within magical Darkness (CAT's Devil's Sight, shown on the token) until its concentration ends; no Focus Points, no cast", async function () {
          await testMessage("216.14", "Shadow Arts");
          this.timeout(60000);
          if (!game.modules.get("cat")?.active) return this.skip();
          const monk = caster(), token: any = getToken(actor1Name);
          const [arts, focus] = await made(monk, [
            { name: "Shadow Arts", type: "feat", system: { identifier: "shadow-arts", source: { rules: "2024" }, type: { value: "class" } } },
            { name: "216 Monk's Focus", type: "feat", system: { identifier: "monks-focus", uses: { max: "4", spent: 0 } } }
          ]).then(items => ["Shadow Arts", "216 Monk's Focus"].map(name => items.find((i: any) => i.name === name)));
          // The spell as the overlay asks for it: its cost 1 use of Monk's Focus
          const [darkness] = await made(monk, [{ name: "216 Darkness", type: "spell", img: "icons/svg/eye.svg", system: { level: 2, school: "evo", identifier: "darkness", source: { rules: "2024" }, method: "atwill", properties: ["vocal", "concentration"],
            duration: { value: "10", units: "minute" }, activities: { t216Darkness0000: { _id: "t216Darkness0000", type: "utility", activation: { type: "action" }, target: { affects: { type: "self" } },
              consumption: { spellSlot: false, targets: [{ type: "itemUses", target: focus.id, value: "1" }] } } } } }]);
          assert.deepEqual(midi().rules.for(monk.items.get(arts.id)), { source: "midi-qol-content", identifier: "shadow-arts" }, "the overlay applies");
          assert.isTrue(await waitFor(() => monk.items.get(arts.id)?.effects.some((e: any) => e.name === "Shadow Arts: Darkness"), 5000), "the overlay's effect is on the item");
          cleanup.push(async () => { for (const e of monk.effects.filter((e: any) => e.name === "Shadow Arts: Darkness" || e.statuses.has("concentrating"))) await e.delete().catch(() => undefined); });
          const sight = () => monk.effects.find((e: any) => e.name === "Shadow Arts: Darkness");
          // What the token's vision source is built from (the test scene's tokens have no live source for the GM)
          const priority = () => token._getVisionSourceData().priority ?? 0;
          const cast = async () => {
            const activity = ((await fromUuid(darkness.uuid)) as any).system.activities.get("t216Darkness0000");
            const workflow = await midi().completeActivityUse(activity, { midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
            await wait(800);
            return workflow;
          };
          assert.equal(priority(), 0, "ordinary sight before");
          await cast();
          assert.isTrue(await waitFor(() => monk.items.get(focus.id).system.uses.spent === 1, 5000), "1 Focus Point spent, once (the spell's cost)");
          assert.isTrue(await waitFor(() => !!sight(), 5000), "the sight effect is on the monk");
          assert.equal(sight().showIcon, CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS, "shown on the token (it has no duration of its own)");
          assert.equal(monk.system.attributes.senses.ranges.devilsSight, 60, "Devil's Sight 60 feet");
          assert.isTrue(await waitFor(() => priority() === 1, 5000), "its sight is above a Darkness source's priority");
          await monk.effects.find((e: any) => e.statuses.has("concentrating"))?.delete();
          assert.isTrue(await waitFor(() => !sight(), 8000), "ends with the concentration");
          assert.isTrue(await waitFor(() => priority() === 0, 5000), "ordinary sight again");
          await monk.items.get(focus.id).update({ "system.uses.spent": 4 });
          await expectNotification("error", /No uses on 216 Darkness available/, cast);
          assert.isFalse(monk.effects.some((e: any) => e.statuses.has("concentrating")), "no Focus Points: dnd5e refuses the cast");
          assert.isUndefined(sight(), "and no sight");
        });

        it("216.15 Protection (the PHB's feat): the shield interposed gives the attack Disadvantage; the ally is Protected until the start of the protector's next turn", async function () {
          await testMessage("216.15", "Protection");
          this.timeout(60000);
          const feat: any = await fromUuid("Compendium.dnd-players-handbook.feats.Item.phbfstProtection");
          if (!feat) return this.skip();
          const protector = caster();
          const attacker = getToken(target1Name);
          const ally = getToken(target2Name);
          const shield: any = (await fromUuid("Compendium.dnd5e.equipment24.Item.phbarmShield0000") as any).toObject();
          shield.system.equipped = true;
          const [protection] = await made(protector, [feat.toObject(), shield]);
          assert.deepEqual(midi().rules.for(protector.items.get(protection.id)), { source: "midi-qol-content", identifier: "protection" }, "the overlay applies");
          const [strike] = await made(attacker.actor, [strikeData()], true);
          const protectedEffect = () => ally.actor.effects.find((e: any) => e.name === "Protected");
          cleanup.push(async () => { for (const e of ally.actor.effects.filter((e: any) => e.name === "Protected")) await e.delete().catch(() => undefined); });
          // The attacker acts before the protector in the round: the reaction is taken before the protector's own turn
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any) as any[];
          cleanup.push(() => combat.delete());
          await combat.createEmbeddedDocuments("Combatant", [[attacker, 20], [getToken(actor1Name), 10], [ally, 5]].map(([t, initiative]: any) => ({ tokenId: t.id, sceneId: canvas!.scene!.id, actorId: t.document.actorId, initiative })));
          await combat.startCombat();
          // The protector's reaction, offered in midi's entry offers dialog: taken
          const offered = new Promise<boolean>(resolve => {
            const id = Hooks.on("renderApplicationV2" as any, (app: any) => {
              const offers = app.element?.querySelector?.(".midi-qol-entry-offers");
              if (!offers) return;
              Hooks.off("renderApplicationV2" as any, id);
              setTimeout(() => {
                const box = (Array.from(offers.querySelectorAll("label")) as HTMLElement[]).find(l => l.textContent?.includes("Protection"))?.querySelector("input") as HTMLInputElement | undefined;
                if (box) { box.checked = true; (app.element.querySelector('button[data-action="use"]') as HTMLButtonElement)?.click(); } else void app.close();
                resolve(!!box);
              }, 200);
            });
            setTimeout(() => { Hooks.off("renderApplicationV2" as any, id); resolve(false); }, 20000);
          });
          const workflow = await use(strike, STRIKE, ally);
          assert.isTrue(await offered, "Protection is offered as the protector's reaction");
          assert.equal(workflow.attackRoll?.options?.advantageMode, -1, "the attack has Disadvantage");
          assert.isTrue(await waitFor(() => !!protectedEffect(), 5000), "the ally is Protected");
          // The overlay's own effect, not the feat's (1 round, then Turn Start): no count, or it outlasts the protector's turn
          assert.deepInclude(protectedEffect()._source.duration, { value: null, expiry: "sourceStart" }, "until the start of the protector's next turn");
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => !protectedEffect(), 8000), "it ends at the start of the protector's turn, in the same round");
        });
      });
    },
    { displayName: "216. Spell Overlay Rules Tests" }
  );
}
