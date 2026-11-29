// midi-qol's public API (the MidiQOL global) for this module's macros. Read when called, never at load: this script
// may be evaluated before midi sets the global.
const midi = () => {
    const api = globalThis.MidiQOL;
    if (!api) throw new Error('midi-qol-content | MidiQOL is not available yet');
    return api;
};
const fn = name => (...args) => midi()[name](...args);
const hidingFn = name => (...args) => midi().hiding[name](...args);
// Stands in for an object or class of the API: members are looked up on each access, functions bound to their owner
const lazy = get => new Proxy(function () {}, {
    get(target, prop) {
        const owner = get();
        const value = owner[prop];
        return typeof value === 'function' ? value.bind(owner) : value;
    },
    has: (target, prop) => prop in get()
});

export const completeItemUse = fn('completeItemUse');
export const toggleStatus = fn('toggleStatus');
export const modifyDamageBy = fn('modifyDamageBy');
export const applyStatusCondition = fn('applyStatusCondition');
export const getTokenDocument = fn('getTokenDocument');
export const shouldDisplaySaveDC = fn('shouldDisplaySaveDC');
export const stanchDC = fn('stanchDC');
export const tokenFor = fn('tokenFor');
export const addCardNote = fn('addCardNote');
export const cardNoteMessageData = fn('cardNoteMessageData');

export const endHide = hidingFn('endHide');
export const hiddenDC = hidingFn('hiddenDC');
export const hiddenFrom = hidingFn('hiddenFrom');
export const hidingCondition = hidingFn('hidingCondition');
export const hidingConditionId = hidingFn('hidingConditionId');
export const markHidden = hidingFn('markHidden');
export const passivePerception = hidingFn('passivePerception');
export const searchHidden = hidingFn('searchHidden');

export const influenceNoteKind = () => midi().cardNoteKinds.influence;
export const Workflow = lazy(() => midi().Workflow);
export const forcedMovement = lazy(() => midi().forcedMovement);
