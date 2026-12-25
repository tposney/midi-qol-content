/**
 * 212 - Movement Sample Tests
 *
 * The samples for the movement budget and opportunity attacks, each checked against what its rule says:
 * Dash and Disengage (midi's generic actions), dnd5e's Cunning Action, and the overlays for Flyby (dnd5e), Polearm Master, Speedy
 * and War Caster (the Player's Handbook's items; skipped without that module).
 *
 * "test scene": actor1 at (3600, 1800); Orc2 at (3600, 1900), 5 ft south of it; actor2 at (3600, 2000), 10 ft south.
 */
import { resetActors, getActor, getToken, workflowOptions, testMessage, waitFor, promptChoices, bonusOption, updateUserTargets, completeActivityUse, actor1Name, actor2Name, target2Name, dropOrphanTokens } from '../helpers.js';

const SAMPLES = "midi-qol-content.midiqol-sample-items";
const PHB_FEATS = "dnd-players-handbook.feats";

export function register212MovementSampleTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.movementSamples",
    (context) => {
      const { describe, it, before, after, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      const MQ = () => (globalThis as any).MidiQOL;
      const cleanup: (() => Promise<unknown> | unknown)[] = [];
      const settle = (ms = 500) => new Promise(r => setTimeout(r, ms));
      const reactionDialogs = () => [...foundry.applications.instances.values()].filter((app: any) => app.rendered && app.constructor.name === "ReactionDialog") as any[];
      const decline = (dialog: any) => (dialog?.element.querySelector("[data-bonus-action='skip']") ?? dialog?.element.querySelector(".dialog-button.decline"))?.click();
      let mover: any, orc: any, ally: any, home: { x: number, y: number }, saved: Record<string, unknown>, npcTactics: unknown;
      const g = () => canvas!.grid!.size;
      const east = (n: number) => ({ x: home.x + n * g(), y: home.y });

      async function inCombat(tokens: any[]) {
        const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any);
        cleanup.push(() => (combat as any).delete());
        await (combat as any).createEmbeddedDocuments("Combatant", tokens.map(t => ({ tokenId: t.id, sceneId: canvas!.scene!.id, actorId: t.actorId })));
        await (combat as any).startCombat();
        await (combat as any).update({ turn: (combat as any).turns.findIndex((c: any) => c.tokenId === mover.id) });
        await settle();
        return combat as any;
      }
      /** A pack's item given to an actor; undefined when the pack or the item is missing */
      async function give(actor: any, packId: string, name: string, changes: Record<string, unknown> = {}) {
        const pack: any = game.packs!.get(packId);
        const entry = pack ? (await pack.getIndex()).find((i: any) => i.name === name) : undefined;
        if (!entry) return undefined;
        const [item] = await actor.createEmbeddedDocuments("Item", [foundry.utils.mergeObject((await pack.getDocument(entry._id)).toObject(), changes)]);
        cleanup.push(async () => { if (actor.items.has(item.id)) await actor.items.get(item.id).delete(); });
        await settle(300);
        return actor.items.get(item.id);
      }
      const activityNamed = (item: any, name: string) => item.system.activities.find((a: any) => a.name === name);
      const use = (activity: any) => completeActivityUse(activity, { midiOptions: { workflowOptions } }, { configure: false }, {});
      /** A move that goes through with no opportunity attack offered */
      async function movesFreely(waypoints: any[], label: string) {
        await mover.move(waypoints, { animate: false });
        const last = waypoints.at(-1);
        await waitFor(() => mover.x === last.x && mover.y === last.y, 4000);
        await settle(800);
        assert.equal(reactionDialogs().length, 0, `no opportunity attack offered ${label}`);
        assert.deepEqual([mover.x, mover.y], [last.x, last.y], `the move completed ${label}`);
      }
      const goHome = () => mover.update(home, { animate: false, isUndo: true });
      /** The orc's opportunity attack on the mover as it walks away, taken: the attack's workflow */
      async function orcOpportunityAttack() {
        let attacked: any;
        const hook = Hooks.on("midi-qol.AttackRollComplete" as any, (workflow: any) => { if (workflow.actor === orc.actor) attacked = workflow; });
        cleanup.push(() => Hooks.off("midi-qol.AttackRollComplete" as any, hook));
        await mover.move([{ ...east(3), action: "walk" }], { animate: false });
        assert.ok(await waitFor(() => reactionDialogs().length, 10000), "the opportunity attack is offered");
        const first = promptChoices(reactionDialogs()[0])[0];
        bonusOption(reactionDialogs()[0], first.split(" ")[0])!.choose();
        assert.ok(await waitFor(() => !!attacked, 15000), "the orc's attack");
        await waitFor(() => mover.x === east(3).x, 8000);
        await settle(800);
        return attacked;
      }

      describe("212. Movement Sample Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          mover = getToken(actor1Name)!.document;
          orc = getToken(target2Name)!.document;
          ally = getToken(actor2Name)!.document;
          home = { x: mover.x, y: mover.y };
          const cs = MQ().configSettings();
          saved = { opportunityAttacks: cs.opportunityAttacks, gmDoReactions: cs.gmDoReactions, showReactionChatMessage: cs.showReactionChatMessage, reactionTimeout: cs.reactionTimeout };
          Object.assign(cs, { opportunityAttacks: "prompt", gmDoReactions: "all", showReactionChatMessage: false, reactionTimeout: 30 });
          npcTactics = game.modules.get("npc-tactics")?.active ? game.settings.get("npc-tactics" as any, "opportunityAttacks" as any) : undefined;
          if (npcTactics) await game.settings.set("npc-tactics" as any, "opportunityAttacks" as any, false as any);
        });
        after(async function () {
          this.timeout(30000);
          Object.assign(MQ().configSettings(), saved);
          if (npcTactics) await game.settings.set("npc-tactics" as any, "opportunityAttacks" as any, true as any);
          await resetActors();
        });
        beforeEach(function () {
          if (orc.y - mover.y !== g() || orc.x !== mover.x || ally.y - mover.y !== 2 * g() || ally.x !== mover.x) this.skip();
        });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(30000);
          for (const app of reactionDialogs()) await app.close();
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch { /* gone */ } }
          await settle(800);
          for (const actor of [mover.actor, orc.actor, ally.actor]) {
            for (const status of ["dashing", "disengaged"]) if (actor.statuses.has(status)) { try { await actor.toggleStatusEffect(status, { active: false }); } catch { /* expired */ } }
            await MQ().removeReactionUsed?.(actor, true);
            await actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max });
          }
          if (mover.x !== home.x || mover.y !== home.y) await goHome();
          if (mover.movementAction !== "walk") await mover.update({ movementAction: "walk" });
          updateUserTargets([]);
        });

        it("212.1 Dash (the action): Dashing and a Speed more of movement this turn, a second Dash another; gone when the turn ends", async function () {
          await testMessage("212.1", "Dash action");
          this.timeout(40000);
          const combat = await inCombat([mover, orc]);
          // The second Dash of a turn is another action (Action Surge): allowed while Enforce actions only displays
          const dash = () => MQ().genericActions.run("midi-qol.dash", mover);
          const before = MQ().economy.movement(mover);
          assert.equal(before.allowed, before.speed, "one Speed before");
          assert.isTrue((await dash()).done, "Dash done");
          assert.ok(await waitFor(() => mover.actor.statuses.has("dashing"), 3000), "Dashing");
          assert.equal(MQ().economy.movement(mover).allowed, 2 * before.speed, "extra movement equal to its Speed");
          assert.isTrue((await dash()).done, "a second Dash done");
          await settle(600);
          assert.equal(MQ().economy.movement(mover).allowed, 3 * before.speed, "a second Dash: another Speed");
          await combat.nextTurn();
          assert.ok(await waitFor(() => !mover.actor.statuses.has("dashing"), 5000), "Dashing ends with the turn");
        });

        it("212.2 Disengage (the action): Disengaged, leaving the orc's reach provokes nothing; gone when the turn ends, then it provokes", async function () {
          await testMessage("212.2", "Disengage action");
          this.timeout(40000);
          const combat = await inCombat([mover, orc]);
          assert.isTrue((await MQ().genericActions.run("midi-qol.disengage", mover)).done, "Disengage done");
          assert.ok(await waitFor(() => mover.actor.statuses.has("disengaged"), 3000), "Disengaged");
          await movesFreely([east(3)], "when Disengaged");
          await goHome();
          await combat.nextTurn();
          assert.ok(await waitFor(() => !mover.actor.statuses.has("disengaged"), 5000), "Disengaged ends with the turn");
          await mover.move([{ ...east(3), action: "walk" }], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "no longer Disengaged: leaving provokes");
        });

        it("212.3 dnd5e's Cunning Action: its Dash and Disengage activities do the same", async function () {
          await testMessage("212.3", "Cunning Action");
          this.timeout(40000);
          await inCombat([mover, orc]);
          const cunning = await give(mover.actor, "dnd5e.classes24", "Cunning Action");
          if (!cunning) return this.skip();
          const speed = MQ().economy.movement(mover).speed;
          await use(activityNamed(cunning, "Dash"));
          assert.ok(await waitFor(() => mover.actor.statuses.has("dashing"), 3000), "Dashing");
          assert.equal(MQ().economy.movement(mover).allowed, 2 * speed);
          await MQ().removeBonusActionUsed?.(mover.actor, true);
          await use(activityNamed(cunning, "Disengage"));
          assert.ok(await waitFor(() => mover.actor.statuses.has("disengaged"), 3000), "Disengaged");
          await movesFreely([east(3)], "after Cunning Action's Disengage");
        });

        it("212.11 Cunning Action (overlay): its Hide takes the Hide action for the bonus action: hidden with the Stealth total as the DC, dnd5e's own Hiding effect not applied, no action spent", async function () {
          await testMessage("212.11", "Cunning Action overlay: Hide");
          this.timeout(40000);
          await inCombat([mover, orc]);
          const cunning = await give(mover.actor, "dnd5e.classes24", "Cunning Action");
          if (!cunning) return this.skip();
          const settings = MQ().configSettings(), requirement = settings.hideRequirement;
          settings.hideRequirement = "off";
          cleanup.push(async () => {
            settings.hideRequirement = requirement;
            await mover.actor.update({ "system.skills.ste.roll.bonus": "" });
            for (const effect of mover.actor.effects.filter((e: any) => e.statuses.has("hiding"))) await effect.delete();
          });
          await mover.actor.update({ "system.skills.ste.roll.bonus": "+40" });
          assert.ok(await waitFor(() => MQ().entries.of(mover.actor.items.get(cunning.id)).some((e: any) => (e.id ?? e.entry?.id) === "cunning-hide"), 8000), "the overlay's rule is on the feature");
          await use(activityNamed(mover.actor.items.get(cunning.id), "Hide"));
          assert.ok(await waitFor(() => mover.actor.statuses.has("hiding"), 5000), "Hiding");
          const hiding = mover.actor.effects.filter((e: any) => e.statuses.has("hiding"));
          assert.equal(hiding.length, 1, "one Hiding effect: midi's");
          assert.isAtLeast(hiding[0].flags?.["midi-qol"]?.hidden?.dc ?? 0, 41, "the Stealth total is the DC to find it");
          assert.equal(MQ().economy.budget(mover.actor, "action").used, 0, "no action spent");
          assert.isAbove(MQ().economy.budget(mover.actor, "bonus").used, 0, "the bonus action spent");
        });

        it("212.4 Flyby (overlay on dnd5e's trait): flying out of the orc's reach provokes nothing; walking out still does", async function () {
          await testMessage("212.4", "Flyby overlay");
          this.timeout(40000);
          await inCombat([mover, orc]);
          const flyby = await give(mover.actor, "dnd5e.monsterfeatures24", "Flyby");
          if (!flyby) return this.skip();
          assert.deepEqual(MQ().rules.for(flyby), { source: "midi-qol-content", identifier: "flyby" }, "midi's overlay");
          assert.ok(await waitFor(() => !!foundry.utils.getProperty(mover.actor, "flags.midi-qol.noOpportunityAttacks"), 3000), "the overlay's effect is on the creature");
          await movesFreely([{ ...east(3), action: "fly" }], "flying");
          await goHome();
          await mover.move([{ ...east(3), action: "walk" }], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "walking out of reach still provokes");
        });

        it("212.5 Polearm Master (overlay): holding a Spear, a creature entering its reach is stopped there and a melee attack offered; not without such a weapon", async function () {
          await testMessage("212.5", "Polearm Master overlay");
          this.timeout(60000);
          const holder = ally.actor;
          const feat = await give(holder, PHB_FEATS, "Polearm Master");
          if (!feat) return this.skip();
          assert.deepEqual(MQ().rules.for(feat), { source: "midi-qol-content", identifier: "polearm-master" }, "midi's overlay");
          const qualifies = (i: any) => i.type === "weapon" && i.system.equipped && (["quarterstaff", "spear"].includes(i.system.type?.baseItem) || (i.system.properties?.has("hvy") && i.system.properties?.has("rch")));
          assert.isFalse(holder.items.some(qualifies), "the holder starts without a qualifying weapon");
          await inCombat([mover, ally]);
          // 5 ft south-west: beside the holder (and still beside the orc, which is not in the combat)
          const beside = { x: home.x - g(), y: home.y + g() };
          await movesFreely([beside], "with no qualifying weapon held");
          await goHome();
          const spear = await give(holder, "dnd5e.equipment24", "Spear", { "system.equipped": true });
          assert.ok(spear && qualifies(spear), "a Spear, equipped");
          await mover.move([beside], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "Reactive Strike is offered");
          assert.deepEqual([mover.x, mover.y], [beside.x, beside.y], "with the creature in the space where it entered the reach");
          const choices = promptChoices(reactionDialogs()[0]);
          assert.ok(choices.some(c => c.includes("Spear")), `a melee attack with the weapon: ${choices}`);
          let attacked: any;
          const hook = Hooks.on("midi-qol.AttackRollComplete" as any, (workflow: any) => { if (workflow.actor === holder) attacked = workflow; });
          cleanup.push(() => Hooks.off("midi-qol.AttackRollComplete" as any, hook));
          bonusOption(reactionDialogs()[0], "Spear")!.choose();
          // A Spear can be thrown: dnd5e asks how it attacks
          const rollDialog = () => [...foundry.applications.instances.values()].find((app: any) => app.rendered && app.constructor.name === "AttackRollConfigurationDialog") as any;
          await waitFor(() => !!attacked || !!rollDialog(), 15000);
          rollDialog()?.element.querySelector("button[data-action='normal']")?.click();
          assert.ok(await waitFor(() => !!attacked, 15000), "the holder attacks");
          assert.deepEqual([...attacked.targets].map((t: any) => (t.document ?? t).id), [mover.id], "the creature that entered");
          assert.ok(await waitFor(() => MQ().hasUsedReaction(holder), 5000), "as its reaction");
          // Its reaction spent: nothing more is offered this round
          await goHome();
          await movesFreely([beside], "with the reaction spent");
        });

        it("212.6 Speedy (overlay): an opportunity attack against the feat's holder has Disadvantage; another attack, or one without the feat, does not", async function () {
          await testMessage("212.6", "Speedy overlay");
          this.timeout(90000);
          const speedBefore = mover.actor.system.attributes.movement.walk;
          const speedy = await give(mover.actor, PHB_FEATS, "Speedy");
          if (!speedy) return this.skip();
          assert.deepEqual(MQ().rules.for(speedy), { source: "midi-qol-content", identifier: "speedy" }, "midi's overlay");
          assert.equal(mover.actor.system.attributes.movement.walk, speedBefore + 10, "the item's own Speed increase");
          // The orc's reaction free (an earlier test's opportunity attack spent it: reactions are tracked for NPCs)
          await MQ().removeReactionUsed?.(orc.actor, true);
          await inCombat([mover, orc]);
          const withFeat = await orcOpportunityAttack();
          assert.isTrue(withFeat.attackRoll.hasDisadvantage, "the opportunity attack is made with Disadvantage");
          assert.isFalse(withFeat.attackRoll.hasAdvantage);
          // An ordinary attack by the orc is unaffected
          await goHome();
          // Off its turn an attack is the orc's reaction, spent on the opportunity attack: freed so nothing is asked
          await MQ().removeReactionUsed?.(orc.actor, true);
          const axe = orc.actor.items.find((i: any) => i.name === "Greataxe");
          const plain = await completeActivityUse(axe.system.activities.contents[0], { midiOptions: { targetUuids: [mover.uuid], workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isFalse(plain.attackRoll.hasDisadvantage, "an attack that is no opportunity attack: no Disadvantage");
          // Without the feat the opportunity attack is a plain roll
          await speedy.delete();
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch { /* gone */ } }
          await settle(800);
          await MQ().removeReactionUsed?.(orc.actor, true);
          await mover.actor.update({ "system.attributes.hp.value": mover.actor.system.attributes.hp.max });
          await inCombat([mover, orc]);
          const without = await orcOpportunityAttack();
          assert.isFalse(without.attackRoll.hasDisadvantage, "without Speedy: no Disadvantage");
        });

        /** Answers dnd5e's usage and roll dialogs a reaction's use opens until the hook's workflow is seen */
        async function answerDialogs(done: () => boolean) {
          const end = Date.now() + 20000;
          while (!done() && Date.now() < end) {
            for (const app of [...foundry.applications.instances.values()] as any[]) {
              if (!app.rendered) continue;
              if (app.constructor.name === "ActivityUsageDialog") app.element.querySelector("button[type='submit'], button[data-action='use']")?.click();
              if (app.constructor.name === "AttackRollConfigurationDialog") app.element.querySelector("button[data-action='normal']")?.click();
            }
            await settle(300);
          }
        }

        it("212.7 War Caster (overlay): leaving its reach, the holder is also offered its single-target, one-action spells; the one chosen is cast at the mover with its reaction and a slot", async function () {
          await testMessage("212.7", "War Caster overlay");
          this.timeout(90000);
          const caster = orc.actor;
          const spellsBefore = foundry.utils.deepClone(caster._source.system.spells?.spell1 ?? {});
          cleanup.push(() => caster.update({ "system.spells.spell1": spellsBefore }));
          await caster.update({ "system.spells.spell1.override": 2, "system.spells.spell1.value": 2 });
          const feat = await give(caster, PHB_FEATS, "War Caster");
          if (!feat) return this.skip();
          assert.deepEqual(MQ().rules.for(feat), { source: "midi-qol-content", identifier: "war-caster" }, "midi's overlay");
          const prepared = { "system.method": "spell", "system.prepared": 1 };
          for (const name of ["Fire Bolt", "Guiding Bolt", "Healing Word", "Burning Hands"]) assert.ok(await give(caster, "dnd5e.spells24", name, prepared), name);
          await inCombat([mover, orc]);
          await mover.move([{ ...east(3), action: "walk" }], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "the opportunity attack is offered");
          const choices = promptChoices(reactionDialogs()[0]);
          for (const name of ["Greataxe", "Fire Bolt", "Guiding Bolt"]) assert.ok(choices.some(c => c.includes(name)), `${name} offered: ${choices}`);
          assert.isFalse(choices.some(c => c.includes("Healing Word")), "not a bonus action spell");
          assert.isFalse(choices.some(c => c.includes("Burning Hands")), "not an area spell");
          let cast: any;
          const hook = Hooks.on("midi-qol.RollComplete" as any, (workflow: any) => { if (workflow.item?.name === "Guiding Bolt" && workflow.actor === caster) cast = workflow; });
          cleanup.push(() => Hooks.off("midi-qol.RollComplete" as any, hook));
          bonusOption(reactionDialogs()[0], "Guiding Bolt")!.choose();
          await answerDialogs(() => !!cast);
          assert.ok(cast, "Guiding Bolt is cast");
          assert.deepEqual([...cast.targets].map((t: any) => (t.document ?? t).id), [mover.id], "at the creature that left");
          assert.ok(await waitFor(() => MQ().hasUsedReaction(caster), 5000), "with its reaction");
          assert.isFalse(!!MQ().economy.budget(caster, "action").exhausted, "not its action");
          assert.equal(caster.system.spells.spell1.value, 1, "a 1st-level slot spent");
        });

        it("212.8 without War Caster an opportunity attack offers no spells", async function () {
          await testMessage("212.8", "no War Caster");
          this.timeout(60000);
          assert.ok(await give(orc.actor, "dnd5e.spells24", "Fire Bolt", { "system.method": "spell", "system.prepared": 1 }));
          await inCombat([mover, orc]);
          await mover.move([{ ...east(3), action: "walk" }], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "the opportunity attack is offered");
          const choices = promptChoices(reactionDialogs()[0]);
          assert.ok(choices.some(c => c.includes("Greataxe")), `the Greataxe: ${choices}`);
          assert.isFalse(choices.some(c => c.includes("Fire Bolt")), "no spell");
        });

        it("212.9 Polearm Master (overlay): Reactive Strike offers only the Spear, not the holder's other melee weapon", async function () {
          await testMessage("212.9", "Polearm Master weapon");
          this.timeout(60000);
          const holder = ally.actor;
          if (!await give(holder, PHB_FEATS, "Polearm Master")) return this.skip();
          assert.ok(await give(holder, "dnd5e.equipment24", "Spear", { "system.equipped": true }), "a Spear");
          assert.ok(await give(holder, "dnd5e.equipment24", "Shortsword", { "system.equipped": true }), "a Shortsword");
          await inCombat([mover, ally]);
          await mover.move([{ x: home.x - g(), y: home.y + g() }], { animate: false });
          assert.ok(await waitFor(() => reactionDialogs().length, 10000), "Reactive Strike is offered");
          const choices = promptChoices(reactionDialogs()[0]);
          assert.ok(choices.some(c => c.includes("Spear")), `the Spear: ${choices}`);
          assert.isFalse(choices.some(c => c.includes("Shortsword")), "not the Shortsword");
        });

        it("212.10 Polearm Master (overlay): dnd5e's own Reactive Strike (a reaction that does nothing) is taken away while the overlay acts, back when it is off", async function () {
          await testMessage("212.10", "Polearm Master removes Reactive Strike");
          this.timeout(30000);
          const holder = ally.actor;
          const feat = await give(holder, PHB_FEATS, "Polearm Master");
          if (!feat) return this.skip();
          const item = () => holder.items.get(feat.id);
          const strike = () => item()?.system.activities.find((a: any) => a.name === "Reactive Strike");
          assert.ok(strike(), "the item has dnd5e's activity");
          assert.ok(await waitFor(() => strike()?.isHidden, 5000), "hidden by the overlay");
          assert.isFalse(strike().canUse, "so it is never offered or used");
          assert.ok(item().system.activities.find((a: any) => a.name === "Pole Strike")?.canUse, "Pole Strike stays");
          await item().setFlag("midi-qol", "overlayMode", "disable");
          assert.ok(await waitFor(() => strike() && !strike().isHidden, 5000), "the overlay off for the item: it is back");
        });
      });
    },
    { displayName: "212. Movement Sample Tests" }
  );
}
