// 旁白人称：说话的人在她/它表里，旁白第一个字就得是那个字。
//
// r5（Ifb5b3323 / Ied6d79dc）：「不知道」的第二遍把所有人都写成「（他没有接你这句话。）」，
// 小蒂、莉、药婆、湖底那个都成了「他」。b1 之前也报过同一件事。
// 表和菜单用同一张（grammar/talk.json 的 pronouns），所以这里只认那张表——
// 各分支别再各写一份人称。
//
// 判据（很窄，但两头都验）：
//   规则的 who 是一个在她/它表里的人，正文**开头**（可带一个「（」）是「他」→ 红。
//   除非这个 id 在 ALLOW 里，并且写清「这个他指的是谁」——那才是真的第三人称。
//
//   node checks/a1-pronoun.mjs
//
// 红的时候：改 tools/gen-self-pronoun.mjs 的族（生成物），或者把旁白改成她/它；
// 真是别人，就加进 ALLOW 并写明是谁。

import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const talk = JSON.parse(readFileSync(join(root, 'grammar/talk.json'), 'utf8'))
const she = new Set(talk.pronouns?.she ?? [])
const it = new Set(talk.pronouns?.it ?? [])
const pron = id => it.has(id) ? '它' : she.has(id) ? '她' : '他'

// 正文第一个「他」说的确实是别人：写清是谁。
const ALLOW = {
  after_king_wakes_queen: '国王（王后在说他）',
  after_walked_away_queen: '国王（王后在说他）',
  queen_denies_what_she_knows: '国王（王后在说他最后一句话）',
  innkeeper_asks_about_her_husband: '她男人（玛尔塔在说他）',
  'line_innkeeper_说到丈夫_771': '她男人（玛尔塔在说他）',
  lake_spirit_answers_in_barter: '埃德（湖底那个在说陆上的人）',
  lake_girl_still_wants_to_rest: '她爹（女孩在说爹）',
  voice_lake_girl_know: '她爹（女孩在说爹）',
  knows_smith_about_leaving_today: '老周（铁匠在说他卖了锄头）',
  maid_says_what_loren_wants_in_particular: '洛恩（莉在说他要什么）',
  marta_says_he_paid_for_the_cart: '老周（玛尔塔在说他来还车钱）',
  per_secret_lake_girl_keeper_gift: '她爹/守湖人（女孩在说他）',
  knows_lake_spirit_about_lake_bargain: '埃德（湖底那个在说陆上的人）',
  knows_queen_about_kings_last_words: '国王（王后在说他最后一句话）',
  voice_lake_girl_know: '她爹（女孩在说爹）',
}

// 能不能挑出来：一条规则，一个说法。返回问题描述或 null。
const inspect = (rule, where) => {
  const who = String(rule.who ?? '')
  if (!who.startsWith('char:') || who.includes('|')) return null
  const p = pron(who)
  if (p === '他') return null
  const bad = []
  for (const step of rule.then ?? []) {
    const text = String(step.text ?? '')
    if (/^[（(]?他/.test(text) && !ALLOW[rule.id]) bad.push(text.slice(0, 46))
  }
  if (!bad.length) return null
  return `${where} · ${rule.id} · who=${who}（应为「${p}」）· ${bad[0]}`
}

// ---- 两头都验：假的必须红，真的必须安静 ----
const prove = () => {
  const cases = [
    [{ id: 'prove_bad', who: 'char:child_ti', then: [{ text: '（他没有接你这句话。）' }] }, true],
    [{ id: 'prove_good', who: 'char:child_ti', then: [{ text: '（她没有接你这句话。）' }] }, false],
    [{ id: 'after_king_wakes_queen', who: 'char:queen', then: [{ text: '他醒了。' }] }, false],
    [{ id: 'prove_third_party_mid_text', who: 'char:child_ti', then: [{ text: '我爹知道，可他不出门。' }] }, false],
    [{ id: 'prove_it', who: 'char:bridge_troll', then: [{ text: '（他站起来了。）' }] }, true],
  ]
  const wrong = []
  for (const [rule, shouldBeBad] of cases) {
    const bad = Boolean(inspect(rule, 'self-test'))
    if (bad !== shouldBeBad) wrong.push(`${rule.id} 应${shouldBeBad ? '红' : '安静'}，实际${bad ? '红' : '安静'}`)
  }
  return wrong
}

const problems = []
const selfTest = prove()
if (selfTest.length) problems.push(...selfTest.map(one => `自检 · ${one}`))

let scanned = 0
for (const file of readdirSync(join(root, 'rules')).filter(name => name.endsWith('.json'))) {
  let doc
  try { doc = JSON.parse(readFileSync(join(root, 'rules', file), 'utf8')) } catch { continue }
  const rules = Array.isArray(doc) ? doc : (doc.rules ?? [])
  for (const rule of rules) {
    scanned++
    const problem = inspect(rule, file)
    if (problem) problems.push(problem)
  }
}

// 表本身不能漏掉世界里的人：一个活人既不在 she 也不在 it，就默认「他」——
// 这条不红，只把名字报出来，省得新加的姑娘一路被叫成「他」也没人发现。
const people = JSON.parse(readFileSync(join(root, 'content/people.json'), 'utf8'))
const peopleList = Array.isArray(people) ? people : (people.characters ?? people.people ?? [])
const unnamed = peopleList
  .map(person => String(person.id ?? ''))
  .filter(id => id.startsWith('char:') && !she.has(id) && !it.has(id))
  .map(id => id.replace('char:', ''))

if (problems.length) {
  console.log(`人称：扫了 ${scanned} 条规则，${problems.length} 个问题。`)
  for (const problem of problems) console.log('· ' + problem)
  process.exit(1)
}
console.log(`人称：扫了 ${scanned} 条规则，0 问题（她 ${she.size}、它 ${it.size}；另有 ${unnamed.length} 个人按「他」计）。`)
