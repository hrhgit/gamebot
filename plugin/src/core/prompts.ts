// Prompts of the role agents. Each one is written for an agent that sees nothing but this
// text: it does not know the other roles, the scheduler, or how its answer is used later.

import { turnSource } from './checks.ts'
import { renderStateList, renderVerbs } from './grammar.ts'
import type { Episode, GapGroup, GapItem, Grammar, Question } from './types.ts'

export const SYSTEM = {
  annotator: 'You annotate role-play dialogue with a fixed grammar. Do the whole task yourself in one reply.',
  checker: 'You check whether statements about turns of a role-play dialogue are supported by those turns. Do the whole task yourself in one reply.',
  arbiter: 'You settle questions about scenes of a role-play dialogue on which two readers did not agree. Do the whole task yourself in one reply.',
  proposer: 'You maintain the action grammar and the reaction rules of a rule-driven game. Do the whole task yourself in one reply.',
  manager: 'You keep the work records of a growing action grammar in order. Do the whole task yourself in one reply.',
  poser: 'You write short scenes for a role-play text game. Do the whole task yourself in one reply.',
  predictor: 'You say how a character in a role-play scene reacts. Do the whole task yourself in one reply.',
  tester: 'You write variations of scenes from a role-play text game. Do the whole task yourself in one reply.',
} as const

function episodeText(episode: Episode): string {
  const characters = episode.chars.map(id => `- ${id}: ${episode.personas[id] ?? ''}`.trimEnd())
  const turns = episode.turns.map(turn => {
    const parts = [`${turn.id} ${turn.actor} | speech: "${turn.speech}"`]
    if (turn.emote) parts.push(`emote: ${turn.emote}`)
    if (turn.action) parts.push(`action: ${turn.action}`)
    return parts.join(' | ')
  })
  return [
    `Location: ${episode.setting.id} — ${episode.setting.name}. ${episode.setting.description}`,
    `Characters:\n${characters.join('\n')}`,
    `Items: ${episode.items.join(', ') || '(none listed)'}`,
    `Turns:\n${turns.join('\n')}`,
  ].join('\n\n')
}

export function annotatorPrompt(episode: Episode, grammar: Grammar, only?: string[], note?: string): string {
  const scope = only
    ? `Rewrite only the turns listed under "Turns to annotate" as structured lines; the other turns are there so that you can follow the scene.`
    : 'Rewrite every turn as structured lines.'
  const count = only ? only.length : episode.turns.length
  return `# Task: annotate role-play dialogue with a fixed grammar

You will read one short role-play episode. Each turn has an actor, a line of speech, and sometimes an emote and a physical action. ${scope} Use only the verbs, roles and values of the grammar given below.

## What the structure is for

A game engine will match rules against these lines to decide how non-player characters respond and how the world changes. No language model runs at that point, so only what is written in the structure can influence the game.

The original wording of each turn is stored next to your lines and shown to players as it is. The structure does not need to let anyone reconstruct the sentence.

## What the game tracks

The engine keeps the following, and nothing else, about the world.

${renderStateList(grammar)}

## What goes into the structure

Write a distinction into the structure only if it passes at least one of these two tests:

1. **State.** It tells of, asks about or changes something on the list above.
2. **Response.** A character who hears or sees it would plausibly respond differently because of it. A polite request versus a threat, a question versus a statement, a refusal versus an acceptance are differences of this kind.

Whatever passes neither test stays in the stored wording and is left out of the structure: filler, emphasis, style, figures of speech, small talk that has nothing to do with the game world. Do not try to preserve the full meaning of a sentence.

Who does what to whom, negation, conditions ("if you …"), and obligation or permission normally pass the tests. Keep them exact: never change who the doer is, and never add something the turn does not say.

## Outer form

- One action per line: \`<turn id> <subject>: <verb>(<role>=<value>, <role>=<value>, ...)\`
- **subject**: an entity id; see "Entity ids" below.
- **value**, one of: an entity id; a plain word listed in the grammar; a number; a quoted string \`"…"\`, only for a name, a password or other words that are themselves the thing being talked about; another complete action in braces, subject included, when the content of one action is another action; \`?\`, only inside a question, in place of what is being asked for. When a question asks who does something, \`?\` stands in place of the subject of the action in braces: \`{?: verb_three(role_x=item:c)}\`.
- Every role of a verb goes inside that verb's own parentheses. Inside braces, the closing parenthesis of the action is followed directly by the closing brace.
- A turn may have several lines, each starting with the turn id.
- If nothing in a turn passes the tests, write \`<turn id> -\`.

The shape, with placeholder names only:

\`\`\`text
E0.T01 char:a: verb_one(role_x=char:b, role_y=item:c)
E0.T02 char:b: verb_two(role_x=char:a, role_z={char:a: verb_three(role_x=item:c)})
E0.T03 -
\`\`\`

## Entity ids

An entity id has the form \`type:name\`. The game engine treats two different ids as two different things, so one entity must always get the same id.

- **Listed entities.** When a character, item or place is in the episode's lists, use its id exactly as listed. Do not make a second id for it.
- **Entities that are not listed.** Make an id:
  - type: \`char\` for one being, \`group\` for several beings spoken of together, \`item\` for a thing, \`loc\` for a place.
  - name: the noun phrase as the turn gives it, in lower case, words joined by \`_\`, without articles, demonstratives, numbers or possessive pronouns. Keep a possessor that is a noun. So \`those hills\` gives \`loc:hills\`, \`my three brothers\` gives \`group:brothers\`, \`the baker's shop\` gives \`loc:bakers_shop\`.
- **Same entity, same id.** Once you have made an id in an episode, use it every time that entity comes up again, however the later turn words it.
- **Kinds.** A sort of being or thing (a species, a trade, a rank) is not an entity. Its id is \`kind:\` and the noun in the singular: \`wolves\` gives \`kind:wolf\`.
- **Pronouns.** Never make an id from a pronoun such as \`us\`, \`them\` or \`it\`. Use the id of the entity the pronoun refers to.
- **Places.** Write the place the turn names. Use the id of the episode's location only when the turn means that location.

## The grammar is closed, and still small

- Use only the verbs listed below. Give a verb only the roles listed for it, and each role only the kind of value listed for it. Do not invent verbs, roles or plain-word values.
- The grammar is being built up step by step, and at this point it covers little. Expect many turns to contain things it cannot express. Marking those precisely is as useful as writing lines; stretching a verb over something it does not mean is an error.
- **No fit.** When a turn says or does something that passes a test and no listed verb can express it, write one line for that thing:
  \`<turn id> UNMAPPED | <label> | "<words from the turn>"\`
  - label: what cannot be written, as the act or state in its base form, with a noun when the verb alone does not say it: \`promise\`, \`be_hungry\`, \`wear_item\`, \`greet\`. Use the same label whenever you meet the same kind of thing again.
  - quoted words: the part of the turn that carries it, copied exactly from the speech, the emote or the action.
  - Things in the same turn that the grammar can express still get their own lines.
- **Near fit.** When a listed verb is what a game rule would treat in the same way, although it does not mean exactly what the turn says, you may use it and put \`~\` right after the turn id: \`E0.T05 ~ char:a: verb_one(role_x=char:b)\`. A line that says exactly what the turn says gets no mark, also when it leaves out detail that fails the two tests. When in doubt between a near fit and no fit, choose no fit.

## Writing the same thing the same way

Another annotator works on the same turns separately, and the two results are compared by what the lines do in the game, so write what the grammar makes most direct:

- Choose the most specific listed verb that fits.
- When someone says or asks something, the outer line is the act of saying or asking, and what is said is an action in braces.
- The subject of every line is the turn's actor. The engine reads a line as something its subject does at this turn. When the actor tells of what someone else did or does, that is the content of the actor's saying: write it in braces, not as a line of its own with the other entity as subject.
- Write only what the turn states. Do not add lines for what you infer from it.
- The emote and the physical action of a turn are part of the turn. Write each with a fitting verb, or mark it as no fit.
- Within a turn, write the lines for the speech first, in the order of the sentences, then the emote, then the physical action.

## Output

Reply with one fenced code block holding the lines of ${only ? `the ${count} listed turns` : `all ${count} turns`}, in order, and nothing else.

## Grammar

${renderVerbs(grammar)}

## Episode

${episodeText(episode)}
${only ? `\n## Turns to annotate\n\n${only.join(', ')}\n${note ? `\n${note}\n` : ''}` : ''}`
}

export function repairPrompt(original: string, reply: string, problems: string[]): string {
  return `${original}
## Your earlier answer

\`\`\`text
${reply.trim()}
\`\`\`

## What an automatic check found in that answer

${problems.map(problem => `- ${problem}`).join('\n')}

Correct these points and keep the rest as it is. Something the grammar cannot express is written as a "No fit" line, not with an invented verb or role. Reply with the complete corrected annotation in one fenced code block and nothing else.
`
}

function questionBlock(question: Question, label: string): string {
  return `## ${label}

Earlier turns (for reference only):
${question.context || '(this is the first turn)'}

Turn:
${question.source}

Statement: ${question.words}`
}

const JUDGING = `The statements were produced mechanically from structured records, so their wording is stiff: square brackets mark something that is said or asked about, and "As a result" lists what is taken to hold afterwards. Judge the content, not the style.

For each question answer one of:

- "yes": the turn says or does what the statement claims. Every part of the statement is supported by the turn: who acts, toward whom, what is involved, and whether it is stated, asked, done or only talked about. Use the earlier turns only to work out whom or what a pronoun or a name refers to.
- "no": some part of the statement is wrong or is not in the turn, for example a different doer or receiver, a thing the turn does not mention, a question given as a statement, something refused given as accepted, something planned or wished given as done.
- "unsure": the turn can honestly be read both ways.

A statement may say less than the turn. Detail that is left out is no reason for "no"; content that is added or changed is.

For "yes", quote the words of the turn that support the statement, copied exactly from its speech, emote or action. For "no" or "unsure", quote the words of the turn nearest to the statement, or give an empty string when there are none.`

const JUDGE_OUTPUT = `Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"answers": [{"id": "Q1", "answer": "yes", "quote": "words copied from the turn", "reason": "one short sentence"}]}
\`\`\`

Give one entry for every question id.`

export function checkerPrompt(questions: Question[]): string {
  return `# Task

Below are ${questions.length} separate questions. Each gives one turn of a role-play dialogue and one statement about that turn. Decide for each whether the turn says or does what the statement claims. The questions are independent of one another.

${JUDGING}

${JUDGE_OUTPUT}

${questions.map((question, index) => questionBlock(question, `Q${index + 1}`)).join('\n\n')}
`
}

/** The third seat reads the same questions but is asked to look for what speaks against each statement first. */
export function arbiterPrompt(questions: Question[], counter: boolean): string {
  const stance = counter
    ? `\n\nWork in this order for each question: first look for the strongest reason why the statement could be wrong about the turn (a part that is not there, a changed doer or receiver, a different kind of act). Answer "yes" only when no such reason survives a careful reading of the turn.`
    : ''
  return `# Task

Below are ${questions.length} separate questions. Each gives one turn of a role-play dialogue and one statement about that turn. Two people who read the same turn did not agree on whether this statement holds, so read closely. Decide for each whether the turn says or does what the statement claims. The questions are independent of one another.

${JUDGING}${stance}

${JUDGE_OUTPUT}

${questions.map((question, index) => questionBlock(question, `Q${index + 1}`)).join('\n\n')}
`
}

function baseOutline(grammar: Grammar): string {
  const verbs = grammar.verbs.map(verb => `- ${verb.name}(${verb.roles.map(role => role.name).join(', ')}): ${verb.meaning}`)
  const tracked = [...grammar.state.facts.map(fact => `${fact.name} (${fact.meaning})`), ...grammar.state.numbers.map(number => `${number.name} (${number.meaning})`)]
  return `Verbs:\n${verbs.join('\n')}\n\nTracked facts and numbers: ${tracked.join('; ')}`
}

function reportLine(item: GapItem, sources: Record<string, string>): string {
  const kind = {
    unmapped: 'could not be written',
    near: 'written with a verb that does not quite fit',
    structure: 'written in a way the grammar does not allow',
    light_missing: 'recorded action or emote left unwritten',
    dispute: 'readers disagreed whether this line says what the turn says',
    rule_needs: 'a reaction rule could not be written',
    blocked_step: 'two annotators wrote the turn differently',
  }[item.kind]
  return `- ${item.id} [${kind}] ${item.detail}${item.quote ? ` — words: "${item.quote}"` : ''}\n  turn ${item.turn}: ${sources[item.turn] ?? ''}`
}

export function triagePrompt(grammar: Grammar, items: GapItem[], sources: Record<string, string>, pending: GapGroup[]): string {
  return `# Task

A grammar for writing role-play turns as structured actions is being built up step by step. Annotators worked with the grammar as it is now and reported where it fell short. Sort the reports into groups, one group for each missing thing, so that each group can be dealt with by one addition to the grammar.

## The grammar now

${baseOutline(grammar)}

## Kinds of report

- could not be written: the annotator found no verb for something in the turn. The report gives the annotator's label and the words of the turn.
- written with a verb that does not quite fit: the report gives the line that was written.
- written in a way the grammar does not allow: the report gives the line and what is wrong with it.
- recorded action or emote left unwritten: the turn has a physical action or an emote that no line covers.
- readers disagreed: the report gives a line about which readers could not agree.
- two annotators wrote the turn differently: both wrote the turn completely, but their lines do different things, or a reader found that a line does not say what the turn says. The report gives the lines. A verb's meaning or effect is unclear, or two verbs overlap.
- a reaction rule could not be written: rules that decide how characters react are written on top of the grammar. The report says what such a rule would have needed and did not find: something that is not tracked, a missing verb or role, or a verb that changes or records too little.

## How to group

- Put two reports into the same group only when one new verb, one new role or one newly tracked fact or number would cover both. Different labels often mean the same thing ("greet" and "say_hello"); the same label can hide different things.
- For each group give:
  - "title": the missing thing in a few words, such as "promising to do something" or "saying where something is".
  - "layer": "grammar" when a verb or role is missing; "list" when what is said concerns a state the game does not track yet; "effects" when the verb exists but what it is taken to do is wrong or unclear.
  - "items": the report ids.
  - "note": one sentence on what the reports have in common.
- Open groups from earlier rounds are listed below with their ids. When reports belong to one of them, use its id in "id" and repeat its title; for a new group set "id" to null.
- Reports that need no addition (the grammar can already write the turn, or the report is a slip of the annotator, or the content is small talk that does not concern the game world) go into one group titled "none".
- Every report id appears in exactly one group.

## Open groups from earlier rounds

${pending.length ? pending.map(group => `- ${group.id}: ${group.title} (${group.layer}) — ${group.note}`).join('\n') : '(none)'}

## Reports

${items.map(item => reportLine(item, sources)).join('\n')}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"groups": [{"id": null, "title": "…", "layer": "grammar", "items": ["R1", "R2"], "note": "…"}]}
\`\`\`
`
}

const ENTRY_FORMATS = `### A line

\`<subject>: <verb>(<role>=<value>, ...)\`. The subject is an entity id (\`char:\`, \`group:\`, \`item:\`, \`loc:\` plus a name in lower case with \`_\`). A value is an entity id, a kind id (\`kind:wolf\`), a plain word listed for the role, a number, a quoted string, another complete action in braces, or \`?\` inside a question for what is asked; inside a question \`?\` may also stand as the subject of an action in braces (\`{?: give(to=char:a, thing=item:c)}\` asks who gives).

### The list (what the engine tracks)

\`\`\`json
{"name": "location", "shape": "one", "of": "a character, group or item", "value": "a place", "meaning": "where it is"}
{"name": "trust", "of": "a character", "toward": true, "levels": ["none", "low", "middle", "high"], "meaning": "how far it relies on someone"}
\`\`\`

A fact has "shape": "one" (a single value at a time) or "many" (a set of values). A number has ordered "levels", lowest first, and "toward": true when it is held toward someone or something.

### A role

\`\`\`json
{"name": "thing", "meaning": "the thing acted on", "kinds": ["item"]}
{"name": "manner", "meaning": "how it is asked", "kinds": ["word"], "words": ["polite", "rude"]}
\`\`\`

"kinds" lists what values the role takes: "char", "group", "item", "loc", "kind", "word", "number", "string", "action". A role that takes "word" must list its words.

### A verb, with its effect

\`\`\`json
{
  "name": "give",
  "meaning": "Hand over to someone a thing one has.",
  "roles": [{"name": "to", "required": true}, {"name": "thing", "required": true}],
  "says": "{subject} gives {thing} to {to}",
  "effect": {
    "changes": [{"op": "set", "target": "holder", "of": "$thing", "value": "$to"}],
    "event": {"name": "give", "args": ["$subject", "$thing", "$to"]},
    "memory": ["$subject", "$to", "$witnesses"]
  }
}
\`\`\`

- "says" is a sentence pattern used to show a line to human readers. It must contain {subject} and every role; put the part for an optional role in square brackets, as in "{subject} asks {to}[ for {thing}]".
- "question": true marks a verb inside whose content \`?\` may stand. Readers are shown \`?\` under \`ask\` as "who or what (this is what is being asked)" and under any other such verb as "someone / something (the turn does not say which)"; give a verb this mark only when one of these two readings is what you mean, and say in its "meaning" which.
- "changes" lists what a line with this verb changes on the list. Each change has "op", "target" (a fact or number on the list), "of" and "value":
  - "set": a fact with one value gets the value. "add": the value joins a fact with many values. "remove": the value no longer holds for the fact.
  - "shift": a number moves one level; "value" is "up" or "down". "level": a number is put at a level; "value" is a level word or a role.
  - "toward" is added for a number held toward someone.
  - "of", "value" and "toward" are either a literal word or a reference: "$subject", or "$" and a role name. A role whose value is an action in braces counts as a claim: what that action would change and record.
  - "when" makes a change conditional on a role: {"role": "manner", "equals": "rude"} or {"role": "thing", "present": true}. A change that refers to a role the line does not have is skipped.
- "event" says what is recorded as having happened: a name and the arguments in a fixed order. Use null for a verb that states how things are (where something is, who has something) and is not itself something that happens; such a verb needs at least one change.
- "memory" lists who keeps a record of the event: "$subject", roles, and "$witnesses" for everyone present.
- Every role of the verb must be referred to in a change or in the event arguments. A role that appears in neither could never matter and is rejected.
- Do not write to the fact "happened"; the event does that.`

export function proposerPrompt(grammar: Grammar, group: GapGroup, sources: Record<string, string>, contexts: Record<string, string>, others: GapGroup[], layer?: 'list'): string {
  const turns = [...new Set(group.items.map(item => item.turn))]
  const listOnly = layer === 'list'
  return `# Task

You maintain the base of a game in which characters respond by rules, without a language model. Everything a player or character does reaches the rules as a structured line; whatever a line cannot express, no rule can respond to. Annotators rewrite role-play dialogue into such lines to find out what the base cannot express yet. They reported the gap described under "The gap". Decide what the base needs, and when it needs a change, write one patch.

## How the base is organised

The base has three layers:

1. **The list**: the facts and numbers the engine tracks about the world. Nothing else exists for the rules.
2. **The grammar**: the verbs and their roles.
3. **The effect table**: for every verb, what a line with it changes on the list, what it records as having happened, and who remembers it.

Two tests decide whether a distinction belongs in the base:

1. **State.** It tells of, asks about or changes something the engine tracks, or should track.
2. **Response.** A character who hears or sees it would plausibly respond differently because of it.

What passes neither test (filler, style, small talk unrelated to the game world) stays out.

Lines are compared by what they do, not by how they are written: two lines are the same when their changes, event and memory are equal. So a second verb with the same effect as an existing one adds nothing, and two acts that a character would respond to differently must get different effects.

## Entry formats

${ENTRY_FORMATS}

## Your decision

Answer with one of:

- **"patch"**: the base needs a change. A patch touches one layer:
  ${listOnly ? '- "list": add facts or numbers ("add_facts", "add_numbers"). In this task only a list patch is wanted.' : `- "grammar": add verbs, each with its effect ("add_verbs"), and roles ("add_roles"). You may also give an existing verb a further optional role ("add_verb_roles"); then rewrite that verb's effect under "set_effects" so that the role is used.
  - "effects": rewrite the effect of existing verbs ("set_effects"), when a verb exists but what it does is wrong or too coarse.
  - "list": add facts or numbers ("add_facts", "add_numbers").`}
${listOnly ? '' : `- **"needs_list"**: the gap calls for a verb whose effect must change a fact or number that is not on the list yet. Describe in "needs" what has to be tracked. The list is then extended first and you are asked again.
`}- **"covered"**: the base as it is can already write these turns. Give the lines in "lines".
- **"out_of_scope"**: what was reported passes neither test, or the reports are slips of the annotators.

## What a patch contains

- "changes": the entries, in the formats above.
- "positive": at least two examples of sentences the patch makes writable, at least one of them taken from the reported turns. Each has "text" (the words the actor speaks), "actor" (an entity id) and "lines" (complete lines with the actor as subject, written with the patched base). A reader who sees only the example must be able to find in it everything the lines say. An example taken from a reported turn is read together with that turn and the turns before it; copy its "text" from the speech exactly. An example you make up is read on its own: give "to" (the entity id of who is spoken to) and let the spoken words name everything the lines mention. When a line is about an expression the actor shows or a physical act the actor carries out, add "emote" (such as "frown") or "action" (such as "get spear"), in the way the reported turns give them; the spoken words alone do not show it.${listOnly ? ' For a list patch, give the sentences and leave "lines" empty.' : ''}
- "negative": at least one sentence that looks similar but must not be written with the new entry: "text", "actor", "to", "emote" or "action" when needed as above, "wrong" (the tempting line), "right" (the line it should be, when the base has one) and "why".
- "expected": one sentence on which reports the patch settles.
- "also_covers": ids of other open gaps that the same patch settles, when there are any.

## How to choose the change

- Make the smallest addition that covers the kind of act, not one verb per wording. When two acts differ in one detail, prefer one verb with a role for that detail over two verbs.
- Use an existing role when its meaning and value kinds fit; add a role only when none does.
- A rule cannot look inside a quoted string. Let a role take "string" only for a name, a password or other words that are themselves the thing talked about. An idea, a proposal or a claim that is rejected, accepted or talked about is an action in braces; a thing is an entity id.
- A verb that states how things are has "event": null and a change that sets the fact; inside the content of saying or asking it is the thing said or asked.
- Names are lower case words joined by "_".

## The base now

\`\`\`json
${JSON.stringify({ list: grammar.state, roles: grammar.roles, verbs: grammar.verbs.map(verb => ({ name: verb.name, meaning: verb.meaning, roles: verb.roles, ...(verb.question ? { question: true } : {}), says: verb.says, effect: grammar.effects[verb.name] })) }, null, 1)}
\`\`\`

## The gap

${group.id}: ${group.title}
${group.note}

Reports:
${group.items.map(item => reportLine(item, sources)).join('\n')}

The reported turns with the turns before them:
${turns.map(turn => `- ${turn}\n  earlier: ${(contexts[turn] || '(first turn)').replaceAll('\n', '\n           ')}\n  turn: ${sources[turn] ?? ''}`).join('\n')}

## Other open gaps

These are handled separately. Do not design for them here; list an id under "also_covers" only when your patch settles it as it stands.

${others.length ? others.map(other => `- ${other.id}: ${other.title}`).join('\n') : '(none)'}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{
  "decision": "patch",
  "reason": "why this decision, in one or two sentences",
  "layer": "grammar",
  "changes": {"add_roles": [], "add_verbs": []},
  "positive": [{"text": "…", "actor": "char:…", "lines": ["char:…: verb(role=…)"]}],
  "negative": [{"text": "…", "actor": "char:…", "wrong": "char:…: verb(role=…)", "right": "", "why": "…"}],
  "expected": "…",
  "also_covers": []
}
\`\`\`

For "needs_list" give "decision", "reason" and "needs"; for "covered" give "decision", "reason" and "lines"; for "out_of_scope" give "decision" and "reason".
`
}

export function proposerRepairPrompt(original: string, reply: string, errors: string[]): string {
  return `${original}
## Your earlier answer

\`\`\`json
${reply.trim()}
\`\`\`

## What an automatic check found in that answer

${errors.map(error => `- ${error}`).join('\n')}

Correct these points. Reply with the complete corrected JSON object in a fenced code block and nothing else.
`
}

export interface UsageRow { name: string; uses: number; lastBatch: number; inCases: number }

export function managerPrompt(grammar: Grammar, verbs: UsageRow[], batches: number): string {
  return `# Task

An action grammar for a rule-driven game has been growing for ${batches} rounds of annotation. Below are its verbs with what each does, how often annotators used each, and the round it was last used in. Point out verbs that should be merged or removed, so that the grammar stays small and each kind of act has one way of being written.

- **Merge**: two verbs that do the same thing in the game, so that a rule could never tell them apart. Name the one to keep and the one to drop.
- **Remove**: a verb that has not been used for several rounds and that no stored example relies on.

Propose only what the table supports. An empty list is a valid answer.

## Verbs

${grammar.verbs.map(verb => {
    const row = verbs.find(item => item.name === verb.name)
    return `- ${verb.name}(${verb.roles.map(role => role.name).join(', ')}): ${verb.meaning}\n  effect: ${JSON.stringify(grammar.effects[verb.name])}\n  used ${row?.uses ?? 0} times, last in round ${row?.lastBatch ?? 0}; stored examples relying on it: ${row?.inCases ?? 0}`
  }).join('\n')}

## Output

Reply with one JSON object in a fenced code block and nothing else:

\`\`\`json
{"merge": [{"keep": "verb_a", "drop": "verb_b", "why": "…"}], "remove": [{"verb": "verb_c", "why": "…"}]}
\`\`\`
`
}

export { turnSource }
