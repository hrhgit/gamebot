// 柳渡 · 灰水与银冠 — 俯视角像素 RPG 主控
// 遵循 AGENTS.md：绝不显示模型步数或游戏操作步数；完整持久化有序操作记录供重放与恢复。
// 遵循界面清晰原则：主屏保持 62%/38% 简洁分栏，存档重放 / 人物志 / 设置 / 大地图 / 终幕剧场均使用独立视图。

import { SoundEngine } from './audio.js'
import { matchTimedEvent } from './cutscenes.js'
import { StageDirector } from './director.js'
import { buildSceneMap, findPath, isIndoorPlace, LIUDU_DOOR_RETURNS, LIUDU_ZONE_NAME, LIUDU_ZONE_OF } from './maps.js'
import { BigMapController, MinimapRenderer } from './mapview.js'
import { PixelRenderer } from './renderer.js'
import { portraitDataUrl } from './sprites.js'
import { createTutorialSession, TUTORIAL_KEEPSAKE_META, TUTORIAL_OPENING_CUE } from './tutorial.js'

const LOG_KEY = 'gamebot-pixel-rpg-log-v1'
const SLOTS_KEY = 'gamebot-pixel-rpg-slots-v1'
const SETTINGS_KEY = 'gamebot-pixel-rpg-settings-v1'
const GUIDE_KEY = 'gamebot-pixel-rpg-guide-v1'

const INTERACT_DIST = 2.45
const HERO_SPEED = 5.4
const BAG_SLOTS = 16
const MANUAL_SLOTS = [
  { id: 'slot1', label: '存档位一' },
  { id: 'slot2', label: '存档位二' },
  { id: 'slot3', label: '存档位三' },
]

const ATTRS = [
  ['strength', '力量', '力', '搬、撞、打、扛'],
  ['agility', '敏捷', '巧', '躲、溜、爬、手快'],
  ['wits', '机智', '智', '看穿、想办法、解谜、认东西'],
  ['charm', '魅力', '魅', '说服、讨价、哄、吓唬'],
]
const DIR_CN = { east: '东', west: '西', north: '北', south: '南', up: '上', down: '下', in: '里', out: '外' }
const COMPARISONS = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b,
  '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '=': (a, b) => a === b, '!=': (a, b) => a !== b,
}

const $ = (id) => document.getElementById(id)
const el = (tag, cls, text) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}
const api = (body) => fetch('/api', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json())
const tgt = (id) => id.slice(id.indexOf(':') + 1)

function debounce(fn, wait = 120) {
  let timer = null
  return (...args) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), wait)
  }
}

function formatTimeStamp(ts) {
  if (!ts) return ''
  try {
    const d = new Date(ts)
    const pad = (n) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return '' }
}

function factNorm(v) { return String(v).trim().replace(/^not\s+/, '').replace(/\s*,\s*/g, ',') }
function holds(cond, v, custom = {}) {
  if (!cond) return true
  if (Array.isArray(cond)) return cond.every((c) => holds(c, v, custom))
  if (cond.and) return cond.and.every((c) => holds(c, v, custom))
  if (cond.or) return cond.or.some((c) => holds(c, v, custom))
  if (cond.not) return !holds(cond.not, v, custom)
  if (cond.fact) {
    const k = factNorm(cond.fact)
    const hasF = (v.facts || []).some((e) => typeof e === 'string' && !/^\s*not\s+/.test(e) && factNorm(e) === k)
    return /^\s*not\s+/.test(cond.fact) ? !hasF : hasF
  }
  if (cond.has) return v.holders?.[cond.has] === (cond.of ?? 'player')
  if (cond.knows) return (cond.kind === 'thing' ? v.knownThings : v.knownNames)?.includes(cond.knows) ?? false
  if (cond.compare) {
    const of = cond.of ?? 'player'
    const val = v.numbers?.[`${cond.compare}(${of})`] ?? 0
    return COMPARISONS[cond.op]?.(val, cond.to) ?? false
  }
  if (cond.present) {
    const at = cond.at === undefined ? v.places?.player : cond.at
    return at !== undefined && v.places?.[cond.present] === at
  }
  if (cond.remembers) {
    const of = cond.of ?? 'player'
    const entries = v.memory?.[of] ?? []
    return entries.some((e) => (cond.by === undefined || e.by === cond.by) && (e.saw === cond.remembers || e.said === cond.remembers))
  }
  if (cond.custom) return Boolean(custom?.[cond.custom])
  return true
}

function itemCategoryInfo(id, name = '') {
  if (id === 'item:travel_pack') return { label: '旅途小物', cls: 'cat-keepsake' }
  const s = `${id} ${name}`
  if (/key|钥匙/.test(s)) return { label: '钥匙', cls: 'cat-key' }
  if (/letter|note|ledger|book|petition|permit|pass|warrant|paper|信|账|字条|纸|册|卷|条子|路引/.test(s)) return { label: '文书 / 线索', cls: 'cat-doc' }
  if (/ring|seal|bone|flower|token|badge|whistle|hairband|戒|印|骨|花|牌|哨|扣|发带/.test(s)) return { label: '信物', cls: 'cat-token' }
  if (/bread|wine|herb|salt|jar|pack|medicine|soup|面包|干粮|酒|药|盐|萝卜|汤/.test(s)) return { label: '补给', cls: 'cat-supply' }
  if (/lamp|rope|cape|oar|hoop|plane|needle|bailer|oil|pitchfork|chain|lantern|灯|绳|蓑衣|桨|铁|刨|针|油|叉|链/.test(s)) return { label: '随身用具', cls: 'cat-tool' }
  return { label: '随身物件', cls: '' }
}

// ============================================================================
// 叙事元数据：五幕章节、眼下风声、五大结局、区域氛围、重要里程碑
// ============================================================================
const CHAPTER_META = {
  rumor: { act: '第一幕', title: '听说', sub: '连绵秋雨里的渡口小村，风声正从上游流下来' },
  road: { act: '第二幕', title: '上路', sub: '越过灰水河，官道与石桥之外是通往银冠的路' },
  castle: { act: '第三幕', title: '进城堡', sub: '银冠高墙紧闭，门里门外各怀心事' },
  cause: { act: '第四幕', title: '查原因', sub: '缺页的年志、沉睡的国王与二十一年前的旧约' },
  ending: { act: '终幕', title: '了结', sub: '真相已然浮现，最后的落笔由你决定' },
}

const STAGE_LEADS = {
  prologue_road: {
    name: '入村前',
    desc: '前面三里就是边境渡口小村柳渡。不妨先推门进路边「避雨茶棚」烤烤火、向脚夫打听前路风声，拿上桌边的油纸干粮包，再沿东边大路踏入柳渡村。',
  },
  rumor: {
    name: '听说',
    desc: '刚踏进柳渡西口。村口界石上的告示糊了字，小蒂说上头写的不是真的。不妨先看看告示、在村里四处走走打听王城与河道的风声，再去东边灰水河渡口看看。',
  },
  road: {
    name: '上路',
    desc: '王城里的风声已经传开，但渡口的船不肯轻易往上游开，河东大路与石桥也不大太平。若想往银冠城一探究竟，得先找法子过河、过桥，或借商队的路北上。',
  },
  castle: {
    name: '进城堡',
    desc: '已经来到银冠城一带，银冠堡大门紧闭、外人难进。若想亲眼看看沉睡中的国王，不妨在城门、药市、市集、大教堂或城堡后廊打听进堡的门路。',
  },
  cause: {
    name: '查原因',
    desc: '你已亲眼见过国王的近况，但城中知情者各执一词、各有打算。把「信息」里的关键线索、「人物志」里听来的旧话与「背包」里的信物互相印证，去教堂、王城外或静湖查清那一夜的真相。',
  },
  ending: {
    name: '了结',
    desc: '旧约的来龙去脉已大致浮现。是要赴静湖平石解约、替谁押下自己、任新主落印、把秘密卖个价钱，还是就此出西关离开，全凭你的决定。',
  },
}

const ENDING_CATALOG = {
  king_wakes: {
    name: '国王醒了',
    banner: '终幕 · 契约了结',
    mood: 'dawn',
    subtitle: '长雨止歇，旧约归于静湖',
    epilogue: '押在湖底的那枚素银戒指回到了平石上。二十一年前的那笔旧约就此了结，连绵月余的秋雨停了下来。国王会在午后重新坐起，而王国也将再次面对原本被雨水推迟的旱季。',
    variantCheck: (facts) => facts.has('left_after_rain')
      ? {
        subtitle: '雨停之后，你走出了西关',
        epilogue: '湖面恢复平静，连绵月余的秋雨终于停歇。你没有留在城里看接下来的旱年与朝堂，而是趁着地面刚干，独自走出银冠城西关，把这一场雨后的王国留在了身后。',
      } : null,
  },
  undone: {
    name: '你自己解了',
    banner: '终幕 · 以身代约',
    mood: 'sacred',
    subtitle: '月升水面，一人醒来，一人留下',
    epilogue: '在月色漫过平石的那一刻，你按湖的规矩替他押下了自己。水底收下了新的那一份沉睡——银冠堡里的国王将会醒来，而你的名字与脚步留在了静湖微亮的水面之下。',
    variantCheck: (facts) => facts.has('paid_her_waiting')
      ? {
        subtitle: '你应了她的托付，却没能再回来',
        epilogue: '你替国王换回了清醒，也换停了这场绵延月余的秋雨。远在银冠堡里，王后仍在椅子边一遍遍把外袍叠得袖口对袖口，等着那个曾说过会回来的人。',
      } : null,
  },
  new_ruler: {
    name: '有人接了位',
    banner: '终幕 · 权柄易主',
    mood: 'amber',
    subtitle: '印鉴落纸，王城翻过这一页',
    epilogue: '摄政的印鉴已经落下，外庭台阶上的草被来往差役踩平。沉睡的国王留在楼上，银冠城有了新的主事者，街巷里无人再问你从哪儿来、又曾听见过什么。',
  },
  secret_kept: {
    name: '卖了秘密',
    banner: '终幕 · 沉默成价',
    mood: 'twilight',
    subtitle: '布袋沉甸甸，真相封存墙内',
    epilogue: '沉甸甸的钱袋勒得手心发疼。门房低头数着自己的东西，城里照旧挑水、叫卖、躲雨。没有人知道你今天在墙内说过什么，也没有人再会去翻那缺了三个月的年志。',
    variantCheck: (facts) => facts.has('sold_dearly')
      ? {
        subtitle: '三只布袋换来长久的缄默',
        epilogue: '三只沉甸甸的布袋换走了整件事的来龙去脉。你走出银冠堡外庭，雨丝落在石板路上，挑水人的水桶一滴未洒——从今日起，这一段秘密值了最好的价钱，也彻底沉进了暗处。',
      } : null,
  },
  walked_away: {
    name: '走开了',
    banner: '终幕 · 过客远去',
    mood: 'mist',
    subtitle: '你走出西关，王国沿着旧轨继续往下走',
    epilogue: '你终究只是个路过的旅人。穿过西关的雨幕与界碑，你把银冠的高墙、沉睡的国王、静湖的水声与一路上听见的传言都留在了身后。王国自有它的去处，而你的路还在前面。',
    variantCheck: (facts) => facts.has('left_her_waiting')
      ? {
        subtitle: '西关风急，那个约定留在了雨里',
        epilogue: '你曾答应过她会回来，最终还是独自出了西关。身后银冠城的钟声隔着雨雾越来越轻，楼上有人仍把外袍叠了一遍又一遍，而你已经踏上了去往远方的官道。',
      } : null,
  },
}

const REGION_TAGLINES = {
  '柳渡': '灰水河畔的边境渡口小村',
  '柳渡·西野': '村西冷清的秋末田埂',
  '柳渡·灰窑': '雨烟未散的旧灰窑',
  '南边沼泽': '芦苇倒伏、泥底藏声的湿沼',
  '沼泽·巫婆屋': '泥塘尽头孤立的木屋门廊',
  '河东': '灰水河对岸的泥泞渡头',
  '河东·雨神庙': '香火将熄的旧雨神庙',
  '静湖': '水底藏着二十一年旧约的寒湖',
  '官道': '泥辙纵横的北上通途',
  '石桥': '横跨激流、巨魔盘踞的石桥',
  '官道·驿亭': '马槽空荡的官道驿亭',
  '荒丘': '深草覆盖的旧乱葬土坡',
  '黑松林': '松针滴雨的幽暗林海',
  '银冠城西门': '高墙耸立的王城正门',
  '银冠城药市': '药香与湿泥混杂的街摊',
  '银冠城': '钟声低沉的大教堂高厅',
  '银冠城市集': '人声嘈杂却暗藏不安的王城集市',
  '银冠城南仓': '盐车停滞、账目紧绷的车马南仓',
  '银冠城北门': '只看货车不看人的北城门洞',
  '银冠堡': '守卫森严、国王沉睡的王堡',
  '西关外': '行旅出关远去的西路界碑',
  '三棵树': '水闸与磨坊相守的西边村落',
}

const MILESTONE_LABELS = [
  ['crossed_river', '渡过灰水河抵达河东'],
  ['saw_king', '亲眼见过沉睡中的国王'],
  ['door_opened', '推开了柳渡村的旧木门'],
  ['queen_promise', '曾与王后许下归来的约定'],
  ['ring_returned', '在静湖平石归还了素银戒指'],
  ['self_paid', '在月升之夜以身代约'],
  ['rain_stopped', '见证连绵秋雨终于停歇'],
  ['regent_sealed', '见证摄政落印接掌王城'],
  ['secret_sold', '将国王沉睡的秘密交给了塞维尔'],
  ['sold_dearly', '以最高价钱卖出了王城真相'],
  ['walked_away_from_kingdom', '转身出西关离开了这一带'],
  ['well_sealed', '替柳渡了结了井底隐忧'],
  ['helped_porter', '在灰水官道替避雨脚夫勒紧货绳'],
]

const PRESSURE_FACTS = [
  ['moon_rise', '🌕 月色正升，静湖平石水位已满'],
  ['market_night', '🕯 银冠城市集已入夜'],
  ['south_night', '🕯 城南河沿天色已晚'],
  ['ferry_closed_for_night', '⛵ 渡口收船，夜里不再摆渡'],
  ['west_order_arrived', '📜 城里新条子已到西关，出界开始立绳收钱'],
  ['barto_gone', '🛞 巴托的车队已离开坡下车阵'],
  ['tong_gone', '🔑 南仓车马店已经易手'],
  ['rooms_flooded', '💧 城南低洼处积水漫屋'],
  ['rain_stopped', '☀ 绵延月余的秋雨已经停了'],
]

const APPEARANCE_LABELS = {
  'appearance:square_crowd': '柳渡广场聚着不少议论的人',
  'appearance:square_few': '柳渡广场冷清了许多',
  'appearance:pedlar_stall': '留意到货郎摊上的杂货',
  'appearance:pedlar': '记住了行脚货郎的模样',
  'appearance:a_sang': '见过西关外守着织机的阿桑',
}

const TUT_COACH = {
  1: '用 WASD 或点击地面，推门走进前面发暖光的「避雨茶棚」',
  2: '靠近炭盆边的「避雨脚夫」，按 E 或点击搭话打听风声（可选绑绳试一次掷骰）',
  3: '拿起桌上的「油纸干粮包」收入背包（按 B 查看），再踩南边门垫出门',
  4: '沿东边大路走上「踏入柳渡村」（或按 M 打开大地图直接前往）',
}

const VILLAGE_COACH = {
  1: '村口焦点已为你清空：走近「界石上的告示」或「小蒂」，按 E 打交道',
  2: '辨认告示或拿到风声后，关键线索会记入右侧「信息」，物件收入「背包 (B)」',
  3: '沿东北路牌前往「镇中北街」（客栈/礼拜堂/广场），或按 M 看柳渡三区大地图',
}

// 村口瘦身：把硬挤在村口的老周移去镇中井台、佩尔移去镇中广场（不改底层世界文件，零破坏有序重放）
const VISUAL_LOC_OVERRIDE = {
  'char:old_zhou': 'loc:liudu_well',
  'item:old_zhou_cart': 'loc:liudu_well',
  'char:peer': 'loc:liudu_square',
}

// 村口错峰：初到柳渡村口只聚焦「小蒂 + 告示」，看过告示或逛完镇中北街回来再自然浮现披斗篷的人与空旗杆
const STAGGERED_GATE_IDS = new Set(['char:cloaked', 'item:flagpole'])

const TUT_NAMES = {
  'tut:road': '雨中荒亭',
  'tut:shelter': '避雨茶棚',
  'char:porter': '避雨脚夫',
  'item:travel_pack': '油纸干粮包',
  'item:road_stele': '官道旧界碑',
}

// ============================================================================
// 设置与音频桥接（安全兼容 audio.js / director.js / renderer.js 升级前后）
// ============================================================================
const DEFAULT_SETTINGS = {
  muted: false,
  sfxVolume: 0.75,
  ambienceVolume: 0.55,
  stageSpeed: 'normal', // 'normal' | 'fast' | 'minimal'
  zoom: 3,
  rain: true,
}

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    if (raw && typeof raw === 'object') return { ...DEFAULT_SETTINGS, ...raw }
  } catch {}
  return { ...DEFAULT_SETTINGS }
}

let settings = loadSettings()
const renderer = new PixelRenderer($('world'))
const audio = new SoundEngine()
const director = new StageDirector(renderer, audio)
const minimap = new MinimapRenderer($('minimap'))

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch {}
}

function applyAudioSettings() {
  audio.setMuted(settings.muted)
  audio.setSfxVolume(settings.sfxVolume)
  audio.setAmbienceVolume(settings.ambienceVolume)
  const btn = $('btn-audio')
  if (btn) {
    btn.textContent = settings.muted ? '🔇' : '🔊'
    btn.classList.toggle('on', !settings.muted)
    btn.title = settings.muted ? '当前静音 · 点击开启声音' : '声音已开 · 点击静音'
  }
  const setMuteBtn = $('set-audio-mute')
  if (setMuteBtn) {
    setMuteBtn.textContent = settings.muted ? '已静音' : '声音已开'
    setMuteBtn.classList.toggle('on', !settings.muted)
  }
}

function playSfx(name, opts) {
  if (settings.muted) return
  try {
    if (name === 'ui_open') return audio.pageFlip()
    if (name === 'clue') return audio.clueChime()
    if (typeof audio[name] === 'function') audio[name](opts)
    else audio.playSfx(name, opts)
  } catch {}
}

function applyStageSpeed() {
  director.setSpeed(settings.stageSpeed)
}

// ============================================================================
// 核心渲染与状态
// ============================================================================
const bigMap = new BigMapController({
  modal: $('worldmap-modal'),
  modeAreaBtn: $('bm-mode-area'),
  modeWorldBtn: $('bm-mode-world'),
  areaWrap: $('bm-area-wrap'),
  worldWrap: $('bm-world-wrap'),
  canvas: $('bigmap-canvas'),
  pinsLayer: $('bm-pins'),
  worldSvg: $('bigmap-world-svg'),
  titleEl: $('bigmap-title'),
  subEl: $('bigmap-sub'),
  sideEl: $('bm-side'),
}, {
  onNavigatePin: (pin) => navigateFromBigMap(pin),
  onNavigateActor: (actorId, locId) => navigateActorFromBigMap(actorId, locId),
  onTravelWay: (way) => travelWayFromBigMap(way),
  onExitIndoor: (door) => triggerDoor(door),
  onWalkToTile: (tx, ty) => { switchTab('story'); walkToTile(tx, ty) },
})

let seed = 1
let stateId = null
let screen = null
let view = null
let customVals = {}
let worldMap = null
let meta = {
  names: {}, shown: {}, hasMenu: {}, itemMenus: {},
  keyThings: [], keyFacts: [], keyItems: [],
  regions: [], areas: {}, places: {}, characters: {}, items: {},
  stages: [], stageById: {}, endings: [], endingById: {}, eventIds: [],
}
let keyThingsSet = new Set()
let keyFactsSet = new Set()
let keyItemsSet = new Set()
let metaEventIdsSet = new Set()
let metaCharMap = new Map()
let metaStageMap = new Map()
let metaEndingMap = new Map()

let inventory = []           // [{ id, name }] 来自权威 op: 'inventory'
let selectedBagItemId = null
const itemOrigin = new Map() // itemId -> { where, via }

let infoNotes = []           // [{ id, sourceId, sourceName, area, where, stageName, topic, text, manual }]
let noteSeq = 0
let currentTab = 'story'
let infoFilterType = 'all'   // 'all' | 'clue' | 'manual'
let infoFilterRegion = ''
const dirtyTabs = { bag: true, info: true, me: true }

let dossierFilter = 'met'    // 'met' | 'known' | 'all'
let dossierRegion = ''
let selectedDossierId = null

let actions = []
let walkChoices = []
let pathCrumb = []
let activeTargetId = null
let busy = false
let ended = false
let replaying = false

let tutSession = null
let keepsakeItems = []       // 新手官道带入柳渡的旅人随身小物（如油纸干粮包），持久化防丢失
let enteredFromTutorial = false
let preferredLiuduZone = 'liudu_west'
let lockedLiuduZone = null
let lockedDisplayPlace = null
let pendingSpawn = null
let staggeredAnnounced = false
const visitedLiuduZones = new Set()

let coachStep = 0
let coachHideTimer = null
const visitedLocs = new Set()
const visitedAreas = new Set()

const met = new Set()
const seenLocs = new Set()
const lastSeenPlace = new Map() // charId -> locId
const visits = {}

let curMap = null
const hero = { tx: 7.6, ty: 22.4, dir: 'down', moving: false, walkDist: 0 }
let actors = []
const actorPosCache = new Map()
let doorOccupancy = new Map()
let walkTask = null
let lastLoc = null
let lastArea = null
let lastHudPlaceText = ''
let lastStageId = null
let lastSkyPhase = 'day'     // 'day' | 'dusk' | 'night' | 'dawn'
let cachedLeads = { leadAreas: [], leadLocs: [], leadIds: [], leadPos: null }
let prevIndoorFrom = null
let zoneCooldown = 0
let doorCooldown = 0
let lastStepSoundDist = 0
let deniedUntil = {}
let hotkeys = []
const keysDown = new Set()

let chapterTimer = null
let ribbonTimer = null
let lastEndingText = ''
let lastTurnEl = null

// ============================================================================
// 基础辅助与世界信息读取
// ============================================================================
const nm = (id) => {
  if (!id) return ''
  if (id === 'player') return '你'
  if (TUT_NAMES[id]) return TUT_NAMES[id]
  const inv = inventory.find((x) => x.id === id)
  if (inv) return inv.name
  return meta.names?.[id]
    ?? metaCharMap.get(id)?.name
    ?? worldMap?.places?.find((p) => p.id === id)?.name
    ?? id.replace(/^(char|item|loc):/, '')
}

const areaOf = (loc) => {
  if (!loc) return '柳渡'
  if (loc === 'tut:road' || loc === 'tut:shelter') return '灰水官道'
  return meta.places?.[loc]?.area
    ?? worldMap?.places?.find((p) => p.id === loc)?.area
    ?? '柳渡'
}

const placeName = (loc) => {
  if (!loc) return ''
  return TUT_NAMES[loc]
    ?? meta.places?.[loc]?.name
    ?? worldMap?.places?.find((p) => p.id === loc)?.name
    ?? nm(loc)
}

const here = () => view?.places?.player
const known = (id) => id === 'player' || seenLocs.has(id) || (view?.knownNames || []).includes(id) || (view?.knownThings || []).includes(id)
const shortWho = (c) => c.label.replace(/^和(.+)打交道$/, '$1').replace(/^走到(.+)跟前$/, '$1').replace(/^去找/, '').replace(/^去/, '')

function displayLocOf(id, engineLoc) {
  if (engineLoc === 'loc:liudu_gate' && VISUAL_LOC_OVERRIDE[id]) return VISUAL_LOC_OVERRIDE[id]
  return engineLoc
}

function isActorPacedIn(id) {
  if (!STAGGERED_GATE_IDS.has(id)) return true
  if (!view) return true
  const knownT = view.knownThings || []
  if (knownT.includes('notice_text')) return true
  if (visitedLiuduZones.has('liudu_center') || visitedLiuduZones.has('liudu_river')) return true
  if (met.has(id) || actions.length >= 6) return true
  return false
}

function getWorldAtmosphere() {
  const facts = new Set(view?.facts || [])
  const worldRaining = !facts.has('rain_stopped')
  const moonRise = facts.has('moon_rise')
  const isNight = moonRise || lastSkyPhase === 'night'
    || facts.has('market_night') || facts.has('south_night')
    || facts.has('ferry_closed_for_night') || facts.has('man_stayed_late')
  const timeOfDay = moonRise ? 'moonrise'
    : isNight ? 'night'
    : lastSkyPhase === 'dusk' ? 'dusk'
    : lastSkyPhase === 'dawn' ? 'dawn'
    : 'day'

  let label = '🌧 细雨'
  let fullDesc = '阴雨连绵'
  let cls = ''
  if (moonRise) {
    label = '🌙 月升'; fullDesc = worldRaining ? '雨夜月升 · 水位涨满' : '月色微明'; cls = 'night'
  } else if (!worldRaining) {
    label = isNight ? '✨ 晴夜' : '☀ 雨停'
    fullDesc = isNight ? '雨停之后的清夜' : '长雨初歇，天光转晴'
    cls = isNight ? 'night' : 'clear'
  } else if (timeOfDay === 'night') {
    label = '🌌 雨夜'; fullDesc = '深雨入夜，灯火渐暗'; cls = 'night'
  } else if (timeOfDay === 'dusk') {
    label = '🌆 暮雨'; fullDesc = '暮色将沉，雨丝不止'; cls = 'night'
  } else if (timeOfDay === 'dawn') {
    label = '🌅 晨雨'; fullDesc = '天光微明，细雨未歇'; cls = ''
  }
  return { worldRaining, moonRise, isNight, timeOfDay, label, fullDesc, cls }
}

function presentAt(loc) {
  return Object.entries(view?.places || {})
    .filter(([id, at]) => at === loc && id !== 'player' && known(id))
    .map(([id]) => id)
}

function flashTransition(label = '', style = 'fade', { fromIndoor = false, toIndoor = false, revealOnly = true } = {}) {
  director.playSceneTransition({ label, style, fromIndoor, toIndoor, revealOnly }).catch(() => {})
  if (settings.stageSpeed === 'minimal') {
    const f = $('area-flash')
    f.classList.add('on')
    setTimeout(() => f.classList.remove('on'), 110)
  }
}

function pulseTab(btnId) {
  const b = $(btnId)
  if (!b) return
  b.classList.remove('pulse')
  void b.offsetWidth
  b.classList.add('pulse')
}

function anyModalOpen() {
  return [
    'prologue-modal', 'gate', 'worldmap-modal',
    'save-modal', 'dossier-modal', 'settings-modal', 'ending-modal',
  ].some((id) => {
    const node = $(id)
    return node && !node.hidden
  })
}

// ============================================================================
// 持久化：自动存档 + 3 手动槽 + 导出/导入有序重放（不含任何步数）
// ============================================================================
function buildSaveSnapshot() {
  const loc = here()
  const area = areaOf(loc)
  const place = placeName(loc)
  const st = screen?.position?.stage
  const endObj = screen?.position?.ending
  const atmo = getWorldAtmosphere()
  const pinnedNotes = infoNotes
    .filter((n) => n.manual || n.area === '灰水官道')
    .map(({ sourceId, sourceName, area: nArea, where, stageName, topic, text, manual }) => ({
      sourceId, sourceName, area: nArea, where, stageName, topic, text, manual,
    }))
  return {
    version: 2,
    seed,
    actions: [...actions],
    keepsakeItems: keepsakeItems.map((x) => ({ id: x.id, name: x.name })),
    tutorialDone: localStorage.getItem(GUIDE_KEY) === 'done' || enteredFromTutorial,
    fromTutorial: enteredFromTutorial,
    pinnedNotes,
    itemOrigins: [...itemOrigin.entries()],
    metaSnapshot: {
      area: curMap?.zone ? LIUDU_ZONE_NAME[curMap.zone] : area,
      rawArea: area,
      place,
      zone: preferredLiuduZone,
      stageId: st?.id || 'rumor',
      stageName: st?.name || '听说',
      endingId: endObj?.id || null,
      endingName: endObj?.name || null,
      weatherLabel: atmo.label,
      clueCount: infoNotes.length,
      metCount: met.size,
      savedAt: Date.now(),
    },
  }
}

function saveAutoLog() {
  if (replaying || tutSession) return
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(buildSaveSnapshot()))
  } catch {}
}

function readAutoSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return null
    const acts = Array.isArray(raw.actions) ? raw.actions : []
    const keeps = Array.isArray(raw.keepsakeItems) ? raw.keepsakeItems : []
    if (!acts.length && !keeps.length && !raw.fromTutorial && !raw.metaSnapshot) return null
    return {
      version: raw.version || 1,
      seed: Number.isSafeInteger(raw.seed) ? raw.seed : 1,
      actions: acts,
      keepsakeItems: keeps,
      tutorialDone: Boolean(raw.tutorialDone),
      fromTutorial: Boolean(raw.fromTutorial),
      pinnedNotes: Array.isArray(raw.pinnedNotes) ? raw.pinnedNotes : [],
      itemOrigins: Array.isArray(raw.itemOrigins) ? raw.itemOrigins : [],
      metaSnapshot: raw.metaSnapshot || null,
    }
  } catch { return null }
}

function readManualSlots() {
  try {
    const raw = JSON.parse(localStorage.getItem(SLOTS_KEY) || '{}')
    return raw && typeof raw === 'object' ? raw : {}
  } catch { return {} }
}

function writeManualSlots(slots) {
  try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)) } catch {}
}

function formatSaveSummaryText(save) {
  if (!save) return '空档位'
  const m = save.metaSnapshot
  if (!m) return '已保存的旅程记录（可按序重放恢复）'
  const parts = []
  if (m.area) parts.push(m.area)
  if (m.place && m.place !== m.area) parts.push(m.place)
  const whereStr = parts.join(' · ') || '柳渡'
  const stageStr = m.endingName ? `终幕：${m.endingName}` : (m.stageName ? `阶段：${m.stageName}` : '')
  return stageStr ? `${whereStr}（${stageStr}）` : whereStr
}

function showSaveStatus(text, isErr = false) {
  const box = $('save-status-msg')
  if (!box) return
  box.textContent = text
  box.classList.toggle('err', isErr)
  box.hidden = false
}

function openSaveModal() {
  $('save-status-msg').hidden = true
  $('save-import-paste-box').hidden = true
  renderSaveSlots()
  $('save-modal').hidden = false
  playSfx('ui_open')
}

function closeSaveModal() {
  $('save-modal').hidden = true
  refreshPrologueResumeBox()
}

function renderSaveSlots() {
  const box = $('save-slots-list')
  if (!box) return
  box.textContent = ''

  const autoSave = readAutoSave()
  const manuals = readManualSlots()
  const canSaveNow = Boolean(view && !tutSession)

  const renderSlotCard = (slotId, title, data, isAuto) => {
    const card = el('div', 'save-slot-card' + (isAuto ? ' auto' : '') + (data ? ' filled' : ''))
    const head = el('div', 'save-slot-head')
    head.appendChild(el('span', 'save-slot-name', title))
    head.appendChild(el('span', 'save-slot-time', data?.metaSnapshot?.savedAt ? formatTimeStamp(data.metaSnapshot.savedAt) : (data ? '已记录' : '空')))
    card.appendChild(head)

    const info = el('div', 'save-slot-info' + (data ? '' : ' empty'), data ? formatSaveSummaryText(data) : '尚未写入旅程')
    card.appendChild(info)

    if (data) {
      const tags = el('div', 'save-slot-tags')
      if (data.metaSnapshot?.weatherLabel) tags.appendChild(el('span', 'save-slot-tag', data.metaSnapshot.weatherLabel))
      if (data.metaSnapshot?.clueCount > 0) tags.appendChild(el('span', 'save-slot-tag', `线索 ${data.metaSnapshot.clueCount}`))
      if (data.metaSnapshot?.metCount > 0) tags.appendChild(el('span', 'save-slot-tag', `结识 ${data.metaSnapshot.metCount} 人`))
      if (data.keepsakeItems?.length) tags.appendChild(el('span', 'save-slot-tag', `随身小物 ${data.keepsakeItems.length}`))
      card.appendChild(tags)
    }

    const btns = el('div', 'save-slot-btns')
    if (!isAuto) {
      const saveBtn = el('button', 'primary', '保存至此')
      saveBtn.disabled = !canSaveNow || busy
      saveBtn.title = canSaveNow ? '将当前进度写入此存档位' : '进入柳渡后即可写入手动存档位'
      saveBtn.onclick = () => {
        const all = readManualSlots()
        all[slotId] = buildSaveSnapshot()
        writeManualSlots(all)
        playSfx('ui_click')
        renderSaveSlots()
        showSaveStatus(`已将当前旅程写入「${title}」。`)
      }
      btns.appendChild(saveBtn)
    }

    const loadBtn = el('button', isAuto ? 'primary' : '', '读取旅程')
    loadBtn.disabled = !data || busy
    loadBtn.onclick = async () => {
      closeSaveModal()
      $('prologue-modal').hidden = true
      $('ending-modal').hidden = true
      await loadFromSaveObject(data)
    }
    btns.appendChild(loadBtn)

    const exportBtn = el('button', '', '导出')
    exportBtn.disabled = !data
    exportBtn.title = '导出此存档的有序操作记录 JSON'
    exportBtn.onclick = () => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = el('a'); a.href = url; a.download = `liudu-${slotId}-${Date.now()}.json`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      playSfx('ui_click')
      showSaveStatus(`已导出「${title}」的旅程记录 JSON。`)
    }
    btns.appendChild(exportBtn)

    const clearBtn = el('button', 'danger', '清空')
    clearBtn.disabled = !data || busy
    clearBtn.onclick = () => {
      if (isAuto) localStorage.removeItem(LOG_KEY)
      else {
        const all = readManualSlots()
        delete all[slotId]
        writeManualSlots(all)
      }
      playSfx('ui_click')
      renderSaveSlots()
      showSaveStatus(`已清空「${title}」。`)
    }
    btns.appendChild(clearBtn)

    card.appendChild(btns)
    box.appendChild(card)
  }

  renderSlotCard('auto', '自动存档', autoSave, true)
  for (const s of MANUAL_SLOTS) renderSlotCard(s.id, s.label, manuals[s.id] || null, false)
}

function exportCurrentReplay() {
  const autoFallback = tutSession ? readAutoSave() : null
  const payload = tutSession
    ? (autoFallback || { version: 2, seed, actions: [], keepsakeItems: tutSession.inventory(), tutorialDone: false, fromTutorial: false })
    : buildSaveSnapshot()
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = el('a')
  a.href = url
  a.download = `liudu-journey-${Date.now()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
  playSfx('ui_click')
}

async function importReplayJsonText(rawText) {
  let parsed
  try {
    parsed = JSON.parse(String(rawText || '').trim())
  } catch {
    showSaveStatus('JSON 格式无法解析，请确认粘贴或选择的是有效的旅程记录文件。', true)
    return
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.actions)) {
    showSaveStatus('记录缺少有序操作列表（actions 数组），无法重放恢复。', true)
    return
  }
  const normalized = {
    version: parsed.version || 1,
    seed: Number.isSafeInteger(parsed.seed) ? parsed.seed : 1,
    actions: parsed.actions.map(String),
    keepsakeItems: Array.isArray(parsed.keepsakeItems) ? parsed.keepsakeItems : [],
    tutorialDone: Boolean(parsed.tutorialDone ?? true),
    fromTutorial: Boolean(parsed.fromTutorial ?? false),
    pinnedNotes: Array.isArray(parsed.pinnedNotes) ? parsed.pinnedNotes : [],
    itemOrigins: Array.isArray(parsed.itemOrigins) ? parsed.itemOrigins : [],
    metaSnapshot: parsed.metaSnapshot || null,
  }
  closeSaveModal()
  $('prologue-modal').hidden = true
  $('ending-modal').hidden = true
  await loadFromSaveObject(normalized)
}

async function loadFromSaveObject(saveObj) {
  if (!saveObj) return
  seed = Number.isSafeInteger(saveObj.seed) ? saveObj.seed : 1
  if (saveObj.tutorialDone) localStorage.setItem(GUIDE_KEY, 'done')
  await bootWorldLiudu(saveObj.actions || [], {
    fromTutorial: Boolean(saveObj.fromTutorial),
    restoreKeepsakes: saveObj.keepsakeItems || [],
    restorePinnedNotes: saveObj.pinnedNotes || [],
    restoreItemOrigins: saveObj.itemOrigins || [],
    restoreZone: saveObj.metaSnapshot?.zone || null,
  })
}

function getLatestAvailableSave() {
  const auto = readAutoSave()
  if (auto) return { label: '自动存档', save: auto }
  const manuals = readManualSlots()
  let best = null
  for (const s of MANUAL_SLOTS) {
    const d = manuals[s.id]
    if (!d) continue
    const ts = d.metaSnapshot?.savedAt || 0
    if (!best || ts > best.ts) best = { label: s.label, save: d, ts }
  }
  return best ? { label: best.label, save: best.save } : null
}

function refreshPrologueResumeBox() {
  const wrap = $('prologue-resume-wrap')
  if (!wrap) return
  const found = getLatestAvailableSave()
  if (found) {
    wrap.hidden = false
    const ts = found.save.metaSnapshot?.savedAt ? ` · 保存于 ${formatTimeStamp(found.save.metaSnapshot.savedAt)}` : ''
    $('prologue-resume-desc').textContent = `[${found.label}] ${formatSaveSummaryText(found.save)}${ts}`
  } else {
    wrap.hidden = true
  }
}

// ============================================================================
// 章节幕布横幅 & 区域抵达缎带
// ============================================================================
function showChapterBanner(stageId, stageName) {
  if (replaying) return
  const banner = $('chapter-banner')
  if (!banner) return
  renderer.clearBanner?.()
  const info = CHAPTER_META[stageId] || {}
  const metaStage = metaStageMap.get(stageId)
  $('chapter-act').textContent = info.act || (metaStage?.roman ? `第 ${metaStage.roman} 幕` : '新章')
  $('chapter-title').textContent = stageName || metaStage?.name || info.title || stageId
  $('chapter-sub').textContent = metaStage?.bannerSub || info.sub || metaStage?.what || ''

  clearTimeout(chapterTimer)
  banner.hidden = false
  requestAnimationFrame(() => banner.classList.add('show'))

  audio.chapterChord?.(stageId)
  renderer.triggerCluePulse?.('#f0c869', 0.45, 1100)

  const holdMs = settings.stageSpeed === 'minimal' ? 1400 : settings.stageSpeed === 'fast' ? 2100 : 3200
  chapterTimer = setTimeout(() => {
    banner.classList.remove('show')
    chapterTimer = setTimeout(() => { banner.hidden = true }, 380)
  }, holdMs)
}

function showLocationRibbon(area, place = '', kicker = '抵达') {
  if (replaying) return
  const rib = $('location-ribbon')
  if (!rib) return
  renderer.clearBanner?.()
  $('loc-ribbon-kicker').textContent = kicker
  $('loc-ribbon-name').textContent = place && place !== area ? `${area} · ${place}` : area
  $('loc-ribbon-sub').textContent = REGION_TAGLINES[area] || ''

  clearTimeout(ribbonTimer)
  rib.hidden = false
  requestAnimationFrame(() => rib.classList.add('show'))

  audio.areaSting?.(curMap?.biome || 'road')

  const holdMs = settings.stageSpeed === 'minimal' ? 1100 : settings.stageSpeed === 'fast' ? 1700 : 2500
  ribbonTimer = setTimeout(() => {
    rib.classList.remove('show')
    ribbonTimer = setTimeout(() => { rib.hidden = true }, 300)
  }, holdMs)
}

// ============================================================================
// 像素地图（室内 / 室外切换 + 实体放置 + 天气氛围同步）
// ============================================================================
function slotForEntity(id, loc, map, occupied) {
  const home = map.home?.[id]
  if (home && home[0] === loc) return { tx: home[1], ty: home[2] }
  const cached = actorPosCache.get(id)
  if (cached && cached.key === map.key && cached.loc === loc) return { tx: cached.tx, ty: cached.ty }

  const P = map.places[loc]
  if (!P) return null
  const free = (tx, ty) => {
    const gx = Math.floor(tx), gy = Math.floor(ty)
    if (gx < 2 || gy < 2 || gx >= map.W - 2 || gy >= map.H - 2) return false
    if (map.solid[gy * map.W + gx]) return false
    return occupied.every((o) => Math.hypot(o.tx - tx, o.ty - ty) >= 1.25)
  }
  const seedAng = ([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 12) / 12 * Math.PI * 2
  for (let ring = 0; ring < 4; ring++) {
    const rad = (map.indoor ? 1.2 : 1.0) + ring * 1.1
    for (let k = 0; k < 12; k++) {
      const a = seedAng + (k / 12) * Math.PI * 2
      const tx = P.tx + Math.cos(a) * rad, ty = P.ty + Math.sin(a) * rad * 0.8
      if (free(tx, ty)) return { tx, ty }
    }
  }
  return { tx: P.tx, ty: P.ty }
}

function syncAtmosphereToRenderer() {
  const atmo = getWorldAtmosphere()
  if (curMap && view) {
    director.syncAtmosphere({
      map: curMap,
      view,
      facts: view.facts,
      weatherOverride: settings.rain ? null : 'clear',
    })
    if (lastSkyPhase === 'dusk' || lastSkyPhase === 'dawn') {
      renderer.setAtmosphere({ timeOfDay: lastSkyPhase })
    }
  }
  renderer.raining = settings.rain && atmo.worldRaining
  const wp = $('hud-weather')
  if (wp) {
    wp.textContent = atmo.label
    wp.className = `weather-pill ${atmo.cls}`
    wp.title = atmo.fullDesc
  }
}

function sceneFactSig(key, facts) {
  if (key === 'outdoor:liudu_west') return facts.has('door_opened') ? 'w1' : 'w0'
  if (key === 'outdoor:liudu_river') return facts.has('upstream_closed') ? 'r1' : 'r0'
  if (key === 'outdoor:银冠堡') return (facts.has('inside_castle') || facts.has('castle_inside_by_night') || facts.has('lode_note_held')) ? 'cg1' : 'cg0'
  if (key === 'outdoor:静湖') return facts.has('moon_rise') ? 'lake1' : 'lake0'
  if (key === 'indoor:loc:golden_deer_landing') return facts.has('inn_room_rented') ? 'gdl1' : 'gdl0'
  if (key === 'indoor:loc:rain_shrine') return facts.has('shrine_lamp_out') ? 'rs1' : 'rs0'
  return ''
}

function syncMapAndActors(forcePlaceHero = false) {
  if (!view || !worldMap) return
  const loc = here()
  if (!loc) return
  const area = areaOf(loc)
  const pName = placeName(loc)
  const facts = new Set(view.facts || [])

  if (!tutSession) {
    visitedLocs.add(loc)
    visitedAreas.add(area)
  }

  // 更新所有可见角色的最近所见位置（供人物志使用）
  for (const [id, at] of Object.entries(view.places || {})) {
    if (id.startsWith('char:') && at && !view.holders?.[id] && known(id)) {
      lastSeenPlace.set(id, displayLocOf(id, at))
    }
  }

  const wantIndoor = isIndoorPlace(loc, pName)
  const wantLiuduZone = !wantIndoor && area === '柳渡'
    ? (lockedLiuduZone || (LIUDU_ZONE_OF[loc] && (!curMap || curMap.zone !== LIUDU_ZONE_OF[loc]) ? (preferredLiuduZone || LIUDU_ZONE_OF[loc]) : preferredLiuduZone))
    : null
  const wantKey = wantIndoor ? `indoor:${loc}` : (wantLiuduZone ? `outdoor:${wantLiuduZone}` : `outdoor:${area}`)
  const wantFactSig = sceneFactSig(wantKey, facts)

  const switchedScene = !curMap || curMap.key !== wantKey
  const changedFacts = Boolean(curMap && curMap.key === wantKey && curMap._factSig !== wantFactSig)
  const prevArea = lastArea

  if (switchedScene || changedFacts) {
    const wasIndoor = curMap?.indoor ? curMap.indoorLoc : null
    if (switchedScene && curMap && !replaying) {
      flashTransition(wantIndoor ? pName : area, wantIndoor || wasIndoor ? 'door' : 'fade', {
        fromIndoor: Boolean(wasIndoor),
        toIndoor: wantIndoor,
        revealOnly: true,
      })
    }
    curMap = buildSceneMap(loc, worldMap, meta.names, facts, wantLiuduZone)
    curMap._factSig = wantFactSig
    renderer.setMap(curMap)
    walkTask = null
    doorCooldown = 0.75
    if (curMap.zone) visitedLiuduZones.add(curMap.zone)

    if (switchedScene) {
      if (pendingSpawn) {
        hero.tx = pendingSpawn.tx; hero.ty = pendingSpawn.ty; hero.dir = 'down'
        pendingSpawn = null
      } else if (curMap.indoor) {
        hero.tx = curMap.startAt.tx; hero.ty = curMap.startAt.ty; hero.dir = 'up'
      } else if (wasIndoor && LIUDU_DOOR_RETURNS[wasIndoor] && (curMap.area === '柳渡' || curMap.area === '灰水官道')) {
        const ret = LIUDU_DOOR_RETURNS[wasIndoor]
        hero.tx = ret.tx; hero.ty = ret.ty; hero.dir = 'down'
      } else if (wasIndoor && curMap.doors?.find((d) => d.to === wasIndoor)) {
        const dr = curMap.doors.find((d) => d.to === wasIndoor)
        hero.tx = dr.tx; hero.ty = Math.min(curMap.H - 2.5, dr.ty + 0.9); hero.dir = 'down'
      } else if (loc === 'tut:road') {
        hero.tx = curMap.startAt.tx; hero.ty = curMap.startAt.ty; hero.dir = 'right'
      } else {
        const P = curMap.places[loc]
        if (P) { hero.tx = P.tx; hero.ty = Math.min(curMap.H - 3, P.ty + 0.9) }
        else { hero.tx = curMap.startAt.tx; hero.ty = curMap.startAt.ty }
        hero.dir = 'down'
      }
      forcePlaceHero = false

      if (!replaying && !tutSession && prevArea && area !== prevArea && !lockedLiuduZone) {
        // 首次踏足九大区域播放 director 初抵演出（含钟声/号角/雷电/光粒），非首次或一般切区展示顶部轻缎带，绝不叠字
        director.playAreaArrival(curMap, { hero }).then((played) => {
          if (!played) showLocationRibbon(area, curMap.indoor ? pName : '', curMap.indoor ? '步入' : '抵达')
        }).catch(() => {
          showLocationRibbon(area, curMap.indoor ? pName : '', curMap.indoor ? '步入' : '抵达')
        })
      }
    }
  }

  const P = curMap.places[loc]
  if (P && !curMap.indoor && (forcePlaceHero || (lastLoc !== null && lastLoc !== loc && Math.hypot(hero.tx - P.tx, hero.ty - P.ty) > P.r + 1.4 && !prevIndoorFrom && !lockedLiuduZone))) {
    const gx = Math.floor(P.tx), gy = Math.floor(P.ty)
    hero.tx = P.tx
    hero.ty = !curMap.solid[Math.min(curMap.H - 2, gy + 1) * curMap.W + gx] ? P.ty + 0.8 : P.ty
  }
  prevIndoorFrom = null

  doorOccupancy = new Map()
  if (!curMap.indoor && curMap.doors?.length) {
    for (const dr of curMap.doors) {
      const inside = Object.entries(view.places || {})
        .filter(([id, at]) => id.startsWith('char:') && displayLocOf(id, at) === dr.to && !view.holders?.[id] && holds(meta.shown[id], view, customVals))
        .map(([id]) => nm(id))
      if (inside.length) doorOccupancy.set(dr.to, inside)
    }
  }

  const interactableIds = new Set()
  for (const c of [...walkChoices, ...(screen?.choices || [])]) {
    const m = c.id.match(/^(?:open|go):((?:char|item):.+)$/)
    if (m) interactableIds.add(m[1])
  }

  const sceneLocSet = new Set(Object.keys(curMap.places))
  const candidateIds = new Set()
  for (const [id, at] of Object.entries(view.places || {})) {
    const disp = displayLocOf(id, at)
    if (/^(char|item):/.test(id) && sceneLocSet.has(disp)) candidateIds.add(id)
  }
  for (const id of interactableIds) {
    const disp = displayLocOf(id, view.places?.[id])
    if (sceneLocSet.has(disp)) candidateIds.add(id)
  }

  const nextActors = []
  const occupied = []
  const sortedIds = [...candidateIds].sort((a, b) => (curMap.home?.[b] ? 1 : 0) - (curMap.home?.[a] ? 1 : 0))
  for (const id of sortedIds) {
    if (view.holders?.[id]) continue
    const at = displayLocOf(id, view.places?.[id])
    if (!sceneLocSet.has(at)) continue
    if (curMap.places[at]?.hidden) continue
    if (id === 'item:door' && facts.has('door_opened')) continue
    if (!isActorPacedIn(id)) continue

    const shownOk = interactableIds.has(id) || holds(meta.shown[id], view, customVals)
    if (!shownOk) continue
    if (id.startsWith('item:') && !meta.hasMenu[id] && !interactableIds.has(id) && !TUT_NAMES[id]) continue

    const pos = slotForEntity(id, at, curMap, occupied)
    if (!pos) continue
    occupied.push(pos)
    actorPosCache.set(id, { key: curMap.key, loc: at, tx: pos.tx, ty: pos.ty })
    const prev = actors.find((x) => x.id === id)
    nextActors.push({
      id, name: nm(id), isChar: id.startsWith('char:'), loc: at,
      tx: pos.tx, ty: pos.ty, dir: prev?.dir ?? 'down', visible: true, stepping: false,
    })
  }
  actors = nextActors

  // 错峰角色首次浮现轻提示
  if (!replaying && !tutSession && !staggeredAnnounced && curMap.zone === 'liudu_west' && nextActors.some((a) => a.id === 'char:cloaked')) {
    staggeredAnnounced = true
    if (actions.length > 0) {
      const t = newTurn()
      t.appendChild(el('p', 'sys-note', '细雨里，你留意到村口界石旁还立着一个一动不动的披斗篷人，不远处竖着一根空旗杆。'))
      scrollLogBottom()
    }
  }

  const nearestZonePlace = () => {
    const entries = Object.entries(curMap.places || {}).filter(([, info]) => !info.hidden)
    if (!entries.length) return pName
    entries.sort(([, a], [, b]) => Math.hypot(a.tx - hero.tx, a.ty - hero.ty) - Math.hypot(b.tx - hero.tx, b.ty - hero.ty))
    return entries[0][1].name
  }
  const hudPlaceText = lockedDisplayPlace ? placeName(lockedDisplayPlace) : (curMap.zone && !curMap.places[loc] ? nearestZonePlace() : pName)
  const spaceBadge = $('hud-space')
  spaceBadge.textContent = curMap.indoor ? '室内' : '室外'
  spaceBadge.className = `space-tag ${curMap.indoor ? 'indoor' : 'outdoor'}`
  $('hud-area').textContent = curMap.zone ? LIUDU_ZONE_NAME[curMap.zone] : area
  $('hud-place').textContent = hudPlaceText
  $('minimap-name').textContent = curMap.subLabel || (curMap.indoor ? pName : area)

  // 只在显示地名真正变化时轻闪定位条（避免与老周/佩尔交互时误闪！）
  if (lastHudPlaceText && lastHudPlaceText !== hudPlaceText) {
    const pill = document.querySelector('.loc-pill')
    pill.classList.remove('flash'); void pill.offsetWidth; pill.classList.add('flash')
  }
  lastHudPlaceText = hudPlaceText
  $('hud-stage').textContent = screen?.position?.stage?.name ? `此时 · ${screen.position.stage.name}` : ''

  syncAtmosphereToRenderer()
  cachedLeads = getCurrentStageLeadMeta()
  lastLoc = loc
  lastArea = area
}

// ============================================================================
// 关键信息与定时世界事件识别
// ============================================================================
function detectKeyClue(before, after, choice, r) {
  if (!before || !after) return false
  const hasPayload = Boolean((r.replies || []).length || (r.voices || []).length || (r.text && r.text.trim().length > 10))
  if (!hasPayload) return false

  const prevThings = new Set(before.knownThings || [])
  for (const t of (after.knownThings || [])) {
    if (!prevThings.has(t) && !String(t).startsWith('appearance:') && keyThingsSet.has(t)) return true
  }
  if (choice?.kind !== 'go') {
    const prevFacts = new Set((before.facts || []).map(factNorm))
    for (const f of (after.facts || [])) {
      const k = factNorm(f)
      if (!prevFacts.has(k) && keyFactsSet.has(k)) return true
    }
  }
  return false
}

function updateSkyFromEvents(contentIds) {
  if (!Array.isArray(contentIds)) return
  for (const id of contentIds) {
    if (id === 'sky_dusk' || id === 'grimm_leaves_at_dusk' || id === 'sky_beat_11' || id === 'sky_beat_12') lastSkyPhase = 'dusk'
    else if (/^(sky_dark_fall|sky_village_sleeps|sky_lamps_out|sky_wind_stops|moon_rises|a7_market_night_falls|golden_deer_night)$/.test(id)) lastSkyPhase = 'night'
    else if (/^(sky_lightens|luoen_relieved_at_dawn|a4_south_dawn_comes|a7_market_day_breaks)$/.test(id)) lastSkyPhase = 'dawn'
    else if (id === 'moon_sets') lastSkyPhase = 'night'
  }
}

function summarizePayload(r) {
  const parts = []
  for (const q of r.replies || []) {
    const txt = (q.text ?? q.sentence ?? '').trim()
    if (txt) parts.push(txt)
  }
  for (const v of r.voices || []) {
    const txt = (typeof v === 'string' ? v : (v.text ?? v.sentence ?? '')).trim()
    if (txt) parts.push(txt)
  }
  if (!parts.length && r.text) parts.push(String(r.text).trim())
  return parts.join('\n')
}

function addKeyInfo({ sourceId, sourceName, area, where, stageName, topic, text, manual = false }) {
  if (!text) return null
  const dup = infoNotes.find((n) => n.text === text && n.sourceName === sourceName)
  if (dup) return dup
  const loc = here()
  const note = {
    id: `info_${++noteSeq}`,
    sourceId: sourceId || 'char:generic',
    sourceName: sourceName || '线索',
    area: area || areaOf(loc),
    where: where || placeName(loc),
    stageName: stageName || screen?.position?.stage?.name || '',
    topic: topic || '',
    text,
    manual,
  }
  infoNotes.push(note)
  dirtyTabs.info = true
  return note
}

// ============================================================================
// 右侧故事流（增量追加，不整页重绘）
// ============================================================================
const logEl = $('log')

function newTurn(cls = '') {
  const t = el('div', 'turn ' + cls)
  if (!replaying) t.classList.add('fresh')
  if (lastTurnEl) lastTurnEl.classList.add('old')
  logEl.appendChild(t)
  lastTurnEl = t
  return t
}

function attachTurnHeader(turnEl, titleText, pinPayload = null, autoNote = null) {
  const top = el('div', 'turn-top')
  top.appendChild(el('div', 'turn-act', titleText))
  if (pinPayload?.text) {
    const btn = el('button', 'pin-btn' + (autoNote ? ' pinned' : ''), autoNote ? '📌 已记入信息' : '📌 记下')
    btn.type = 'button'
    btn.title = autoNote ? '此条已作为关键信息收录' : '手动把这一段记进“信息”栏'
    btn.onclick = () => {
      const existing = infoNotes.find((n) => n.text === pinPayload.text && n.sourceName === pinPayload.sourceName)
      if (existing) {
        if (existing.manual) {
          infoNotes = infoNotes.filter((n) => n.id !== existing.id)
          btn.classList.remove('pinned'); btn.textContent = '📌 记下'
          dirtyTabs.info = true
          if (currentTab === 'info') renderInfoTab()
          updateBadges()
          saveAutoLog()
          playSfx('ui_click')
        } else {
          switchTab('info')
        }
      } else {
        const added = addKeyInfo({ ...pinPayload, manual: true })
        if (added) added.pinBtn = btn
        btn.classList.add('pinned'); btn.textContent = '📌 已记入信息'
        pulseTab('tab-btn-info')
        if (currentTab === 'info') renderInfoTab()
        updateBadges()
        saveAutoLog()
        playSfx('clue')
      }
    }
    top.appendChild(btn)
  }
  turnEl.appendChild(top)
}

function appendSpeech(turnEl, byId, speakerName, text, cls = '') {
  if (!text) return
  const box = el('div', 'speech ' + cls)
  const avatar = document.createElement('img')
  avatar.className = 'avatar'
  avatar.src = portraitDataUrl(byId || 'player')
  avatar.alt = speakerName || ''
  box.appendChild(avatar)

  const body = el('div', 'speech-body')
  if (speakerName) body.appendChild(el('div', 'speaker', speakerName))
  body.appendChild(el('div', 'speech-text', text))
  box.appendChild(body)
  turnEl.appendChild(box)

  if (!replaying && byId && byId !== 'player') {
    faceActorTowardHero(byId)
  }
}

function appendRepliesAndVoices(turnEl, r) {
  for (const q of r.replies || []) {
    appendSpeech(turnEl, q.by || activeTargetId, q.name ?? (q.by ? nm(q.by) : ''), q.text ?? q.sentence, 'them')
  }
  for (const v of r.voices || []) {
    if (typeof v === 'string') turnEl.appendChild(el('p', 'narration', v))
    else appendSpeech(turnEl, v.by, v.name ?? (v.by ? nm(v.by) : ''), v.text ?? v.sentence, 'voice')
  }
}

function computeDeltas(before, after, invBefore, invAfter) {
  if (!before || !after) return []
  const out = []
  const b = before.numbers || {}, a = after.numbers || {}
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    const x = b[k] ?? 0, y = a[k] ?? 0
    if (x === y) continue
    const m = k.match(/^(\w+)\((.+)\)$/)
    if (!m) continue
    const [, what, whom] = m
    const d = y - x
    if (whom === 'player') {
      const at = ATTRS.find(([id]) => id === what)
      if (at) out.push({ kind: 'attr', label: `${at[1]} ${d > 0 ? '+' : ''}${d}`, short: `${d > 0 ? '+' : ''}${d}${at[2]}`, up: d > 0, target: 'player' })
      else if (what === 'health') out.push({ kind: 'health', label: `生命 ${d > 0 ? '+' : ''}${d}`, short: `${d > 0 ? '+' : ''}${d} 命`, up: d > 0, target: 'player' })
      else if (what === 'coins') out.push({ kind: 'coins', label: `铜钱 ${d > 0 ? '+' : ''}${d} 文`, short: `${d > 0 ? '+' : ''}${d} 文`, up: d > 0, target: 'player' })
      else if (what === 'collapse' && d > 0) out.push({ kind: 'collapse', label: '眼前一黑 · 勉强苏醒', short: '昏厥苏醒', up: false, target: 'player' })
    } else if (what === 'trust' && known(whom)) {
      out.push({ kind: 'trust', label: `${nm(whom)}的交情 ${d > 0 ? '+' : ''}${d}`, short: d > 0 ? '♥' : '✕', up: d > 0, target: whom })
    }
  }
  const prevMap = new Map(invBefore.map((i) => [i.id, i.name]))
  const nextMap = new Map(invAfter.map((i) => [i.id, i.name]))
  for (const [id, name] of nextMap) {
    if (!prevMap.has(id)) {
      out.push({ kind: 'item_gain', itemId: id, itemName: name, label: `收入背包 · ${name}`, short: `+${name}`, up: true, target: 'player' })
      if (!itemOrigin.has(id)) itemOrigin.set(id, { where: placeName(here()), via: activeTargetId ? nm(activeTargetId) : '沿途所得' })
    }
  }
  for (const [id, name] of prevMap) {
    if (!nextMap.has(id)) out.push({ kind: 'item_loss', itemId: id, itemName: name, label: `拿出 · ${name}`, short: `-${name}`, up: false, target: 'player' })
  }
  return out
}

function scrollLogBottom() {
  if (!replaying) requestAnimationFrame(() => { logEl.scrollTop = logEl.scrollHeight })
}

function faceActorTowardHero(id) {
  const a = actors.find((x) => x.id === id)
  if (!a || !a.isChar) return
  const dx = hero.tx - a.tx, dy = hero.ty - a.ty
  if (Math.abs(dx) > Math.abs(dy)) a.dir = dx > 0 ? 'right' : 'left'
  else a.dir = dy > 0 ? 'down' : 'up'
}

// ============================================================================
// 引擎同步 & 演出优先执行
// ============================================================================
async function refreshScreen() {
  if (tutSession) {
    screen = tutSession.screen()
    view = screen.audit.view
    customVals = {}
    inventory = tutSession.inventory()
    if (inventory.length && !inventory.some((x) => x.id === selectedBagItemId)) selectedBagItemId = inventory[0].id
    else if (!inventory.length) selectedBagItemId = null
    if (screen.mode === 'walk') walkChoices = screen.choices
    dirtyTabs.bag = dirtyTabs.info = dirtyTabs.me = true
    return
  }
  const [scr, inv] = await Promise.all([
    api({ op: 'choices', state: stateId }),
    api({ op: 'inventory', state: stateId }),
  ])
  if (scr.error) throw new Error(scr.error)
  screen = scr
  view = screen.audit?.view ?? view
  customVals = screen.audit?.custom ?? {}
  const rawInv = Array.isArray(inv?.items) ? inv.items : []
  inventory = [...keepsakeItems, ...rawInv.filter((x) => !keepsakeItems.some((k) => k.id === x.id))]
  if (inventory.length && !inventory.some((x) => x.id === selectedBagItemId)) selectedBagItemId = inventory[0].id
  else if (!inventory.length) selectedBagItemId = null

  if (screen.mode === 'walk') {
    walkChoices = screen.choices
    for (const c of walkChoices) {
      const id = tgt(c.id)
      if (id.startsWith('loc:')) seenLocs.add(id)
    }
  }
  if (view?.places?.player) {
    seenLocs.add(view.places.player)
    visitedLocs.add(view.places.player)
    visitedAreas.add(areaOf(view.places.player))
  }
  dirtyTabs.bag = dirtyTabs.info = dirtyTabs.me = true
}

// ============================================================================
// 新手轻引导与开场序幕
// ============================================================================
function renderCoach() {
  const bar = $('coach-bar')
  if (coachStep <= 0 || !$('prologue-modal').hidden) { bar.hidden = true; return }
  const isTut = Boolean(tutSession)
  const total = isTut ? 4 : 3
  const dict = isTut ? TUT_COACH : VILLAGE_COACH
  bar.hidden = false
  bar.classList.toggle('done', coachStep > total)
  $('coach-step').textContent = coachStep > total ? '✓' : `指引 ${coachStep}/${total}`
  $('coach-text').textContent = coachStep > total
    ? '新手引导完成 · 已踏入柳渡村，接下来全凭你自己拿主意'
    : (dict[coachStep] || '')
}

function advanceCoach(fromStep) {
  if (coachStep !== fromStep) return
  const total = tutSession ? 4 : 3
  clearTimeout(coachHideTimer)
  if (fromStep < total) {
    coachStep = fromStep + 1
    renderCoach()
  } else {
    coachStep = total + 1
    localStorage.setItem(GUIDE_KEY, 'done')
    renderCoach()
    coachHideTimer = setTimeout(() => { coachStep = 0; renderCoach() }, 3200)
  }
}

function dismissCoach() {
  clearTimeout(coachHideTimer)
  coachStep = 0
  localStorage.setItem(GUIDE_KEY, 'done')
  renderCoach()
}

function startTutorialPlay() {
  if ($('prologue-modal').hidden) return
  audio.uiClick()
  $('prologue-modal').hidden = true
  coachStep = 1
  renderCoach()
  const cue = tutSession?.openingCue || TUTORIAL_OPENING_CUE
  director.playStagingCue(cue, { actors, hero }).catch(() => {})
}

async function skipPrologueToLiudu() {
  audio.uiClick()
  $('prologue-modal').hidden = true
  await enterRealLiudu({ fromTutorial: false })
}

async function enterRealLiudu({ fromTutorial = true } = {}) {
  const handoff = (fromTutorial && tutSession && typeof tutSession.getHandoff === 'function')
    ? tutSession.getHandoff()
    : null
  const carriedKeepsakes = handoff
    ? (handoff.keepsakes || []).map((x) => ({ id: x.id, name: x.name }))
    : (fromTutorial && tutSession ? tutSession.inventory().map((x) => ({ id: x.id, name: x.name })) : [])
  const carriedOrigins = []
  if (handoff?.keepsakes?.length) {
    for (const k of handoff.keepsakes) {
      if (k.origin) carriedOrigins.push([k.id, k.origin])
    }
  } else {
    for (const k of carriedKeepsakes) {
      carriedOrigins.push([k.id, itemOrigin.get(k.id) || { where: '灰水官道 · 避雨茶棚', via: '脚夫留给过路人的干粮' }])
    }
  }
  const carriedPinned = fromTutorial
    ? infoNotes.filter((n) => n.manual).map(({ sourceId, sourceName, area, where, stageName, topic, text }) => ({
      sourceId, sourceName, area, where, stageName, topic, text,
    }))
    : []
  const carriedClues = handoff?.clues?.length ? handoff.clues : []
  if (handoff?.departureCue) {
    await director.playStagingCue(handoff.departureCue, { actors, hero }).catch(() => {})
  } else {
    flashTransition('柳渡', 'iris')
  }
  tutSession = null
  preferredLiuduZone = 'liudu_west'
  lockedLiuduZone = null
  lockedDisplayPlace = null
  pendingSpawn = null
  curMap = null
  actors = []
  lastLoc = null
  lastArea = null
  await bootWorldLiudu([], {
    fromTutorial,
    restoreKeepsakes: carriedKeepsakes,
    restoreItemOrigins: carriedOrigins,
    restorePinnedNotes: [...carriedPinned, ...carriedClues.map((c) => ({
      sourceId: c.sourceId, sourceName: c.sourceName, area: '灰水官道', where: c.where,
      stageName: '入村前', topic: c.topic, text: c.text, manual: false,
    }))],
  })
}

async function chooseChoice(choice, { quiet = false, suppressLog = false } = {}) {
  if (tutSession && choice.id === 'go:enter_liudu') {
    await enterRealLiudu({ fromTutorial: true })
    return true
  }

  const before = view
  const invBefore = [...inventory]
  const fromLoc = here()
  const fromArea = areaOf(fromLoc)
  const stageBefore = screen?.position?.stage?.id ?? lastStageId
  const rainBefore = !(before?.facts || []).includes('rain_stopped')
  const crumbBefore = [...pathCrumb]
  const targetBefore = activeTargetId

  let r
  if (tutSession) {
    r = tutSession.choose(choice.id)
    await refreshScreen()
  } else {
    r = await api({ op: 'choose', state: stateId, choice: choice.id })
    if (r.error) {
      const t = newTurn(); t.appendChild(el('p', 'sys-note', `（没能做成：${r.error}）`)); scrollLogBottom()
      return false
    }
    actions.push(choice.id)
    stateId = r.state
    await refreshScreen()
    saveAutoLog()
  }

  if (choice.kind === 'open') {
    const id = tgt(choice.id)
    activeTargetId = id
    met.add(id)
    if (view?.places?.[id]) lastSeenPlace.set(id, displayLocOf(id, view.places[id]))
    pathCrumb = [nm(id) || shortWho(choice)]
    if (!replaying && !tutSession) advanceCoach(1)
  } else if (choice.kind === 'cancel') {
    pathCrumb.pop()
  } else if (choice.kind === 'pick' && screen.mode === 'menu' && !r.step && !r.text && !(r.replies || []).length) {
    pathCrumb.push(choice.label)
  }
  if (screen.mode === 'walk') {
    pathCrumb = []
    activeTargetId = null
    if (lockedLiuduZone && !suppressLog) {
      preferredLiuduZone = lockedLiuduZone
      lockedLiuduZone = null
      lockedDisplayPlace = null
    }
  }

  const dList = computeDeltas(before, view, invBefore, inventory)
  const collapsed = dList.some((d) => d.kind === 'collapse')
  const diceOutcome = choice.outcomes && r.outcome ? (choice.outcomes.find((x) => x.id === r.outcome)?.label ?? r.outcome) : null
  if (diceOutcome) r._diceLabel = diceOutcome

  const rawContentIds = r?.audit?.contentIds || []
  const timedEvent = matchTimedEvent(rawContentIds, r)
  if (rawContentIds.length) updateSkyFromEvents(rawContentIds)

  const rainAfter = !(view?.facts || []).includes('rain_stopped')
  const rainJustStopped = rainBefore && !rainAfter

  // 新手引子引导推进（stagingCue 由下方 director.stageTurn 统一演出，绝不重复发声）
  if (tutSession && !replaying) {
    if (choice.id === 'go:tut:shelter') advanceCoach(1)
    if (choice.id === 'tut:ask_liudu') advanceCoach(2)
    if (choice.id === 'tut:take_pack') advanceCoach(3)
    if (choice.id === 'go:tut:road' && tutSession.flags.has('asked_liudu')) { coachStep = 4; renderCoach() }
  }

  const isKeyClue = tutSession ? Boolean(r.keyClue) : detectKeyClue(before, view, choice, r)
  const payloadText = summarizePayload(r)
  const primaryReply = (r.replies || [])[0] || (r.voices || []).find((v) => typeof v === 'object')
  const clueSourceId = primaryReply?.by || targetBefore || activeTargetId || 'player'
  const clueSourceName = primaryReply?.name || (clueSourceId !== 'player' ? nm(clueSourceId) : placeName(here()))
  const headLabel = choice.kind === 'pick' && crumbBefore.length
    ? [crumbBefore[0], ...crumbBefore.slice(1), choice.label].join(' · ')
    : choice.label

  let recordedNote = null
  if (isKeyClue && payloadText) {
    recordedNote = addKeyInfo({
      sourceId: clueSourceId,
      sourceName: clueSourceName,
      area: areaOf(here()),
      where: placeName(here()),
      stageName: screen?.position?.stage?.name || '',
      topic: choice.label,
      text: payloadText,
      manual: false,
    })
  }

  // 检查是否推进到了新的主线阶段
  const stageAfter = screen?.position?.stage?.id
  const stageAdvanced = Boolean(!tutSession && stageAfter && stageBefore && stageAfter !== stageBefore)
  if (stageAfter && !tutSession) lastStageId = stageAfter

  // 保存终幕触发时的终场原文，供终幕剧场展示
  const endingNow = r.position?.ending ?? screen?.position?.ending
  if (endingNow) {
    lastEndingText = [r.text, ...(r.replies || []).map((x) => x.text ?? x.sentence), ...(r.voices || []).map((v) => typeof v === 'string' ? v : (v.text ?? v.sentence))].filter(Boolean).join('\n\n')
  }

  // 先在左侧舞台演出来（演出优先于文字！全部掷骰/对话发声/物品聚光灯/受击倒下/雨停破封/定时事件/线索灵光统一由 StageDirector 编排）
  if (!replaying) {
    syncMapAndActors()
    await director.stageTurn({
      r, deltas: dList, actors, hero,
      activeTargetId: targetBefore || activeTargetId,
      onBagPulse: () => pulseTab('tab-btn-bag'),
      before, after: view,
      isKeyClue: Boolean(recordedNote),
      choice,
      map: curMap,
    })

    if (recordedNote) {
      pulseTab('tab-btn-info')
      advanceCoach(2)
    }
    if (dList.some((d) => d.kind === 'item_gain')) advanceCoach(2)
    if (curMap?.indoor) advanceCoach(3)
    if (stageAdvanced) showChapterBanner(stageAfter, screen?.position?.stage?.name)
  }

  const toLoc = here()
  const toArea = areaOf(toLoc)
  const movedArea = Boolean(toLoc && fromLoc && toArea !== fromArea && !suppressLog)
  const movedSpace = Boolean(toLoc && fromLoc && toLoc !== fromLoc && !suppressLog && isIndoorPlace(toLoc, placeName(toLoc)) !== isIndoorPlace(fromLoc, placeName(fromLoc)))

  const hasContent = Boolean(r.saidText || r.text || (r.replies || []).length || (r.voices || []).length || dList.length || diceOutcome || timedEvent)
  if (!suppressLog && (hasContent || (!quiet && choice.kind === 'pick'))) {
    const t = newTurn()
    attachTurnHeader(t, headLabel, payloadText ? {
      sourceId: clueSourceId,
      sourceName: clueSourceName,
      area: toArea,
      where: placeName(toLoc),
      stageName: screen?.position?.stage?.name || '',
      topic: choice.label,
      text: payloadText,
    } : null, recordedNote)

    if (movedArea || movedSpace) {
      const sh = el('div', 'turn-scene-shift')
      const icon = isIndoorPlace(toLoc, placeName(toLoc)) ? '🚪' : '📍'
      sh.innerHTML = `<span>${icon}</span><span>${movedArea ? '抵达' : '进入'} <strong></strong></span>`
      sh.querySelector('strong').textContent = movedArea ? `${toArea} · ${placeName(toLoc)}` : placeName(toLoc)
      t.appendChild(sh)
    }

    if (collapsed) {
      t.appendChild(el('div', 'turn-recovery', '⚠ 伤势过重，你眼前一黑倒了下去，勉强在附近安全处被人救醒。'))
    }

    if (timedEvent) {
      const ev = el('div', 'turn-event')
      const isSky = timedEvent.kind === 'moon' || timedEvent.kind === 'moon_set' || timedEvent.kind === 'dusk' || timedEvent.kind === 'night' || timedEvent.kind === 'dawn'
      ev.appendChild(el('span', 'turn-event-tag', `${isSky ? '☾' : '⏳'} ${timedEvent.kicker || '时局动静'}`))
      ev.appendChild(document.createTextNode(timedEvent.subtitle ? `${timedEvent.title} · ${timedEvent.subtitle}` : (timedEvent.title || '远处似乎有人影或世事在暗中变动。')))
      t.appendChild(ev)
    }

    if (diceOutcome) t.appendChild(el('div', `turn-dice ${r.outcome}`, `🎲 掷骰 · ${diceOutcome}`))

    if (toLoc && toLoc !== fromLoc && visits[toLoc]) {
      const nowSet = new Set(presentAt(toLoc)), was = visits[toLoc]
      const gone = [...was].filter((id) => !nowSet.has(id)), came = [...nowSet].filter((id) => !was.has(id))
      if (gone.length || came.length) {
        const bits = []
        if (gone.length) bits.push(`不在了：${gone.map(nm).join('、')}`)
        if (came.length) bits.push(`多了：${came.map(nm).join('、')}`)
        t.appendChild(el('div', 'turn-since', `上次来过之后，${bits.join('；')}。`))
      }
    }

    if (r.saidText) appendSpeech(t, 'player', '你', r.saidText, 'me')
    if (r.text) for (const para of String(r.text).split(/\n+/)) if (para.trim()) t.appendChild(el('p', 'narration', para.trim()))
    appendRepliesAndVoices(t, r)

    if (recordedNote) {
      t.appendChild(el('div', 'turn-clue-callout', `✦ 关键线索已收录至「信息」 · ${recordedNote.sourceName}`))
    }

    if (dList.length) {
      const row = el('div', 'delta-row')
      for (const d of dList) row.appendChild(el('span', `delta-chip ${d.up ? 'up' : 'down'}`, d.label))
      t.appendChild(row)
    }
    scrollLogBottom()
  }

  if (fromLoc && here() !== fromLoc) visits[fromLoc] = new Set(presentAt(fromLoc))
  if (endingNow && !replaying) checkEnding(r.position)
  return true
}

async function runAction(fn) {
  if (busy || ended) return
  busy = true
  document.body.classList.add('busy')
  try { await fn() }
  finally {
    busy = false
    document.body.classList.remove('busy')
    syncMapAndActors()
    renderUI()
  }
}

async function interactWithActor(id) {
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  await runAction(async () => {
    const relocated = Boolean(VISUAL_LOC_OVERRIDE[id])
    if (relocated && curMap?.zone) {
      lockedLiuduZone = curMap.zone
      lockedDisplayPlace = VISUAL_LOC_OVERRIDE[id]
    }

    let openC = screen.choices.find((c) => c.id === `open:${id}`)
    if (!openC) {
      const goEnt = screen.choices.find((c) => c.id === `go:${id}`)
      if (goEnt && !goEnt.disabled) { await chooseChoice(goEnt, { quiet: true, suppressLog: relocated }); openC = screen.choices.find((c) => c.id === `open:${id}`) }
    }
    if (!openC) {
      const act = actors.find((a) => a.id === id)
      const goLoc = act && screen.choices.find((c) => c.id === `go:${act.loc}`)
      if (goLoc && !goLoc.disabled) { await chooseChoice(goLoc, { quiet: true, suppressLog: relocated }); openC = screen.choices.find((c) => c.id === `open:${id}`) }
    }
    if (!openC) {
      lockedLiuduZone = null; lockedDisplayPlace = null
      const t = newTurn(); t.appendChild(el('p', 'sys-note', `眼下还不能和${nm(id)}打交道。`)); scrollLogBottom(); return
    }
    if (openC.disabled) {
      lockedLiuduZone = null; lockedDisplayPlace = null
      const t = newTurn(); t.appendChild(el('p', 'sys-note', openC.reason || `现在还不能找${nm(id)}。`)); scrollLogBottom(); return
    }
    faceActorTowardHero(id)
    switchTab('story')
    await chooseChoice(openC)
  })
}

async function triggerDoor(door) {
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  const targetLoc = door.to
  if (door.exitIndoor) {
    prevIndoorFrom = curMap?.indoorLoc
    const ret = LIUDU_DOOR_RETURNS[prevIndoorFrom]
    if (ret?.zone && ret.zone !== 'tut') preferredLiuduZone = ret.zone
  }
  const goC = screen.choices.find((c) => c.id === `go:${targetLoc}`)
  if (goC && !goC.disabled) {
    await runAction(() => chooseChoice(goC, { quiet: true }))
    return
  }
  const fallback = screen.choices.find((c) => c.id.startsWith('go:loc:') && !c.disabled && !isIndoorPlace(tgt(c.id), placeName(tgt(c.id))))
    || screen.choices.find((c) => c.id.startsWith('go:loc:') && !c.disabled)
  if (fallback) {
    await runAction(() => chooseChoice(fallback, { quiet: true }))
  } else if (goC?.disabled) {
    const t = newTurn(); t.appendChild(el('p', 'sys-note', goC.reason || '这扇门现在进不去。')); scrollLogBottom()
  }
}

async function stepBackMenu() {
  if (!screen || screen.mode !== 'menu' || busy) return
  const cancel = screen.choices.find((c) => c.kind === 'cancel')
  if (!cancel) return
  audio.uiBack()
  await runAction(() => chooseChoice(cancel, { quiet: true }))
}

// ============================================================================
// 终幕剧场（Ending Theater — 全结局呈现 + 无步数旅程回顾）
// ============================================================================
function checkEnding(pos) {
  const e = pos?.ending ?? screen?.position?.ending ?? (view?.ending ? { id: view.ending, name: view.ending } : null)
  if (!e || ended) return
  ended = true
  saveAutoLog()

  const endId = typeof e === 'string' ? e : e.id
  const facts = new Set(view?.facts || [])
  const cat = ENDING_CATALOG[endId] || {}
  const metaEnd = metaEndingMap.get(endId) || {}
  const variant = typeof cat.variantCheck === 'function' ? cat.variantCheck(facts) : null

  // 从 /meta.json ending.triggers 中匹配当前已达成的最具体结局变体
  let matchedTrigger = null
  if (Array.isArray(metaEnd.triggers)) {
    const hits = metaEnd.triggers
      .filter((tr) => Array.isArray(tr.facts) && tr.facts.length && tr.facts.every((f) => facts.has(factNorm(f))))
      .sort((a, b) => b.facts.length - a.facts.length)
    matchedTrigger = hits[0] || null
  }

  const title = (typeof e === 'object' && e.name) || metaEnd.name || cat.name || String(endId)
  const cnMood = typeof metaEnd.mood === 'string' && /[\u4e00-\u9fff]/.test(metaEnd.mood) ? metaEnd.mood : ''
  const cnCat = typeof metaEnd.category === 'string' && /[\u4e00-\u9fff]/.test(metaEnd.category) ? metaEnd.category : ''
  const banner = cat.banner || (cnMood ? `终幕 · ${cnMood}` : cnCat ? `终幕 · ${cnCat}` : (metaEnd.banner || '终幕 · 尘埃落定'))
  const moodKey = cat.mood || metaEnd.category || metaEnd.mood || 'dawn'
  const mood = ['dawn', 'amber', 'twilight', 'mist', 'sacred'].includes(moodKey)
    ? moodKey
    : (/sacrifice|sacred|solemn|moon/.test(moodKey) ? 'sacred' : /amber|crown|power/.test(moodKey) ? 'amber' : /dark|twilight|shadow/.test(moodKey) ? 'twilight' : /mist|wander|quiet|wind/.test(moodKey) ? 'mist' : 'dawn')
  const subtitle = variant?.subtitle || metaEnd.subtitle || cat.subtitle || '这一程终于走到了收场之处'
  const epilogueBase = matchedTrigger?.epilogue || variant?.epilogue || metaEnd.summary || metaEnd.epilogue || cat.epilogue || '连绵秋雨里的风声暂歇，你的选择已经落在灰水与银冠之间。'

  // 故事流里留一条正式终幕卡片
  const t = newTurn('ending')
  t.appendChild(el('div', 'turn-act', banner))
  t.appendChild(el('h2', '', title))
  scrollLogBottom()

  if (!replaying) {
    director.playEnding(endId, { endingName: title, hero }).catch(() => {})
  }

  // 渲染独立终幕剧场
  const theater = document.querySelector('.ending-theater')
  if (theater) theater.className = `ending-theater mood-${mood}`
  $('ending-banner').textContent = banner
  $('ending-title').textContent = title
  $('ending-subtitle').textContent = subtitle

  const epBox = $('ending-desc')
  epBox.textContent = ''
  if (lastEndingText) {
    for (const para of lastEndingText.split(/\n+/)) {
      if (para.trim()) epBox.appendChild(el('p', '', para.trim()))
    }
  }
  if (!lastEndingText || !lastEndingText.includes(epilogueBase.slice(0, 12))) {
    epBox.appendChild(el('p', '', epilogueBase))
  }

  // 旅程回顾（绝不含任何步数或计数门槛，只展示地域、线索、人物与抉择）
  const recap = $('ending-recap')
  recap.textContent = ''

  // 1. 走过的区域
  const areaBox = el('div', 'recap-box')
  areaBox.appendChild(el('h4', '', `走过的地域（${visitedAreas.size} 处）`))
  const areaChips = el('div', 'recap-chips')
  for (const a of visitedAreas) areaChips.appendChild(el('span', 'recap-chip', a))
  if (!visitedAreas.size) areaChips.appendChild(el('span', 'recap-chip', '柳渡'))
  areaBox.appendChild(areaChips)
  recap.appendChild(areaBox)

  // 2. 一路结识的人物
  const metChars = [...met].filter((id) => id.startsWith('char:'))
  const charBox = el('div', 'recap-box')
  charBox.appendChild(el('h4', '', `结识的面孔（${metChars.length} 人）`))
  const charChips = el('div', 'recap-chips')
  for (const cid of metChars.slice(0, 14)) {
    const ch = el('span', 'recap-chip')
    const img = document.createElement('img'); img.src = portraitDataUrl(cid); img.alt = ''
    ch.appendChild(img)
    ch.appendChild(el('span', '', nm(cid)))
    charChips.appendChild(ch)
  }
  if (metChars.length > 14) charChips.appendChild(el('span', 'recap-chip', `及另 ${metChars.length - 14} 人`))
  if (!metChars.length) charChips.appendChild(el('span', 'recap-chip', '独行旅人'))
  charBox.appendChild(charChips)
  recap.appendChild(charBox)

  // 3. 留下的抉择与印记
  const reachedMilestones = MILESTONE_LABELS.filter(([f]) => facts.has(f)).map(([, lbl]) => lbl)
  if (reachedMilestones.length) {
    const mBox = el('div', 'recap-box full')
    mBox.appendChild(el('h4', '', '留下的抉择与印记'))
    const mChips = el('div', 'recap-chips')
    for (const m of reachedMilestones) mChips.appendChild(el('span', 'recap-chip', `✦ ${m}`))
    mBox.appendChild(mChips)
    recap.appendChild(mBox)
  }

  // 4. 查明的关键线索
  const keyClues = infoNotes.filter((n) => !n.manual)
  const clueBox = el('div', 'recap-box full')
  clueBox.appendChild(el('h4', '', `拼出的关键线索（${keyClues.length} 条）`))
  if (keyClues.length) {
    const ul = el('ul', 'recap-clue-list')
    for (const n of keyClues.slice(0, 8)) {
      const li = el('li')
      li.appendChild(el('strong', '', `${n.sourceName}（${n.where}）：`))
      const snippet = n.text.length > 64 ? n.text.slice(0, 63) + '…' : n.text
      li.appendChild(document.createTextNode(snippet))
      ul.appendChild(li)
    }
    clueBox.appendChild(ul)
  } else {
    clueBox.appendChild(el('div', 'empty-tip', '一路轻装而行，未曾多作笔记。'))
  }
  recap.appendChild(clueBox)

  $('ending-modal').hidden = false
}

// ============================================================================
// 右侧菜单 UI（故事 / 背包 / 信息 / 自己 — 按可见页签惰性渲染）
// ============================================================================
function switchTab(name) {
  if (currentTab !== name) audio.pageFlip()
  currentTab = name
  if (document.activeElement?.closest?.('.tabs')) document.activeElement.blur()
  document.querySelectorAll('.tabs button').forEach((b) => {
    const active = b.dataset.tab === name
    b.classList.toggle('on', active)
    b.setAttribute('aria-selected', active ? 'true' : 'false')
  })
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('on', p.id === `tab-${name}`))
  if (name === 'bag' && dirtyTabs.bag) renderBagTab()
  else if (name === 'info' && dirtyTabs.info) renderInfoTab()
  else if (name === 'me' && dirtyTabs.me) renderMeTab()
  if (name === 'info' || name === 'bag') advanceCoach(2)
}

function updateBadges() {
  const bagBadge = $('bag-count')
  bagBadge.textContent = String(inventory.length)
  bagBadge.classList.toggle('empty', inventory.length === 0)

  const infoBadge = $('info-count')
  infoBadge.textContent = String(infoNotes.length)
  infoBadge.classList.toggle('empty', infoNotes.length === 0)

  const metCharCount = [...met].filter((id) => id.startsWith('char:')).length
  const dCount = $('dossier-count')
  if (dCount) dCount.textContent = `${metCharCount} 人`
}

function getCurrentStageLeadMeta() {
  const stageId = screen?.position?.stage?.id
  const st = stageId ? metaStageMap.get(stageId) : null
  const leadAreas = st?.focusAreas || []
  const leadIds = st?.about || []
  const leadLocs = leadIds.filter((id) => id.startsWith('loc:'))
  let leadPos = null
  if (curMap && !tutSession) {
    for (const lid of leadIds) {
      const act = actors.find((a) => a.id === lid && a.visible)
      if (act) { leadPos = { tx: act.tx, ty: act.ty }; break }
      if (curMap.places?.[lid]) { leadPos = { tx: curMap.places[lid].tx, ty: curMap.places[lid].ty }; break }
      const dr = curMap.doors?.find((d) => d.to === lid)
      if (dr) { leadPos = { tx: dr.tx, ty: dr.ty }; break }
    }
  }
  return { leadAreas, leadLocs, leadIds, leadPos }
}

function getBigMapState() {
  const loc = here()
  const leads = getCurrentStageLeadMeta()
  return {
    areaName: areaOf(loc),
    currentLoc: loc,
    curMap, hero, actors, worldMap, view, screen, walkChoices, meta, customVals, ended,
    visitedAreas, visitedLocs,
    leadAreas: leads.leadAreas,
    leadLocs: leads.leadLocs,
    leadIds: leads.leadIds,
    nm, placeName, areaOf, known, holds, displayLocOf, isActorPacedIn,
  }
}

function navigateFromBigMap(pin) {
  switchTab('story')
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  if (pin.kind === 'exit') {
    if (pin.locId === 'enter_liudu' && tutSession) {
      enterRealLiudu({ fromTutorial: true })
      return
    }
    if (!curMap?.indoor && curMap?.exits?.some((e) => e.loc === pin.exit?.loc)) {
      walkToTile(pin.exit.tx, pin.exit.ty, { thenExit: pin.exit })
    } else if (pin.exit) {
      triggerExit(pin.exit)
    } else if (pin.choice && !pin.choice.disabled) {
      runAction(() => chooseChoice(pin.choice))
    }
    return
  }
  if (pin.kind === 'door') {
    const dr = !curMap?.indoor && curMap?.doors?.find((d) => d.to === pin.locId)
    if (dr) walkToTile(dr.tx, dr.ty + 0.4, { thenDoor: dr })
    else if (pin.choice && !pin.choice.disabled) {
      if (LIUDU_ZONE_OF[pin.locId]) preferredLiuduZone = LIUDU_ZONE_OF[pin.locId]
      runAction(() => chooseChoice(pin.choice, { quiet: true }))
    }
    return
  }
  if (!curMap?.indoor && curMap?.places?.[pin.locId]) {
    walkToTile(curMap.places[pin.locId].tx, curMap.places[pin.locId].ty, { thenPlace: pin.locId })
  } else if (pin.choice && !pin.choice.disabled) {
    if (curMap?.indoor) prevIndoorFrom = curMap.indoorLoc
    if (LIUDU_ZONE_OF[pin.locId]) preferredLiuduZone = LIUDU_ZONE_OF[pin.locId]
    runAction(() => chooseChoice(pin.choice, { quiet: true }))
  }
}

function navigateActorFromBigMap(actorId, locId) {
  switchTab('story')
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  if (actors.some((a) => a.id === actorId && a.visible)) {
    walkToActor(actorId)
    return
  }
  const targetZone = LIUDU_ZONE_OF[locId]
  if (targetZone) preferredLiuduZone = targetZone
  const dr = !curMap?.indoor && curMap?.doors?.find((d) => d.to === locId)
  if (dr) walkToTile(dr.tx, dr.ty + 0.4, { thenDoor: dr })
  else interactWithActor(actorId)
}

async function travelWayFromBigMap(w) {
  switchTab('story')
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  const goes = new Map(walkChoices.filter((c) => c.kind === 'go').map((c) => [tgt(c.id), c]))
  const direct = goes.get(w.to), via = goes.get(w.from)
  await runAction(async () => {
    if (direct && !direct.disabled) await chooseChoice(direct)
    else if (via && !via.disabled) {
      await chooseChoice(via, { quiet: true })
      const next = screen.choices.find((c) => c.id === `go:${w.to}`)
      if (next && !next.disabled) await chooseChoice(next)
    }
  })
}

function renderUI() {
  if (!screen || !view) return
  renderQuickStats()
  updateBadges()
  renderDock()
  dirtyTabs.bag = dirtyTabs.info = dirtyTabs.me = true
  if (currentTab === 'bag') renderBagTab()
  else if (currentTab === 'info') renderInfoTab()
  else if (currentTab === 'me') renderMeTab()
  if (bigMap.isOpen) bigMap.refresh(getBigMapState())
  if (!$('dossier-modal').hidden) renderDossierModal()
}

function renderQuickStats() {
  const n = view.numbers || {}
  const hp = n['health(player)'] ?? 10
  $('qs-hearts').innerHTML = Array.from({ length: Math.max(10, hp) }, (_, i) => `<i class="${i < hp ? '' : 'gone'}"></i>`).join('')
  $('qs-coins').textContent = String(n['coins(player)'] ?? 0)
  $('qs-attrs').innerHTML = ATTRS.map(([k, , short]) => `<span>${short}<b>${n[`${k}(player)`] ?? 0}</b></span>`).join('')
}

function findContextualItemChoices(item) {
  if (!screen?.choices) return []
  const inspect = []
  const present = []
  const labelsHint = meta.itemMenus?.[item.id] || []
  for (const c of screen.choices) {
    if (c.disabled || c.kind === 'cancel') continue
    if (c.id === `open:${item.id}`) inspect.push(c)
    else if (labelsHint.includes(c.label) || c.label.includes(item.name)) present.push(c)
  }
  return { inspect, present, all: [...inspect, ...present] }
}

function renderBagTab() {
  dirtyTabs.bag = false
  const n = view?.numbers || {}
  $('bag-coins').textContent = String(n['coins(player)'] ?? 0)
  $('bag-slot-summary').textContent = `随身包袱 · ${inventory.length} / ${BAG_SLOTS} 格`

  const grid = $('bag-grid')
  grid.textContent = ''
  const totalSlots = Math.max(BAG_SLOTS, Math.ceil(inventory.length / 4) * 4)

  for (let i = 0; i < totalSlots; i++) {
    const item = inventory[i]
    const btn = el('button', 'inv-slot' + (item ? ' filled' : '') + (item && item.id === selectedBagItemId ? ' selected' : ''))
    btn.type = 'button'
    if (item) {
      const cat = itemCategoryInfo(item.id, item.name)
      const ctxActs = findContextualItemChoices(item)
      btn.title = `${item.name} · ${cat.label}${ctxActs.all.length ? '（眼下可用）' : ''}`
      const img = document.createElement('img')
      img.src = portraitDataUrl(item.id); img.alt = item.name
      btn.appendChild(img)
      if (ctxActs.all.length) btn.appendChild(el('span', 'slot-dot'))
      if (keepsakeItems.some((k) => k.id === item.id) || keyItemsSet.has(item.id) || item.id === 'item:ring') {
        btn.appendChild(el('span', 'slot-star', '★'))
      }
      btn.onclick = () => { selectedBagItemId = item.id; playSfx('ui_click'); renderBagTab() }
    } else {
      btn.disabled = true
    }
    grid.appendChild(btn)
  }

  const insp = $('bag-inspector')
  insp.textContent = ''
  const sel = inventory.find((x) => x.id === selectedBagItemId)
  if (!sel) {
    insp.appendChild(el('div', 'inv-empty-detail', inventory.length ? '点击上方格子查看物件详情。' : '包袱眼下空空如也。\n在沿途四处转转、替人办事或捡起物件，会收进这里。'))
    return
  }

  const cat = itemCategoryInfo(sel.id, sel.name)
  const heroRow = el('div', 'inv-item-hero')
  const frame = el('div', 'inv-icon-frame')
  const bigImg = document.createElement('img'); bigImg.src = portraitDataUrl(sel.id); bigImg.alt = sel.name
  frame.appendChild(bigImg)
  heroRow.appendChild(frame)
  const metaCol = el('div')
  metaCol.appendChild(el('h3', 'inv-item-name', sel.name))
  metaCol.appendChild(el('span', `inv-item-tag ${cat.cls}`, cat.label))
  heroRow.appendChild(metaCol)
  insp.appendChild(heroRow)

  const orig = itemOrigin.get(sel.id)
  insp.appendChild(el('div', 'inv-origin', orig ? `来源：${orig.where}（${orig.via}）` : '来源：随身携带的物件'))

  const tutPackMeta = TUTORIAL_KEEPSAKE_META?.[sel.id]
  const metaItem = meta.items?.[sel.id]
  if (tutPackMeta?.description) {
    insp.appendChild(el('div', 'inv-hint-note', tutPackMeta.description))
  } else if (metaItem?.keyItem || meta.itemMenus?.[sel.id]?.length) {
    const usedAreaHint = metaItem?.usedAreas?.length ? `似乎与「${metaItem.usedAreas.slice(0, 2).join(' / ')}」一带有关。` : '这件东西在对的人或地方眼前也许派得上用场。'
    insp.appendChild(el('div', 'inv-hint-note', usedAreaHint))
  }

  const { inspect, present } = findContextualItemChoices(sel)
  const actBox = el('div', 'inv-actions')
  actBox.appendChild(el('div', 'inv-actions-title', '眼前可用'))
  if (inspect.length || present.length) {
    for (const c of inspect) {
      const b = el('button', 'opt-btn')
      b.type = 'button'
      const main = el('div', 'opt-main')
      main.appendChild(el('div', '', `🔍 端详 / 查看：${sel.name}`))
      main.appendChild(el('div', 'inv-action-sub', '细看这件随身物件的细节'))
      b.appendChild(main)
      b.onclick = () => { switchTab('story'); runAction(() => chooseChoice(c)) }
      actBox.appendChild(b)
    }
    for (const c of present) {
      const b = el('button', 'opt-btn primary')
      b.type = 'button'
      const main = el('div', 'opt-main')
      const targetTxt = screen?.mode === 'menu' && activeTargetId ? `向${nm(activeTargetId)}出示 / 拿出` : '在当前场合使用'
      main.appendChild(el('div', '', `🤝 拿出：${c.label}`))
      main.appendChild(el('div', 'inv-action-sub', targetTxt))
      b.appendChild(main)
      b.onclick = () => { switchTab('story'); runAction(() => chooseChoice(c)) }
      actBox.appendChild(b)
    }
  } else {
    const tip = screen?.mode === 'menu'
      ? `眼下和${nm(activeTargetId)}的交谈里用不上这件东西。`
      : '走到需要它的人或地方跟前打开对话，就能从这里直接拿出或交出。'
    actBox.appendChild(el('div', 'empty-tip', tip))
  }
  insp.appendChild(actBox)
}

function getStageThreads(stId) {
  const knownT = new Set(view?.knownThings || [])
  const facts = new Set(view?.facts || [])
  if (stId === 'rumor') {
    return [
      { text: '辨认村口界石上的告示', done: knownT.has('notice_text') },
      { text: '找小蒂或村里人打听王城与河道的风声', done: knownT.has('king_rumor') || infoNotes.some((n) => n.sourceId?.startsWith('char:')) },
      { text: '去客栈、礼拜堂、铁匠铺或灰水河渡口转转', done: ['loc:liudu_inn', 'loc:liudu_chapel', 'loc:liudu_forge', 'loc:liudu_ferry'].some((id) => visitedLocs.has(id)) },
    ]
  }
  if (stId === 'road') {
    return [
      { text: '设法渡过灰水河抵达河东', done: facts.has('crossed_river') || visitedAreas.has('河东') },
      { text: '探明官道车阵与石桥前路的动静', done: visitedLocs.has('loc:stone_bridge') || visitedLocs.has('loc:caravan_camp') },
      { text: '沿官道北上抵达银冠城西门', done: visitedLocs.has('loc:silver_gate') },
    ]
  }
  if (stId === 'castle') {
    return [
      { text: '在银冠城门、药市、市集或大教堂打听进堡门路', done: ['loc:herb_market', 'loc:big_chapel', 'loc:market_fountain', 'loc:castle_gate'].some((id) => visitedLocs.has(id)) },
      { text: '设法进入银冠堡内部（正厅、楼梯或后廊）', done: ['loc:castle_hall', 'loc:castle_stair', 'loc:castle_kitchen'].some((id) => visitedLocs.has(id)) },
      { text: '亲眼见一见沉睡中的国王', done: facts.has('saw_king') || visitedLocs.has('loc:king_room') },
    ]
  }
  if (stId === 'cause') {
    return [
      { text: '追查年志缺页与二十一年前的旧约线索', done: knownT.has('yearbook_gap') || knownT.has('covenant') },
      { text: '打听知情人口风与那枚素银戒指的来历', done: knownT.has('ring_engraving') || knownT.has('ring_owner') || knownT.has('king_last_words') },
      { text: '查明国王沉睡的原因与静湖的规矩', done: knownT.has('kings_sleep') || knownT.has('undo_hint') || knownT.has('lake_rule') },
    ]
  }
  if (stId === 'ending') {
    return [
      { text: '核对随身信物与收集到的关键线索', done: inventory.some((i) => i.id === 'item:ring') || infoNotes.length >= 3 },
      { text: '前往静湖平石、银冠堡外庭或西关做出最后决定', done: ended || visitedLocs.has('loc:lake_flat') },
    ]
  }
  return []
}

function renderStageLead() {
  const box = $('stage-lead')
  if (!box || !screen) return
  const st = screen.position?.stage
  const stId = st?.id || 'rumor'
  const metaStage = metaStageMap.get(stId)
  const lead = STAGE_LEADS[stId] ?? { name: st?.name || metaStage?.name || '旅途', desc: metaStage?.what || '沿着自己感兴趣的人与风声探索吧。' }
  box.textContent = ''

  const head = el('div', 'lead-head')
  head.appendChild(el('span', 'lead-kicker', '眼下风声'))
  head.appendChild(el('span', 'lead-stage-pill', `阶段 · ${st?.name || lead.name}`))
  box.appendChild(head)
  box.appendChild(el('p', 'lead-desc', metaStage?.guidance || lead.desc))

  const threads = getStageThreads(stId)
  if (threads.length) {
    const list = el('div', 'lead-threads')
    for (const th of threads) {
      const row = el('div', 'lead-thread' + (th.done ? ' done' : ''))
      row.appendChild(el('span', 'lead-dot', th.done ? '✓' : '◦'))
      row.appendChild(el('span', '', th.text))
      list.appendChild(row)
    }
    box.appendChild(list)
  }
}

function renderInfoTab() {
  dirtyTabs.info = false
  renderStageLead()

  // 更新区域下拉筛选选项
  const regSel = $('info-region-select')
  if (regSel) {
    const areas = [...new Set(infoNotes.map((n) => n.area).filter(Boolean))]
    const curVal = infoFilterRegion
    regSel.textContent = ''
    regSel.appendChild(el('option', '', '全部区域')).value = ''
    for (const a of areas) {
      const opt = el('option', '', a)
      opt.value = a
      regSel.appendChild(opt)
    }
    regSel.value = areas.includes(curVal) ? curVal : ''
    infoFilterRegion = regSel.value
  }

  const box = $('info-list')
  box.textContent = ''
  const kw = ($('info-filter').value || '').trim().toLowerCase()
  const items = [...infoNotes].reverse().filter((n) => {
    if (infoFilterType === 'clue' && n.manual) return false
    if (infoFilterType === 'manual' && !n.manual) return false
    if (infoFilterRegion && n.area !== infoFilterRegion) return false
    if (!kw) return true
    return (
      n.sourceName.toLowerCase().includes(kw) || n.text.toLowerCase().includes(kw)
      || (n.where || '').toLowerCase().includes(kw) || (n.area || '').toLowerCase().includes(kw)
      || (n.topic || '').toLowerCase().includes(kw)
    )
  })

  if (!items.length) {
    box.appendChild(el('div', 'empty-tip', kw || infoFilterType !== 'all' || infoFilterRegion
      ? '没有匹配当前筛选条件的信息。'
      : '眼下还没有记下关键线索。\n去辨认村口告示、打听传言或翻看物件，真正有用的线索会自动收入这里。'))
    return
  }

  for (const n of items) {
    const card = el('div', 'info-card' + (n.manual ? ' manual' : ''))
    const head = el('div', 'info-head')
    const who = el('div', 'info-who')
    const img = document.createElement('img'); img.src = portraitDataUrl(n.sourceId); img.alt = ''
    who.appendChild(img)
    who.appendChild(el('b', '', n.sourceName))
    who.appendChild(el('span', 'info-where', `· ${n.where}`))
    head.appendChild(who)

    const right = el('div')
    right.style.display = 'flex'; right.style.alignItems = 'center'; right.style.gap = '4px'
    right.appendChild(el('span', 'info-badge', n.manual ? '手记' : '关键线索'))
    if (n.manual) {
      const rm = el('button', 'info-unpin', '×')
      rm.type = 'button'
      rm.title = '从信息栏移除'
      rm.onclick = () => {
        if (n.pinBtn) { n.pinBtn.classList.remove('pinned'); n.pinBtn.textContent = '📌 记下' }
        infoNotes = infoNotes.filter((x) => x.id !== n.id)
        renderInfoTab(); updateBadges(); saveAutoLog()
      }
      right.appendChild(rm)
    }
    head.appendChild(right)
    card.appendChild(head)

    if (n.area || n.stageName) {
      const tagRow = el('div', 'info-tags-row')
      if (n.area) tagRow.appendChild(el('span', 'info-tag-chip', `📍 ${n.area}`))
      if (n.stageName) tagRow.appendChild(el('span', 'info-tag-chip', `幕 · ${n.stageName}`))
      card.appendChild(tagRow)
    }

    if (n.topic) card.appendChild(el('div', 'info-topic', n.topic))
    card.appendChild(el('p', 'info-text', n.text))
    box.appendChild(card)
  }
}

function renderDock() {
  const headAv = $('dock-avatar')
  const titleEl = $('dock-title')
  const subEl = $('dock-sub')
  const backBtn = $('dock-back')
  const body = $('dock-body')
  body.textContent = ''
  hotkeys = []

  if (ended) {
    headAv.hidden = true; backBtn.hidden = true
    titleEl.textContent = '这一局已经收场'
    subEl.textContent = '可继续翻看记录、查看终幕剧场，或打开存档开启新周目'
    const reopen = el('button', 'opt-btn primary')
    reopen.type = 'button'
    reopen.appendChild(el('div', 'opt-main', '✦ 重新打开终幕剧场'))
    reopen.onclick = () => { $('ending-modal').hidden = false }
    body.appendChild(reopen)
    return
  }

  if (screen.mode === 'menu') {
    if (activeTargetId) { headAv.src = portraitDataUrl(activeTargetId); headAv.hidden = false }
    else headAv.hidden = true
    titleEl.textContent = pathCrumb.length ? pathCrumb.join(' · ') : '要做什么'
    subEl.textContent = '按 1–9 选择 · B 切到背包核对物件 · Esc 退回'
    const cancelChoice = screen.choices.find((c) => c.kind === 'cancel')
    backBtn.hidden = !cancelChoice
    backBtn.onclick = () => stepBackMenu()

    const live = screen.choices.filter((c) => c.kind !== 'cancel')
    live.forEach((c) => {
      const btn = el('button', 'opt-btn')
      btn.type = 'button'
      const idx = !c.disabled && hotkeys.length < 9 ? hotkeys.length + 1 : null
      if (idx) { hotkeys.push(() => runAction(() => chooseChoice(c))); btn.appendChild(el('kbd', 'opt-k', String(idx))) }
      const main = el('div', 'opt-main')
      main.appendChild(el('div', '', c.label))
      if (c.outcomes?.length || (c.disabled && c.reason)) {
        const metaRow = el('div', 'opt-meta')
        if (c.outcomes?.length) metaRow.appendChild(el('span', 'opt-risk', `🎲 掷骰（${c.outcomes.map((o) => o.label).join(' / ')}）`))
        if (c.disabled && c.reason) metaRow.appendChild(el('span', 'opt-why', c.reason))
        main.appendChild(metaRow)
      }
      btn.appendChild(main)
      if (c.disabled) btn.disabled = true
      else btn.onclick = () => runAction(() => chooseChoice(c))
      body.appendChild(btn)
    })

    if (cancelChoice) {
      const cb = el('button', 'opt-btn cancel')
      cb.type = 'button'
      cb.appendChild(el('kbd', 'opt-k', 'Esc'))
      cb.appendChild(el('div', 'opt-main', cancelChoice.label === '取消' ? '走开 / 退回' : cancelChoice.label))
      cb.onclick = () => stepBackMenu()
      body.appendChild(cb)
    }
    return
  }

  headAv.hidden = true; backBtn.hidden = true
  const loc = here()
  const near = findNearestActor()
  const nearDoor = findNearestDoor()
  titleEl.textContent = `${placeName(loc)} · 周围`
  subEl.textContent = near
    ? `靠近了 ${near.name}，按 E 交谈或直接点选下方`
    : nearDoor ? `站在门口，按 E ${nearDoor.label}` : '左图自由走动，推门进屋或点下方人物'

  if (near) {
    const openC = screen.choices.find((c) => c.id === `open:${near.id}`)
    const btn = el('button', 'opt-btn primary')
    btn.type = 'button'
    btn.appendChild(el('kbd', 'opt-k', 'E'))
    btn.appendChild(el('div', 'opt-main', openC?.label || `和${near.name}打交道`))
    btn.onclick = () => interactWithActor(near.id)
    body.appendChild(btn)
  } else if (nearDoor) {
    const btn = el('button', 'opt-btn primary')
    btn.type = 'button'
    btn.appendChild(el('kbd', 'opt-k', 'E'))
    btn.appendChild(el('div', 'opt-main', nearDoor.label))
    btn.onclick = () => triggerDoor(nearDoor)
    body.appendChild(btn)
  }

  const locActions = screen.choices.filter((c) => c.id.startsWith('open:loc:') || (!/^(go|open):(char|item|loc):/.test(c.id) && c.kind !== 'cancel'))
  for (const c of locActions) {
    const btn = el('button', 'opt-btn')
    btn.type = 'button'
    const idx = !c.disabled && hotkeys.length < 9 ? hotkeys.length + 1 : null
    if (idx) { hotkeys.push(() => runAction(() => chooseChoice(c))); btn.appendChild(el('kbd', 'opt-k', String(idx))) }
    const main = el('div', 'opt-main')
    main.appendChild(el('div', '', c.label))
    if (c.disabled && c.reason) main.appendChild(el('div', 'opt-meta', c.reason))
    btn.appendChild(main)
    if (c.disabled) btn.disabled = true
    else btn.onclick = () => runAction(() => chooseChoice(c))
    body.appendChild(btn)
  }

  const localActors = actors.filter((a) => a.visible && a.loc === loc)
  if (localActors.length) {
    const grid = el('div', 'near-grid')
    for (const a of localActors) {
      const chip = el('button', 'near-chip' + (near?.id === a.id ? ' active' : ''))
      chip.type = 'button'
      const img = document.createElement('img'); img.src = portraitDataUrl(a.id); img.alt = ''
      chip.appendChild(img); chip.appendChild(el('span', '', a.name))
      chip.onclick = () => walkToActor(a.id)
      grid.appendChild(chip)
    }
    body.appendChild(grid)
  } else if (!locActions.length && !near && !nearDoor) {
    body.appendChild(el('div', 'dock-empty', curMap?.indoor ? '走到发亮的门垫即可出门回到外面。' : '在左图四处走走，推开房门看看屋里有什么人。'))
  }
}

function renderMeTab() {
  dirtyTabs.me = false
  const n = view.numbers || {}
  const facts = new Set(view.facts || [])
  const atmo = getWorldAtmosphere()
  const hp = n['health(player)'] ?? 10
  const maxHp = Math.max(10, hp)
  const collapses = n['collapse(player)'] ?? 0

  // 1. 当前处境与身心状态
  const envBox = $('me-env')
  envBox.textContent = ''
  envBox.appendChild(el('h3', 'sec-title', '身处与状态'))
  const envCard = el('div', 'me-card')

  const grid = el('div', 'me-env-grid')
  const c1 = el('div', 'me-env-cell')
  c1.appendChild(el('small', '', '眼下所在'))
  c1.appendChild(el('strong', '', `${areaOf(here())} · ${placeName(here())}`))
  const c2 = el('div', 'me-env-cell')
  c2.appendChild(el('small', '', '天色气象'))
  c2.appendChild(el('strong', '', `${atmo.label} · ${atmo.fullDesc}`))
  grid.appendChild(c1); grid.appendChild(c2)
  envCard.appendChild(grid)

  const condInfo = hp >= 8 ? { label: '安然无恙', cls: 'ok' }
    : hp >= 5 ? { label: '略有擦伤', cls: 'mid' }
    : { label: '伤势颇重', cls: 'bad' }
  const hpWrap = el('div', 'hp-bar-wrap')
  hpWrap.appendChild(el('span', 'qs-lbl', `生命 ${hp}/${maxHp}`))
  const track = el('div', 'hp-bar-track')
  const fill = el('div', `hp-bar-fill ${condInfo.cls}`)
  fill.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`
  track.appendChild(fill)
  hpWrap.appendChild(track)
  hpWrap.appendChild(el('span', `cond-pill ${condInfo.cls}`, condInfo.label))
  envCard.appendChild(hpWrap)

  if (collapses > 0) {
    envCard.appendChild(el('div', 'info-sub', `此行曾因伤势过重昏厥 ${collapses} 次，幸得旁人拉回安全处。`))
  }
  envBox.appendChild(envCard)

  // 2. 属性与随身盘缠
  const sBox = $('me-stats')
  sBox.textContent = ''
  sBox.appendChild(el('h3', 'sec-title', '本事与盘缠'))
  const list = el('div', 'card-list')
  for (const [k, label, , desc] of ATTRS) {
    const v = n[`${k}(player)`] ?? 0
    const row = el('div', 'stat-row')
    const left = el('span')
    left.appendChild(document.createTextNode(label))
    left.appendChild(el('span', 'stat-row-sub', desc))
    row.appendChild(left)
    row.appendChild(el('span', 'pips', '●'.repeat(Math.max(0, v)) + '○'.repeat(Math.max(0, 5 - v))))
    list.appendChild(row)
  }
  const cRow = el('div', 'stat-row')
  cRow.appendChild(el('span', '', '随身铜钱'))
  cRow.appendChild(el('strong', '', `${n['coins(player)'] ?? 0} 文`))
  list.appendChild(cRow)
  sBox.appendChild(list)

  // 3. 眼下风声动向与沿途印象（无步数、自然中文）
  const trBox = $('me-traits')
  trBox.textContent = ''
  const activePressures = PRESSURE_FACTS.filter(([f]) => facts.has(f)).map(([, txt]) => txt)
  const reached = MILESTONE_LABELS.filter(([f]) => facts.has(f)).map(([, txt]) => txt)
  const apps = (view.knownThings || []).filter((t) => APPEARANCE_LABELS[t]).map((t) => APPEARANCE_LABELS[t])

  if (activePressures.length || reached.length || apps.length) {
    trBox.appendChild(el('h3', 'sec-title', '时局与经历'))
    const chips = el('div', 'trait-chips')
    for (const p of activePressures) chips.appendChild(el('span', 'trait-chip pressure', p))
    for (const r of reached) chips.appendChild(el('span', 'trait-chip', `✦ ${r}`))
    for (const a of apps) chips.appendChild(el('span', 'trait-chip', a))
    trBox.appendChild(chips)
  }

  // 4. 交情（点击直达人物志查看）
  const tBox = $('me-trust')
  tBox.textContent = ''
  tBox.appendChild(el('h3', 'sec-title', '交情（点击查看人物志）'))
  const rows = Object.entries(n)
    .map(([k, val]) => [k.match(/^trust\((.+)\)$/)?.[1], val])
    .filter(([id, val]) => id && known(id) && val)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))

  if (rows.length) {
    const tList = el('div', 'card-list')
    for (const [id, val] of rows) {
      const row = el('div', 'trust-row clickable')
      const who = el('div', 'trust-who')
      const img = document.createElement('img'); img.src = portraitDataUrl(id); img.alt = ''
      who.appendChild(img); who.appendChild(el('span', '', nm(id)))
      row.appendChild(who)
      row.appendChild(el('span', `trust-val ${val > 0 ? 'pos' : 'neg'}`, val > 0 ? `+${val}` : String(val)))
      row.onclick = () => openDossierModal(id)
      tList.appendChild(row)
    }
    tBox.appendChild(tList)
  } else {
    tBox.appendChild(el('div', 'empty-tip', '还没和谁结下深浅交情。'))
  }
}

// ============================================================================
// 独立界面：人物志（Character Dossier）
// ============================================================================
function collectDossierCharacters() {
  const allIds = new Set()
  for (const id of met) if (id.startsWith('char:')) allIds.add(id)
  for (const id of (view?.knownNames || [])) if (id.startsWith('char:')) allIds.add(id)
  for (const id of Object.keys(view?.places || {})) if (id.startsWith('char:')) allIds.add(id)
  for (const id of metaCharMap.keys()) if (id.startsWith('char:')) allIds.add(id)

  const n = view?.numbers || {}
  const list = []
  for (const id of allIds) {
    const isMet = met.has(id)
    const isKnown = isMet || known(id)
    const info = metaCharMap.get(id) || {}
    const locId = lastSeenPlace.get(id) || (isKnown && view?.places?.[id] ? displayLocOf(id, view.places[id]) : (info.initialPlace || info.at))
    const region = info.regionName || info.initialArea || info.region || (locId ? areaOf(locId) : '未知')
    const place = locId ? placeName(locId) : (info.initialArea || info.regionName || '行踪未明')
    const trust = n[`trust(${id})`] ?? 0
    const clues = infoNotes.filter((note) => note.sourceId === id)
    const memLines = []
    const playerMem = view?.memory?.player || []
    for (const m of playerMem) {
      if (m.by === id && m.said) memLines.push(m.said)
    }
    list.push({
      id,
      name: nm(id),
      isMet,
      isKnown,
      region,
      place,
      locId,
      trust,
      role: info.role || info.brief || '',
      tags: Array.isArray(info.tags) ? info.tags : [],
      major: Boolean(info.major),
      clues,
      memCount: memLines.length,
    })
  }
  list.sort((a, b) => (b.isMet ? 2 : b.isKnown ? 1 : 0) - (a.isMet ? 2 : a.isKnown ? 1 : 0)
    || Math.abs(b.trust) - Math.abs(a.trust)
    || b.clues.length - a.clues.length
    || a.name.localeCompare(b.name, 'zh'))
  return list
}

function openDossierModal(focusCharId = null) {
  if (focusCharId) {
    selectedDossierId = focusCharId
    if (!met.has(focusCharId)) dossierFilter = 'known'
  }
  $('dossier-modal').hidden = false
  renderDossierModal()
  playSfx('ui_open')
}

function closeDossierModal() {
  $('dossier-modal').hidden = true
}

function renderDossierModal() {
  const all = collectDossierCharacters()
  const regSel = $('dossier-region-select')
  const regions = [...new Set(all.filter((c) => dossierFilter === 'all' || (dossierFilter === 'known' ? c.isKnown : c.isMet)).map((c) => c.region).filter(Boolean))]
  if (regSel) {
    regSel.textContent = ''
    regSel.appendChild(el('option', '', '全部区域')).value = ''
    for (const r of regions) {
      const o = el('option', '', r); o.value = r; regSel.appendChild(o)
    }
    regSel.value = regions.includes(dossierRegion) ? dossierRegion : ''
    dossierRegion = regSel.value
  }

  const kw = ($('dossier-search').value || '').trim().toLowerCase()
  const filtered = all.filter((c) => {
    if (dossierFilter === 'met' && !c.isMet) return false
    if (dossierFilter === 'known' && !c.isKnown) return false
    if (dossierRegion && c.region !== dossierRegion) return false
    if (!kw) return true
    return c.name.toLowerCase().includes(kw) || c.region.toLowerCase().includes(kw) || c.place.toLowerCase().includes(kw) || c.role.toLowerCase().includes(kw)
  })

  for (const b of document.querySelectorAll('#dossier-filter-tabs button')) {
    b.classList.toggle('on', b.dataset.dfilter === dossierFilter)
  }

  const listEl = $('dossier-list')
  listEl.textContent = ''
  if (!filtered.length) {
    listEl.appendChild(el('div', 'empty-tip', dossierFilter === 'met'
      ? '尚未结识符合条件的人物。可以先在村里四处搭话，或切换至「风闻所及」。'
      : '没有找到符合条件的人物。'))
    $('dossier-detail').innerHTML = '<div class="empty-tip">在左侧选择一位人物查看详情与相关线索。</div>'
    return
  }

  if (!selectedDossierId || !filtered.some((c) => c.id === selectedDossierId)) {
    selectedDossierId = filtered[0].id
  }

  for (const c of filtered) {
    const item = el('button', 'dossier-item' + (c.id === selectedDossierId ? ' selected' : ''))
    item.type = 'button'
    const img = document.createElement('img'); img.src = portraitDataUrl(c.id); img.alt = c.name
    item.appendChild(img)

    const main = el('div', 'dossier-item-main')
    main.appendChild(el('div', 'dossier-item-name', c.isKnown ? c.name : '未曾谋面之人'))
    main.appendChild(el('div', 'dossier-item-sub', c.isKnown ? `${c.region} · ${c.place}` : `${c.region}`))
    item.appendChild(main)

    const right = el('div', 'dossier-item-meta')
    right.appendChild(el('span', 'dossier-met-dot' + (c.isMet ? '' : ' rumor'), c.isMet ? '已结识' : (c.isKnown ? '风闻' : '未知')))
    if (c.trust) right.appendChild(el('span', `trust-val ${c.trust > 0 ? 'pos' : 'neg'}`, c.trust > 0 ? `+${c.trust}` : String(c.trust)))
    item.appendChild(right)

    item.onclick = () => { selectedDossierId = c.id; playSfx('ui_click'); renderDossierModal() }
    listEl.appendChild(item)
  }

  const sel = filtered.find((c) => c.id === selectedDossierId) || filtered[0]
  const det = $('dossier-detail')
  det.textContent = ''

  const heroRow = el('div', 'dossier-hero')
  const frame = el('div', 'dossier-portrait-frame')
  const bigImg = document.createElement('img'); bigImg.src = portraitDataUrl(sel.id); bigImg.alt = sel.name
  frame.appendChild(bigImg)
  heroRow.appendChild(frame)

  const hInfo = el('div')
  hInfo.appendChild(el('h3', '', sel.isKnown ? sel.name : '尚未谋面的风闻人物'))
  const badges = el('div', 'dossier-badges')
  badges.appendChild(el('span', 'dossier-badge', `📍 ${sel.region}`))
  if (sel.isKnown && sel.place) badges.appendChild(el('span', 'dossier-badge', `最后所见：${sel.place}`))
  if (sel.major && sel.isKnown) badges.appendChild(el('span', 'dossier-badge', '✦ 关键人物'))
  if (sel.trust) badges.appendChild(el('span', `dossier-badge ${sel.trust > 0 ? 'pos' : 'neg'}`, `交情 ${sel.trust > 0 ? '+' : ''}${sel.trust}`))
  if (sel.isKnown && sel.tags?.length) {
    for (const tg of sel.tags.slice(0, 3)) badges.appendChild(el('span', 'dossier-badge', tg))
  }
  hInfo.appendChild(badges)
  heroRow.appendChild(hInfo)
  det.appendChild(heroRow)

  if (sel.isKnown && sel.role) {
    det.appendChild(el('div', 'dossier-role-box', sel.role))
  } else if (!sel.isKnown) {
    det.appendChild(el('div', 'dossier-role-box', '尚未在旅途中见过或听闻此人，待走近相应地域后自然会留下记录。'))
  }

  const sec = el('div')
  sec.appendChild(el('h4', 'sec-title', `从其口中记下的线索与手记（${sel.clues.length}）`))
  if (sel.clues.length) {
    const cList = el('div', 'dossier-clues-list')
    for (const cl of sel.clues) {
      const ci = el('div', 'dossier-clue-item')
      ci.appendChild(el('div', 'dossier-clue-meta', `${cl.where}${cl.topic ? ` · ${cl.topic}` : ''}${cl.manual ? '（手记）' : '（关键线索）'}`))
      ci.appendChild(el('div', '', cl.text))
      cList.appendChild(ci)
    }
    sec.appendChild(cList)
  } else {
    sec.appendChild(el('div', 'empty-tip', sel.isMet
      ? '已经照过面，暂未从对方口中记下关键线索。'
      : '还未正式上前交谈。'))
  }
  det.appendChild(sec)
}

// ============================================================================
// 独立界面：设置与操作说明
// ============================================================================
function syncSettingsUI() {
  applyAudioSettings()
  const sfxEl = $('set-sfx-vol')
  if (sfxEl) { sfxEl.value = String(Math.round(settings.sfxVolume * 100)); $('set-sfx-vol-val').textContent = `${sfxEl.value}%` }
  const ambEl = $('set-amb-vol')
  if (ambEl) { ambEl.value = String(Math.round(settings.ambienceVolume * 100)); $('set-amb-vol-val').textContent = `${ambEl.value}%` }

  for (const b of document.querySelectorAll('#set-stage-speed button')) {
    b.classList.toggle('on', b.dataset.speed === settings.stageSpeed)
  }
  for (const b of document.querySelectorAll('#set-zoom-group button')) {
    b.classList.toggle('on', Number(b.dataset.zoom) === renderer.zoom)
  }
  $('zoom-label').textContent = `${renderer.zoom}×`
  $('btn-rain').classList.toggle('on', settings.rain)
  const rt = $('set-rain-toggle')
  if (rt) {
    rt.textContent = settings.rain ? '显示雨丝' : '已关雨丝'
    rt.classList.toggle('on', settings.rain)
  }
}

function openSettingsModal() {
  syncSettingsUI()
  $('settings-modal').hidden = false
  playSfx('ui_open')
}

function closeSettingsModal() {
  $('settings-modal').hidden = true
}

// ============================================================================
// 左侧像素地图走动、寻路与推门
// ============================================================================
function findNearestActor() {
  let best = null
  for (const a of actors) {
    if (!a.visible) continue
    const d = Math.hypot(a.tx - hero.tx, a.ty - hero.ty)
    const lim = (a.id === 'item:boat' || a.id === 'item:old_zhou_cart') ? INTERACT_DIST + 0.8 : INTERACT_DIST
    if (d <= lim && (!best || d < best.d)) best = { ...a, d }
  }
  return best
}

function findNearestDoor() {
  if (!curMap?.doors?.length) return null
  let best = null
  for (const dr of curMap.doors) {
    const d = Math.hypot(dr.tx - hero.tx, dr.ty - hero.ty)
    if (d <= 1.75 && (!best || d < best.d)) best = { ...dr, d }
  }
  return best
}

function walkToTile(tx, ty, { thenActor = null, thenExit = null, thenPlace = null, thenDoor = null } = {}) {
  if (!curMap) return
  const pts = findPath(curMap, hero.tx, hero.ty, tx, ty)
  if (!pts) {
    if (thenActor) interactWithActor(thenActor)
    else if (thenDoor) triggerDoor(thenDoor)
    else if (thenExit) triggerExit(thenExit)
    else if (thenPlace) {
      const goC = screen?.choices?.find((c) => c.id === `go:${thenPlace}`)
      if (goC && !goC.disabled) runAction(() => chooseChoice(goC, { quiet: true }))
    }
    return
  }
  walkTask = { pts, thenActor, thenExit, thenPlace, thenDoor, stuck: 0, last: null }
}

function walkToActor(id) {
  const a = actors.find((x) => x.id === id && x.visible)
  if (!a) return
  if (Math.hypot(a.tx - hero.tx, a.ty - hero.ty) <= INTERACT_DIST) { interactWithActor(id); return }
  const cands = [
    [a.tx, a.ty + 1.15], [a.tx - 1.15, a.ty + 0.3], [a.tx + 1.15, a.ty + 0.3], [a.tx, a.ty - 1.15],
  ].filter(([x, y]) => {
    const gx = Math.floor(x), gy = Math.floor(y)
    return curMap && gx >= 1 && gy >= 1 && gx < curMap.W - 1 && gy < curMap.H - 1 && !curMap.solid[gy * curMap.W + gx]
  })
  cands.sort((p, q) => Math.hypot(p[0] - hero.tx, p[1] - hero.ty) - Math.hypot(q[0] - hero.tx, q[1] - hero.ty))
  const [tx, ty] = cands[0] ?? [a.tx, a.ty]
  walkToTile(tx, ty, { thenActor: id })
}

async function triggerExit(exit) {
  if (!screen || screen.mode !== 'walk' || busy || ended) return
  if (tutSession && exit.loc === 'enter_liudu') {
    await enterRealLiudu({ fromTutorial: true })
    return
  }
  if (exit.subZone && exit.toZone) {
    preferredLiuduZone = exit.toZone
    lockedLiuduZone = null
    pendingSpawn = exit.spawnAt || null
    const goSub = screen.choices.find((c) => c.id === `go:${exit.loc}`)
    if (goSub && !goSub.disabled) {
      await runAction(() => chooseChoice(goSub, { quiet: true }))
    } else {
      syncMapAndActors()
      renderUI()
    }
    return
  }
  const direct = screen.choices.find((c) => c.id === `go:${exit.loc}`)
  if (direct) {
    if (direct.disabled) {
      const now = performance.now()
      if ((deniedUntil[exit.loc] ?? 0) < now - 5000) {
        deniedUntil[exit.loc] = now
        const t = newTurn(); t.appendChild(el('p', 'sys-note', direct.reason || `眼下去不了${exit.label}。`)); scrollLogBottom()
      }
      return
    }
    await runAction(() => chooseChoice(direct))
    return
  }
  const via = screen.choices.find((c) => c.id === `go:${exit.from || 'loc:liudu_gate'}`)
  if (via && !via.disabled) {
    await runAction(async () => {
      await chooseChoice(via, { quiet: true })
      const next = screen.choices.find((c) => c.id === `go:${exit.loc}`)
      if (next && !next.disabled) await chooseChoice(next)
    })
  } else if (exit.how === 'action') {
    const t = newTurn(); t.appendChild(el('p', 'sys-note', `往${exit.label.replace(/^往/, '')}不能直接走过去，得在附近找办法。`)); scrollLogBottom()
  }
}

function canStand(tx, ty) {
  if (!curMap) return false
  const r = 0.2
  for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
    const gx = Math.floor(tx + ox), gy = Math.floor(ty + oy)
    if (gx < 0 || gy < 0 || gx >= curMap.W || gy >= curMap.H || curMap.solid[gy * curMap.W + gx]) return false
  }
  return true
}

function stepMovement(dt) {
  if (!curMap || !screen || anyModalOpen()) return
  let vx = 0, vy = 0
  if (screen.mode === 'walk' && !busy && !ended) {
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) vy -= 1
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) vy += 1
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) vx -= 1
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) vx += 1
  }
  if (vx || vy) {
    walkTask = null
    const len = Math.hypot(vx, vy); vx /= len; vy /= len
  } else if (walkTask && screen.mode === 'walk' && !busy && !ended) {
    const [wx, wy] = walkTask.pts[0]
    const dx = wx - hero.tx, dy = wy - hero.ty, d = Math.hypot(dx, dy)
    if (walkTask.last) walkTask.stuck = Math.hypot(hero.tx - walkTask.last[0], hero.ty - walkTask.last[1]) < dt * 0.5 ? walkTask.stuck + dt : 0
    walkTask.last = [hero.tx, hero.ty]
    if (walkTask.pts.length > 1 && d < 0.42) { walkTask.pts.shift(); walkTask.stuck = 0 }
    else if (d < 0.36 || walkTask.stuck > 0.9) {
      const { thenActor, thenExit, thenPlace, thenDoor } = walkTask
      walkTask = null
      if (thenActor) setTimeout(() => interactWithActor(thenActor), 30)
      else if (thenDoor) setTimeout(() => triggerDoor(thenDoor), 30)
      else if (thenExit) setTimeout(() => triggerExit(thenExit), 30)
      else if (thenPlace && here() !== thenPlace) {
        const goC = screen.choices.find((c) => c.id === `go:${thenPlace}`)
        if (goC && !goC.disabled) runAction(() => chooseChoice(goC, { quiet: true }))
      }
    } else { vx = dx / d; vy = dy / d }
  }

  hero.moving = Boolean(vx || vy)
  if (hero.moving) {
    hero.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up')
    const step = HERO_SPEED * dt
    if (canStand(hero.tx + vx * step, hero.ty)) hero.tx += vx * step
    if (canStand(hero.tx, hero.ty + vy * step)) hero.ty += vy * step
    hero.walkDist += step

    if (hero.walkDist - lastStepSoundDist >= 1.15) {
      lastStepSoundDist = hero.walkDist
      const tile = renderer.getTileAt?.(hero.tx, hero.ty) ?? 'grass'
      audio.footstep(tile)
    }
  }

  if (doorCooldown > 0) doorCooldown -= dt
  zoneCooldown -= dt
  if (zoneCooldown <= 0 && screen.mode === 'walk' && !busy && !ended) {
    zoneCooldown = 0.2
    if (!walkTask || (!walkTask.thenPlace && !walkTask.thenActor && !walkTask.thenExit && !walkTask.thenDoor)) checkZones()
  }
}

function checkZones() {
  if (doorCooldown <= 0) {
    for (const dr of curMap.doors || []) {
      const trigDist = dr.exitIndoor ? 0.85 : 0.72
      if (Math.hypot(hero.tx - dr.tx, hero.ty - dr.ty) <= trigDist) { triggerDoor(dr); return }
    }
  }
  if (curMap.indoor) return

  const curLoc = here(), curP = curMap.places[curLoc]
  const inCur = curP && Math.hypot(hero.tx - curP.tx, hero.ty - curP.ty) < curP.r * 0.85
  if (!inCur) {
    for (const [locId, P] of Object.entries(curMap.places)) {
      if (locId === curLoc || P.hidden) continue
      if (Math.hypot(hero.tx - P.tx, hero.ty - P.ty) <= P.r * 0.88) {
        const goC = screen.choices.find((c) => c.id === `go:${locId}`)
        if (!goC) continue
        if (goC.disabled) {
          const now = performance.now()
          if ((deniedUntil[locId] ?? 0) < now - 6000) {
            deniedUntil[locId] = now
            const t = newTurn(); t.appendChild(el('p', 'sys-note', goC.reason || `眼下进不去${P.name}。`)); scrollLogBottom()
          }
          continue
        }
        runAction(() => chooseChoice(goC, { quiet: true }))
        return
      }
    }
  }

  if (!walkTask) {
    for (const ex of curMap.exits || []) {
      if (Math.hypot(hero.tx - ex.tx, hero.ty - ex.ty) <= 1.15) { triggerExit(ex); return }
    }
  }
}

let lastNearKey = ''
function refreshNearDockIfNeeded() {
  if (!screen || screen.mode !== 'walk' || busy) return
  const n = findNearestActor(), d = findNearestDoor()
  const key = `${n?.id ?? ''}|${d?.to ?? ''}`
  if (key !== lastNearKey) { lastNearKey = key; renderDock() }
}

// ============================================================================
// 鼠标、键盘与主循环
// ============================================================================
const canvas = $('world')

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect()
  const hit = renderer.pickAt(e.clientX - rect.left, e.clientY - rect.top, actors)
  renderer.hoveredId = hit.type === 'actor' ? hit.id : null
  renderer.hoveredExit = hit.type === 'exit' ? hit.exit : null
  renderer.hoveredDoor = hit.type === 'door' ? hit.door : null
  canvas.style.cursor = hit.type !== 'ground' ? 'pointer' : 'crosshair'
})
canvas.addEventListener('pointerleave', () => {
  renderer.hoveredId = null; renderer.hoveredExit = null; renderer.hoveredDoor = null
})

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || ended || !screen) return
  if (busy) { director.requestSkip(); return }
  const rect = canvas.getBoundingClientRect()
  const hit = renderer.pickAt(e.clientX - rect.left, e.clientY - rect.top, actors)

  if (screen.mode === 'menu') {
    runAction(async () => {
      for (let k = 0; k < 6 && screen.mode === 'menu'; k++) {
        const c = screen.choices.find((x) => x.kind === 'cancel')
        if (!c) break
        await chooseChoice(c, { quiet: true })
      }
    }).then(() => handleCanvasHit(hit))
    return
  }
  handleCanvasHit(hit)
})

function handleCanvasHit(hit) {
  if (hit.type === 'actor') walkToActor(hit.id)
  else if (hit.type === 'door') {
    renderer.setClickRipple(hit.door.tx, hit.door.ty)
    if (Math.hypot(hero.tx - hit.door.tx, hero.ty - hit.door.ty) <= 1.3) triggerDoor(hit.door)
    else walkToTile(hit.door.tx, hit.door.ty + (hit.door.exitIndoor ? -0.2 : 0.4), { thenDoor: hit.door })
  } else if (hit.type === 'exit') {
    renderer.setClickRipple(hit.exit.tx, hit.exit.ty)
    walkToTile(hit.exit.tx, hit.exit.ty, { thenExit: hit.exit })
  } else if (hit.type === 'ground') {
    renderer.setClickRipple(hit.tx, hit.ty)
    walkToTile(hit.tx, hit.ty)
  }
}

let wheelAcc = 0
let lastWheelAt = 0
canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  const now = performance.now()
  if (now - lastWheelAt < 260) return
  if (now - lastWheelAt > 500) wheelAcc = 0
  wheelAcc += e.deltaY
  if (Math.abs(wheelAcc) < 55) return
  const step = wheelAcc < 0 ? 1 : -1
  wheelAcc = 0
  lastWheelAt = now
  const next = renderer.setZoom(renderer.zoom + step)
  settings.zoom = next; saveSettings()
  $('zoom-label').textContent = `${next}×`
}, { passive: false })

window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select')) {
    if (e.key === 'Escape') e.target.blur()
    return
  }

  // 模态窗优先级关闭与快捷确认
  if (!$('save-modal').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeSaveModal() }
    return
  }
  if (!$('settings-modal').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeSettingsModal() }
    return
  }
  if (!$('dossier-modal').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeDossierModal() }
    return
  }
  if (!$('ending-modal').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); $('ending-modal').hidden = true }
    return
  }
  if (!$('prologue-modal').hidden) {
    if (e.key === 'Enter' || e.code === 'Space') {
      e.preventDefault()
      const found = getLatestAvailableSave()
      if (found && !$('prologue-resume-wrap').hidden) {
        $('prologue-modal').hidden = true
        loadFromSaveObject(found.save)
      } else {
        startTutorialPlay()
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      skipPrologueToLiudu()
    }
    return
  }

  // M 开关大地图
  if (e.code === 'KeyM' && !e.repeat) {
    e.preventDefault()
    if (bigMap.isOpen) bigMap.close()
    else if (view) { bigMap.open(getBigMapState()); playSfx('ui_open'); if (!tutSession) advanceCoach(3) }
    return
  }
  if (bigMap.isOpen) {
    if (e.key === 'Escape') { e.preventDefault(); bigMap.close() }
    return
  }

  // B / I 快速在“背包”和“故事”页签间切换
  if ((e.code === 'KeyB' || e.code === 'KeyI') && !e.repeat) {
    e.preventDefault()
    switchTab(currentTab === 'bag' ? 'story' : 'bag')
    return
  }

  if (busy && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); director.requestSkip(); return }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { keysDown.add(e.code); return }
  if (!screen || busy || ended) return

  if (e.key === 'Escape') {
    if (screen.mode === 'menu') { e.preventDefault(); stepBackMenu(); return }
    if (currentTab !== 'story') { e.preventDefault(); switchTab('story'); return }
  }
  const num = Number(e.key)
  if (num >= 1 && num <= 9 && hotkeys[num - 1] && currentTab === 'story') { e.preventDefault(); hotkeys[num - 1](); return }
  if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && screen.mode === 'walk') {
    const n = findNearestActor()
    if (n) { e.preventDefault(); interactWithActor(n.id); return }
    const d = findNearestDoor()
    if (d) { e.preventDefault(); triggerDoor(d) }
  }
})
window.addEventListener('keyup', (e) => keysDown.delete(e.code))
window.addEventListener('blur', () => keysDown.clear())
window.addEventListener('resize', () => { renderer.resize(); if (bigMap.isOpen) bigMap.render() })

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keysDown.clear()
  } else {
    lastFrame = performance.now()
  }
})

// ============================================================================
// 按钮与模态窗事件绑定
// ============================================================================
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => switchTab(b.dataset.tab)

$('info-filter').addEventListener('input', debounce(() => renderInfoTab(), 120))
for (const b of document.querySelectorAll('#info-filter-tabs button')) {
  b.onclick = () => {
    infoFilterType = b.dataset.ifilter
    document.querySelectorAll('#info-filter-tabs button').forEach((x) => x.classList.toggle('on', x === b))
    renderInfoTab()
  }
}
$('info-region-select').addEventListener('change', (e) => {
  infoFilterRegion = e.target.value
  renderInfoTab()
})

$('minimap-box').onclick = () => { if (view) { bigMap.open(getBigMapState()); playSfx('ui_open'); if (!tutSession) advanceCoach(3) } }
$('btn-map-close').onclick = () => bigMap.close()
$('worldmap-modal').addEventListener('click', (e) => { if (e.target === $('worldmap-modal')) bigMap.close() })
$('hud-stage').onclick = () => switchTab('info')

// 序幕卡片按钮
$('btn-prologue-enter').onclick = () => startTutorialPlay()
$('btn-prologue-skip').onclick = () => skipPrologueToLiudu()
$('btn-prologue-manage').onclick = () => openSaveModal()
$('btn-prologue-saves').onclick = () => openSaveModal()
$('btn-prologue-resume').onclick = () => {
  const found = getLatestAvailableSave()
  $('prologue-modal').hidden = true
  if (found) loadFromSaveObject(found.save)
  else startTutorialPlay()
}

// 兼容旧 gate 按钮
$('btn-resume').onclick = () => {
  const found = getLatestAvailableSave()
  $('gate').hidden = true
  if (found) loadFromSaveObject(found.save)
  else bootGame([])
}
$('btn-fresh').onclick = () => {
  $('gate').hidden = true
  localStorage.removeItem(LOG_KEY)
  bootGame([])
}

$('coach-close').onclick = () => dismissCoach()

// 顶部快捷按钮
$('btn-audio').onclick = () => {
  settings.muted = !settings.muted
  saveSettings()
  applyAudioSettings()
  if (!settings.muted) {
    syncAtmosphereToRenderer()
    audio.uiClick()
  }
}
$('btn-rain').onclick = () => {
  settings.rain = !settings.rain
  saveSettings()
  syncAtmosphereToRenderer()
  syncSettingsUI()
}
$('btn-zoom-in').onclick = () => {
  const z = renderer.setZoom(renderer.zoom + 1)
  settings.zoom = z; saveSettings()
  syncSettingsUI()
}
$('btn-zoom-out').onclick = () => {
  const z = renderer.setZoom(renderer.zoom - 1)
  settings.zoom = z; saveSettings()
  syncSettingsUI()
}
$('btn-settings').onclick = () => openSettingsModal()

// 底部工具条
$('btn-saves').onclick = () => openSaveModal()
$('btn-export').onclick = () => exportCurrentReplay()
$('btn-restart').onclick = () => {
  if (busy) return
  if (confirm('要重新踏上旅途吗？自动存档将会清空（手动存档位保留不受影响）。')) {
    localStorage.removeItem(LOG_KEY)
    localStorage.removeItem(GUIDE_KEY)
    bootGame([])
  }
}

// 存档管理弹窗
$('btn-save-close').onclick = () => closeSaveModal()
$('save-modal').addEventListener('click', (e) => { if (e.target === $('save-modal')) closeSaveModal() })
$('btn-save-export').onclick = () => { exportCurrentReplay(); showSaveStatus('已导出当前有序旅程记录 JSON。') }
$('btn-save-import-file').onclick = () => $('save-import-input').click()
$('save-import-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { importReplayJsonText(reader.result); e.target.value = '' }
  reader.readAsText(file)
})
$('btn-save-import-toggle').onclick = () => {
  const box = $('save-import-paste-box')
  box.hidden = !box.hidden
  if (!box.hidden) $('save-import-textarea').focus()
}
$('btn-save-import-run').onclick = () => importReplayJsonText($('save-import-textarea').value)

// 人物志弹窗
$('btn-open-dossier').onclick = () => openDossierModal()
$('btn-dossier-close').onclick = () => closeDossierModal()
$('dossier-modal').addEventListener('click', (e) => { if (e.target === $('dossier-modal')) closeDossierModal() })
$('dossier-search').addEventListener('input', debounce(() => renderDossierModal(), 120))
$('dossier-region-select').addEventListener('change', (e) => { dossierRegion = e.target.value; renderDossierModal() })
for (const b of document.querySelectorAll('#dossier-filter-tabs button')) {
  b.onclick = () => { dossierFilter = b.dataset.dfilter; renderDossierModal() }
}

// 设置弹窗
$('btn-settings-close').onclick = () => closeSettingsModal()
$('settings-modal').addEventListener('click', (e) => { if (e.target === $('settings-modal')) closeSettingsModal() })
$('set-audio-mute').onclick = () => {
  settings.muted = !settings.muted
  saveSettings(); applyAudioSettings()
  if (!settings.muted) {
    syncAtmosphereToRenderer()
    audio.uiClick()
  }
}
$('set-sfx-vol').addEventListener('input', (e) => {
  settings.sfxVolume = Number(e.target.value) / 100
  $('set-sfx-vol-val').textContent = `${e.target.value}%`
  saveSettings(); applyAudioSettings()
})
$('set-sfx-vol').addEventListener('change', () => playSfx('ui_click'))
$('set-amb-vol').addEventListener('input', (e) => {
  settings.ambienceVolume = Number(e.target.value) / 100
  $('set-amb-vol-val').textContent = `${e.target.value}%`
  saveSettings(); applyAudioSettings()
})
for (const b of document.querySelectorAll('#set-stage-speed button')) {
  b.onclick = () => {
    settings.stageSpeed = b.dataset.speed
    saveSettings(); applyStageSpeed(); syncSettingsUI()
    playSfx('ui_click')
  }
}
for (const b of document.querySelectorAll('#set-zoom-group button')) {
  b.onclick = () => {
    const z = renderer.setZoom(Number(b.dataset.zoom))
    settings.zoom = z; saveSettings(); syncSettingsUI()
    playSfx('ui_click')
  }
}
$('set-rain-toggle').onclick = () => {
  settings.rain = !settings.rain
  saveSettings(); syncAtmosphereToRenderer(); syncSettingsUI()
}

// 终幕剧场按钮
$('btn-end-saves').onclick = () => openSaveModal()
$('btn-end-export').onclick = () => exportCurrentReplay()
$('btn-end-close').onclick = () => { $('ending-modal').hidden = true; director.exitEndingMode() }
$('btn-end-again').onclick = () => {
  $('ending-modal').hidden = true
  director.exitEndingMode()
  localStorage.removeItem(LOG_KEY)
  bootGame([])
}

// ============================================================================
// 主渲染循环（标签页隐藏时自动降载停绘）
// ============================================================================
let lastFrame = performance.now()
function loop(now) {
  requestAnimationFrame(loop)
  if (document.hidden) return
  const dt = Math.min(0.05, (now - lastFrame) / 1000)
  lastFrame = now
  director.update(now)
  stepMovement(dt)
  refreshNearDockIfNeeded()
  const nearest = screen?.mode === 'walk' ? findNearestActor() : null
  renderer.render(now, dt, {
    hero, actors,
    nearestId: nearest?.id ?? null,
    activeId: screen?.mode === 'menu' ? activeTargetId : null,
    currentLoc: here(), met,
    walkPath: walkTask?.pts ?? null,
    director, doorOccupancy,
  })
  minimap.render(now, {
    map: curMap, hero, actors, renderer,
    leadPos: cachedLeads.leadPos, leadLoc: cachedLeads.leadLocs[0] ?? null, leadIds: cachedLeads.leadIds,
  })
}

// ============================================================================
// 开局与世界引导：新局先入「灰水官道」序幕；读档按有序记录完整重放恢复
// ============================================================================
function resetCommonState() {
  ended = false; replaying = false
  actions = []; pathCrumb = []; activeTargetId = null
  walkTask = null; lastLoc = null; lastArea = null; lastHudPlaceText = ''; lastNearKey = ''
  prevIndoorFrom = null; lastStepSoundDist = 0; lastEndingText = ''; lastSkyPhase = 'day'
  lockedLiuduZone = null; lockedDisplayPlace = null; pendingSpawn = null; staggeredAnnounced = false
  curMap = null; actors = []; inventory = []; selectedBagItemId = null
  met.clear(); seenLocs.clear(); lastSeenPlace.clear(); visitedLocs.clear(); visitedAreas.clear(); visitedLiuduZones.clear()
  clearTimeout(coachHideTimer); coachStep = 0; renderCoach()
  clearTimeout(chapterTimer); clearTimeout(ribbonTimer)
  $('chapter-banner').hidden = true
  $('location-ribbon').hidden = true
  director.resetSessionState()
  for (const k in visits) delete visits[k]
  $('ending-modal').hidden = true
  bigMap.close()
  closeSaveModal()
  closeDossierModal()
  closeSettingsModal()
  switchTab('story')
}

async function bootTutorial() {
  busy = true
  resetCommonState()
  tutSession = createTutorialSession()
  keepsakeItems = []
  enteredFromTutorial = false
  preferredLiuduZone = 'liudu_west'
  infoNotes = []; noteSeq = 0; itemOrigin.clear()
  logEl.textContent = ''; lastTurnEl = null
  lastStageId = 'prologue_road'

  await refreshScreen()
  const t0 = newTurn()
  attachTurnHeader(t0, '灰水官道 · 雨中荒亭')
  t0.appendChild(el('p', 'narration', '秋雨淅沥。泥泞的官道往东三里便是柳渡村口，路边孤零零立着一间透出暖光的破避雨茶棚。'))
  syncMapAndActors(true)
  renderUI()
  refreshPrologueResumeBox()
  $('prologue-modal').hidden = false
  busy = false
}

async function bootWorldLiudu(replayList = [], {
  fromTutorial = false,
  restoreKeepsakes = null,
  restorePinnedNotes = null,
  restoreItemOrigins = null,
  restoreZone = null,
} = {}) {
  busy = true
  resetCommonState()
  tutSession = null
  enteredFromTutorial = Boolean(fromTutorial)
  preferredLiuduZone = restoreZone || 'liudu_west'

  if (!fromTutorial) {
    infoNotes = []; noteSeq = 0
    logEl.textContent = ''; lastTurnEl = null
    itemOrigin.clear()
  }
  keepsakeItems = Array.isArray(restoreKeepsakes) ? restoreKeepsakes.map((x) => ({ id: x.id, name: x.name })) : (fromTutorial ? keepsakeItems : [])
  if (Array.isArray(restoreItemOrigins)) {
    for (const [k, v] of restoreItemOrigins) itemOrigin.set(k, v)
  }

  $('prologue-modal').hidden = true

  try {
    const opening = await api({ op: 'new', seed })
    if (opening.error) throw new Error(opening.error)
    stateId = opening.state
    await refreshScreen()
    lastStageId = screen?.position?.stage?.id || 'rumor'

    const t0 = newTurn()
    const openPayload = summarizePayload(opening)
    attachTurnHeader(t0, '初到柳渡', openPayload ? {
      sourceId: 'char:tidy', sourceName: '小蒂', area: '柳渡', where: '柳渡村口', stageName: '听说', topic: '初到柳渡', text: openPayload,
    } : null, null)
    if (fromTutorial) t0.appendChild(el('p', 'sys-note', '你走出雨中官道，正式踏进柳渡村西口。'))
    if (opening.text) for (const para of String(opening.text).split(/\n+/)) if (para.trim()) t0.appendChild(el('p', 'narration', para.trim()))
    appendRepliesAndVoices(t0, opening)

    if (replayList.length) {
      replaying = true
      for (const cid of replayList) {
        const match = screen.choices.find((c) => c.id === cid)
        if (!match) {
          const tn = newTurn()
          tn.appendChild(el('p', 'sys-note', `（保存的操作在“${cid}”处接不上了，已恢复至此处，可直接接着玩。）`))
          break
        }
        if (!(await chooseChoice(match))) break
      }
      replaying = false
      const locNow = here()
      preferredLiuduZone = LIUDU_ZONE_OF[locNow] || restoreZone || 'liudu_west'
    }

    // 恢复玩家手动记下的 📌 笔记及新手官道带入的线索（避免重复）
    if (Array.isArray(restorePinnedNotes)) {
      for (const pn of restorePinnedNotes) addKeyInfo({ ...pn, manual: pn.manual !== false })
    }

    // 立即持久化自动存档，确保即便从官道带油纸干粮包初进柳渡也绝不因刷新而丢失！
    saveAutoLog()
    syncMapAndActors(true)
    renderUI()
    logEl.scrollTop = logEl.scrollHeight

    if (!replayList.length) {
      if (fromTutorial) {
        coachStep = 4
        localStorage.setItem(GUIDE_KEY, 'done')
        renderCoach()
        coachHideTimer = setTimeout(() => { coachStep = 0; renderCoach() }, 3500)
      } else if (localStorage.getItem(GUIDE_KEY) !== 'done') {
        coachStep = 1
        renderCoach()
      }
      showChapterBanner('rumor', screen?.position?.stage?.name || '听说')
      director.playOpening(actors, hero)
    } else if (screen?.position?.ending) {
      checkEnding(screen.position)
    }
  } catch (err) {
    const t = newTurn(); t.appendChild(el('p', 'sys-note', `启动失败：${err.message}`))
  } finally {
    busy = false
  }
}

function bootGame(replayList = []) {
  if (replayList.length) return bootWorldLiudu(replayList, { fromTutorial: false })
  return bootTutorial()
}

function hydrateMeta(raw) {
  meta = raw || meta
  keyThingsSet = new Set(meta.keyThings || [])
  keyFactsSet = new Set(meta.keyFacts || [])
  keyItemsSet = new Set(meta.keyItems || [])
  metaEventIdsSet = new Set(meta.eventIds || [])

  metaCharMap = new Map()
  if (Array.isArray(meta.characters)) {
    for (const c of meta.characters) if (c?.id) metaCharMap.set(c.id, c)
  } else if (meta.characters && typeof meta.characters === 'object') {
    for (const [id, c] of Object.entries(meta.characters)) metaCharMap.set(id, { id, ...c })
  }

  metaStageMap = new Map()
  if (meta.stageById && typeof meta.stageById === 'object') {
    for (const [id, s] of Object.entries(meta.stageById)) metaStageMap.set(id, { id, ...s })
  } else if (Array.isArray(meta.stages)) {
    for (const s of meta.stages) if (s?.id) metaStageMap.set(s.id, s)
  }

  metaEndingMap = new Map()
  if (meta.endingById && typeof meta.endingById === 'object') {
    for (const [id, e] of Object.entries(meta.endingById)) metaEndingMap.set(id, { id, ...e })
  } else if (Array.isArray(meta.endings)) {
    for (const e of meta.endings) if (e?.id) metaEndingMap.set(e.id, e)
  } else if (meta.endings && typeof meta.endings === 'object') {
    for (const [id, e] of Object.entries(meta.endings)) metaEndingMap.set(id, { id, ...e })
  }
}

;(async () => {
  renderer.setZoom(settings.zoom)
  applyStageSpeed()
  syncSettingsUI()

  const [wMap, metaData] = await Promise.all([api({ op: 'map' }), fetch('/meta.json').then((r) => r.json())])
  worldMap = wMap
  hydrateMeta(metaData)
  requestAnimationFrame(loop)

  // 统一标题与序幕入口（若存在上次自动存档，序幕卡中直接突出显示“继续上次旅程”）
  await bootTutorial()
})()

window.__pixelRpg = {
  get screen() { return screen },
  get view() { return view },
  get inventory() { return inventory },
  get infoNotes() { return infoNotes },
  get hero() { return hero },
  get actors() { return actors },
  get map() { return curMap },
  get keepsakeItems() { return keepsakeItems },
  get settings() { return settings },
  get sound() { return audio },
  get audio() { return audio },
  get renderer() { return renderer },
  get director() { return director },
  switchTab, interactWithActor, walkToActor, triggerDoor,
  openBigMap: () => bigMap.open(getBigMapState()),
  closeBigMap: () => bigMap.close(),
  openSaveModal, closeSaveModal,
  openDossierModal, closeDossierModal,
  openSettingsModal, closeSettingsModal,
  showChapterBanner, showLocationRibbon, checkEnding,
}
