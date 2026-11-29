/**
 * Type declarations for midi-qol APIs used by the test suite.
 *
 * This is a self-contained stub so the test module can be built without
 * the midi-qol source tree.  Where practical the shapes mirror the real
 * types; properties the tests never touch are left as `any`.
 */

// This export forces this file to be treated as a module,
// which is required for `declare module` augmentations to work.
export {};

/* ------------------------------------------------------------------ */
/*  Augment fvtt-types configuration module                           */
/*  SettingConfig, FlagConfig, HookConfig are exported interfaces     */
/*  from "fvtt-types/configuration" — NOT in declare global.          */
/* ------------------------------------------------------------------ */

declare module "fvtt-types/configuration" {
  /* game.settings – allow midi-qol and dnd5e namespaces */
  interface SettingConfig {
    "midi-qol.ConfigSettings": any;
    "midi-qol.TargetConfirmation": any;
    "midi-qol.Debug": string;
    "dnd5e.challengeVisibility": string;
    "dnd5e.disableConcentration": boolean;
    "dae.DependentConditions": boolean;
  }

  /* Flags – allow midi-qol and dnd5e flag scopes on documents */
  interface FlagConfig {
    Actor: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: {
        initiativeAdv?: string;
        initiativeDisadv?: string;
        dependentOn?: string;
        [key: string]: any;
      };
    };
    Item: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
      dae?: { macro?: any };
      itemacro?: { macro?: any };
    };
    ActiveEffect: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
      dae?: Record<string, any>;
    };
    ChatMessage: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
    };
    MeasuredTemplate: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
    };
    MeasuredTemplateDocument: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
    };
    TokenDocument: {
      "midi-qol"?: Record<string, any>;
      dnd5e?: Record<string, any>;
    };
    AmbientLightDocument: {
      "midi-qol"?: Record<string, any>;
    };
  }

  /* Hooks – midi-qol & dnd5e custom hooks */
  /* HookConfig is re-exported as namespace Hooks from hooks.mjs */
  namespace Hooks {
    interface HookConfig {
      /** Custom D&D 5e, just before it replaces CONFIG.statusEffects with this list. */
      "customDnd5e.setStatusEffectsConfig": (statusEffects: object[]) => void;
      "midi-qol.preAttackRoll": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "midi-qol.servicesChanged": (serviceId: string) => void;
      "midi-qol.preDamageRollStarted": (workflow: WorkflowInstance) => void | boolean | Promise<void | boolean>;
      "midi-qol.preAttackRollConfig": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "midi-qol.AttackRollComplete": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "midi-qol.postCheckSaves": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "dnd5e.applyDamage": (actor: any, amount: number, options: any) => void;
      "midi-qol.DamageRollComplete": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "midi-qol.RollComplete": (workflow: WorkflowInstance) => Promise<void>;
      "midi-qol.preItemRoll": (workflow: WorkflowInstance) => Promise<void | boolean>;
      "midi-qol.preItemRollV2": (data: { workflow: WorkflowInstance, usage: any, dialog: any, message: any }) => Promise<void | boolean>;
      "dnd5e.preCreateUsageMessage": (activity: any, messageConfig: any) => boolean | void;
      "dnd5e.postUseActivity": (activity: any, usageConfig: any, results: any) => boolean | void;
      "dnd5e.preCalculateDamage": (actor: any, damages: any, options: any) => boolean | void;
      "midi-qol.preTargetSave": (target: any, workflow: WorkflowInstance, saveDetails: any) => void | Promise<void>;
      "midi-qol.preCheckSaves": (workflow: WorkflowInstance) => void | boolean | Promise<void | boolean>;
      "midi-qol.preApplyDynamicEffects": (workflow: WorkflowInstance) => void | boolean | Promise<void | boolean>;
      "midi-qol.preCheckHits": (workflow: WorkflowInstance) => void | boolean | Promise<void | boolean>;
      "midi-qol.premades.checkHitTarget": (hitCheck: { workflow: WorkflowInstance, target: any, attackTotal: number, targetAC: number, isHit: boolean, isHitEC: boolean, isCritical: boolean, isFumble: boolean }) => void | Promise<void>;
      "midi-qol.targetingComplete": (workflow: WorkflowInstance) => boolean | void | Promise<boolean | void>;
      "midi-qol.conditionData": (conditionData: Record<string, unknown>, data: unknown) => void;
      "midi-qol.ReactionFilter": (reactions: any[], options: any, triggerType: string, reactionActivityList: any[]) => boolean | void | Promise<boolean | void>;
      "midi-qol.workflowRebuilt": (workflow: WorkflowInstance, card: ChatMessage.Implementation, options: { readOnly: boolean }) => void;
      "midi-qol.isDamaged": (token: any, data: { item?: any, workflow: WorkflowInstance, damageItem: any, ditem: any }) => void | Promise<void>;
      "midi-qol.preTargetDamageApplication": (token: any, data: { item?: any, workflow: WorkflowInstance, damageItem: any, ditem: any }) => void | Promise<void>;
      "renderAttackRollConfigurationDialog": (app: any, html: HTMLElement) => void | Promise<void>;
      "renderActivityChoiceDialog": (app: any, html: HTMLElement) => void | Promise<void>;
      "dnd5e.preUseActivity": (activity: any, usageConfig: any, dialogConfig: any, messageConfig: any) => boolean | void;
      "dnd5e.rollConcentration": (rolls: Roll[], data: { subject?: Actor }) => void;
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Global declarations: Workflow, MidiQOL, CONFIG.DND5E              */
/* ------------------------------------------------------------------ */

declare global {
  /* ---------------------------------------------------------------- */
  /*  Workflow                                                        */
  /* ---------------------------------------------------------------- */

  interface WorkflowInstance {
    activity: any;
    actor: Actor;
    advantage: boolean;
    advantageSaves: Set<any>;
    attackAdvAttribution: any;
    attackRoll: Roll | null;
    attackRollModifierTracker: any;
    buildEpicRollsRequest: (...args: any[]) => any;
    buildFlashRollsRequest: (...args: any[]) => any;
    buildMonksTokenBarRequest: (...args: any[]) => any;
    castData: { castLevel?: number; baseLevel?: number };
    chatCard: ChatMessage | null;
    checkOtherActivityConsumption: () => Promise<any>;
    conditionData: any;
    createStandardSaveRoll: (...args: any[]) => any;
    criticalSaves: Set<any>;
    damageList: any[];
    damageRoll: Roll | null;
    damageRolls: Roll[];
    damageTotal: number;
    disadvantage: boolean;
    disadvantageSaves: Set<any>;
    dispatchEpicRollsSaves: (...args: any[]) => any;
    dispatchFlashRollsSaves: (...args: any[]) => any;
    dispatchMonksTokenBarSaves: (...args: any[]) => any;
    failedSaves: Set<Token>;
    flankingAdvantage: boolean;
    flashSavingCheck: (...args: any[]) => any;
    hitDisplayData: any;
    hitTargets: Set<Token>;
    id: string;
    isCritical: boolean;
    isFumble: boolean;
    item: Item;
    itemCardUuid: string;
    maxTransitionCount: number;
    noAdvantage: boolean;
    noDisadvantage: boolean;
    otherActivity: any;
    otherDamageMatches: (...args: any[]) => any;
    processTargetSaveResult: (...args: any[]) => any;
    queueTargetSaveRoll: (...args: any[]) => any;
    saveDetails: any;
    saveDisplayData: any;
    saveDisplayFlavor: string;
    saveRequests: any;
    saveResults: Map<any, any>;
    saveRolls: Roll[];
    saves: Set<Token>;
    semiSuperSavers: Set<any>;
    spellLevel: number;
    stateTransitionCount: number;
    superSavers: Set<any>;
    fumbleSaves: Set<any>;
    targets: Set<Token>;
    targetSaveDetails: any;
    tokenSaves: Map<any, any>;
    updateSaveFailSets: (...args: any[]) => any;
    utilityRolls: Roll[];
    applyFailedSaveBonuses: (...args: any[]) => any;
    ready?: Promise<void>;
  }

  /* ---------------------------------------------------------------- */
  /*  MidiQOL global                                                  */
  /* ---------------------------------------------------------------- */

  var MidiQOL: {
    actionQueue: any;
    addDependent: (parent: any, dependent: any) => Promise<void>;
    applyTokenDamage: (damageDetail: any[], totalDamage: number, targets: Set<Token> | Token[], ...args: any[]) => Promise<any>;
    checkIncapacitated: (tokenOrUuid?: Token | string) => boolean;
    completeActivityUse: (activity: any, config?: any, dialog?: any, message?: any) => Promise<WorkflowInstance | undefined>;
    completeItemUse: (item: Item, config?: any, dialog?: any, message?: any) => Promise<WorkflowInstance | undefined>;
    computeAbilityAdvantage: (actor: Actor, type: string, ability: string, options?: any) => any;
    computeCoverBonus: (attacker: Token, target: Token, activity?: any) => number;
    computeDistance: (token1: Token, token2: Token, options?: any) => number;
    computeSkillAdvantage: (actor: Actor, skillId: string, options?: any) => any;
    computeToolAdvantage: (actor: Actor, toolId: string, abilityId?: string, options?: any) => any;
    configSettings: (() => any) | undefined;
    createConditionData: (args: { actor?: Actor; target?: Token; tokenUuid?: string; targetUuid?: string }) => any;
    currentConfigSettings: any;
    DamageOnlyWorkflow: new (
      actor: Actor | null,
      token: Token,
      damageTotal: number,
      damageType: string,
      targets: Token[],
      roll: Roll | null,
      options: {
        flavor: string,
        itemCardId?: string,
        itemCardUuid?: string,
        damageList?: any[],
        useOther?: boolean,
        itemData?: any,
        isCritical?: boolean,
        item?: Item,
        storeWorkflow?: boolean
      }
    ) => WorkflowInstance;
    DummyWorkflow: new (...args: any[]) => WorkflowInstance;
    evalCondition: (expression: string | number | boolean, conditionData: any, options?: any) => any;
    fetchParams: () => void;
    findNearby: (disposition: number, tokenOrUuid: Token | string, distance: number, options?: any) => Token[];
    getActorWoundedSemaphore: (actorUuid: string) => any;
    getVitalityItem: (actor: Actor) => Item | undefined;
    getVitalityMax: (actor: Actor) => number;
    getVitalityValue: (actor: Actor) => number;
    hasCondition: (tokenOrUuid: Token | string, conditionId: string) => boolean;
    hasVitalitySystem: (actor: Actor) => boolean;
    MidiDependentsRegistry: {
      getDependents: (parentUuid: string) => any[];
      addDependent: (parentUuid: string, dependentUuid: string) => void;
      removeDependent: (parentUuid: string, dependentUuid: string) => void;
      removeDependentsFor: (parentUuid: string) => void;
      [key: string]: any;
    };
    processWoundedStatus: (actor: Actor) => Promise<void>;
    shouldDisplaySaveDC: (...args: any[]) => boolean;
    testfunc: (...args: any[]) => void;
    TrapWorkflow: new (...args: any[]) => WorkflowInstance;
    Workflow: new (...args: any[]) => WorkflowInstance;
    [key: string]: any;
  };

  /* ---------------------------------------------------------------- */
  /*  CONFIG.DND5E augmentation                                       */
  /* ---------------------------------------------------------------- */

  interface CONFIG {
    DND5E: {
      damageTypes: Record<string, { label: string; icon: string; isPhysical?: boolean; color?: any }>;
      healingTypes: Record<string, { label: string; icon: string; color?: any }>;
      abilities: Record<string, { label: string }>;
      skills: Record<string, { label: string; ability: string }>;
      [key: string]: any;
    };
  }
}
