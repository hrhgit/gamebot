
/*
  a24 · 南塘：栏里少的不是狼
  两处地方、四条收场（亲手了结 / 喂 / 告知 / 走开）、世界自己往下走的三段。
  所有路线都从 records/starts/ 的登记起点重放，不在检查里写死动作以外的状态。
*/
import { readFileSync } from 'node:fs'
import { openGame, openRegistered, walk } from './kit/index.mjs'

const problems = []
const ok = (cond, label) => { if (!cond) problems.push(label) }
const api = await openGame()

const run = async (startId, actions, label) =>
  (await walk(api, (await openRegistered(api, startId)).position, actions, label)).position
const at = async (startId) => (await openRegistered(api, startId)).position
const has = (p, id) => p.menu.choices.some(row => row.id === id)
const facts = p => p.menu.audit.view.facts
const numbers = p => p.menu.audit.view.numbers
const holders = p => p.menu.audit.view.holders
const said = p => (p.record?.voices ?? []).map(v => v.text ?? '').join(' ')
const here = p => p.record?.text ?? ''
const moved = p => (p.record?.changes ?? []).join(' | ')

// ── 1. 到场：三天路、栏门朝北、鲁五先开口
const entry = await at('south-tang-entry')
ok(/栏门朝北/.test(here(entry)), '到场正文没有交代栏门朝北')
ok(/三天/.test(here(entry)), '三天路没有写在到场正文里')
ok(has(entry, 'open:char:lu_wu'), '栏屋没有鲁五的入口')
ok(has(entry, 'open:item:yard_pitchfork'), '栏屋没有草叉的入口')
ok(has(entry, 'go:loc:mud_flat'), '栏屋没有往烂泥滩的去处')
ok(/栏门朝北/.test(said(entry)), '鲁五没有在玩家动手之前开口（a24_lu_wu_first_word 没生效）')

// ── 2. 两次看：栏 → 栏门外的地
const looked = await run('south-tang-entry', [
  { choice: 'open:loc:south_tang' }, { choice: 'y_look_yard' }, { choice: 'y_look_tracks' }
], '两次看')
ok(facts(looked).includes('south_yard_seen'), 'y_look_yard 没有记下 south_yard_seen')
ok(facts(looked).includes('south_tracks_seen'), 'y_look_tracks 没有记下 south_tracks_seen')
ok(/朝南/.test(here(looked)), '看栏门外的地没有说清印子朝南')

// ── 3. 鲁五：工钱、夜里少的、再往南没有路
const asked = await run('south-tang-entry', [
  { choice: 'open:char:lu_wu' }, { choice: 'l_ask_work' }, { choice: 'l_ask_losses' }, { choice: 'l_ask_further' }
], '问鲁五')
ok(facts(asked).includes('lu_wu_losses_told'), 'l_ask_losses 没有记下 lu_wu_losses_told')
ok(facts(asked).includes('south_mud_told'), 'l_ask_further 没有记下 south_mud_told')
ok(/没有路/.test(here(asked)), '鲁五没有把「再往南没有路」说出来（南边的留白被越过了）')

// 地图那一侧：烂泥滩往南不许再有一条路（留白只在栏屋这一头开）
const part = JSON.parse(readFileSync('content/parts/a24-south.json', 'utf8'))
const beyond = part.ways.filter(w => w.from === 'loc:mud_flat' && w.dir === 'south')
ok(beyond.length === 0, '烂泥滩往南多出一条路：南边三天以外被走死了')

// 同一条路的两版文字：雨里一版、雨停一版，条件必须两两互斥，且只有这两版
const southWays = part.ways.filter(w => w.from === 'loc:south_road' && w.to === 'loc:south_tang')
ok(southWays.length === 2, '往南那条路应有两版文字（雨里 / 雨停），实际 ' + southWays.length)
if (southWays.length === 2) {
  const wet = JSON.stringify(southWays[0].shown_when ?? {})
  const dry = JSON.stringify(southWays[1].shown_when ?? {})
  ok(/rain_stopped/.test(wet) && /rain_stopped/.test(dry), '两版文字的条件没有按 rain_stopped 分开')
  ok(/not/.test(wet) !== /not/.test(dry), '两版文字的条件不是一正一反（会同时出现或同时不出现）')
  ok(/水蹭在裤腿上/.test(southWays[0].text) && /一走一脚灰/.test(southWays[1].text), '两版正文没有各自的雨 / 干说法')
}

// ── 4. 看见：泥台、翅膀、不称呼它
const seen = await at('south-tang-seen')
ok(facts(seen).includes('mud_beast_seen'), 'south-tang-seen 起点没有看见泥台上那东西')
ok(/泥台/.test(here(seen)), '看见那一屏没有泥台')
ok(/翅膀/.test(here(seen)), '看见那一屏没有写那片搭下来的翼')
ok(!/龙/.test(here(seen)), '旁白写了「龙」这个字（按提案：一次都不称呼它）')
ok(has(seen, 'm_watch'), '看见以后没有「站着再看一会儿」')

// ── 5. 亲手了结：判定过 → 死、牙到手、余痕与后话都开
const killed = await run('south-tang-proof', [], '亲手了结')
ok(facts(killed).includes('south_beast_dead'), 'm_fork success 没有写 south_beast_dead')
ok(holders(killed)['item:beast_tooth'] === 'player', 'm_fork success 没有把牙给玩家')
ok(has(killed, 'm_stain'), '了结以后泥滩没有血泥那一版')
ok(!has(killed, 'm_fork'), '了结以后还能再举草叉')
const back = await run('south-tang-proof', [
  { choice: 'back' }, { choice: 'go:loc:south_tang' }, { choice: 'open:char:lu_wu' }
], '了结以后回栏屋')
ok(!has(back, 'l_tell_beast'), '了结以后还能告诉他「泥滩里趴着什么」')
ok(!has(back, 'l_leave_it'), '了结以后还能再走一次那一条收场')
const backWithTooth = await run('south-tang-proof', [
  { choice: 'back' }, { choice: 'go:loc:south_tang' }
], '带着牙回栏屋')
ok(/你从哪儿弄来的/.test(said(backWithTooth)), '带着牙回栏屋时，他自己没有开口（a24_lu_wu_sees_tooth 没生效）')
const shown = await run('south-tang-proof', [
  { choice: 'back' }, { choice: 'go:loc:south_tang' }, { choice: 'open:char:lu_wu' }, { choice: 'l_show_tooth' }
], '给他看那颗牙')
ok(facts(shown).includes('tooth_shown'), 'l_show_tooth 没有记下 tooth_shown')
ok(moved(shown).includes('number:coins(player)'), '给他看牙没有让铜板变（回响没有落到数上）')

// ── 6. 喂：买羊、放下、栏里不再少、泥台留下一片鳞
const fed = await run('south-tang-fed', [{ choice: 'm_scale' }], '喂')
ok(facts(fed).includes('south_beast_fed'), 'm_lamb 没有写 south_beast_fed')
ok(holders(fed)['item:beast_scale'] === 'player', 'm_scale 没有把鳞给玩家')
ok(!has(fed, 'm_fork'), '喂过以后还能举草叉')
const fedQuiet = await run('south-tang-fed', [
  { choice: 'back' }, { choice: 'go:loc:south_tang' },
  ...Array.from({ length: 8 }, () => [{ choice: 'go:loc:mud_flat' }, { choice: 'go:loc:south_tang' }]).flat()
], '喂过以后走十六拍')
ok(!facts(fedQuiet).includes('yard_lost_1'), '喂过以后栏里还在少（定时事件没有看收场）')

// ── 7. 告知：交给他、铜板到手、人和人去了、回来有皮
const told = await run('south-tang-told', [{ choice: 'l_tell_beast' }], '告知')
ok(facts(told).includes('south_beast_told'), 'l_tell_beast 没有写 south_beast_told')
ok(!has(told, 'l_leave_it'), '告知以后还能再走「这栏不能睡人」')
const hunted = await run('south-tang-told-after', [], '他和两个人回来')
ok(facts(hunted).includes('beast_hunted'), '告知以后他一直没有带人回来（a24_hunters_back 没生效）')
const huntWord = await run('south-tang-told-after', [
  { choice: 'open:char:lu_wu' }, { choice: 'l_after_told' }
], '问他们那天去看的结果')
ok(facts(huntWord).includes('hunt_result_told'), 'l_after_told 没有记下 hunt_result_told')
ok(/看过了/.test(here(huntWord)) && /叉子/.test(here(huntWord)), '回来以后没人说得出来他们那天看见了什么')

// ── 8. 走开：收场落下、世界自己往下走、栏空了、泥滩塌了
const left = await run('south-tang-told', [{ choice: 'l_leave_it' }], '走开')
ok(facts(left).includes('south_beast_lost'), 'l_leave_it 没有写 south_beast_lost')
const waited = await run('south-tang-lost', [
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' }
], '走开以后等三趟往复')
ok(facts(waited).includes('yard_emptied'), '走开以后栏没有空（a24_yard_emptied 没生效）')
ok(facts(waited).includes('beast_sunk'), '走开以后泥滩没有塌（a24_mud_sunk 没生效）')
ok(!has(waited, 'open:char:lu_wu'), '栏空了鲁五还站在那儿')
const emptyLook = await run('south-tang-lost', [
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'open:loc:south_tang' }
], '看空栏')
ok(has(emptyLook, 'y_look_yard_empty'), '栏空了没有「看这一圈空栏」那一版')
const hollow = await run('south-tang-lost', [
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:south_road' }, { choice: 'go:loc:south_tang' },
  { choice: 'go:loc:mud_flat' }, { choice: 'open:loc:mud_flat' }, { choice: 'm_hollow' }
], '看那个坑')
ok(facts(hollow).includes('hollow_seen'), 'm_hollow 没有记下 hollow_seen')

// ── 9. 判定失败：只留代价，不留收场
const failed = await run('south-tang-armed', [{ choice: 'm_fork', outcome: 'failure' }], '判定失败')
ok(facts(failed).includes('beast_sank_away'), '失败档没有留下 beast_sank_away')
for (const closure of ['south_beast_dead', 'south_beast_fed', 'south_beast_told', 'south_beast_lost']) {
  ok(!facts(failed).includes(closure), '失败档写了收场 ' + closure + '（收场只写在成了的档里）')
}
ok(holders(failed)['item:yard_pitchfork'] == null, '失败档草叉还在手里（应该脱手）')
ok(has(failed, 'm_hollow'), '失败以后泥滩没有塌坑那一版')

// ── 10. 四条收场写的不是同一件事
const closures = await Promise.all([
  at('south-tang-proof').then(p => facts(p).filter(f => f.startsWith('south_beast_'))),
  at('south-tang-fed').then(p => facts(p).filter(f => f.startsWith('south_beast_'))),
  at('south-tang-told-after').then(p => facts(p).filter(f => f.startsWith('south_beast_'))),
  at('south-tang-lost').then(p => facts(p).filter(f => f.startsWith('south_beast_')))
])
ok(closures.every(list => list.length === 1), '有一条起点上同时立着两个收场事实（收场不互斥）')
ok(new Set(closures.flat()).size === 4, '四条收场不是四个不同的事实')

// ── 11. 鲁五自己会动：提灯查夹子，查过以后问得出来（事件写的事实要有人读）
const patrol = await run('south-tang-entry', [
  { choice: 'open:loc:south_tang' },
  ...Array.from({ length: 12 }, () => ({ choice: 'y_wait' })),
  { choice: 'back' }, { choice: 'open:char:lu_wu' }
], '等到他提灯出去')
ok(facts(patrol).includes('lu_wu_checked_trap'), '鲁五的提灯事件没有落下（a24_lu_wu_checks_trap）')
ok(has(patrol, 'l_ask_trap'), '他查过夹子以后问不出来——事件写的事实没人读')

// ── 12. 只写不读的两处都要有人读（base 的「写了但未发现读取」里的 `trust(char:lu_wu)` 与 `mud_track_fresh`）
const trust = await run('south-tang-told', [{ choice: 'l_tell_beast' }], '告知以后他肯多说一句')
ok(has(trust, 'l_ask_trust'), '告知（trust +2）以后，没有一项读这个交情——trust(char:lu_wu) 只写不读')
const trustTalk = await run('south-tang-told', [{ choice: 'l_tell_beast' }, { choice: 'l_ask_trust' }], '问那栏夜里出过什么声音')
ok(facts(trustTalk).includes('lu_wu_trust_asked'), 'l_ask_trust 没有记下 lu_wu_trust_asked')
let pos = (await openRegistered(api, 'south-tang-seen')).position
let found = false
for (let i = 0; i < 24; i++) {
  if (has(pos, 'm_fresh_track')) { found = true; break }
  if (!has(pos, 'm_stand')) break
  pos = (await walk(api, pos, [{ choice: 'm_stand' }], '在泥边等新印子第' + (i + 1) + '拍')).position
}
ok(found, '新印子落下以后没人读它——mud_track_fresh 只写不读')
ok(facts(pos).includes('mud_track_fresh'), 'a24_mud_track_fresh 没有落下')
const freshLook = (await walk(api, pos, [{ choice: 'm_fresh_track' }], '看那道新印子')).position
ok(facts(freshLook).includes('fresh_track_seen'), 'm_fresh_track 没有记下 fresh_track_seen')

// ── 13. 自己名下每条起点的 why 都自己说清了是哪一类（a9 收的规则）
const myStarts = ['south-tang-entry', 'south-tang-seen', 'south-tang-armed', 'south-tang-lamb', 'south-tang-told',
  'south-tang-proof', 'south-tang-fed', 'south-tang-told-after', 'south-tang-lost']
const closureFacts = new Set(['south_beast_dead', 'south_beast_fed', 'south_beast_told', 'south_beast_lost'])
let silent = 0, mismatched = 0
for (const id of myStarts) {
  const entry = JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8'))
  const why = String(entry.why ?? '')
  const named = [...closureFacts].filter(k => why.includes(k))
  const saysNo = /不单独证明|不证收场|入口型/.test(why)
  const saysProof = /证明型/.test(why)
  if (!saysNo && !saysProof) { silent++; problems.push(id + ' 的 why 没声明自己是哪一类（岔口型 / 证明型）') }
  // a13 补的第四向：岔口型的 why 里不许出现收场事实名（指路只写起点编号）
  if (saysNo && named.length) { problems.push(id + ' 是岔口型，why 里却点名了收场：' + named.join(',')) }
  // 只有当 why 自称「证明型」时，它点名的收场才必须在本条末态里
  if (saysProof) {
    const p = (await openRegistered(api, id)).position
    if (!named.length) { mismatched++; problems.push(id + ' 自称证明型，却没在 why 里点名它落下的收场') }
    else if (!named.every(k => facts(p).includes(k))) { mismatched++; problems.push(id + ' 自称证明型，但 why 点名的收场末态里没有：' + named.join(',')) }
  }
}
ok(mismatched === 0, '证明型起点的末步没有落在收场事实里')
ok(silent === 0, '有起点没有在 why 里声明自己是哪一类')

console.log(problems.length ? problems.join('\n') : '南塘：入口、两处地方、四条收场、世界自己走的三段都对着。')

// 提示，不算失败：我这片正文里不该出现「龙」这个字（旁白不称呼它）。
const prose = JSON.stringify(part)
const hits = (prose.match(/龙/g) ?? []).length
console.log('提示：本分件里「龙」出现 ' + hits + ' 次（应为 0）。')
if (problems.length) process.exitCode = 1