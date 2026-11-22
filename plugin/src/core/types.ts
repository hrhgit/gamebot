// Shared data shapes of the growth system. Everything here is plain JSON so that
// every repository item can be stored, diffed and replayed.

// ---------- source material ----------

export interface Turn {
  id: string
  actor: string
  speech: string
  emote: string | null
  action: string | null
}

export interface Episode {
  /** Position of the episode inside its batch (1-based). */
  episode: number
  /** Index of the episode in the source pool; used to never show a turn twice. */
  source_index: number
  setting: { id: string; name: string; description: string }
  personas: Record<string, string>
  chars: string[]
  items: string[]
  turns: Turn[]
}

// ---------- annotation (the fixed outer format) ----------

export type Value =
  | { kind: 'entity'; type: string; name: string }
  | { kind: 'word'; word: string }
  | { kind: 'number'; value: number }
  | { kind: 'string'; text: string }
  | { kind: 'action'; action: Action }
  | { kind: 'ask' }

export interface Action {
  subject: string
  verb: string
  roles: { name: string; value: Value }[]
}

export type Line =
  | { kind: 'action'; turn: string; near: boolean; action: Action; raw: string }
  | { kind: 'empty'; turn: string; raw: string }
  | { kind: 'unmapped'; turn: string; label: string; quote: string; raw: string }

export interface ParseProblem { line: number; raw: string; message: string }

// ---------- the growable base: list, grammar, effect table ----------

/** A fact the engine tracks. `one`: fact(of) has a single value. `many`: fact(of) is a set of values. */
export interface FactDef { name: string; shape: 'one' | 'many'; of: string; value: string; meaning: string }
/** A number the engine tracks, stored as one of an ordered list of levels. */
export interface NumberDef { name: string; of: string; toward: boolean; levels: string[]; meaning: string }
export interface StateList { facts: FactDef[]; numbers: NumberDef[] }

/** Kinds of value a role accepts: entity types, or one of the other value forms. */
export type ValueKind = 'char' | 'group' | 'item' | 'loc' | 'kind' | 'word' | 'number' | 'string' | 'action'
export interface RoleDef { name: string; meaning: string; kinds: ValueKind[]; words?: string[] }

export interface VerbRole { name: string; required: boolean }
export interface VerbDef {
  name: string
  meaning: string
  roles: VerbRole[]
  /** True when `?` may stand in this verb's content: under `ask` for what is being asked, under any other verb for a part left unsaid. */
  question?: boolean
  /** Sentence template used to put a line into words, e.g. "{subject} gives {thing} to {to}". `[...]` parts are dropped when a role inside is absent. */
  says: string
  examples: { text: string; line: string }[]
}

/**
 * One change to the tracked state. Templates: `$subject`, `$<role>`, or a literal word.
 * An op whose templates name an absent role is skipped.
 */
export interface EffectOp {
  op: 'set' | 'add' | 'remove' | 'shift' | 'level'
  /** Name of a fact or number on the list. */
  target: string
  of: string
  /** set/add/remove: the value. shift: `up` or `down`. level: a level word. */
  value: string
  /** For numbers held toward someone or something. */
  toward?: string
  when?: { role: string; present?: boolean; equals?: string }
}

export interface EffectDef {
  changes: EffectOp[]
  /** What is recorded as having happened; null for a verb that states how things are. */
  event: { name: string; args: string[] } | null
  /** Who keeps a record: `$subject`, `$<role>`, `$witnesses` (everyone present). */
  memory: string[]
}

export interface Grammar {
  version: number
  state: StateList
  roles: RoleDef[]
  verbs: VerbDef[]
  effects: Record<string, EffectDef>
}

// ---------- computed effects ----------

export interface Change { op: EffectOp['op']; target: string; of: string; value: string; toward?: string }
export interface Effect {
  changes: Change[]
  event: { name: string; args: string[] } | null
  memory: string[]
}

// ---------- patches ----------

export type PatchLayer = 'list' | 'grammar' | 'effects'
export interface PatchChanges {
  add_facts?: FactDef[]
  add_numbers?: NumberDef[]
  add_roles?: RoleDef[]
  add_verbs?: (Omit<VerbDef, 'examples'> & { effect: EffectDef })[]
  add_verb_roles?: { verb: string; role: string; required?: boolean }[]
  set_effects?: { verb: string; effect: EffectDef; says?: string }[]
}
/** `text` is the speech; `emote` and `action` are given when the example is about what the actor shows or does. */
export interface PatchExample { text: string; actor: string; to?: string; emote?: string; action?: string; lines: string[] }
export interface PatchCounterExample { text: string; actor: string; to?: string; emote?: string; action?: string; wrong: string; right?: string; why: string }
export interface Proposal {
  decision: 'patch' | 'covered' | 'needs_list' | 'out_of_scope'
  reason: string
  layer?: PatchLayer
  also_covers?: string[]
  changes?: PatchChanges
  positive?: PatchExample[]
  negative?: PatchCounterExample[]
  expected?: string
  /** For `needs_list`: what has to be tracked that is not on the list yet. */
  needs?: string
  /** For `covered`: how the gap turns can already be written. */
  lines?: string[]
}

// ---------- gaps, questions, cases ----------

export interface GapItem {
  id: string
  kind: 'unmapped' | 'near' | 'structure' | 'light_missing' | 'dispute' | 'rule_needs' | 'blocked_step'
  turn: string
  episode: number
  /** The annotator's label, the failing line, or the unwritten action. */
  detail: string
  quote?: string
  annotator?: string
  /** Id of the rule question this report holds up. Groups with such reports are served first. */
  blocks?: string
}
export interface GapGroup {
  id: string
  title: string
  layer: PatchLayer
  note: string
  items: GapItem[]
  /** How many batches this group has been seen in. */
  seen: number
  rejected: number
}

export type Answer = 'yes' | 'no' | 'unsure'
export interface Question {
  id: string
  turn: string
  episode: number
  /** The line as written, without turn id. */
  line: string
  signature: string
  /** The effect in words, as shown to the judging agent. */
  words: string
  source: string
  context: string
  writers: string[]
  planted?: { caseId: string; verdict: Answer }
}
export interface SeatAnswer { seat: string; answer: Answer; quote: string; quoteOk: boolean; reason: string }
export interface CaseRecord {
  id: string
  batch: number
  source: string
  context: string
  line: string
  signature: string
  words: string
  verdict: Answer
  /** hard: three seats agree. soft: two to one, or a single checker. disputed: no majority. */
  strength: 'hard' | 'soft' | 'disputed'
  by: 'checker' | 'panel'
  answers: SeatAnswer[]
  provenance: { grammar: number; checks: number; seats: string[] }
  stale?: boolean
  origin?: 'annotation' | 'patch-positive' | 'patch-negative'
}

// ---------- roles and model calls ----------

export type RoleName = 'annotator' | 'checker' | 'arbiter' | 'proposer' | 'manager' | 'poser' | 'predictor' | 'tester'
export interface ModelCall {
  role: RoleName
  /** Which copy of the role: `a`, `b`, `seat1`... */
  copy: string
  /** What this call is for; shown in the work record. */
  purpose: string
  system: string
  prompt: string
}
export type ModelCaller = (call: ModelCall, signal: AbortSignal) => Promise<string>

export interface BatchMetrics {
  batch: number
  grammarBefore: number
  grammarAfter: number
  turns: number
  /** Share of judged effects the judging agents found in the source. */
  faithfulness: number | null
  judged: { yes: number; no: number; disputed: number }
  /** Share of LIGHT's own recorded actions that the annotations wrote down. */
  lightMatch: number | null
  light: { match: number; unmapped: number; missing: number }
  /** Share of turns, fully written by both annotators, where both have the same effect. */
  sameEffect: number | null
  sameEffectTurns: { same: number; compared: number }
  /** Share of turn annotations with no UNMAPPED mark and no near fit. */
  coverage: number
  size: { verbs: number; roles: number; facts: number; numbers: number; effects: number }
  panelSplit: number | null
  patches: { proposed: number; accepted: number; rejected: number; covered: number }
  calls: Record<string, number>
  seconds: number
  /** The rule work of the same batch. Absent only in batches recorded before rules were grown. */
  rule?: RuleMetrics
}

// ---------- the engine: world, memory, rules ----------

/** What one character keeps of something that happened: when, what, and whether it did it or was there. */
export interface MemoryRecord {
  /** Step of the world at which it happened. */
  step: number
  how: 'did' | 'witnessed'
  event: { name: string; args: string[] }
  /** Canonical text of the event; two actions that land as the same key are the same thing happening again. */
  key: string
}

/** Where a tracked value came from: every change points at the step that made it. */
export interface Provenance { step: number; target: string; of: string; toward?: string; op: Change['op']; value: string }

export interface WorldLogEntry { step: number; line: string; by: 'script' | 'player' | 'rule'; rule?: string }

export interface World {
  step: number
  place: string
  /** Characters at the scene; they are the `$witnesses`. */
  present: string[]
  /** fact name -> entity -> values (a fact with one value holds a single entry). */
  facts: Record<string, Record<string, string[]>>
  /** number name -> `of` or `of|toward` -> index into the number's levels. */
  numbers: Record<string, Record<string, number>>
  memory: Record<string, MemoryRecord[]>
  log: WorldLogEntry[]
  provenance: Provenance[]
}

/**
 * A pattern for one role of the triggering action.
 * `*`: any value. `-`: the role is absent. `$self`: the reacting character. `$actor`: who did the action.
 * `$name`: binds the value under that name (an earlier binding of the same name must be equal).
 * Any other text: exactly that value as it is written in a line. An object: an action in braces.
 */
export type RolePattern = string | ActionPattern
export interface ActionPattern { verb: string; subject?: string; roles?: Record<string, RolePattern> }

export type Condition =
  /** A fact holds (or does not hold). Without `value`: the fact has some value for `of`. */
  | { kind: 'fact'; fact: string; of: string; value?: string; holds?: boolean }
  /** A number lies between two of its levels (inclusive). */
  | { kind: 'number'; number: string; of: string; toward?: string; min?: string; max?: string }
  /**
   * How many matching records the reacting character has. `same: true` counts records of the very
   * thing that just happened (the triggering action included); otherwise `event` and `args` say what
   * to count, with `_` for any argument.
   */
  | { kind: 'memory'; same?: boolean; event?: string; args?: string[]; min?: number; max?: number }

export interface Rule {
  id: string
  /** One sentence on what the rule is for. */
  note: string
  when: ActionPattern
  if: Condition[]
  /** Reactions as lines with `$self`, `$actor` and bound names; the subject is `$self`. */
  then: string[]
  created: { batch: number; patch: string }
  /** Set when a later change of the base made the rule unreadable; such a rule never fires. */
  stale?: string
}

export interface RuleSet { version: number; rules: Rule[] }

export interface Reaction { rule: string; character: string; lines: string[]; actions: Action[] }

export interface StepResult {
  reactions: Reaction[]
  /** Characters for whom rules with different reactions tied. */
  conflicts: { character: string; rules: string[] }[]
  /** Rules that matched, per character, before one was chosen. */
  matched: Record<string, string[]>
}

// ---------- questions and expectations on the rule side ----------

/** One thing a character might do next, in words and as lines. Empty `lines` means it could not be written. */
export interface ExpectedItem { words: string; lines: string[]; from: string[] }

export interface Expectation {
  /** Reactions the character has to show. */
  must: ExpectedItem[]
  /** Reactions that are fine but not required. */
  allowed: ExpectedItem[]
  /** Reactions the character must not show. */
  mustNot: ExpectedItem[]
  /** True when both predictors expected the character to do nothing. */
  nothing: boolean
}

export type Outcome = 'fits' | 'no_rule' | 'missing_must' | 'has_must_not' | 'outside'

export interface RuleCase {
  id: string
  batch: number
  origin: 'light' | 'imagined' | 'neighbour'
  /** What the question was made to look at, in the poser's or tester's words. */
  focus: string
  setting: Episode['setting']
  personas: Record<string, string>
  chars: string[]
  items: string[]
  /** The scene as it was written: every turn up to and including the step. */
  turns: Turn[]
  /** What happened before, as lines that are replayed without rules. `turn` points into `historyWords`. */
  history: { actor: string; line: string; turn?: number }[]
  /** The same in words, as the predictors read it. */
  historyWords: string[]
  /** The acting character and what it does at the step. */
  player: string
  stepLines: string[]
  stepWords: string
  npc: string
  expectation: Expectation
  /** Outcome the first time the engine met the question, with the rules of that moment. */
  first: { outcome: Outcome; rules: number; grammar: number; reaction: string[] }
  /** Held back from the proposer; used only to measure. */
  frozen: boolean
  /** For a neighbour: the patch it was written for. */
  patch?: string
  /** How many rule patches written for this question were turned down; after two it is only measured. */
  tried?: number
  /** Set each time expected reactions the base could not write at first were written later and joined the expectation. */
  revised?: { batch: number; grammar: number }[]
  stale?: boolean
}

/** What a predictor says a character does, in words. */
export interface ReactionWords { speech: string; emote: string; action: string }
export interface Prediction { copy: string; preferred?: ReactionWords; must: ReactionWords[]; mustNot: ReactionWords[]; nothing: boolean; why: string }

/** A gap report kept with a waiting question. `position` counts the scene's turns and, after them, the predictors' statements. */
export interface WaitingReport { kind: GapItem['kind']; position: number; detail: string; quote?: string }

/**
 * A rule question the base could not write in full. It is handed back to the base as gap reports
 * that are served first, and asked again once a patch for one of those reports is in force.
 */
export interface WaitingQuestion {
  id: string
  /** The batch in which it was first held up. */
  batch: number
  origin: 'light' | 'imagined'
  focus: string
  setting: Episode['setting']
  personas: Record<string, string>
  chars: string[]
  items: string[]
  /** The scene up to and including the step. */
  turns: Turn[]
  player: string
  npc: string
  /** A recorded dialogue only: the turn that really followed. */
  real?: Turn
  /**
   * What is missing. `step`: the step itself is not written the same by two annotators.
   * `expectation`: the step is written, none of the expected reactions is.
   * `partial`: the question is stored, some expected reactions are not written yet.
   */
  reason: 'step' | 'expectation' | 'partial'
  stepLines?: string[]
  history?: RuleCase['history']
  realLines?: string[]
  /** What the two predictors said, once they were asked; they are not asked twice. */
  predictions?: Prediction[]
  /** For `partial`: the stored question. */
  caseId?: string
  reports: WaitingReport[]
  /** In how many batches its reports were put to the base. */
  raised: number
  /** How often it was asked again after a patch and still could not be written in full. */
  tries: number
  /** The grammar version it was last written with. */
  grammar: number
}

export interface RulePatch {
  decision: 'rule' | 'needs_base' | 'skip'
  reason: string
  rules?: { note: string; when: ActionPattern; if?: Condition[]; then: string[] }[]
  /** Ids of existing rules the new ones replace. */
  replace?: string[]
  /** Ids of the shown questions the patch is meant to settle. */
  positive?: string[]
  /** Situations, in words, in which the new rules must not fire. */
  negative?: string[]
  expected?: string
  /** For `needs_base`: which layer falls short and what it lacks. */
  layer?: PatchLayer
  needs?: string
}

export interface RuleMetrics {
  rulesBefore: number
  rulesAfter: number
  rules: number
  /** New questions of this batch that reached the engine. */
  questions: number
  /** Share of them where the engine's reaction fell inside the expected range without any change. */
  firstPass: number | null
  outcomes: Record<Outcome, number>
  /** Steps that never reached the engine because the base could not write them. */
  blocked: number
  /** Expected reactions the base could not write. */
  unwritable: number
  /** Share of all stored questions that fit with the rules as they are at the end of the batch. */
  storedPass: number | null
  frozenPass: number | null
  /** LIGHT steps where the real next turn fell in a predictor's "must not". */
  predictorMiss: { missed: number; of: number }
  patches: { proposed: number; accepted: number; rejected: number; needsBase: number }
  neighbours: { asked: number; fit: number }
  /** Questions where the same thing was done again and the reaction was the same as before. */
  repetition: number
  conflicts: number
  /** Rules that a change of the base made unreadable in this batch. */
  invalidated: number
  /** Base gaps found because the same effect in the same situation called for different reactions. */
  sameEffectGaps: number
  /** Share of this batch's model calls spent on each layer. */
  callShare: { base: number; rule: number }
  /**
   * Questions held up by the base. `before`: waiting when the batch began. `added`: sent back in this batch.
   * `retried`: asked again after a base patch. `resolved`: of those, reached the engine or had their
   * expectation completed. `dropped`: given up. `after`: waiting at the end. Absent in batches recorded earlier.
   */
  /**
   * Questions the base could not write, or not in full. `added`: put on the list in this batch;
   * `retried`: asked again after a base patch; `entered`: reached the engine after waiting;
   * `resolved`: left the list written in full; `dropped`: given up; `after`: still waiting.
   */
  waiting?: { before: number; added: number; retried: number; entered: number; resolved: number; dropped: number; after: number }
}
