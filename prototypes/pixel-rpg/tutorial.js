// 前置新手引子：「灰水官道 · 雨中荒亭」
// 在踏进热闹的柳渡大村之前，用一张只有 1 间避雨茶棚、1 位脚夫和 1 件干粮包的极简小图，
// 让玩家 2 分钟自然走完：走动 → 推门进屋 → 对话拿关键信息 → 掷骰演出 → 拿物品进背包 → 走东路进柳渡。
// 同时为 @stage-fx 与 @ui-core 提供结构化演出提示（stagingCue）及无缝带入柳渡的信物/线索交接包（getHandoff）。

export const TUTORIAL_KEEPSAKE_META = {
  'item:travel_pack': {
    id: 'item:travel_pack',
    name: '油纸干粮包',
    category: '补给 / 货物',
    where: '灰水官道 · 避雨茶棚',
    viaDefault: '避雨茶棚桌角留给过路人的干粮',
    viaHelped: '避雨脚夫老陈酬谢的干粮包',
    description: '油纸裹得严实的干粮包，里头是两块烤硬的麦饼，还带着茶棚炭盆的一点余温。',
  },
}

export const TUTORIAL_OPENING_CUE = {
  kind: 'storm_arrival',
  weather: 'storm',
  lightning: true,
  sfx: 'thunder',
  ambient: 'rain',
  banner: '序幕 · 灰水官道',
  sub: '秋雨淅沥，路边破茶棚透出一点暖光',
  beacon: { tx: 10.5, ty: 7.2, label: '避雨茶棚' },
}

export function createTutorialSession(initialState = null) {
  const flags = new Set(Array.isArray(initialState?.flags) ? initialState.flags : [])
  const knownThings = Array.isArray(initialState?.knownThings) ? [...initialState.knownThings] : []
  const holders = initialState?.holders && typeof initialState.holders === 'object' ? { ...initialState.holders } : {}
  let loc = initialState?.loc === 'tut:shelter' ? 'tut:shelter' : 'tut:road'
  let menu = null // null | 'porter' | 'pack' | 'stone'
  let coins = Number.isFinite(initialState?.coins) ? initialState.coins : 2

  const makeView = () => ({
    places: {
      player: loc,
      'char:porter': 'tut:shelter',
      'item:travel_pack': holders['item:travel_pack'] ? undefined : 'tut:shelter',
      'item:road_stele': 'tut:road',
    },
    holders: { ...holders },
    numbers: {
      'health(player)': 10,
      'coins(player)': coins,
      'strength(player)': 2,
      'agility(player)': 2,
      'wits(player)': 1,
      'charm(player)': 1,
      ...(flags.has('helped_porter') ? { 'trust(char:porter)': 1 } : {}),
    },
    facts: [...flags],
    knownNames: ['player', 'tut:road', 'tut:shelter', 'char:porter', 'item:travel_pack', 'item:road_stele'],
    knownThings: [...knownThings],
  })

  function getChoices() {
    if (menu === 'porter') {
      const opts = []
      if (!flags.has('asked_liudu')) {
        opts.push({ id: 'tut:ask_liudu', label: '问他前面那个村子怎么了', kind: 'pick' })
      }
      if (!flags.has('helped_porter')) {
        opts.push({
          id: 'tut:tie_rope',
          label: '搭把手帮他把松了的货绳勒紧',
          kind: 'pick',
          outcomes: [{ id: 'success', label: '勒紧了' }, { id: 'partial', label: '勉强捆牢' }],
        })
      }
      if (flags.has('asked_liudu') && !flags.has('asked_road')) {
        opts.push({ id: 'tut:ask_road', label: '问他渡口还能不能过河', kind: 'pick' })
      }
      opts.push({ id: 'tut:cancel', label: '走开', kind: 'cancel' })
      return opts
    }
    if (menu === 'pack') {
      const opts = []
      if (!holders['item:travel_pack']) {
        opts.push({ id: 'tut:take_pack', label: '把油纸干粮包收进背包', kind: 'pick' })
      }
      opts.push({ id: 'tut:cancel', label: '退回', kind: 'cancel' })
      return opts
    }
    if (menu === 'stone') {
      return [
        { id: 'tut:read_stele', label: '抹去青苔看清路碑上的字', kind: 'pick' },
        { id: 'tut:cancel', label: '走开', kind: 'cancel' },
      ]
    }
    // walk mode
    const choices = []
    if (loc === 'tut:road') {
      choices.push({ id: 'go:tut:shelter', label: '推门进避雨茶棚', kind: 'go' })
      choices.push({ id: 'open:item:road_stele', label: '看路边的旧界碑', kind: 'open' })
      const ready = flags.has('asked_liudu') && Boolean(holders['item:travel_pack'])
      choices.push({
        id: 'go:enter_liudu',
        label: ready ? '背好行囊，沿官道往东踏入柳渡村' : '沿官道往东，踏入柳渡村',
        kind: 'go',
      })
    } else {
      choices.push({ id: 'go:tut:road', label: '出门回到雨中官道', kind: 'go' })
      choices.push({ id: 'open:char:porter', label: '和炭盆边的避雨脚夫搭话', kind: 'open' })
      if (!holders['item:travel_pack']) {
        choices.push({ id: 'open:item:travel_pack', label: '看看桌上的油纸干粮包', kind: 'open' })
      }
    }
    return choices
  }

  function screen() {
    return {
      mode: menu ? 'menu' : 'walk',
      position: { stage: { id: 'prologue_road', name: '入村前' }, ending: null },
      choices: getChoices(),
      audit: { view: makeView(), custom: {} },
    }
  }

  function inventory() {
    return holders['item:travel_pack']
      ? [{ id: 'item:travel_pack', name: '油纸干粮包' }]
      : []
  }

  function getHandoff() {
    const metaPack = TUTORIAL_KEEPSAKE_META['item:travel_pack']
    const keepsakes = holders['item:travel_pack']
      ? [{
          id: metaPack.id,
          name: metaPack.name,
          category: metaPack.category,
          description: metaPack.description,
          origin: {
            where: metaPack.where,
            via: flags.has('helped_porter') ? metaPack.viaHelped : metaPack.viaDefault,
          },
        }]
      : []

    const clues = []
    if (flags.has('asked_liudu')) {
      clues.push({
        id: 'tut_liudu_rumor',
        sourceId: 'char:porter',
        sourceName: '避雨脚夫',
        where: '灰水官道 · 避雨茶棚',
        topic: '入村前的风声',
        text: '从收获节那夜起，银冠城说国王在养病，一个多月没露过面。雨一直不停，柳渡渡口的船也停了，村口界石上还贴了张怪告示——进村先找村口那丫头和小界石看看。',
      })
    }
    if (flags.has('read_stele')) {
      clues.push({
        id: 'tut_stele_mark',
        sourceId: 'item:road_stele',
        sourceName: '官道旧界碑',
        where: '灰水官道 · 雨中荒亭',
        topic: '路边旧界碑',
        text: '石碑刻着“东去柳渡三里，过灰水河赴银冠城”，石面底下留着新糊的浆糊印，原本贴着的告示像是被雨打掉了。',
      })
    }

    return {
      completed: true,
      flags: [...flags],
      keepsakes,
      clues,
      departureCue: {
        kind: 'road_to_liudu',
        transition: 'iris',
        banner: '第一章 · 听说',
        sub: '灰水河畔 · 柳渡村口',
        weather: 'rain',
        sfx: 'chapter_chord',
      },
    }
  }

  function serialize() {
    return {
      loc,
      coins,
      flags: [...flags],
      knownThings: [...knownThings],
      holders: { ...holders },
    }
  }

  function choose(choiceId) {
    if (choiceId === 'tut:cancel') {
      menu = null
      return { text: '', replies: [], voices: [], keyClue: false }
    }
    if (choiceId === 'go:tut:shelter') {
      loc = 'tut:shelter'
      menu = null
      const first = !flags.has('entered_shelter')
      flags.add('entered_shelter')
      return {
        text: first
          ? '推开半掩的木门，雨声立刻被挡在屋檐外。棚里生着一小盆炭火，一个背货的脚夫正烤着湿袖子，抬头冲你点点头。'
          : '你又回到暖烘烘的避雨茶棚里。炭盆里火星轻跳，把外头的湿冷挡在门板后面。',
        replies: first
          ? [{ by: 'char:porter', name: '避雨脚夫', text: '“进来烤烤火吧，这鬼雨下了一个多月，前面路滑得很。”' }]
          : [],
        voices: [],
        keyClue: false,
        stagingCue: {
          kind: 'shelter_warmth',
          transition: 'door_in',
          ambient: 'hearth',
          sfx: 'door_open',
          ...(first ? {
            emote: { id: 'char:porter', symbol: '♥' },
            sparkle: { tx: 3.3, ty: 3.3, color: '#ffb866' },
            beacon: { tx: 4.6, ty: 5.2, label: '避雨脚夫' },
          } : {}),
        },
      }
    }
    if (choiceId === 'go:tut:road') {
      loc = 'tut:road'
      menu = null
      const readyToLeave = flags.has('asked_liudu') || Boolean(holders['item:travel_pack'])
      const playThunder = readyToLeave && !flags.has('thunder_seen')
      if (playThunder) flags.add('thunder_seen')
      return {
        text: readyToLeave
          ? '你推门回到雨中的官道上。远处雷声低低滚过，往东走几步便是柳渡村口。'
          : '你推门回到雨中的官道上。往东走几步便是柳渡村口。',
        replies: [],
        voices: [],
        keyClue: false,
        stagingCue: {
          kind: 'rain_return',
          transition: 'door_out',
          ambient: 'rain',
          weather: 'rain',
          lightning: playThunder,
          sfx: playThunder ? 'thunder' : 'door_close',
          ...(readyToLeave ? { beacon: { tx: 20.0, ty: 9.5, label: '往东踏入柳渡村' } } : {}),
        },
      }
    }
    if (choiceId === 'go:enter_liudu') {
      flags.add('departed_road')
      menu = null
      return {
        text: '你紧了紧包袱肩带，踏着湿漉漉的官道往东行去。雨雾散开一线，前头渐渐露出柳渡村口的界石与几盏昏黄灯火。',
        replies: [],
        voices: [],
        keyClue: false,
        handoff: getHandoff(),
        stagingCue: getHandoff().departureCue,
      }
    }
    if (choiceId === 'open:char:porter') {
      menu = 'porter'
      return { text: '', replies: [], voices: [], keyClue: false }
    }
    if (choiceId === 'open:item:travel_pack') {
      menu = 'pack'
      return {
        text: '桌角放着一只裹得严实的油纸包，里面是两块烤硬的干粮，边上还写着“给过路避雨人”。',
        replies: [], voices: [], keyClue: false,
      }
    }
    if (choiceId === 'open:item:road_stele') {
      menu = 'stone'
      return { text: '', replies: [], voices: [], keyClue: false }
    }
    if (choiceId === 'tut:read_stele') {
      flags.add('read_stele')
      if (!knownThings.includes('tut_stele_mark')) knownThings.push('tut_stele_mark')
      menu = null
      return {
        text: '石碑上刻着“东去柳渡三里，过灰水河赴银冠城”。石面底下新糊了一点浆糊印，像是原本贴着告示，被雨打掉了。',
        replies: [], voices: [], keyClue: false,
        stagingCue: {
          kind: 'inspect_stele',
          emote: { id: 'player', symbol: '?' },
          sparkle: { tx: 6.8, ty: 8.2, color: '#88bddc' },
          sfx: 'page_flip',
        },
      }
    }
    if (choiceId === 'tut:ask_liudu') {
      flags.add('asked_liudu')
      if (!knownThings.includes('tut_liudu_rumor')) knownThings.push('tut_liudu_rumor')
      return {
        saidText: '前面柳渡村现在什么情形？',
        text: '脚夫往炭盆里拨了拨灰，压低声音。',
        replies: [{
          by: 'char:porter', name: '避雨脚夫',
          text: '“从收获节那夜起，银冠城说国王在养病，一个多月没露过面。雨一直不停，柳渡渡口的船也停了，村口界石上还贴了张怪告示——你要进村，先找村口那丫头和小界石看看。”',
        }],
        voices: [],
        keyClue: true,
        stagingCue: {
          kind: 'clue_breakthrough',
          flash: 'clue',
          emote: { id: 'char:porter', symbol: '…' },
          sfx: 'clue_chime',
          ...(!holders['item:travel_pack'] ? { beacon: { tx: 8.2, ty: 5.4, label: '桌上的干粮包' } } : {}),
        },
      }
    }
    if (choiceId === 'tut:ask_road') {
      flags.add('asked_road')
      return {
        saidText: '灰水河的渡口现在还能过河吗？',
        text: '',
        replies: [{
          by: 'char:porter', name: '避雨脚夫',
          text: '“够呛。渡船歪在栈桥边，摆渡人格里姆脾气倔得很。先进柳渡村里转转，客栈和广场上人多，消息灵通。”',
        }],
        voices: [],
        keyClue: false,
        stagingCue: {
          kind: 'river_rumor',
          emote: { id: 'char:porter', symbol: '…' },
        },
      }
    }
    if (choiceId === 'tut:tie_rope') {
      flags.add('helped_porter')
      return {
        saidText: '我来帮你把这根湿麻绳勒紧吧。',
        outcome: 'success',
        text: '你踩住货筐边缘，两手发力把湿滑的麻绳绕了个死结。货筐稳稳束紧了。',
        replies: [{
          by: 'char:porter', name: '避雨脚夫',
          text: '“好手劲！多谢啦。桌上那包油纸干粮你只管带上，进了柳渡村先去客栈和井台转转，别忘了按 M 看地图。”',
        }],
        voices: [],
        keyClue: false,
        stagingCue: {
          kind: 'rope_tension',
          dice: true,
          emote: { id: 'char:porter', symbol: '♥' },
          hop: ['char:porter', 'player'],
          sparkle: { tx: 4.6, ty: 5.2, color: '#f6d672' },
          sfx: 'dice_success',
          ...(!holders['item:travel_pack'] ? { beacon: { tx: 8.2, ty: 5.4, label: '桌上的干粮包' } } : {}),
        },
      }
    }
    if (choiceId === 'tut:take_pack') {
      holders['item:travel_pack'] = 'player'
      flags.add('took_pack')
      menu = null
      return {
        text: '你把油纸干粮包揣进随身包袱里（可随时切到右侧「背包」或按 B 查看）。',
        replies: [], voices: [], keyClue: false,
        stagingCue: {
          kind: 'item_acquire',
          itemId: 'item:travel_pack',
          sparkle: { tx: 8.2, ty: 5.4, color: '#f6d672' },
          sfx: 'item_get',
          beacon: { tx: 6.1, ty: 8.1, label: '出门回官道' },
        },
      }
    }
    return { text: '', replies: [], voices: [], keyClue: false }
  }

  return {
    get loc() { return loc },
    get flags() { return flags },
    openingCue: TUTORIAL_OPENING_CUE,
    screen,
    inventory,
    choose,
    getHandoff,
    serialize,
  }
}
