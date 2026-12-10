// 全流程演出脚本数据（五幕章节、九大区域初抵、定时世界事件、关键线索共鸣、开锁破封与五结局编排）
// 由 director.js 消费，也可供 game.js 读取标题/氛围配置。

export const CHAPTER_BEATS = {
  prologue_road: {
    kicker: '序幕 · 灰水官道',
    title: '连绵秋雨里的旅人',
    subtitle: '破茶棚透出一点炭火光',
    chord: 'prologue_road',
    style: 'chapter',
  },
  rumor: {
    kicker: '第一幕 · 听说',
    title: '柳渡的雨与风声',
    subtitle: '界石告示糊了字，王城一月无音讯',
    chord: 'rumor',
    style: 'chapter',
  },
  road: {
    kicker: '第二幕 · 上路',
    title: '渡过灰水，北赴银冠',
    subtitle: '石桥、商队与荒野皆在秋雨里停滞',
    chord: 'road',
    style: 'chapter',
  },
  castle: {
    kicker: '第三幕 · 进城堡',
    title: '银冠高墙之内',
    subtitle: '重门紧锁，唯有风声穿过后廊',
    chord: 'castle',
    style: 'chapter',
  },
  cause: {
    kicker: '第四幕 · 查原因',
    title: '撕去的年志与旧约',
    subtitle: '二十一年前那一夜，究竟押下了什么',
    chord: 'cause',
    style: 'chapter',
  },
  ending: {
    kicker: '终幕 · 了结',
    title: '月升之时，由你落子',
    subtitle: '放回、代偿、封缄，或就此转身',
    chord: 'ending',
    style: 'chapter',
  },
}

// 区域初抵演出表（匹配 map.region 或 areaName 关键字）
export const REGION_ARRIVALS = [
  {
    key: 'marsh',
    match: ({ region, area }) => region === 'marsh' || /沼泽|巫婆屋/.test(area || ''),
    kicker: '踏入险地',
    title: '南边沼泽',
    subtitle: '水雾低垂，萤火在苇丛间明灭',
    biome: 'marsh',
    style: 'event',
    sfx: 'areaSting',
  },
  {
    key: 'lake',
    match: ({ region, area }) => region === 'lake' || /静湖/.test(area || ''),
    kicker: '旧约之地',
    title: '静湖',
    subtitle: '湖水平得像一块铁，平石浸在岸边',
    biome: 'lake',
    style: 'moon',
    sfx: 'areaSting',
  },
  {
    key: 'river_east',
    match: ({ region, area }) => region === 'river' || /^河东|沿河/.test(area || ''),
    kicker: '渡过灰水',
    title: '河东岸',
    subtitle: '湿冷的东岸官道向北延伸，雨神庙隐在坡后',
    biome: 'river',
    style: 'event',
    sfx: 'areaSting',
  },
  {
    key: 'road_bridge',
    match: ({ region, area }) => region === 'road' || /^官道$|石桥|驿亭/.test(area || ''),
    kicker: '北上要道',
    title: '官道与石桥',
    subtitle: '车辙陷在泥里，石桥那头传来低沉的闷响',
    biome: 'road',
    style: 'event',
    sfx: 'horn',
    shake: 1.5,
  },
  {
    key: 'forest_barrow',
    match: ({ region, area }) => region === 'forest' || /荒丘|黑松林/.test(area || ''),
    kicker: '荒野深处',
    title: '荒丘与黑松林',
    subtitle: '林风呜咽，古冢在雨雾深处沉默',
    biome: 'forest',
    style: 'event',
    sfx: 'areaSting',
    lightning: true,
  },
  {
    key: 'silvercrown',
    match: ({ region, area }) => region === 'silvercrown' || /银冠城/.test(area || ''),
    kicker: '王都',
    title: '银冠城',
    subtitle: '高墙之内灯火低垂，人心浮动',
    biome: 'city',
    style: 'chapter',
    sfx: 'bellToll',
  },
  {
    key: 'castle',
    match: ({ region, area }) => region === 'castle' || /银冠堡/.test(area || ''),
    kicker: '王室禁苑',
    title: '银冠堡',
    subtitle: '石廊回声寂寥，国王的寝宫高居塔顶',
    biome: 'castle',
    style: 'chapter',
    sfx: 'bellToll',
  },
  {
    key: 'west_trees',
    match: ({ region, area }) => region === 'west' || region === 'three_trees' || /西关外|三棵树/.test(area || ''),
    kicker: '关外古道',
    title: '西关外 · 三棵树',
    subtitle: '出关的土路泥泞，水闸与磨坊仍在空转',
    biome: 'road',
    style: 'event',
    sfx: 'areaSting',
  },
  {
    key: 'south_tang',
    match: ({ region, area }) => region === 'south_tang' || /城南|南塘/.test(area || ''),
    kicker: '城南水门',
    title: '城南河沿与南塘',
    subtitle: '水门外的泥滩漫着冷雨与旧草气味',
    biome: 'marsh',
    style: 'event',
    sfx: 'areaSting',
  },
]

// 关键线索共鸣表（触发更盛大的「灵光一闪」）
export const BREAKTHROUGH_CLUES = new Set([
  'notice_text',
  'kings_sleep',
  'kings_sleep_suspected',
  'covenant',
  'ring_engraving',
  'ring_owner',
  'yearbook_gap',
  'king_last_words',
  'undo_hint',
  'lake_rule',
  'tut_liudu_rumor',
])

// 开锁 / 破封 / 机关开启事实集合
export const UNLOCK_FACTS = {
  door_opened: '木门推开了',
  well_sealed: '井口封妥',
  sealed_bay_opened: '封条启开',
  tt_gate_fixed: '水闸修好',
  regent_sealed: '王印落泥',
  kiln_opened: '窑门启开',
  saw_king: '亲见沉睡的国王',
}

// 定时世界事件匹配（依据 world/ 真实 contentIds）
export function matchTimedEvent(contentIds = [], r = {}) {
  const ids = Array.isArray(contentIds) ? contentIds : []
  const has = (re) => ids.some((id) => re.test(id))

  if (has(/^moon_rises$/)) {
    return {
      kind: 'moon',
      kicker: '天色异象',
      title: '月出云隙',
      subtitle: '清冷的月光低低压在静湖水面上',
      style: 'moon',
      sfx: 'clueChime',
      atmosphere: { timeOfDay: 'moonlight' },
      pulse: '#9cc8ff',
    }
  }
  if (has(/^moon_sets$/)) {
    return {
      kind: 'moon_set',
      kicker: '夜色深沉',
      title: '月隐云后',
      subtitle: '湖面重新沉入暗色，水声渐歇',
      style: 'event',
      sfx: 'areaSting',
      atmosphere: { timeOfDay: 'night' },
    }
  }
  if (has(/^sky_dusk$|^grimm_leaves_at_dusk$/)) {
    return {
      kind: 'dusk',
      kicker: '暮色四合',
      title: '天色将晚',
      subtitle: '西边云缝里只剩最后一点灰白',
      style: 'event',
      sfx: 'bellToll',
      atmosphere: { timeOfDay: 'dusk' },
    }
  }
  if (has(/^sky_dark_fall$|^a7_market_night_falls$/)) {
    return {
      kind: 'night',
      kicker: '夜幕落定',
      title: '街灯渐亮',
      subtitle: '摊贩收起雨布，灯火在雨里一盏盏点起',
      style: 'event',
      sfx: 'bellToll',
      atmosphere: { timeOfDay: 'night' },
    }
  }
  if (has(/^sky_lightens$|^a4_south_dawn_comes$|^a7_market_day_breaks$|^luoen_relieved_at_dawn$/)) {
    return {
      kind: 'dawn',
      kicker: '天光微明',
      title: '新的一天开始了',
      subtitle: '城门换岗，街市在细雨里重新有了动静',
      style: 'event',
      sfx: 'areaSting',
      atmosphere: { timeOfDay: 'overcast' },
    }
  }
  if (has(/^golden_deer_night$|^a17_bell_/)) {
    return {
      kind: 'bell',
      kicker: '城中远钟',
      title: '钟声回荡在雨幕里',
      subtitle: '低沉的铜钟声穿过石巷与屋檐',
      style: 'event',
      sfx: 'bellToll',
      shake: 1.4,
    }
  }
  if (has(/^barto_(turns_the_carts|moves_on|reaches_the_city)$|^a4_salt_reaches_the_yard$/)) {
    return {
      kind: 'horn',
      kicker: '官道动静',
      title: '车队启程',
      subtitle: '车轮滚过泥泞，世界并不会原地等待',
      style: 'event',
      sfx: 'horn',
      shake: 1.6,
    }
  }
  if (has(/^a3_zhou_leaves_at_dawn$/)) {
    return {
      kind: 'depart',
      kicker: '晨雾远行',
      title: '村道上响起车轴声',
      subtitle: '老周在天亮前赶车北去了',
      style: 'event',
      sfx: 'rumble',
    }
  }
  if (has(/^a24_yard_loses_/)) {
    return {
      kind: 'danger',
      kicker: '夜半异响',
      title: '栏门外传来异动',
      subtitle: '绊绳绷断，暗处有什么迅速隐入芦苇',
      style: 'danger',
      sfx: 'rumble',
      shake: 2.6,
      lightning: true,
    }
  }
  if (has(/^sky_wind_stops$/)) {
    return {
      kind: 'still',
      kicker: '万籁俱寂',
      title: '风骤然停了',
      subtitle: '湖面平得像一块铁',
      style: 'moon',
      sfx: 'areaSting',
    }
  }
  if (has(/^a5_north_(clears_after_report|stone_sealed|moves)/)) {
    return {
      kind: 'crowd',
      kicker: '城门异动',
      title: '北门墙根一阵骚动',
      subtitle: '脚步与绳索声很快被雨声吞没',
      style: 'danger',
      sfx: 'horn',
      shake: 1.5,
    }
  }
  if (has(/^alma_borrows_a_bellows_rod$|^a26_the_kiln_opens$/)) {
    return {
      kind: 'fire',
      kicker: '火光重燃',
      title: '炉火重新旺了起来',
      subtitle: '暖意与火星顺着风口跃出',
      style: 'clue',
      sfx: 'doorUnlock',
    }
  }

  // 文本级雷雨触发（例如剧情提及雷声、闪电）
  const txt = String(r?.text || '')
  if (/雷声|炸雷|闪电|霹雳|暴雨骤降/.test(txt)) {
    return {
      kind: 'storm',
      kicker: '骤雨惊雷',
      title: '雨势骤急',
      subtitle: '一道电光劈开沉重的云层',
      style: 'danger',
      sfx: 'thunder',
      lightning: true,
      shake: 2.8,
    }
  }
  return null
}

// 五大结局演出编排
export const ENDING_CHOREOGRAPHY = {
  king_wakes: {
    kicker: '终局 · 雨止天明',
    title: '国王醒了',
    subtitle: '素银戒指归还平石，连绵秋雨骤歇，王国重归阳光与旱季',
    cinematicMood: 'dawn',
    atmosphere: { timeOfDay: 'dawn', weather: 'clear', raining: false },
    pulseColor: '#ffe08a',
    sparkleColor: '#ffe89c',
    motif: 'king_wakes',
  },
  undone: {
    kicker: '终局 · 以眠代约',
    title: '你自己解了',
    subtitle: '月升静湖，国王在银冠堡醒来，而你留在了水光里',
    cinematicMood: 'moonlight',
    atmosphere: { timeOfDay: 'moonlight', weather: 'clear', raining: false },
    pulseColor: '#a6d2ff',
    sparkleColor: '#c4e4ff',
    motif: 'undone',
  },
  new_ruler: {
    kicker: '终局 · 新主登台',
    title: '有人接了位',
    subtitle: '火漆印落，银冠堡重新定下了发号施令的人',
    cinematicMood: 'crown',
    atmosphere: { timeOfDay: 'dusk', weather: 'rain', raining: true },
    pulseColor: '#e0b054',
    sparkleColor: '#f0c869',
    motif: 'new_ruler',
    bell: true,
  },
  secret_kept: {
    kicker: '终局 · 缄口而去',
    title: '卖了秘密',
    subtitle: '沉甸甸的铜钱落袋，那一夜的真相继续沉在湖底',
    cinematicMood: 'shadow',
    atmosphere: { timeOfDay: 'night', weather: 'rain', raining: true },
    pulseColor: '#c4b898',
    sparkleColor: '#ffd866',
    motif: 'secret_kept',
    coins: true,
  },
  walked_away: {
    kicker: '终局 · 旅人远行',
    title: '走开了',
    subtitle: '细雨依旧在下，你转身踏回官道，任王国自行往前走',
    cinematicMood: 'mist',
    atmosphere: { timeOfDay: 'overcast', weather: 'drizzle', raining: true },
    pulseColor: '#b8ced6',
    sparkleColor: '#d4e6ec',
    motif: 'walked_away',
  },
}
