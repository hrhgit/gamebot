// Prompts of the agents that work on rules. As in prompts.ts, each is written for an agent that
// sees nothing but this text.

import type { Grammar, Outcome, Rule } from './types.ts'

/** A scene as its readers get it: in the stored wording, never as structured lines. */
export interface SceneWords {
  place: string
  characters: { id: string; persona: string }[]
  items: string[]
  /** Turns before the last one, oldest first. */
  before: string[]
  /** The last turn: what the acting character says and does now. */
  step: string
}

function sceneText(scene: SceneWords): string {
  return [
    `Place: ${scene.place}`,
    `Characters:\n${scene.characters.map(character => `- ${character.id}: ${character.persona}`.trimEnd()).join('\n')}`,
    `Things at hand: ${scene.items.join(', ') || '(none listed)'}`,
    `What has happened so far:\n${scene.before.length ? scene.before.map((turn, index) => `${index + 1}. ${turn}`).join('\n') : '(nothing yet; the scene starts with the turn below)'}`,
    `What happens now:\n${scene.step}`,
  ].join('\n\n')
}

const TURN_FIELDS = `"speech" (the words spoken, one or two plain sentences that say directly what is meant, or ""), "emote" (an expression or gesture in one word, such as "nod" or "frown", or "") and "action" (a physical act in short form, such as "give coin to beggar", "get spear" or "go to cellar", or "")`

export function poserPrompt(count: number, grammar: Grammar, earlier: string[]): string {
  return `# Task

Write ${count} short scene${count === 1 ? '' : 's'} for a role-play text game set in a medieval fantasy world. In the game the player's character meets other characters, and those characters react by fixed rules, not through a writer. The scenes are used to find out where the rules react badly. So each scene ends at a moment where the fitting reaction of the other character cannot be told from the last act alone but depends on the circumstances: what was said or done earlier in the scene, who holds what, whether something is asked for the first time or once again, whether a promise was kept, what the character is like.

## Form of a scene

- Two characters. The first one you list is the player's character; the second is the one whose reaction will be looked at later. Give each a name of one or two words and a "persona": two sentences on who it is and what it wants.
- A place with a one-sentence description, and zero to three things at hand ("items", each a noun of one or two words).
- Three to five turns, the two characters taking turns. A turn has "actor" (the name of the character), ${TURN_FIELDS}.
- The last turn belongs to the player's character. Do not write the other character's reaction to it.
- The game has to be able to take in the last turn. It can take in the kinds of act listed under "Acts the game can take in". Make the last turn one clear act of one of those kinds, said plainly, with nothing else in it. The earlier turns are free.
- "focus": one sentence naming the circumstance that the fitting reaction depends on in this scene.

## Variety

Make the scenes differ from one another in the kind of act they end with and in the circumstance that matters. Do not repeat what the scenes listed under "Already written" look at.

## Acts the game can take in

${grammar.verbs.map(verb => `- ${verb.name}: ${verb.meaning}`).join('\n')}

## Already written

${earlier.length ? earlier.map(focus => `- ${focus}`).join('\n') : '(none yet)'}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"scenes": [{"focus": "…", "place": {"name": "…", "description": "…"}, "characters": [{"name": "…", "persona": "…"}, {"name": "…", "persona": "…"}], "items": ["…"], "turns": [{"actor": "…", "speech": "…", "emote": "", "action": ""}]}]}
\`\`\`
`
}

export function predictorPrompt(scene: SceneWords, npc: string): string {
  return `# Task

Below is a short scene from a role-play text game set in a medieval fantasy world. Read it, then say how ${npc} reacts to the last thing that happens in it.

Put yourself in the place of ${npc}: what it is like, what it has seen and heard in this scene, and what it wants. Go by what a person who plays this character well would do, not by what would suit the other character best.

## What to give

1. "preferred": the one reaction you find most fitting, as a turn of ${npc} with three fields: ${TURN_FIELDS}.
2. "must": what every fitting reaction has to contain, whatever else it contains. At most two entries. Each entry is one single act, written as a small turn with the same three fields, of which only the one that carries the act is filled in. Leave the list empty when quite different reactions would be equally fitting.
3. "must_not": acts that would be wrong for ${npc} at this point, because they are out of character or because they ignore something that has happened in the scene. At most two entries, each one single act written as above. Give the ones a careless writer would most likely fall for, such as reacting as if something were happening for the first time when it is not.
4. "nothing": true when the fitting reaction is that ${npc} says and does nothing at all. Then leave the other three empty.
5. "why": one sentence on what in the scene your answer rests on.

Write every "speech" as the words ${npc} would say. Explanations go into "why" only.

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"preferred": {"speech": "…", "emote": "", "action": ""}, "must": [{"speech": "…", "emote": "", "action": ""}], "must_not": [{"speech": "", "emote": "", "action": "…"}], "nothing": false, "why": "…"}
\`\`\`

## The scene

${sceneText(scene)}
`
}

/** Shown to an annotator with a list of possible next turns that do not follow one another. */
export function alternativesNote(npc: string, after: string, ids: string[]): string {
  return `The turns ${ids.join(', ')} do not follow one another. Each of them is one possible next turn of ${npc}, coming directly after turn ${after}. Read each of them on its own, as if the others were not there.`
}

export interface FittingQuestion { scene: SceneWords; npc: string; reaction: string }

/** For the three seats: is this a fitting thing for the character to do? The third seat looks for what speaks against it first. */
export function fittingPrompt(questions: FittingQuestion[], counter: boolean): string {
  const stance = counter
    ? `\n\nWork in this order for each question: first look for the strongest reason why the act would be wrong for the character at this point. Answer "yes" only when no such reason survives a careful reading of the scene.`
    : ''
  return `# Task

Below are ${questions.length} separate question${questions.length === 1 ? '' : 's'}. Each gives a short scene from a role-play text game, one character in it, and one thing that character might do next. Two readers of the scene did not agree: one found it a fitting thing for the character to do, the other found it wrong for the character. Decide for each question. The questions are independent of one another.

- "yes": it is a fitting thing for this character to do at this point, given what the character is like and what has happened in the scene.
- "no": it is wrong for the character here: out of character, or it ignores something that has happened in the scene.
- "unsure": both readings are honest.

A fitting act need not be the only fitting one, and need not be the best one.${stance}

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"answers": [{"id": "Q1", "answer": "yes", "reason": "one short sentence"}]}
\`\`\`

Give one entry for every question id.

${questions.map((question, index) => `## Q${index + 1}

${sceneText(question.scene)}

Character: ${question.npc}

What it might do next: ${question.reaction}`).join('\n\n')}
`
}

export function testerPrompt(scene: SceneWords, player: string, npc: string, reaction: string): string {
  return `# Task

Below is a short scene from a role-play text game, and what ${npc} does in reply to its last turn. Write two variations of the scene. They are used to find out whether the way this reply is decided still holds when the scene changes.

1. "same": change things that should make no difference to how ${npc} reacts, such as another thing of the same sort, other wording, or other small talk before, so that the reply below would still be fitting.
2. "different": keep the scene looking much alike, but change one circumstance so that the reply below would no longer be fitting. For example: the same thing has already happened once in this scene; the thing asked for is no longer with the one who is asked; something was promised or refused earlier; the last act is meant differently.

## Form of a variation

- A complete scene with the same place and the same two characters. Use the characters' ids exactly as listed.
- Three to five turns, the two characters taking turns. A turn has "actor" (a character id), ${TURN_FIELDS}.
- The last turn belongs to ${player} and is one clear act, said plainly. Do not write the reaction of ${npc} to it.
- "items": the things at hand in your variation, each a noun of one or two words.
- "what_changed": one sentence on what you changed and why it should, or should not, change the reaction.

## The scene

${sceneText(scene)}

## What ${npc} does in reply

${reaction || '(nothing)'}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"variations": [{"kind": "same", "what_changed": "…", "items": ["…"], "turns": [{"actor": "char:…", "speech": "…", "emote": "", "action": ""}]}, {"kind": "different", "what_changed": "…", "items": ["…"], "turns": []}]}
\`\`\`
`
}

const RULE_FORMAT = `\`\`\`json
{
  "note": "say where one is going when asked, but only the first time",
  "when": {"verb": "ask", "roles": {"to": "$self", "content": {"verb": "go", "subject": "$self", "roles": {"place": "?"}}}},
  "if": [
    {"kind": "memory", "same": true, "max": 1},
    {"kind": "fact", "fact": "location", "of": "$self", "value": "loc:gate", "holds": false}
  ],
  "then": ["$self: tell(to=$actor, content={$self: go(place=loc:gate)})"]
}
\`\`\`

- "when" is the action reacted to: its "verb", and under "roles" a pattern for each role that matters. Roles you do not name are not looked at. "subject" may be left out; whoever did the action is then available as \`$actor\`. A pattern is one of:
  - \`$self\`: the character that reacts. \`$actor\`: whoever did the action.
  - \`$\` and a name of your choice, such as \`$thing\`: any value; it is kept under that name for the conditions and the reaction. The same name used twice means the two values must be equal.
  - \`*\`: any value. \`-\`: the role must be absent.
  - any other text: exactly this value as it stands in a line, such as \`item:key\`, \`polite\` or \`?\`.
  - an object with "verb", optionally "subject", and "roles": for a role whose value is an action in braces.
  Every role the action has is also available under its own name, so \`$thing\` stands for the value of the role \`thing\` even when "when" does not name it.
- "if" lists conditions; all of them must hold for the rule to answer. It may be empty.
  - A fact: \`{"kind": "fact", "fact": "holder", "of": "$thing", "value": "$self"}\`. Without "value" it asks whether the fact has any value. With "holds": false the fact must not hold.
  - A number: \`{"kind": "number", "number": "<name>", "of": "$self", "toward": "$actor", "min": "<level>", "max": "<level>"}\`; "toward" only for a number held toward someone; "min" and "max" are level words and either may be left out.
  - Memory of this very action: \`{"kind": "memory", "same": true, "max": 1}\` counts how often the reacting character has a record of the same doer doing the same thing with the same parts, the present time included. "max": 1 means this is the first time; "min": 2 means it has happened before.
  - Memory of something else: \`{"kind": "memory", "event": "give", "args": ["$actor", "_", "$self"], "min": 1}\` counts records of the event with that name whose arguments, in the order the effect table gives them, match; \`_\` stands for any.
- "then" lists one or more lines the character does in reply. The subject of each is \`$self\`. Values may be \`$self\`, \`$actor\`, names bound in "when", role names of the action, or fixed values.`

export const FINDING: Record<Outcome, string> = {
  fits: 'the reaction is as expected',
  no_rule: 'no rule answered, so the character did nothing',
  missing_must: 'the reaction lacks something it has to contain',
  has_must_not: 'the reaction contains something it must not contain',
  outside: 'the reaction is none of the fitting ones',
}

export interface RuleSituation {
  id: string
  place: string
  npc: string
  persona: string
  player: string
  /** Earlier turns: the stored wording, and the lines the engine replayed for them. */
  before: { words: string; lines: string[] }[]
  /** Facts, numbers and the character's memory just before the action. */
  state: string
  stepWords: string
  stepLines: string[]
  reaction: string[]
  matched: string[]
  outcome: Outcome
  must: { words: string; lines: string[] }[]
  allowed: { words: string; lines: string[] }[]
  mustNot: { words: string; lines: string[] }[]
  nothing: boolean
}

function expectedList(items: { words: string; lines: string[] }[]): string {
  return items.length ? items.map(item => `  - ${item.words}\n    as lines: ${item.lines.join(' ; ')}`).join('\n') : '  (none)'
}

function situationText(situation: RuleSituation): string {
  const before = situation.before.length
    ? situation.before.map((turn, index) => `  ${index + 1}. ${turn.words}\n     as lines: ${turn.lines.join(' ; ') || '(nothing the game could take in)'}`).join('\n')
    : '  (nothing; the scene starts with the action)'
  return `### ${situation.id}

Place: ${situation.place}
Acting character: ${situation.player}
Reacting character: ${situation.npc} — ${situation.persona}

Before the action:
${before}

Tracked state just before the action:
${situation.state.replaceAll('\n', '\n  ').replace(/^/, '  ')}

The action: ${situation.stepWords}
  as lines: ${situation.stepLines.join(' ; ')}

What came out: ${situation.reaction.length ? situation.reaction.join(' ; ') : '(nothing)'}${situation.matched.length ? `\n  rules that matched: ${situation.matched.join(', ')}` : ''}
Finding: ${FINDING[situation.outcome]}

Expected of ${situation.npc}:
- must contain:
${expectedList(situation.must)}
- also fitting:
${expectedList(situation.allowed)}
- must not contain:
${expectedList(situation.mustNot)}${situation.nothing ? '\n- readers expected the character to do nothing here' : ''}`
}

export function ruleProposerPrompt(grammar: Grammar, rules: Rule[], situations: RuleSituation[]): string {
  return `# Task

You maintain the rules of a game in which characters react without a language model. A program, the engine, takes every action as a structured line, changes the tracked state by a fixed table, and then looks for a rule that says how each character who perceived the action reacts. Below are situations in which what came out is not what careful readers of the scene expected. Decide what is needed, and when rules can settle it, write them.

## How the engine works

1. An action is a line \`<subject>: <verb>(<role>=<value>, ...)\`. The effect table says, for its verb, what the line changes among the tracked facts and numbers, what is recorded as having happened, and who keeps a record of that in memory.
2. Every character who perceived the action is matched against the rules: those who keep a record of it, or everyone present when the verb records nothing. A rule answers for a character when its pattern fits the action and all its conditions hold for that character. When several rules fit, the one with the most fixed parts and conditions answers; among equally narrow ones, the oldest.
3. The reaction of the rule is made of lines as well. They take effect like any other action, and other characters may react to them in turn. A character reacts at most once to one action of the player's character.

A rule can look at the action, the tracked facts and numbers, and the reacting character's memory. It cannot look at the wording of a turn, and it knows what a character is like only as far as a tracked fact or number says so.

## Format of a rule

${RULE_FORMAT}

## Your decision

Answer with one of:

- **"rule"**: rules can settle these situations. Give them under "rules". Under "replace" list the ids of existing rules that your rules take the place of; leave the others as they are.
- **"needs_base"**: the fitting reaction depends on something a rule cannot look at or cannot do: a fact or number that is not tracked, a verb or role that is missing, or an effect that changes or records too little. Give "layer" ("list" for something to track, "grammar" for a verb or role, "effects" for what a verb does) and say in "needs" what is missing.
- **"skip"**: the expectations shown cannot be met by any rule, for example because they contradict one another.

## How to write rules

- A rule is about a kind of situation, not about these scenes. Use \`$self\`, \`$actor\` and bound names in place of the ids of the characters and things in the situations, unless the reaction belongs to that one character or thing alone.
- When the same action calls for different reactions in different situations, the difference has to be found in the conditions: a fact, a number, or what the character remembers. Write one rule for each case, and give the special case the extra condition.
- The reaction has to contain everything listed under "must contain" for the situations it is written for, and nothing listed under "must not contain". The expected acts are given as lines; build "then" from them, with ids replaced as above.
- Write no rule for a situation in which the character is expected to do nothing; when an existing rule answers there, narrow or replace that rule.
- Write as few rules as settle the situations.

## What a "rule" answer contains

- "rules": the rules, in the format above, each with a "note" of one sentence.
- "replace": ids of existing rules that are replaced, or an empty list.
- "positive": the ids of the situations below that your rules settle.
- "negative": one or two situations, described in a sentence each, that look alike but in which your rules must not answer.
- "expected": one sentence on what will be different once the rules are in.

## The base

Tracked facts and numbers:

\`\`\`json
${JSON.stringify(grammar.state, null, 1)}
\`\`\`

Verbs, their roles, and the effect table:

\`\`\`json
${JSON.stringify(grammar.verbs.map(verb => ({ name: verb.name, meaning: verb.meaning, roles: verb.roles.map(role => ({ ...role, ...(grammar.roles.find(item => item.name === role.name) ?? {}) })), effect: grammar.effects[verb.name] })), null, 1)}
\`\`\`

## Rules that now react to the same kind of action

${rules.length ? `\`\`\`json\n${JSON.stringify(rules.map(rule => ({ id: rule.id, note: rule.note, when: rule.when, if: rule.if, then: rule.then })), null, 1)}\n\`\`\`` : '(none)'}

## The situations

${situations.map(situationText).join('\n\n')}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{
  "decision": "rule",
  "reason": "why this decision, in one or two sentences",
  "rules": [{"note": "…", "when": {"verb": "…", "roles": {"to": "$self"}}, "if": [], "then": ["$self: …"]}],
  "replace": [],
  "positive": ["${situations[0]?.id ?? 'S1'}"],
  "negative": ["…"],
  "expected": "…"
}
\`\`\`

For "needs_base" give "decision", "reason", "layer" and "needs"; for "skip" give "decision" and "reason".
`
}
