// 柳渡 · 俯视角像素 RPG 本地服务
//   node prototypes/pixel-rpg/serve.mjs            → http://127.0.0.1:8134/
//   node prototypes/pixel-rpg/serve.mjs --port 9000 --open
import { createServer, get as httpGet } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const worldDir = resolve(here, '..', '..', 'world')
process.chdir(worldDir)

const { createApi } = await import(pathToFileURL(join(worldDir, 'api.mjs')).href)
const made = createApi()
const respond = typeof made === 'function' ? made : made.respond.bind(made)

const args = process.argv.slice(2)
const at = args.indexOf('--port')
const port = Number(at >= 0 ? args[at + 1] : 8134)
const shouldOpen = args.includes('--open')

function openBrowser(targetUrl) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', targetUrl], { detached: true, stdio: 'ignore' }).unref()
    } else if (process.platform === 'darwin') {
      spawn('open', [targetUrl], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn('xdg-open', [targetUrl], { detached: true, stdio: 'ignore' }).unref()
    }
  } catch {}
}

function probePixelRpg(targetPort) {
  return new Promise((resolveProbe) => {
    const req = httpGet(`http://127.0.0.1:${targetPort}/health`, { timeout: 1200 }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (c) => { if (body.length < 1024) body += c })
      res.on('end', () => resolveProbe(res.statusCode === 200 && body.includes('"pixel-rpg"')))
    })
    req.on('error', () => resolveProbe(false))
    req.on('timeout', () => { req.destroy(); resolveProbe(false) })
  })
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

// 与 world/engine/inventory.mjs 保持一致的随身物件后备名称，确保 /meta.json names 零缺失
const LEGACY_ITEM_NAMES = {
  'item:a10_ledger_roll': '空仓账卷',
  'item:alma_parcel': '阿尔玛托带的布包',
  'item:bone': '半截骨头',
  'item:bread': '半块面包',
  'item:herb_bundle': '一包退烧药',
  'item:iron_hoop': '铁箍',
  'item:lamp': '铜皮提灯',
  'item:letter_rest': '剩下的半张信',
  'item:lode_note': '洛德的字条',
  'item:old_log': '一截旧桨',
  'item:pelt': '新皮子',
  'item:pelt_old': '沃的旧皮子',
  'item:petition_blank': '阿德里安那张未签的纸',
  'item:pickle_jar': '一坛腌萝卜',
  'item:pink_flower': '粉花',
  'item:purse': '渡口那包钱',
  'item:rain_cape': '蓑衣',
  'item:relay_bundle': '油布包里的册子',
  'item:rope_marta': '玛尔塔的晾衣绳',
  'item:rope_zhou': '老周的绳子',
  'item:salt_packet': '一包盐',
  'item:wine_flask': '一壶酒',
  'item:yard_key': '院门钥匙',
}

// 8 大地理片区（覆盖全部 52 个区域）
const REGION_DEFS = [
  { id: 'liudu', name: '柳渡乡野', subtitle: '灰水河畔边境渡口村落', color: '#6b9a6f', accent: '#98cb9c', order: 1 },
  { id: 'marsh', name: '南边沼泽', subtitle: '芦苇泥塘、枯树与迷雾深处', color: '#4d7d73', accent: '#79b3a7', order: 2 },
  { id: 'river_east', name: '灰水河东与静湖', subtitle: '渡河对岸、雨神庙、旧纤道与静湖', color: '#5889a8', accent: '#88bddc', order: 3 },
  { id: 'road_wilds', name: '官道与荒野', subtitle: '坡下车阵、石桥、荒丘与黑松林', color: '#a5885c', accent: '#d4b481', order: 4 },
  { id: 'silver_city', name: '银冠城', subtitle: '王城四门、市集、南仓与大教堂', color: '#c99b52', accent: '#f2ca7e', order: 5 },
  { id: 'silver_castle', name: '银冠堡', subtitle: '王室高墙、外庭、后廊与顶层寝宫', color: '#b66858', accent: '#e08f7e', order: 6 },
  { id: 'west_pass', name: '西关与三棵树', subtitle: '城西驿道、界碑、水闸与磨坊', color: '#8a789d', accent: '#b8a5cc', order: 7 },
  { id: 'south_tang', name: '城南与南塘', subtitle: '城南水门河沿与南塘烂泥滩', color: '#6e8770', accent: '#99b89b', order: 8 },
]

// 全部 52 个区域的精准地理归属、地貌标签、地标标记与无重叠世界路网坐标
const AREA_CATALOG = {
  // 1. 柳渡乡野
  '柳渡': { region: 'liudu', biome: 'village', landmark: true, pos: { x: -340, y: 315 } },
  '柳渡·西野': { region: 'liudu', biome: 'farmland', landmark: false, pos: { x: -530, y: 325 } },
  '柳渡·灰窑': { region: 'liudu', biome: 'village', landmark: false, pos: { x: -515, y: 265 } },

  // 2. 南边沼泽
  '南边沼泽': { region: 'marsh', biome: 'marsh', landmark: true, pos: { x: -340, y: 405 } },
  '沼泽枯树': { region: 'marsh', biome: 'marsh', landmark: false, pos: { x: -535, y: 390 } },
  '沼泽·巫婆屋': { region: 'marsh', biome: 'marsh', landmark: true, pos: { x: -510, y: 465 } },
  '沼泽·巫婆屋·屋里': { region: 'marsh', biome: 'indoor', landmark: false, pos: { x: -645, y: 520 } },
  '沼泽·沉船': { region: 'marsh', biome: 'marsh', landmark: false, pos: { x: -290, y: 495 } },
  '沼泽·浮岛': { region: 'marsh', biome: 'marsh', landmark: false, pos: { x: -135, y: 465 } },

  // 3. 灰水河东与静湖
  '河东': { region: 'river_east', biome: 'river', landmark: true, pos: { x: -65, y: 315 } },
  '河东·雨神庙': { region: 'river_east', biome: 'shrine', landmark: false, pos: { x: 105, y: 275 } },
  '静湖': { region: 'river_east', biome: 'lake', landmark: true, pos: { x: 265, y: 315 } },
  '沿河': { region: 'river_east', biome: 'river', landmark: false, pos: { x: 35, y: 395 } },
  '沿河·小径': { region: 'river_east', biome: 'river', landmark: false, pos: { x: 185, y: 405 } },
  '沿河·旧营': { region: 'river_east', biome: 'river', landmark: false, pos: { x: 340, y: 410 } },
  '沿河·南头': { region: 'river_east', biome: 'river', landmark: false, pos: { x: 490, y: 410 } },

  // 4. 官道与荒野
  '官道': { region: 'road_wilds', biome: 'road', landmark: true, pos: { x: -70, y: 215 } },
  '石桥': { region: 'road_wilds', biome: 'road', landmark: true, pos: { x: -85, y: 125 } },
  '官道·驿亭': { region: 'road_wilds', biome: 'road', landmark: false, pos: { x: -255, y: 110 } },
  '荒丘': { region: 'road_wilds', biome: 'barrow', landmark: true, pos: { x: -265, y: 205 } },
  '荒丘地洞': { region: 'road_wilds', biome: 'cave', landmark: false, pos: { x: -425, y: 190 } },
  '黑松林': { region: 'road_wilds', biome: 'forest', landmark: true, pos: { x: 145, y: 195 } },
  '黑松林·狼窝': { region: 'road_wilds', biome: 'forest', landmark: false, pos: { x: 310, y: 195 } },

  // 5. 银冠城
  '银冠城西门': { region: 'silver_city', biome: 'city', landmark: true, pos: { x: -35, y: -135 } },
  '银冠城': { region: 'silver_city', biome: 'city', landmark: true, pos: { x: 85, y: -245 } },
  '银冠城药市': { region: 'silver_city', biome: 'city', landmark: true, pos: { x: 170, y: -165 } },
  '银冠城·药市后巷': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: 350, y: -165 } },
  '银冠城·金鹿': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: -235, y: -120 } },
  '银冠城·金鹿楼上': { region: 'silver_city', biome: 'indoor', landmark: false, pos: { x: -345, y: -190 } },
  '银冠城·金鹿客房': { region: 'silver_city', biome: 'indoor', landmark: false, pos: { x: -395, y: -265 } },
  '银冠城市集': { region: 'silver_city', biome: 'city', landmark: true, pos: { x: 195, y: -75 } },
  '银冠城南仓': { region: 'silver_city', biome: 'city', landmark: true, pos: { x: -180, y: -35 } },
  '银冠城·南仓巷': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: -20, y: -10 } },
  '银冠城·盐行': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: -225, y: 40 } },
  '银冠城·盐仓': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: -95, y: 65 } },
  '银冠城·后巷': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: 55, y: 60 } },
  '银冠城·饭铺': { region: 'silver_city', biome: 'indoor', landmark: false, pos: { x: 175, y: 10 } },
  '银冠城北门': { region: 'silver_city', biome: 'city', landmark: false, pos: { x: -145, y: -215 } },
  '北门外': { region: 'silver_city', biome: 'road', landmark: false, pos: { x: -205, y: -290 } },

  // 6. 银冠堡
  '银冠堡': { region: 'silver_castle', biome: 'castle', landmark: true, pos: { x: 0, y: -345 } },
  '银冠堡·大厅': { region: 'silver_castle', biome: 'castle', landmark: false, pos: { x: -175, y: -355 } },
  '银冠堡·堡后': { region: 'silver_castle', biome: 'castle', landmark: false, pos: { x: 185, y: -325 } },
  '银冠堡·后廊': { region: 'silver_castle', biome: 'castle', landmark: false, pos: { x: 195, y: -405 } },
  '银冠堡楼上': { region: 'silver_castle', biome: 'castle', landmark: true, pos: { x: 0, y: -455 } },

  // 7. 西关与三棵树
  '西关外': { region: 'west_pass', biome: 'road', landmark: true, pos: { x: -405, y: -85 } },
  '三棵树': { region: 'west_pass', biome: 'village', landmark: true, pos: { x: -555, y: -85 } },
  '三棵树·水闸': { region: 'west_pass', biome: 'river', landmark: false, pos: { x: -570, y: -170 } },
  '三棵树·磨坊': { region: 'west_pass', biome: 'village', landmark: false, pos: { x: -625, y: -15 } },

  // 8. 城南与南塘
  '城南河沿': { region: 'south_tang', biome: 'river', landmark: true, pos: { x: 350, y: 5 } },
  '城南·水门外': { region: 'south_tang', biome: 'road', landmark: false, pos: { x: 475, y: 75 } },
  '南塘': { region: 'south_tang', biome: 'marsh', landmark: true, pos: { x: 505, y: 170 } },
  '南塘·烂泥滩': { region: 'south_tang', biome: 'marsh', landmark: false, pos: { x: 535, y: 260 } },
}

// 精确室内地点集合（与 maps.js isIndoorPlace 100% 对齐，避免误判）
const EXPLICIT_INDOOR_PLACES = new Set([
  'loc:liudu_inn', 'loc:liudu_chapel', 'loc:liudu_forge', 'loc:liu_room',
  'loc:barrow_pit', 'loc:barrow_deep', 'loc:wolf_den',
  'loc:witch_hut_in', 'loc:lake_hut',
  'loc:king_room', 'loc:castle_stair', 'loc:castle_hall',
  'loc:castle_kitchen', 'loc:castle_watch', 'loc:castle_stable',
  'loc:big_chapel', 'loc:chapel_bell', 'loc:chapel_cellar',
  'loc:golden_deer', 'loc:golden_deer_landing', 'loc:golden_deer_room',
  'loc:rain_shrine', 'loc:tt_mill',
  'loc:eatery', 'loc:salt_shop', 'loc:salt_store', 'loc:north_watch',
  'loc:pawnshop', 'loc:market_butcher', 'loc:cooper',
  'loc:post_stop', 'loc:watergate_rooms',
])

const EXPLICIT_OUTDOOR_PLACES = new Set([
  'loc:marsh_deep', 'loc:pine_deep', 'loc:back_lane', 'loc:witch_hut',
  'loc:castle_gate', 'loc:castle_backyard',
  'loc:capital_inn', 'loc:kiln_shed', 'loc:south_tang', 'loc:post_halt',
])

function isPlaceIndoor(locId, name = '') {
  if (EXPLICIT_INDOOR_PLACES.has(locId)) return true
  if (EXPLICIT_OUTDOOR_PLACES.has(locId)) return false
  if (!name) return false
  if (/栈桥|村口|街|路|道|桥|滩|口|岸|田|野|场|井|门外|院|巷|坡|林|外庭|营/.test(name) && !/屋里|房|栈|堂|铺|洞|棚|窑|寝宫|楼上|走廊|楼梯/.test(name)) {
    return false
  }
  return /屋|房|客栈|饭铺|酒馆|教堂|礼拜堂|神庙|大殿|寝宫|楼上|走廊|楼梯|那间|地洞|棚|窑|屋里|仓|厅|室|祠|磨坊/.test(name)
}

// 非剧透角色简注（覆盖核心角色；其余自动依据 story.json role / 名字 / 初见地生成）
const CHAR_ROLE_HINTS = {
  'char:grimm': { role: '柳渡摆渡人', tags: ['渡口', '舟船'] },
  'char:alma': { role: '柳渡铁匠', tags: ['铁匠铺', '打铁'] },
  'char:woman': { role: '渡口等船的妇人', tags: ['渡口', '远行'] },
  'char:tidy': { role: '柳渡村口的小女孩', tags: ['村口', '孩童'] },
  'char:marta': { role: '三只鸦客栈老板娘', tags: ['客栈', '消息'] },
  'char:barto': { role: '受阻官道的商队头领', tags: ['商队', '官道'] },
  'char:troll': { role: '盘踞石桥的巨魔', tags: ['石桥', '拦路'] },
  'char:loko': { role: '官道北段的过客', tags: ['官道'] },
  'char:se': { role: '河滩老渔翁', tags: ['河滩', '渔网'] },
  'char:laoke': { role: '客栈里的老酒客', tags: ['客栈'] },
  'char:ghost': { role: '荒丘旧军影', tags: ['荒丘', '异象'] },
  'char:hake': { role: '荒丘守墓刨土人', tags: ['荒丘'] },
  'char:tun': { role: '黑松林猎户', tags: ['黑松林', '林口'] },
  'char:wo': { role: '黑松林洼地行客', tags: ['黑松林'] },
  'char:morga': { role: '沼泽巫婆屋老妇', tags: ['沼泽', '草药'] },
  'char:frog': { role: '沼泽边缘的奇物', tags: ['沼泽', '异闻'] },
  'char:lost': { role: '沼泽枯树下的迷路者', tags: ['沼泽'] },
  'char:luoen': { role: '银冠堡外庭侍从', tags: ['银冠堡'] },
  'char:seville': { role: '银冠堡总管', tags: ['银冠堡', '内务'] },
  'char:king': { role: '沉睡中的王国君主', tags: ['银冠堡', '王室'] },
  'char:doorman': { role: '银冠堡守门人', tags: ['银冠堡', '门卫'] },
  'char:lode': { role: '银冠堡阶前守卫', tags: ['银冠堡', '守卫'] },
  'char:queen': { role: '银冠堡王后', tags: ['银冠堡', '王室'] },
  'char:li': { role: '寝宫近侍', tags: ['银冠堡', '侍从'] },
  'char:cassian': { role: '王城御医', tags: ['药市', '医者'] },
  'char:irma': { role: '银冠城大教堂修士', tags: ['大教堂', '典籍'] },
  'char:ni': { role: '药市卖花姑娘', tags: ['药市'] },
  'char:beggar': { role: '城门边的老人', tags: ['西门', '见闻'] },
  'char:chip': { role: '金鹿客栈伙计', tags: ['金鹿客栈'] },
  'char:golden_deer_keeper': { role: '金鹿客栈掌柜', tags: ['金鹿客栈'] },
  'char:cloaked': { role: '村口静立的披斗篷旅人', tags: ['村口', '行踪'] },
  'char:dog': { role: '渡口徘徊的黄狗', tags: ['渡口', '生灵'] },
  'char:shrine_keeper': { role: '河东雨神庙庙祝', tags: ['雨神庙'] },
  'char:bellringer': { role: '大教堂守钟老人', tags: ['钟楼'] },
  'char:bran': { role: '柳渡小礼拜堂老神父', tags: ['礼拜堂', '旧闻'] },
  'char:lian': { role: '井台边的村妇', tags: ['井台', '柳渡'] },
  'char:old_zhou': { role: '准备离村的赶车老汉', tags: ['马车', '柳渡'] },
  'char:peer': { role: '带账簿的管事', tags: ['账目', '柳渡'] },
  'char:liu_shen': { role: '柳渡南街老妇', tags: ['南街', '柳渡'] },
  'char:huangliu': { role: '客栈常客', tags: ['客栈', '柳渡'] },
  'char:laoya': { role: '静湖守湖人', tags: ['静湖', '孤屋'] },
  'char:girl': { role: '静湖石滩上的湿衣女孩', tags: ['静湖', '异象'] },
  'char:tong_sao': { role: '南仓车马店独手掌柜', tags: ['南仓', '车马店'] },
  'char:song_che': { role: '押运盐车的脚夫', tags: ['南仓', '盐车'] },
  'char:cang_li': { role: '南仓仓吏', tags: ['南仓', '官吏'] },
  'char:qian_si': { role: '南仓盐行掌柜', tags: ['盐行'] },
  'char:ji': { role: '银冠堡厨房掌勺厨娘', tags: ['银冠堡', '厨房'] },
  'char:wei_qi': { role: '银冠堡老值夜', tags: ['银冠堡', '值夜'] },
  'char:bei_en': { role: '银冠堡马夫', tags: ['银冠堡', '马厩'] },
  'char:adrian': { role: '银冠堡大厅朝臣', tags: ['银冠堡', '朝堂'] },
  'char:a_sang': { role: '西关外携织机赶路的妇人', tags: ['西关外', '流民'] },
  'char:nie_wu': { role: '西关驿铺驿丞', tags: ['西关外', '驿铺'] },
  'char:xiao_man': { role: '抱木马的孩童', tags: ['西关外', '孩童'] },
  'char:lao_jian': { role: '柳渡西野老佃户', tags: ['西野', '农耕'] },
  'char:ge_liu': { role: '银冠城北门守门人', tags: ['北门', '守卫'] },
  'char:greta': { role: '市集肉铺女屠户', tags: ['市集', '肉铺'] },
  'char:ende': { role: '市集箍桶匠', tags: ['市集', '手艺'] },
  'char:rop': { role: '市集收售旧货的商贩', tags: ['市集', '旧货'] },
  'char:tim': { role: '喷泉边数城门的孩子', tags: ['市集', '孩童'] },
  'char:gu_san': { role: '城南水门外的货贩', tags: ['城南', '行商'] },
  'char:courier': { role: '官道驿亭的信使', tags: ['官道', '驿信'] },
  'char:relay_boy': { role: '沿着官道寻师的少年', tags: ['官道', '驿信'] },
  'char:tt_quan': { role: '三棵树磨坊老匠', tags: ['三棵树', '磨坊'] },
  'char:tt_ran': { role: '三棵树水闸看闸老妇', tags: ['三棵树', '水闸'] },
  'char:tt_dou': { role: '三棵树村人', tags: ['三棵树'] },
  'char:kiln_master': { role: '柳渡灰窑窑主', tags: ['灰窑'] },
  'char:lu_wu': { role: '南塘栏屋看守人', tags: ['南塘'] },
}

// 5 个主线阶段的玩家向非剧透章节横幅与引路信息
const STAGE_PRESENTATION = {
  rumor: {
    order: 1,
    roman: '第一章',
    bannerTitle: '第一章 · 听说',
    bannerSub: '雨下了一个多月，柳渡村口的告示糊了字。',
    guidance: '刚踏进柳渡西口。村口界石上的告示糊了字，小蒂说上头写的不是真的，渡口的船也停了。不妨先看看告示或问问小蒂，再沿东北大路去镇中北街（井台、客栈、礼拜堂、铁匠铺）和灰水河渡口打听风声。',
    focusAreas: ['柳渡'],
  },
  road: {
    order: 2,
    roman: '第二章',
    bannerTitle: '第二章 · 上路',
    bannerSub: '渡船停摆，石桥被占，往王城的去路波折重重。',
    guidance: '国王久睡不醒的风声已经传开。想往北去银冠城一探究竟，得先过灰水河、穿官道或绕过被占的石桥——替摆渡人修好桨、与商队搭伙，或亲自去桥头周旋，都不止一条路。',
    focusAreas: ['柳渡', '河东', '官道', '石桥', '银冠城西门'],
  },
  castle: {
    order: 3,
    roman: '第三章',
    bannerTitle: '第三章 · 进城堡',
    bannerSub: '银冠城里人心惶惶，高墙之内深锁不启。',
    guidance: '已经来到银冠城一带，但银冠堡戒备森严、外人难入。不妨在西门、药市、市集、南仓或堡外庭打听门路——替总管办事、助御医寻药，或留心夜色下的后廊与厨房门。',
    focusAreas: ['银冠城西门', '银冠城药市', '银冠堡', '银冠堡·后廊', '银冠堡楼上'],
  },
  cause: {
    order: 4,
    roman: '第四章',
    bannerTitle: '第四章 · 查原因',
    bannerSub: '知情者各执一词，旧年遗痕散落在城内外。',
    guidance: '你已亲眼见过沉睡的国王，但背后的缘由仍迷雾重重。试着将城堡内、大教堂、药市、柳渡礼拜堂以及城外荒丘与静湖听来的零散线索互相印证，拼出那一夜真正的来龙去脉。',
    focusAreas: ['银冠堡楼上', '银冠城', '银冠城药市', '柳渡', '荒丘地洞', '静湖'],
  },
  ending: {
    order: 5,
    roman: '终章',
    bannerTitle: '终章 · 了结',
    bannerSub: '雨水仍在落下，最后如何收场由你落笔。',
    guidance: '真相已大致浮出水面。是去寻回旧物解开这场漫长的雨、替人见证新局、借秘密换取脱身之资，还是就此转身离开这片土地，全凭你自己的决定。',
    focusAreas: ['静湖', '银冠堡', '银冠城西门'],
  },
}

// 5 个结局的剧场氛围元数据（触发条件与结语仍从 world/content/ 动态抽取）
const ENDING_PRESENTATION = {
  king_wakes: {
    category: 'dawn',
    mood: '雨歇天明',
    accent: '#e6b85c',
    subtitle: '旧约了结，连绵秋雨骤然止息',
    summary: '信物归回平石，悬在王国头顶的漫长阴雨停了。城中钟声四起，国王醒来，而这片土地也要重新面对晴空下的旧旱与新生。',
  },
  undone: {
    category: 'sacrifice',
    mood: '以身代约',
    accent: '#88bddc',
    subtitle: '静湖收下了新的契约，钟声在西边回响',
    summary: '你以自己顶替了平石上的那一席位置。雨停了，王城里的钟响了一整天，国王坐了起来，而静湖的石阶上只留下沉默的水光。',
  },
  new_ruler: {
    category: 'power',
    mood: '权柄易手',
    accent: '#c98868',
    subtitle: '玉印继续落下，王城迎来新的执掌者',
    summary: '沉睡的人没有醒来，而运转王国的印信与公文没有停步。你退回外庭的细雨之中，看着新的秩序在脚步声里接管一切。',
  },
  secret_kept: {
    category: 'shadow',
    mood: '缄口藏银',
    accent: '#9b8ab8',
    subtitle: '秘密换成了沉甸甸的袋子，城中一切如常',
    summary: '你收下了沉重的报酬，守住了不该说出口的真相。门房低头数着自己的东西，雨丝无声，从此往后的每一步都要多留一份眼色。',
  },
  walked_away: {
    category: 'wander',
    mood: '过客远行',
    accent: '#7aa48c',
    subtitle: '西门之外仍是别的王国，你没有回头',
    summary: '你本就是路过的旅人。雨还在下，王城照旧等着一个醒来的国王，而你踏上了西门外的远路，把这一季的阴雨留在身后。',
  },
}

function classifyItem(id, name = '') {
  const s = `${id} ${name}`
  if (/key|钥匙|销子|pin/.test(s)) return '钥匙 / 机关'
  if (/letter|note|ledger|book|petition|permit|notice|slab|信|账|字条|纸|册|卷|簿|告示|碑|符/.test(s)) return '文书 / 线索'
  if (/ring|seal|bone|flower|hairband|banner|whistle|戒|印|骨|花|发带|旗|哨|针/.test(s)) return '信物 / 证物'
  if (/bread|wine|herb|salt|jar|pickle|pack|面包|酒|药|盐|萝卜|干粮|豆|粮|猪/.test(s)) return '补给 / 货物'
  if (/lamp|rope|cape|oar|hoop|bailer|pitchfork|scale|blanket|shoes|灯|绳|蓑衣|桨|铁箍|舀|叉|秤|毯|鞋|桶|笼/.test(s)) return '随身用具'
  return '物件'
}

const send = (res, type, body, status = 200) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(body)
}

const readBody = (req) => new Promise((ok) => {
  let b = ''
  req.on('data', (c) => { b += c })
  req.on('end', () => ok(b))
})

function loadMeta() {
  const names = { ...LEGACY_ITEM_NAMES }
  const shown = {}
  const hasMenu = {}
  const itemMenus = {}
  const keyThings = new Set()
  const keyFacts = new Set()
  const keyItems = new Set()
  const entityMap = new Map()
  const placeRawMap = new Map()
  const endingTriggerMap = new Map()
  const itemUsedFiles = new Map()
  const clueRefFiles = { things: new Map(), facts: new Map() }
  const atmosphereFacts = {
    sky: new Set(['moon_rise', 'market_night', 'south_night', 'ferry_closed_for_night', 'man_stayed_late']),
    weather: new Set(['rain_stopped', 'rooms_flooded', 'shrine_lamp_out', 'kiln_opened']),
  }

  // 先读取引擎权威地图与清单（零修改 world/）
  const worldMap = respond({ op: 'map' }) || { places: [], ways: [] }
  const manifest = respond({ op: 'content' }) || {}
  for (const row of (manifest.names || [])) {
    if (row?.id && row?.label && !names[row.id]) names[row.id] = row.label
  }

  let storyRecord = {}
  const storyPath = join(worldDir, 'records', 'story.json')
  if (existsSync(storyPath)) {
    try { storyRecord = JSON.parse(readFileSync(storyPath, 'utf8')) } catch { /* ignore */ }
  }

  const scanPosCond = (cond, neg = false, fileTag = '') => {
    if (!cond || typeof cond !== 'object') return
    if (Array.isArray(cond)) { cond.forEach((c) => scanPosCond(c, neg, fileTag)); return }
    if (cond.and) scanPosCond(cond.and, neg, fileTag)
    if (cond.or) scanPosCond(cond.or, neg, fileTag)
    if (cond.not) scanPosCond(cond.not, !neg, fileTag)
    if (!neg && cond.knows && cond.kind === 'thing' && !String(cond.knows).startsWith('appearance:')) {
      keyThings.add(cond.knows)
      if (fileTag) {
        if (!clueRefFiles.things.has(cond.knows)) clueRefFiles.things.set(cond.knows, new Set())
        clueRefFiles.things.get(cond.knows).add(fileTag)
      }
    }
    if (!neg && cond.fact && !/^\s*not\s+/.test(cond.fact)) {
      const norm = String(cond.fact).trim().replace(/\s*,\s*/g, ',')
      keyFacts.add(norm)
      if (fileTag) {
        if (!clueRefFiles.facts.has(norm)) clueRefFiles.facts.set(norm, new Set())
        clueRefFiles.facts.get(norm).add(fileTag)
      }
    }
    if (!neg && cond.has && String(cond.has).startsWith('item:')) {
      keyItems.add(cond.has)
      if (fileTag) {
        if (!itemUsedFiles.has(cond.has)) itemUsedFiles.set(cond.has, new Set())
        itemUsedFiles.get(cond.has).add(fileTag)
      }
    }
  }

  const walkConds = (obj, fileTag = '') => {
    if (!obj || typeof obj !== 'object') return
    if (Array.isArray(obj)) { obj.forEach((x) => walkConds(x, fileTag)); return }
    for (const f of ['shown_when', 'needs', 'when']) if (obj[f]) scanPosCond(obj[f], false, fileTag)
    if (Array.isArray(obj.changes)) {
      const endCh = obj.changes.find((c) => c && typeof c.ending === 'string')
      if (endCh) {
        const eid = endCh.ending
        if (!endingTriggerMap.has(eid)) endingTriggerMap.set(eid, [])
        endingTriggerMap.get(eid).push({
          id: obj.id || '',
          label: obj.label || '',
          facts: obj.changes.filter((c) => c && typeof c.now === 'string').map((c) => c.now),
          epilogue: typeof obj.text === 'string' ? obj.text.trim() : '',
        })
      }
    }
    for (const v of Object.values(obj)) if (v && typeof v === 'object') walkConds(v, fileTag)
  }

  const partsDir = join(worldDir, 'content', 'parts')
  const files = [
    join(worldDir, 'content', 'world.json'),
    ...(existsSync(partsDir)
      ? readdirSync(partsDir).filter((n) => n.endsWith('.json')).sort().map((n) => join(partsDir, n))
      : []),
  ]

  const fileAreas = new Map() // fileTag -> Set<areaName>

  for (const f of files) {
    const fileTag = f.split(sep).pop() || ''
    try {
      const part = JSON.parse(readFileSync(f, 'utf8'))
      const areasInPart = new Set()
      for (const p of (part.places || [])) {
        if (!p?.id) continue
        if (p.name) names[p.id] = p.name
        if (p.shown_when !== undefined) shown[p.id] = p.shown_when
        if (p.menu) hasMenu[p.id] = true
        if (p.area) areasInPart.add(p.area)
        placeRawMap.set(p.id, { ...(placeRawMap.get(p.id) || {}), ...p })
      }
      for (const e of (part.entities || [])) {
        if (!e?.id) continue
        if (e.name) names[e.id] = e.name
        if (e.shown_when !== undefined) shown[e.id] = e.shown_when
        if (e.menu) hasMenu[e.id] = true
        entityMap.set(e.id, { ...(entityMap.get(e.id) || {}), ...e })
      }
      fileAreas.set(fileTag, areasInPart)
      walkConds(part.menus, fileTag)
      walkConds(part.rules, fileTag)
      walkConds(part.events, fileTag)
      walkConds(part.endings, fileTag)

      // 识别昼夜与天气相关事实名（供渲染器氛围参考）
      for (const ev of (part.events || [])) {
        if (!ev) continue
        for (const ch of (ev.changes || [])) {
          if (ch?.now && /^(dusk|night|dawn|day|moon_rise|morning|evening|midnight)$/.test(ch.now)) {
            atmosphereFacts.sky.add(ch.now)
          }
          if (ch?.now && /rain|storm|fog|mist|clear/.test(ch.now)) {
            atmosphereFacts.weather.add(ch.now)
          }
        }
      }

      const menus = Array.isArray(part.menus) ? part.menus : Object.entries(part.menus || {}).map(([id, m]) => ({ id, ...m }))
      for (const m of menus) {
        for (const opt of (m.options || [])) {
          const text = JSON.stringify(opt.shown_when || '') + JSON.stringify(opt.needs || '')
          const matches = text.match(/item:[a-z0-9_]+/g)
          if (!matches) continue
          for (const itemId of new Set(matches)) {
            if (!itemMenus[itemId]) itemMenus[itemId] = []
            if (opt.label && !itemMenus[itemId].includes(opt.label)) itemMenus[itemId].push(opt.label)
          }
        }
      }
    } catch { /* ignore malformed files */ }
  }

  // ---- 1. 区域与地点完整拓扑（全部 52 区域 / 87 地点 / 149 路） ----
  const regionById = Object.fromEntries(REGION_DEFS.map((r) => [r.id, r]))
  const placeAreaOf = {}
  for (const p of (worldMap.places || [])) {
    placeAreaOf[p.id] = p.area
    if (p.name && !names[p.id]) names[p.id] = p.name
  }

  const inferRegionForUnknownArea = (areaName) => {
    if (/银冠堡/.test(areaName)) return 'silver_castle'
    if (/银冠城|北门/.test(areaName)) return 'silver_city'
    if (/西关|三棵树/.test(areaName)) return 'west_pass'
    if (/城南|南塘/.test(areaName)) return 'south_tang'
    if (/沼泽/.test(areaName)) return 'marsh'
    if (/河东|沿河|静湖/.test(areaName)) return 'river_east'
    if (/官道|石桥|荒丘|黑松林/.test(areaName)) return 'road_wilds'
    return 'liudu'
  }

  const ways = (worldMap.ways || []).map((w) => {
    const fromArea = placeAreaOf[w.from] || ''
    const toArea = placeAreaOf[w.to] || ''
    return {
      from: w.from,
      to: w.to,
      fromArea,
      toArea,
      crossArea: Boolean(fromArea && toArea && fromArea !== toArea),
      dir: w.dir || 'east',
      how: w.how || 'walk',
      length: w.length ?? 1,
      label: w.label || '',
    }
  })

  const places = {}
  const areas = {}
  let fallbackIdx = 0

  for (const p of (worldMap.places || [])) {
    const areaId = p.area
    const raw = placeRawMap.get(p.id) || {}
    const cat = AREA_CATALOG[areaId]
    const regionId = cat?.region || inferRegionForUnknownArea(areaId)
    const reg = regionById[regionId] || REGION_DEFS[0]
    const indoor = isPlaceIndoor(p.id, p.name)
    const outWays = ways.filter((w) => w.from === p.id)

    places[p.id] = {
      id: p.id,
      name: p.name,
      areaId,
      area: areaId,
      region: regionId,
      regionName: reg.name,
      indoor,
      hasMenu: Boolean(hasMenu[p.id]),
      hasRecovery: Boolean(raw.recovery),
      exits: outWays.map((w) => ({
        to: w.to,
        toArea: w.toArea,
        crossArea: w.crossArea,
        dir: w.dir,
        how: w.how,
        length: w.length,
        label: w.label,
      })),
    }

    if (!areas[areaId]) {
      const pos = cat?.pos || {
        x: -300 + ((fallbackIdx % 5) * 140),
        y: 520 + Math.floor(fallbackIdx++ / 5) * 75,
      }
      areas[areaId] = {
        id: areaId,
        name: areaId,
        region: regionId,
        regionName: reg.name,
        biome: cat?.biome || (indoor ? 'indoor' : 'road'),
        indoor: true,
        landmark: Boolean(cat?.landmark),
        pos,
        places: [],
        outdoorPlaces: [],
        indoorPlaces: [],
        characters: [],
        neighbors: [],
      }
    }
    const aObj = areas[areaId]
    aObj.places.push(p.id)
    if (indoor) aObj.indoorPlaces.push(p.id)
    else {
      aObj.outdoorPlaces.push(p.id)
      aObj.indoor = false
    }
  }

  // 聚合区域邻接边（去重，保留主路径方向与方式）
  for (const w of ways) {
    if (!w.crossArea || !areas[w.fromArea] || !areas[w.toArea]) continue
    const list = areas[w.fromArea].neighbors
    const existing = list.find((n) => n.areaId === w.toArea)
    if (!existing) {
      list.push({
        areaId: w.toArea,
        from: w.from,
        to: w.to,
        dir: w.dir,
        how: w.how,
        length: w.length,
        label: w.label,
      })
    } else if (existing.how === 'action' && w.how === 'walk') {
      // 若有步行可达方式优先标为步行
      existing.how = 'walk'
      existing.from = w.from
      existing.to = w.to
      existing.dir = w.dir
      existing.length = w.length
      if (w.label) existing.label = w.label
    }
  }

  const regions = REGION_DEFS.map((r) => {
    const areaIds = Object.values(areas).filter((a) => a.region === r.id).map((a) => a.id)
    const pts = areaIds.map((id) => areas[id].pos)
    const xs = pts.map((pt) => pt.x), ys = pts.map((pt) => pt.y)
    return {
      ...r,
      areas: areaIds,
      bounds: pts.length ? {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      } : null,
    }
  })

  const areaOrder = regions.flatMap((r) => r.areas)

  // ---- 2. 非剧透人物名录（覆盖全部角色实体与 story.json 角色索引） ----
  const storyCharById = new Map((storyRecord.characters || []).map((c) => [c.id, c]))
  const stageAboutSet = new Set(
    (manifest.main?.stages || storyRecord.stages || []).flatMap((s) => s.about || [])
  )

  const characters = {}
  for (const [id, ent] of entityMap.entries()) {
    if (!id.startsWith('char:')) continue
    const sc = storyCharById.get(id)
    const hint = CHAR_ROLE_HINTS[id]
    const initialPlace = ent.at || null
    const placeMeta = initialPlace ? places[initialPlace] : null
    const initialArea = placeMeta?.areaId || sc?.region || ''
    const regionId = placeMeta?.region || (initialArea && areas[initialArea]?.region) || inferRegionForUnknownArea(initialArea)
    const reg = regionById[regionId] || REGION_DEFS[0]

    // 严格只保留非剧透的公开身份与初见地点标签，绝不输出 truth / knows / plans
    const role = (sc?.role && String(sc.role).trim())
      || hint?.role
      || (placeMeta ? `${placeMeta.name}的人物` : (initialArea ? `${initialArea}的人物` : '旅途所见之人'))
    const tagSet = new Set(hint?.tags || [])
    if (ent.traits) {
      for (const tr of (Array.isArray(ent.traits) ? ent.traits : [ent.traits])) {
        if (typeof tr === 'string' && tr) tagSet.add(tr)
      }
    }
    if (placeMeta?.areaId) tagSet.add(placeMeta.areaId)
    else if (reg.name) tagSet.add(reg.name)

    characters[id] = {
      id,
      name: ent.name || names[id] || id.slice(5),
      initialPlace,
      initialArea,
      region: regionId,
      regionName: reg.name,
      role,
      tags: [...tagSet].slice(0, 4),
      hasMenu: Boolean(hasMenu[id]),
      major: Boolean(sc || stageAboutSet.has(id)),
    }

    if (initialArea && areas[initialArea] && !areas[initialArea].characters.includes(id)) {
      areas[initialArea].characters.push(id)
    }
  }

  // ---- 3. 物件目录（含动态持有物件、分类与关键物品标记） ----
  const items = {}
  const allItemIds = new Set([
    ...Object.keys(LEGACY_ITEM_NAMES),
    ...[...entityMap.keys()].filter((id) => id.startsWith('item:')),
    ...Object.keys(itemMenus),
    ...keyItems,
    ...Object.keys(names).filter((id) => id.startsWith('item:')),
  ])
  for (const id of [...allItemIds].sort()) {
    const ent = entityMap.get(id)
    const name = ent?.name || names[id] || id.slice(5)
    if (!names[id]) names[id] = name
    const initialPlace = ent?.at || null
    const placeMeta = initialPlace ? places[initialPlace] : null
    const usedAreas = new Set()
    for (const ft of (itemUsedFiles.get(id) || [])) {
      for (const a of (fileAreas.get(ft) || [])) usedAreas.add(a)
    }
    items[id] = {
      id,
      name,
      category: classifyItem(id, name),
      initialPlace,
      initialArea: placeMeta?.areaId || null,
      hasMenu: Boolean(hasMenu[id]),
      keyItem: keyItems.has(id),
      menuLabels: itemMenus[id] || [],
      usedAreas: [...usedAreas],
    }
  }

  // ---- 4. 主线阶段与结局目录（源自 world/records/story.json 与 world/content/） ----
  const rawStages = manifest.main?.stages || storyRecord.stages || []
  const stages = rawStages.map((s, idx) => {
    const pres = STAGE_PRESENTATION[s.id] || {}
    return {
      id: s.id,
      order: pres.order ?? (idx + 1),
      roman: pres.roman || `第${idx + 1}章`,
      name: s.name,
      bannerTitle: pres.bannerTitle || `第${idx + 1}章 · ${s.name}`,
      bannerSub: pres.bannerSub || s.what || '',
      what: s.what || '',
      guidance: pres.guidance || s.what || '',
      ways: Array.isArray(s.ways) ? s.ways : [],
      about: Array.isArray(s.about) ? s.about : [],
      focusAreas: pres.focusAreas || [],
      leads: (s.leads || []).map((l) => l.text || l.means || '').filter(Boolean),
      nextWhen: (s.next_when || []).map((n) => ({
        meaning: n.meaning || '',
        fact: n.fact || null,
        knows: n.knows || null,
      })),
    }
  })
  const stageById = Object.fromEntries(stages.map((s) => [s.id, s]))

  const rawEndings = manifest.main?.endings || storyRecord.endings || []
  const endings = rawEndings.map((e) => {
    const pres = ENDING_PRESENTATION[e.id] || {
      category: 'wander',
      mood: '尘埃落定',
      accent: '#e6b85c',
      subtitle: '这一程走到了收尾之处',
      summary: '',
    }
    const triggers = endingTriggerMap.get(e.id) || []
    const triggerFacts = [...new Set(triggers.flatMap((t) => t.facts || []))]
    const extraFacts = {
      king_wakes: ['ring_returned', 'rain_stopped', 'left_after_rain'],
      undone: ['self_paid', 'rain_stopped', 'paid_her_waiting'],
      new_ruler: ['regent_sealed', 'regent_left'],
      secret_kept: ['secret_sold', 'sold_dearly', 'sold_left'],
      walked_away: ['walked_away_from_kingdom', 'left_her_waiting'],
    }[e.id] || []
    for (const f of extraFacts) if (!triggerFacts.includes(f)) triggerFacts.push(f)
    return {
      id: e.id,
      name: e.name,
      category: pres.category,
      mood: pres.mood,
      accent: pres.accent,
      subtitle: pres.subtitle,
      summary: pres.summary,
      triggerFacts,
      triggers,
    }
  })
  const endingById = Object.fromEntries(endings.map((e) => [e.id, e]))

  // ---- 5. 关键线索区域索引（非剧透，紧凑映射 clueId -> areaName[]） ----
  const mapClueIndex = (set, refMap) => {
    const out = {}
    for (const k of set) {
      const areasSet = new Set()
      for (const ft of (refMap.get(k) || [])) {
        for (const a of (fileAreas.get(ft) || [])) areasSet.add(a)
      }
      if (areasSet.size) out[k] = [...areasSet]
    }
    return out
  }
  const keyClues = {
    things: mapClueIndex(keyThings, clueRefFiles.things),
    facts: mapClueIndex(keyFacts, clueRefFiles.facts),
  }

  return {
    // 100% 向后兼容字段
    names,
    shown,
    hasMenu,
    itemMenus,
    keyThings: [...keyThings],
    keyFacts: [...keyFacts],
    // 扩展世界元数据
    keyItems: [...keyItems],
    keyClues,
    regions,
    areas,
    areaOrder,
    places,
    ways,
    characters,
    items,
    stages,
    stageById,
    endings,
    endingById,
    atmosphereFacts: {
      sky: [...atmosphereFacts.sky],
      weather: [...atmosphereFacts.weather],
    },
    stats: {
      regions: regions.length,
      areas: Object.keys(areas).length,
      places: Object.keys(places).length,
      ways: ways.length,
      characters: Object.keys(characters).length,
      items: Object.keys(items).length,
      stages: stages.length,
      endings: endings.length,
    },
  }
}

// 启动时一次性构建并缓存 /meta.json（零单次请求磁盘扫描与序列化开销）
const cachedMetaObj = loadMeta()
const cachedMetaBuf = Buffer.from(JSON.stringify(cachedMetaObj), 'utf8')

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  if (url.pathname === '/api' && req.method === 'POST') {
    let answer
    try {
      answer = await respond(JSON.parse(await readBody(req)))
    } catch (e) {
      answer = { error: String(e.message || e) }
    }
    return send(res, TYPES['.json'], JSON.stringify(answer))
  }
  if (url.pathname === '/health') {
    return send(res, TYPES['.json'], JSON.stringify({ ok: true, app: 'pixel-rpg', port: activePort }))
  }
  if (url.pathname === '/meta.json') {
    return send(res, TYPES['.json'], cachedMetaBuf)
  }

  let rel = decodeURIComponent(url.pathname)
  if (rel === '/' || rel.endsWith('/')) rel += 'index.html'
  const file = normalize(join(here, rel.replace(/^\/+/, '')))
  if (file !== here && !file.startsWith(here + sep)) return send(res, 'text/plain', 'forbidden', 403)
  if (!existsSync(file) || !statSync(file).isFile()) return send(res, 'text/plain', `not found: ${rel}`, 404)
  send(res, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', readFileSync(file))
})

let activePort = port
const maxPort = port + 10

server.on('error', async (err) => {
  if (err && err.code === 'EADDRINUSE') {
    const alreadyOurs = await probePixelRpg(activePort)
    if (alreadyOurs) {
      const targetUrl = `http://127.0.0.1:${activePort}/`
      console.log(`Pixel RPG is already running at ${targetUrl}`)
      if (shouldOpen) openBrowser(targetUrl)
      process.exit(0)
      return
    }
    if (activePort < maxPort) {
      activePort += 1
      server.listen(activePort, '127.0.0.1')
      return
    }
  }
  console.error('Failed to start Pixel RPG server:', err?.message || err)
  process.exit(1)
})

server.on('listening', () => {
  const s = cachedMetaObj.stats
  const targetUrl = `http://127.0.0.1:${activePort}/`
  console.log(`Pixel RPG ready at ${targetUrl} (${s.areas} areas, ${s.places} places, ${s.characters} chars, ${s.endings} endings)`)
  if (shouldOpen) {
    console.log('Opening browser... (close this window to stop the local server)')
    openBrowser(targetUrl)
  }
})

server.listen(activePort, '127.0.0.1')
