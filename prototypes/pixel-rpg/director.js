// 全流程演出导演引擎：让「视觉表演 + 复古音效」跑在文字前面
// 负责：
// - 柳渡开局实景演出 + 新手官道引导演出
// - 五幕章节转场（听说/上路/进城堡/查原因/了结）与九大区域初抵演出
// - 世界定时事件打断演出（钟声/号角/夜幕/月升/暴雨闪电/车队启程/城门异动）
// - 核心玩法反馈：2d6 像素掷骰、物品飞递与聚光灯、灵光一闪线索共鸣、开锁破封、铜钱、受击/倒下/回血、潜行与对峙
// - 五大结局专属画布戏剧编排
// - 支持三档速度（normal / fast / minimal）且每段演出均可一键跳过（点击画布 / Space），零输入锁死。

import {
  BREAKTHROUGH_CLUES,
  CHAPTER_BEATS,
  ENDING_CHOREOGRAPHY,
  REGION_ARRIVALS,
  UNLOCK_FACTS,
  matchTimedEvent,
} from './cutscenes.js'

const SPEED_KEY = 'gamebot-pixel-rpg-stage-speed-v1'
const SPEED_MULT = {
  normal: 1.0,
  fast: 0.52,
  minimal: 0.16,
}

export function extractStageQuote(text, maxLen = 24) {
  if (!text) return ''
  const stripQuotes = (s) => s.replace(/^[“”「」『』"'\s]+|[“”「」『』"'\s]+$/g, '').trim()
  const m = text.match(/[“「『"]([^”」』"]{2,})[”」』"]/)
  let raw = stripQuotes(m ? m[1] : text)
  if (raw.length > maxLen) {
    const first = stripQuotes(raw.split(/[。！？\n]/)[0] || '')
    if (first.length >= 6 && first.length <= maxLen) raw = first
  }
  if (!raw) return ''
  return raw.length > maxLen ? raw.slice(0, maxLen - 1) + '…' : raw
}

export function inferEmote(text) {
  if (!text) return null
  if (/原来如此|难怪|竟是|明白了|记起来/.test(text)) return '✦'
  if (/滚|闭嘴|放肆|混账|别碰|住手|怒喝/.test(text)) return '💢'
  if (/！|喝|别动|别踩|快|小心|不好/.test(text)) return '!'
  if (/？|怎么|为什么|谁|哪|难道/.test(text)) return '?'
  if (/汗|慌|抖|糟糕|抱歉|对不住|勉强/.test(text)) return '💧'
  if (/笑|谢|好极|点头|高兴|多谢/.test(text)) return '♥'
  if (/……|\.\.\.|叹|沉默|低头|不说话/.test(text)) return '…'
  return null
}

function factNorm(v) {
  return String(v || '').trim().replace(/^not\s+/, '').replace(/\s*,\s*/g, ',')
}

export class StageDirector {
  constructor(renderer, audio = null) {
    this.R = renderer
    this.A = audio
    this.speed = this._loadSpeed()
    this._busyDepth = 0
    this.skipRequested = false
    this._activeResolvers = new Set()
    this.actorOffsets = new Map() // id -> { hopUntil, shakeUntil, nodUntil, alpha, alphaFrom, alphaTo, alphaBorn, alphaDur }
    this.actorTweens = []         // { actor, fromX, fromY, toX, toY, born, dur, onDone }
    this.visitedRegions = new Set()
    this._lastChapterId = null

    if (this.speed === 'minimal' && this.R?.setLowOverhead) {
      this.R.setLowOverhead(true)
    }
  }

  get busy() {
    return this._busyDepth > 0
  }

  set busy(val) {
    this._busyDepth = val ? Math.max(1, this._busyDepth) : 0
  }

  setAudio(audio) {
    this.A = audio || null
  }

  _loadSpeed() {
    try {
      if (typeof localStorage !== 'undefined') {
        const v = localStorage.getItem(SPEED_KEY)
        if (v && SPEED_MULT[v]) return v
      }
    } catch { /* ignore */ }
    return 'normal'
  }

  getSpeed() {
    return this.speed
  }

  getSpeedMultiplier() {
    return SPEED_MULT[this.speed] ?? 1.0
  }

  setSpeed(mode = 'normal') {
    const next = SPEED_MULT[mode] ? mode : 'normal'
    this.speed = next
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(SPEED_KEY, next)
    } catch { /* ignore */ }
    if (this.R?.setLowOverhead) {
      this.R.setLowOverhead(next === 'minimal')
    }
    return next
  }

  resetSessionState() {
    this.requestSkip()
    this.visitedRegions.clear()
    this._lastChapterId = null
    this.actorOffsets.clear()
    this.R?.setCinematicMode?.(false)
    this.R?.clearCameraFocus?.()
    this.R?.clearBanner?.()
    this.R?.setDangerLevel?.(0)
  }

  exitEndingMode() {
    this.R?.setCinematicMode?.(false)
    this.R?.clearBanner?.()
  }

  requestSkip() {
    this.skipRequested = true
    // 立刻兑现所有等待中的 wait()，绝不卡死输入
    for (const fn of [...this._activeResolvers]) fn()
    this._activeResolvers.clear()
    // 所有角色补间立刻落位
    for (let i = this.actorTweens.length - 1; i >= 0; i--) {
      const tw = this.actorTweens[i]
      tw.actor.tx = tw.toX
      tw.actor.ty = tw.toY
      tw.actor.stepping = false
      this.actorTweens.splice(i, 1)
      tw.onDone?.()
    }
    this.R?.skipTransition?.()
    this.R?.clearCameraFocus?.()
  }

  wait(ms) {
    const scaled = Math.round(ms * this.getSpeedMultiplier())
    if (this.skipRequested || scaled <= 16) return Promise.resolve()
    return new Promise((resolve) => {
      const start = performance.now()
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        this._activeResolvers.delete(finish)
        resolve()
      }
      this._activeResolvers.add(finish)
      const tick = () => {
        if (settled) return
        if (this.skipRequested || performance.now() - start >= scaled) {
          finish()
        } else {
          requestAnimationFrame(tick)
        }
      }
      requestAnimationFrame(tick)
    })
  }

  async _runSequence(fn) {
    this._busyDepth++
    if (this._busyDepth === 1) this.skipRequested = false
    try {
      return await fn()
    } finally {
      this._busyDepth = Math.max(0, this._busyDepth - 1)
      if (this._busyDepth === 0) this.skipRequested = false
    }
  }

  // ---- 角色肢体微演出 ----
  _getOffsetRec(id) {
    let o = this.actorOffsets.get(id)
    if (!o) {
      o = { hopUntil: 0, shakeUntil: 0, nodUntil: 0, alpha: 1, alphaUntil: 0, alphaFrom: 1, alphaTo: 1, alphaBorn: 0, alphaDur: 1 }
      this.actorOffsets.set(id, o)
    }
    return o
  }

  hop(id) {
    const o = this._getOffsetRec(id)
    o.hopUntil = performance.now() + 340
  }

  shakeActor(id) {
    const o = this._getOffsetRec(id)
    o.shakeUntil = performance.now() + 420
  }

  nod(id) {
    const o = this._getOffsetRec(id)
    o.nodUntil = performance.now() + 280
  }

  fadeActor(id, fromAlpha, toAlpha, dur = 420) {
    const o = this._getOffsetRec(id)
    const now = performance.now()
    o.alphaFrom = fromAlpha
    o.alphaTo = toAlpha
    o.alphaBorn = now
    o.alphaDur = Math.max(60, Math.round(dur * this.getSpeedMultiplier()))
    o.alphaUntil = now + o.alphaDur
    o.alpha = fromAlpha
  }

  tweenActor(actor, toX, toY, dur = 520) {
    if (!actor) return Promise.resolve()
    const scaled = Math.round(dur * this.getSpeedMultiplier())
    if (this.skipRequested || scaled <= 40) {
      actor.tx = toX
      actor.ty = toY
      actor.stepping = false
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      this.actorTweens.push({
        actor, fromX: actor.tx, fromY: actor.ty, toX, toY,
        born: performance.now(), dur: scaled, onDone: resolve,
      })
    })
  }

  update(now) {
    for (let i = this.actorTweens.length - 1; i >= 0; i--) {
      const tw = this.actorTweens[i]
      const p = Math.min(1, (now - tw.born) / tw.dur)
      const ease = p * (2 - p)
      tw.actor.tx = tw.fromX + (tw.toX - tw.fromX) * ease
      tw.actor.ty = tw.fromY + (tw.toY - tw.fromY) * ease
      const dx = tw.toX - tw.fromX, dy = tw.toY - tw.fromY
      tw.actor.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
      tw.actor.stepping = p < 1
      if (p >= 1) {
        tw.actor.stepping = false
        this.actorTweens.splice(i, 1)
        tw.onDone?.()
      }
    }
  }

  getVisualOffset(id, now) {
    const o = this.actorOffsets.get(id)
    if (!o) return { ox: 0, oy: 0, alpha: 1 }
    let ox = 0, oy = 0, alpha = 1
    if (o.hopUntil > now) {
      const p = 1 - (o.hopUntil - now) / 340
      oy -= Math.sin(p * Math.PI) * 5
    }
    if (o.nodUntil > now) {
      const p = 1 - (o.nodUntil - now) / 280
      oy += Math.sin(p * Math.PI) * 2
    }
    if (o.shakeUntil > now) {
      ox += Math.sin(now * 0.06) * 2.2
    }
    if (o.alphaUntil > now) {
      const p = Math.min(1, (now - o.alphaBorn) / o.alphaDur)
      alpha = o.alphaFrom + (o.alphaTo - o.alphaFrom) * p
    } else {
      alpha = o.alphaTo ?? 1
    }
    return { ox, oy, alpha }
  }

  // ---- 氛围与音效一键同步 ----
  syncAtmosphere({ map, view, facts = null, weatherOverride = null } = {}) {
    if (!map) return
    const fset = facts instanceof Set ? facts : new Set((view?.facts || []).map(factNorm))
    const rainStopped = fset.has('rain_stopped')
    const moonRise = fset.has('moon_rise')
    const isNight = fset.has('market_night') || fset.has('south_night') || fset.has('man_stayed_late') || fset.has('ferry_closed_for_night')

    let timeOfDay = 'overcast'
    if (rainStopped) timeOfDay = 'day'
    else if (moonRise) timeOfDay = 'moonlight'
    else if (isNight) timeOfDay = 'night'
    else if (map.biome === 'marsh' || map.region === 'marsh') timeOfDay = 'marsh'
    else if (map.biome === 'castle' || map.region === 'castle') timeOfDay = 'castle'

    const weather = weatherOverride || (rainStopped ? 'clear' : (map.biome === 'cave' ? 'clear' : 'rain'))
    this.R.setAtmosphere({ timeOfDay, weather, raining: !rainStopped })

    // 低血险境红晕（HP <= 3 轻微心跳预警）
    const hp = view?.numbers?.['health(player)']
    if (typeof hp === 'number') {
      const danger = hp <= 1 ? 1 : hp === 2 ? 0.72 : hp === 3 ? 0.42 : 0
      this.R.setDangerLevel?.(danger)
    }

    // 音频环境音床自动切变
    if (this.A) {
      const amb = this.A.inferAmbienceForMap(map, { raining: !rainStopped, weather })
      this.A.setAmbience(amb)
    }
  }

  // ---- 场景转场幕布/虹膜 + 推门音效 ----
  async playSceneTransition({ label = '', subtitle = '', style = 'fade', fromIndoor = false, toIndoor = false, onMidpoint = null, revealOnly = false } = {}) {
    if (toIndoor && !fromIndoor) this.A?.doorOpen?.()
    else if (fromIndoor && !toIndoor) this.A?.doorClose?.()
    const resolvedStyle = style || (fromIndoor || toIndoor ? 'door' : 'fade')
    await this.R.playTransition(label, resolvedStyle, {
      subtitle,
      onMidpoint,
      revealOnly,
      speedMult: this.getSpeedMultiplier(),
    })
  }

  // ---- 1. 开局实景演出：柳渡村口小蒂跑近提醒 + 镜头扫向告示 ----
  async playOpening(actors, hero) {
    const tidy = actors.find((a) => a.id === 'char:tidy')
    const notice = actors.find((a) => a.id === 'item:notice')
    if (!tidy) return
    return this._runSequence(async () => {
      this.visitedRegions.add('liudu')
      const origX = tidy.tx, origY = tidy.ty
      await this.wait(260)
      if (this.skipRequested) return
      this.R.setEmote('char:tidy', '!', 1400)
      this.A?.emote?.('!')
      this.hop('char:tidy')
      await this.tweenActor(tidy, hero.tx + 1.5, hero.ty - 0.8, 540)
      tidy.dir = 'left'
      hero.dir = 'right'
      this.R.setSpeechBubble('char:tidy', '别踩那摊水，底下有个洞！', 2800)
      this.A?.voicePhrase?.('char:tidy', 3, '!')
      await this.wait(1050)
      if (notice && !this.skipRequested) {
        this.R.focusCameraOn?.(notice.tx, notice.ty, 1300, { pulse: true })
        this.R.spawnSparkles(notice.tx, notice.ty - 0.4, '#f4d36c', 14)
        this.R.setHighlightBeacon(notice.tx, notice.ty, 2400)
        this.A?.emote?.('✦')
      }
      await this.wait(620)
      if (!this.skipRequested) {
        this.R.setSpeechBubble('char:tidy', '那告示上写的不是真的……', 2600)
        this.A?.voicePhrase?.('char:tidy', 3, '…')
      }
      await this.wait(860)
      this.R.clearCameraFocus?.()
      await this.tweenActor(tidy, origX, origY, 600)
      tidy.dir = 'down'
    })
  }

  // ---- 通用结构化演出提示（直接兼容 tutorial.js 的 TUTORIAL_OPENING_CUE / stagingCue 对象或字符串）----
  async playStagingCue(cue, { actors = [], hero = null, skipDiceSfx = false } = {}) {
    if (!cue) return
    if (typeof cue === 'string') return this.playTutorialCue(cue, { actors, hero })
    return this._runSequence(async () => {
      if (cue.weather) {
        this.R.setAtmosphere?.({
          weather: cue.weather,
          timeOfDay: cue.weather === 'storm' ? 'storm' : (cue.weather === 'rain' ? 'overcast' : undefined),
          raining: cue.weather === 'rain' || cue.weather === 'storm' || cue.weather === 'drizzle',
        })
      }
      if (cue.ambient && this.A) {
        this.A.setAmbience(cue.ambient)
      }
      if (cue.lightning) {
        this.R.triggerLightning?.({ flashes: 2, intensity: 0.62 })
        this.R.triggerShake?.(2.2)
      }
      if (cue.sfx && this.A) {
        if (!(skipDiceSfx && /^dice_/.test(cue.sfx))) this.A.playSfx(cue.sfx)
      }
      if (cue.flash === 'clue') {
        this.R.triggerCluePulse?.('#f6d672', 0.68, 1000)
      }
      if (cue.emote?.id && cue.emote?.symbol) {
        this.R.setEmote(cue.emote.id, cue.emote.symbol, 1700)
      }
      if (Array.isArray(cue.hop)) {
        for (const id of cue.hop) this.hop(id)
      }
      if (cue.sparkle) {
        this.R.spawnSparkles(cue.sparkle.tx, cue.sparkle.ty, cue.sparkle.color || '#f6d672', 14)
      }
      if (cue.beacon) {
        this.R.setHighlightBeacon(cue.beacon.tx, cue.beacon.ty, 2800)
      }
      if (cue.transition && cue.kind === 'road_to_liudu') {
        await this.R.playTransition(cue.banner || '第一章 · 听说', cue.transition === 'iris' ? 'iris' : 'fade', {
          subtitle: cue.sub || '',
          speedMult: this.getSpeedMultiplier(),
        })
      } else if (cue.banner) {
        this.R.showBanner?.({
          kicker: cue.kind === 'storm_arrival' ? '序幕' : '',
          title: cue.banner,
          subtitle: cue.sub || '',
          style: cue.kind === 'road_to_liudu' ? 'chapter' : 'event',
          durMs: Math.round(2500 * Math.max(0.55, this.getSpeedMultiplier())),
        })
      }
    })
  }

  async playTutorialCue(cueId, { actors = [], hero = null } = {}) {
    if (!cueId) return
    if (typeof cueId === 'object') return this.playStagingCue(cueId, { actors, hero })
    return this._runSequence(async () => {
      if (cueId === 'storm_arrival' || cueId === 'road_thunder' || cueId === 'thunder') {
        this.R.triggerLightning?.({ flashes: 2, intensity: 0.58 })
        this.R.triggerShake?.(2.2)
        this.A?.thunder?.(0.75)
        this.R.showBanner?.({ kicker: '序幕', title: '灰水官道', subtitle: '秋雨淅沥，路边破茶棚透出一点暖光', style: 'event', durMs: 2200 })
      } else if (cueId === 'shelter_warmth' || cueId === 'hearth') {
        this.A?.doorOpen?.()
        this.R.setEmote('char:porter', '♥', 1500)
        this.hop('char:porter')
      } else if (cueId === 'rope_tension') {
        this.R.setEmote('player', '!', 1000)
        this.hop('player')
      } else if (cueId === 'item_acquire' || cueId === 'pack_get') {
        this.A?.itemGet?.()
        if (hero) this.R.spawnSparkles(hero.tx, hero.ty - 0.5, '#f6d672', 14)
      } else if (cueId === 'road_to_liudu' || cueId === 'enter_liudu') {
        this.A?.chapterChord?.('rumor')
        await this.playSceneTransition({ label: '第一章 · 听说', subtitle: '灰水河畔 · 柳渡村口', style: 'iris' })
      }
    })
  }

  // ---- 2. 区域初抵演出 ----
  async playAreaArrival(map, { force = false, hero = null } = {}) {
    if (!map) return false
    const match = REGION_ARRIVALS.find((r) => r.match({ region: map.region, area: map.area, subLabel: map.subLabel }))
    if (!match) return false
    if (!force && this.visitedRegions.has(match.key)) return false
    this.visitedRegions.add(match.key)

    return this._runSequence(async () => {
      if (match.sfx === 'bellToll') this.A?.bellToll?.(1)
      else if (match.sfx === 'horn') this.A?.horn?.()
      else this.A?.areaSting?.(match.biome)

      if (match.shake) this.R.triggerShake?.(match.shake)
      if (match.lightning && !this.R.lowOverhead) {
        this.R.triggerLightning?.({ flashes: 1, intensity: 0.48 })
        this.A?.thunder?.(0.65)
      }
      if (match.key === 'lake' && hero) {
        this.R.spawnSparkles(hero.tx, hero.ty - 0.6, '#b8dcff', 10)
      }
      this.R.showBanner?.({
        kicker: match.kicker,
        title: match.title,
        subtitle: match.subtitle,
        style: match.style || 'event',
        durMs: Math.round(2500 * Math.max(0.55, this.getSpeedMultiplier())),
      })
      await this.wait(420)
      return true
    })
  }

  // ---- 3. 章节 / 主线阶段推进演出（全部五幕）----
  async playChapterTransition(stageId, { stageName = '', subtitle = '' } = {}) {
    if (!stageId || stageId === this._lastChapterId) return false
    this._lastChapterId = stageId
    const beat = CHAPTER_BEATS[stageId] || {
      kicker: '旅途推进',
      title: stageName || stageId,
      subtitle,
      chord: 'rumor',
      style: 'chapter',
    }
    return this._runSequence(async () => {
      this.A?.chapterChord?.(beat.chord || stageId)
      this.R.triggerCluePulse?.('#f0c869', 0.45, 1100)
      this.R.showBanner?.({
        kicker: beat.kicker,
        title: stageName && !CHAPTER_BEATS[stageId] ? stageName : beat.title,
        subtitle: subtitle || beat.subtitle,
        style: 'chapter',
        durMs: Math.round(2900 * Math.max(0.55, this.getSpeedMultiplier())),
      })
      await this.wait(680)
      return true
    })
  }

  // ---- 4. 世界定时事件打断演出 ----
  async playTimedEvent(contentIds, { r = null, hero = null } = {}) {
    const ev = matchTimedEvent(contentIds, r)
    if (!ev) return null
    return this._runSequence(async () => {
      if (ev.atmosphere) this.R.setAtmosphere?.(ev.atmosphere)
      if (ev.sfx && this.A) this.A.playSfx(ev.sfx)
      if (ev.shake) this.R.triggerShake?.(ev.shake)
      if (ev.lightning) this.R.triggerLightning?.({ flashes: 2, intensity: 0.62 })
      if (ev.pulse) this.R.triggerCluePulse?.(ev.pulse, 0.52, 950)
      if (ev.kind === 'moon' && hero) this.R.spawnSparkles(hero.tx, hero.ty - 0.6, '#b8dcff', 14)

      this.R.showBanner?.({
        kicker: ev.kicker,
        title: ev.title,
        subtitle: ev.subtitle,
        style: ev.style || 'event',
        durMs: Math.round(2500 * Math.max(0.55, this.getSpeedMultiplier())),
      })
      await this.wait(420)
      return ev
    })
  }

  // ---- 5. 关键线索突破「灵光一闪」----
  async playClueBreakthrough({ hero = null, label = '✦ 关键线索', isMajor = false } = {}) {
    return this._runSequence(async () => {
      this.A?.clueChime?.()
      this.R.triggerCluePulse?.('#f6d672', isMajor ? 0.78 : 0.56, isMajor ? 1150 : 880)
      if (hero) {
        this.R.setEmote('player', '✦', 1600)
        this.R.spawnSparkles(hero.tx, hero.ty - 0.7, '#ffe07a', isMajor ? 18 : 12)
        this.R.addFloat(hero.tx, hero.ty - 0.5, label, '#f6d57a')
      }
      if (isMajor) {
        this.R.showBanner?.({
          kicker: '灵光一闪',
          title: '真相的拼图合上了一块',
          subtitle: '已收入右侧「信息」栏，可随时对照印证',
          style: 'clue',
          durMs: Math.round(2300 * Math.max(0.55, this.getSpeedMultiplier())),
        })
      }
      await this.wait(isMajor ? 460 : 220)
    })
  }

  // ---- 6. 开锁 / 破封星爆 ----
  async playUnlock({ tx, ty, label = '', hero = null } = {}) {
    const ux = tx ?? hero?.tx ?? 0
    const uy = ty ?? hero?.ty ?? 0
    this.A?.doorUnlock?.()
    this.R.triggerUnlockBurst?.(ux, uy, '#ffe082')
    if (label) this.R.addFloat(ux, uy - 0.5, `✦ ${label}`, '#ffe49e')
    await this.wait(280)
  }

  // ---- 7. 体力耗尽倒下恢复演出 ----
  async playCollapse({ hero = null, recoveryName = '' } = {}) {
    return this._runSequence(async () => {
      this.A?.collapse?.()
      this.R.triggerDamageFlash?.(0.72)
      this.R.triggerShake?.(6.0)
      this.shakeActor('player')
      await this.R.playTransition('眼前一黑……', 'blackout', {
        subtitle: recoveryName ? `再睁眼时，你已在${recoveryName}` : '手脚沉得使不上劲',
        speedMult: this.getSpeedMultiplier(),
      })
    })
  }

  // ---- 8. 2d6 掷骰演出（摇骰声 + 像素骰子 + 结果爆发）----
  async playDice(outcomeId, outcomeLabel, { d1: fixed1, d2: fixed2, hero = null } = {}) {
    return this._runSequence(async () => {
      const good = outcomeId === 'success' || outcomeId === 'great'
      const mid = outcomeId === 'partial' || outcomeId === 'mixed'
      const d1 = fixed1 ?? (good ? (4 + Math.floor(Math.random() * 3)) : mid ? 4 : (1 + Math.floor(Math.random() * 2)))
      const d2 = fixed2 ?? (good ? (5 + Math.floor(Math.random() * 2)) : mid ? 3 : (1 + Math.floor(Math.random() * 3)))
      const mult = Math.max(0.35, this.getSpeedMultiplier())
      const rollMs = Math.round(520 * mult)
      const holdMs = Math.round(540 * mult)

      this.R.startDiceRoll({ d1, d2, outcomeId, label: outcomeLabel || outcomeId, rollMs, holdMs })
      this.A?.diceRattle?.(rollMs)
      await this.wait(540)
      if (!this.skipRequested) {
        this.A?.diceSettle?.(outcomeId)
        if (good && hero) {
          this.R.spawnSparkles(hero.tx, hero.ty - 0.6, '#8ee0a8', 14)
          this.hop('player')
        } else if (!good && !mid) {
          this.R.triggerShake(3.6)
          this.shakeActor('player')
          this.R.setEmote('player', '💧', 1200)
        }
      }
      await this.wait(400)
    })
  }

  // ---- 9. 五大结局专属画布编排（在结局剧场弹窗打开前或同步执行）----
  async playEnding(endingId, { endingName = '', hero = null } = {}) {
    const cfg = ENDING_CHOREOGRAPHY[endingId] || ENDING_CHOREOGRAPHY.walked_away
    return this._runSequence(async () => {
      if (cfg.atmosphere) this.R.setAtmosphere?.(cfg.atmosphere)
      this.R.setCinematicMode?.(true, { mood: cfg.cinematicMood, bars: true })
      if (cfg.pulseColor) this.R.triggerCluePulse?.(cfg.pulseColor, 0.72, 1400)
      if (hero && cfg.sparkleColor) {
        this.R.spawnSparkles(hero.tx, hero.ty - 0.6, cfg.sparkleColor, 20)
      }
      if (cfg.bell) this.A?.bellToll?.(1)
      if (cfg.coins) this.A?.coinClink?.(true)
      this.A?.endingMotif?.(cfg.motif || endingId)
      if (this.A && cfg.atmosphere?.raining === false) {
        this.A.setAmbience(endingId === 'undone' ? 'lake' : 'clear', { fadeSec: 1.0 })
      }
      this.R.showBanner?.({
        kicker: cfg.kicker,
        title: endingName || cfg.title,
        subtitle: cfg.subtitle,
        style: endingId === 'undone' ? 'moon' : 'chapter',
        durMs: 3600,
      })
      await this.wait(1150)
    })
  }

  // ---- 10. 回合总舞台编排（兼容原有全部参数 + 新增可选上下文）----
  async stageTurn({
    r = {},
    deltas = [],
    actors = [],
    hero,
    activeTargetId = null,
    onBagPulse = null,
    before = null,
    after = null,
    isKeyClue = false,
    choice = null,
    map = null,
    prevStageId = null,
    nextStageId = null,
  }) {
    return this._runSequence(async () => {
      const posOf = (id) => {
        if (!id || id === 'player') return { tx: hero.tx, ty: hero.ty }
        const a = actors.find((x) => x.id === id)
        return a ? { tx: a.tx, ty: a.ty } : { tx: hero.tx, ty: hero.ty }
      }

      // 0. 掷骰舞台演出（先掷骰，再演对应 stagingCue 避免重复音效）
      if (r._diceLabel) {
        await this.playDice(r.outcome, r._diceLabel, { hero })
      }

      // 1. 若返回显式附带 stagingCue / stageCue（如 tutorial.js），按结构化提示演出
      const cue = r.stagingCue || r.stageCue
      if (cue) {
        await this.playStagingCue(cue, { actors, hero, skipDiceSfx: Boolean(r._diceLabel) })
      }

      // 2. 潜行 / 对峙 / 强闯类紧张节拍
      const cid = String(choice?.id || '')
      if (/slip_in|climb_back_stairs|steal|force|fight|attack|troll|wolf|sneak/.test(cid)) {
        if (r.outcome === 'failure' || r.outcome === 'fail') {
          this.R.setEmote(activeTargetId || 'player', '!', 1400)
          this.A?.emote?.('!')
          this.R.triggerShake(3.2)
        } else {
          this.nod('player')
        }
      }

      // 3. 玩家开口：头顶短气泡 + 音色 + 朝向目标
      if (r.saidText) {
        const q = extractStageQuote(r.saidText, 24)
        if (q) {
          this.R.setSpeechBubble('player', q, 2100)
          this.A?.voicePhrase?.('player', 2)
        }
        if (activeTargetId) {
          const tp = posOf(activeTargetId)
          const dx = tp.tx - hero.tx, dy = tp.ty - hero.ty
          hero.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
        }
        await this.wait(300)
      }

      // 4. 角色回应与插话：情绪徽章 + 语音音高 + 肢体动作 + 短气泡
      const speakers = [
        ...(r.replies || []).map((q) => ({ id: q.by || activeTargetId, text: q.text ?? q.sentence })),
        ...(r.voices || []).filter((v) => typeof v === 'object').map((v) => ({ id: v.by, text: v.text ?? v.sentence })),
      ]
      for (let i = 0; i < speakers.length; i++) {
        const sp = speakers[i]
        if (!sp.id || !sp.text) continue
        const emote = inferEmote(sp.text)
        if (emote) {
          this.R.setEmote(sp.id, emote, 1800)
          this.A?.emote?.(emote)
        }
        if (emote === '!' || emote === '💢') this.shakeActor(sp.id)
        else if (emote === '♥' || emote === '✦') this.hop(sp.id)
        else this.nod(sp.id)

        const q = extractStageQuote(sp.text, 26)
        if (q) {
          this.R.setSpeechBubble(sp.id, q, 2900)
          this.A?.voicePhrase?.(sp.id, Math.min(4, Math.max(2, Math.ceil(q.length / 7))), emote)
        }
        if (i === 0 && speakers.length > 1) await this.wait(400)
      }

      // 5. 体力归零倒下恢复检测
      const prevCollapse = before?.numbers?.['collapse(player)'] ?? 0
      const nextCollapse = after?.numbers?.['collapse(player)'] ?? prevCollapse
      if (nextCollapse > prevCollapse) {
        await this.playCollapse({ hero })
      }

      // 6. 物品、生命、铜钱、交情的视听反馈
      for (const d of deltas) {
        if (d.kind === 'item_gain') {
          const from = posOf(activeTargetId)
          this.R.addItemFlight(d.itemId, from.tx, from.ty - 0.5, hero.tx, hero.ty - 1.0, 600)
          this.R.spawnSparkles(hero.tx, hero.ty - 0.6, '#f6d672', 14)
          this.R.showItemSpotlight?.({ itemId: d.itemId, name: d.itemName, subtitle: '收入随身包袱' })
          this.A?.itemGet?.()
          this.hop('player')
          this.R.addFloat(hero.tx, hero.ty, `+ ${d.itemName}`, '#98e8b0')
          onBagPulse?.()
        } else if (d.kind === 'item_loss') {
          const to = posOf(activeTargetId)
          this.R.addItemFlight(d.itemId, hero.tx, hero.ty - 0.6, to.tx, to.ty - 0.5, 560)
          this.A?.itemGive?.()
          this.R.addFloat(hero.tx, hero.ty, `- ${d.itemName}`, '#f09a88')
        } else if (d.kind === 'health') {
          if (!d.up) {
            this.R.triggerShake(4.5)
            this.R.triggerDamageFlash(0.55)
            this.A?.hit?.()
            this.shakeActor('player')
            this.R.addFloat(hero.tx, hero.ty, d.short, '#ff7d6b')
          } else {
            this.R.spawnSparkles(hero.tx, hero.ty - 0.5, '#7de39c', 12)
            this.A?.heal?.()
            this.R.addFloat(hero.tx, hero.ty, d.short, '#8ee0a8')
          }
        } else if (d.kind === 'coins') {
          this.R.spawnSparkles(hero.tx, hero.ty - 0.6, '#ffd866', 10)
          this.A?.coinClink?.(Boolean(d.up))
          this.R.addFloat(hero.tx, hero.ty, d.short, d.up ? '#ffd866' : '#ef9a7a')
        } else if (d.kind === 'trust') {
          const tp = posOf(d.target)
          this.R.setEmote(d.target, d.up ? '♥' : '💢', 2000)
          this.A?.trust?.(Boolean(d.up))
          if (d.up) this.hop(d.target)
          else this.shakeActor(d.target)
          this.R.addFloat(tp.tx, tp.ty, d.up ? '♥ +1' : '✕ -1', d.up ? '#f58ca4' : '#a0a8bc')
        } else {
          this.R.addFloat(hero.tx, hero.ty, d.short, d.up ? '#8ee0a8' : '#ef8a7a')
        }
      }

      // 7. 关键事实变化（雨停、开锁/破封/亲见国王）
      if (before && after) {
        const prevFacts = new Set((before.facts || []).map(factNorm))
        const nextFacts = (after.facts || []).map(factNorm)
        const newlyAdded = nextFacts.filter((f) => !prevFacts.has(f))

        if (newlyAdded.includes('rain_stopped')) {
          this.R.setAtmosphere?.({ timeOfDay: 'dawn', weather: 'clear', raining: false })
          this.R.triggerCluePulse?.('#ffe496', 0.78, 1300)
          this.A?.heal?.()
          this.R.showBanner?.({
            kicker: '天象骤变',
            title: '雨停了',
            subtitle: '下了一个多月的秋雨终于歇了下来',
            style: 'chapter',
            durMs: 2800,
          })
          await this.wait(420)
        }
        for (const f of newlyAdded) {
          if (UNLOCK_FACTS[f]) {
            const tp = activeTargetId ? posOf(activeTargetId) : { tx: hero.tx, ty: hero.ty }
            await this.playUnlock({ tx: tp.tx, ty: tp.ty, label: UNLOCK_FACTS[f], hero })
            break
          }
        }
      }

      // 8. 世界定时事件演出（钟声/号角/夜幕/月升/暴雨/车队）
      const contentIds = r?.audit?.contentIds
      if (contentIds?.length) {
        await this.playTimedEvent(contentIds, { r, hero })
      }

      // 9. 关键线索突破「灵光一闪」
      if (isKeyClue) {
        const prevThings = new Set(before?.knownThings || [])
        const newThings = (after?.knownThings || []).filter((t) => !prevThings.has(t))
        const isMajor = newThings.some((t) => BREAKTHROUGH_CLUES.has(t))
        await this.playClueBreakthrough({ hero, isMajor })
      }

      // 10. 主线阶段推进章节和弦与横幅
      if (prevStageId && nextStageId && prevStageId !== nextStageId) {
        await this.playChapterTransition(nextStageId)
      }

      // 11. 同步氛围、低血红晕与环境音床
      if (map && after) {
        this.syncAtmosphere({ map, view: after })
      }
    })
  }
}
