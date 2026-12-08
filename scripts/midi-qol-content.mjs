import './multiattack.mjs';
import {addNotes} from './cat/automationNotes.mjs';
import {infernalWoundConfig} from './cat/features/infernalWound.mjs';
import {registerCATMacros} from './cat/macros.mjs';
import {detectMagicConfig} from './cat/spells/detectMagic.mjs';

const MODULE_ID = 'midi-qol-content';

/**
 * CAT offers the sample items through its medkit. An item with `flags.cat.automation.version` automates the item
 * of the same identifier; demos and legacy copies have none and get a type no item has, so CAT never offers them.
 * A creature's copy (`monsterIdentifier`) is matched to its creature by CAT (0.1.8). Other monster features
 * (`flags.cat.automation.npc`) are for NPCs only: their source type never matches a player's class feature.
 */
// Automations with configuration options (the Cat Kit's Configuration), by item identifier
const AUTOMATION_CONFIG = {...infernalWoundConfig, ...detectMagicConfig};

function automationInfo(entry) {
    const automation = entry.flags?.cat?.automation;
    if (!automation?.version) return {type: 'midi-qol-sample'};
    // The item's notes block as plain text (compilePacks), shown in the medkit.
    const config = AUTOMATION_CONFIG[entry.system?.identifier];
    const notes = {...(automation.notes ? {notes: automation.notes} : {}), ...(config ? {config} : {})};
    if (automation.monsterIdentifier) return {...notes, monsterIdentifier: automation.monsterIdentifier};
    return automation.npc ? {...notes, sourceType: 'midi-qol:npc'} : notes;
}

/**
 * CAT fires its medkit event (where the automation-notes macro re-adds an automation's notes block) only for items on
 * an actor; for a sidebar or compendium item the notes are added after the medkit applies the automation.
 */
function actorlessNotes() {
    const automationUtils = globalThis.cat?.utils?.automationUtils;
    if (!automationUtils) return;
    const updateItem = automationUtils.updateItem;
    automationUtils.updateItem = async (item, options) => {
        const result = await updateItem.call(automationUtils, item, options);
        if (!item.actor) await addNotes({document: item});
        return result;
    };
}

Hooks.once('catReady', async () => {
    registerCATMacros(MODULE_ID);
    actorlessNotes();
    // Overlays are midi's, not CAT automations (CAT 0.1.11 throws on an index entry without system.source)
    await globalThis.cat?.api.registerAutomationModule(MODULE_ID, {
        ignoredPackIds: [`${MODULE_ID}.midiqol-overlays`],
        infoFetcherCallback: automationInfo
    });
});
