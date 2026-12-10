// 零依赖程序化复古 RPG 音频引擎（Web Audio API · 性能与静默优化版）
// - 复用噪声缓冲、并发音色上限（16）、播放结束自动断开节点零泄漏
// - 静音或切后台（document.hidden）自动挂起环境音床与定时器，零闲置 CPU 消耗
// - 支持全套环境音床与细腻复古 SFX（分材质脚步、角色音高说话声、界面/翻页、掷骰、灵光线索、得物/铜钱、推门/开锁、雷鸣、钟声、号角、受击/倒下/回血、章节和弦、结局旋律）

const STORAGE_KEY = 'gamebot-pixel-rpg-audio-v1'
const MAX_CONCURRENT_VOICES = 16

const DEFAULT_SETTINGS = {
  muted: false,
  masterVolume: 0.78,
  sfxVolume: 0.82,
  ambienceVolume: 0.44,
}

function clamp01(v, fallback = 0.5) {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.min(1, n))
}

function hashStr(s) {
  let h = 2166136261 >>> 0
  const str = String(s || '')
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

// 角色音色表：按人物性格微调基频与柔和波形
const VOICE_PROFILES = {
  player: { freq: 310, wave: 'triangle', dur: 0.045 },
  'char:tidy': { freq: 520, wave: 'triangle', dur: 0.042 },
  'char:tim': { freq: 540, wave: 'triangle', dur: 0.04 },
  'char:xiao_man': { freq: 560, wave: 'sine', dur: 0.04 },
  'char:xiao_man_tt': { freq: 560, wave: 'sine', dur: 0.04 },
  'char:relay_boy': { freq: 470, wave: 'triangle', dur: 0.042 },
  'char:ni': { freq: 500, wave: 'sine', dur: 0.042 },
  'char:girl': { freq: 460, wave: 'sine', dur: 0.05 },
  'char:grimm': { freq: 165, wave: 'triangle', dur: 0.055 },
  'char:old_zhou': { freq: 185, wave: 'triangle', dur: 0.055 },
  'char:laoya': { freq: 172, wave: 'sine', dur: 0.06 },
  'char:bran': { freq: 205, wave: 'sine', dur: 0.058 },
  'char:old_priest': { freq: 205, wave: 'sine', dur: 0.058 },
  'char:troll': { freq: 112, wave: 'sawtooth', dur: 0.075, filter: 420 },
  'char:bridge_troll': { freq: 112, wave: 'sawtooth', dur: 0.075, filter: 420 },
  'char:frog': { freq: 138, wave: 'triangle', dur: 0.07, filter: 520 },
  'char:wolf_pack': { freq: 150, wave: 'sawtooth', dur: 0.07, filter: 560 },
  'char:ghost': { freq: 330, wave: 'sine', dur: 0.075, filter: 820 },
  'char:morga': { freq: 268, wave: 'triangle', dur: 0.055, filter: 980 },
  'char:alma': { freq: 330, wave: 'triangle', dur: 0.046 },
  'char:marta': { freq: 360, wave: 'triangle', dur: 0.046 },
  'char:lian': { freq: 395, wave: 'sine', dur: 0.048 },
  'char:woman': { freq: 385, wave: 'sine', dur: 0.048 },
  'char:liu_shen': { freq: 345, wave: 'triangle', dur: 0.05 },
  'char:tong_sao': { freq: 335, wave: 'triangle', dur: 0.048 },
  'char:greta': { freq: 320, wave: 'triangle', dur: 0.046 },
  'char:a_sang': { freq: 380, wave: 'sine', dur: 0.048 },
  'char:a_sang_tt': { freq: 380, wave: 'sine', dur: 0.048 },
  'char:queen': { freq: 410, wave: 'sine', dur: 0.055 },
  'char:king': { freq: 178, wave: 'sine', dur: 0.065 },
  'char:seville': { freq: 245, wave: 'triangle', dur: 0.048 },
  'char:steward': { freq: 245, wave: 'triangle', dur: 0.048 },
  'char:cassian': { freq: 235, wave: 'sine', dur: 0.052 },
  'char:irma': { freq: 255, wave: 'sine', dur: 0.05 },
  'char:barto': { freq: 192, wave: 'triangle', dur: 0.052 },
  'char:porter': { freq: 220, wave: 'triangle', dur: 0.05 },
  'char:cloaked': { freq: 195, wave: 'sine', dur: 0.06, filter: 750 },
  'char:dog': { freq: 280, wave: 'sawtooth', dur: 0.055, filter: 680 },
}

const SURFACE_ALIASES = {
  wood: 'wood', woodDark: 'wood', pier: 'wood', bridge: 'wood', boardwalk: 'wood', doormat: 'wood', stairWood: 'wood',
  stone: 'stone', cobble: 'stone', chapelFloor: 'stone', castleFloor: 'stone', marble: 'stone', plaza: 'stone',
  forgeFloor: 'stone', city: 'stone', wall: 'stone', cave: 'stone', bridgeStone: 'stone', saltFloor: 'stone',
  stairStone: 'stone', mossStone: 'stone', castleWall: 'stone',
  water: 'water', shallow: 'water', marsh: 'water', marshWater: 'water', waterCanal: 'water', swamp: 'water', mud: 'water',
  carpet: 'carpet', carpetRoyal: 'carpet', carpetBlue: 'carpet', rug: 'carpet',
  grass: 'grass', wild: 'grass', forest: 'grass', field: 'grass', farmland: 'grass', hayFloor: 'grass',
  road: 'dirt', dirt: 'dirt', sand: 'dirt', ash: 'dirt',
}

export class SoundEngine {
  constructor(opts = {}) {
    this.storageKey = opts.storageKey || STORAGE_KEY
    this.settings = this._loadSettings()
    this.ctx = null
    this.masterGain = null
    this.sfxGain = null
    this.ambGain = null
    this.noiseBuf = null
    this.pinkBuf = null

    this.unlocked = false
    this.currentAmbience = 'none'
    this.ambNodes = null
    this.ambTimer = null
    this._activeVoices = 0
    this._hidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false

    this._lastStepAt = 0
    this._lastBlipAt = 0
    this._lastClickAt = 0
    this._unlockBound = null
    this._visBound = null

    if (typeof window !== 'undefined' && opts.autoBindUnlock !== false) {
      this._bindUnlockListeners()
    }
    if (typeof document !== 'undefined' && opts.autoBindVisibility !== false) {
      this._bindVisibilityListener()
    }
  }

  _loadSettings() {
    const out = { ...DEFAULT_SETTINGS }
    try {
      if (typeof localStorage === 'undefined') return out
      const raw = JSON.parse(localStorage.getItem(this.storageKey) || 'null')
      if (raw && typeof raw === 'object') {
        if (typeof raw.muted === 'boolean') out.muted = raw.muted
        if (raw.masterVolume !== undefined) out.masterVolume = clamp01(raw.masterVolume, out.masterVolume)
        if (raw.sfxVolume !== undefined) out.sfxVolume = clamp01(raw.sfxVolume, out.sfxVolume)
        if (raw.ambienceVolume !== undefined) out.ambienceVolume = clamp01(raw.ambienceVolume, out.ambienceVolume)
      }
    } catch { /* ignore storage errors */ }
    return out
  }

  _saveSettings() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(this.settings))
      }
    } catch { /* ignore */ }
  }

  _bindUnlockListeners() {
    if (this._unlockBound || typeof window === 'undefined') return
    const onFirst = () => {
      this.unlock()
      if (this.unlocked) {
        window.removeEventListener('pointerdown', onFirst, true)
        window.removeEventListener('keydown', onFirst, true)
        window.removeEventListener('touchstart', onFirst, true)
        this._unlockBound = null
      }
    }
    this._unlockBound = onFirst
    window.addEventListener('pointerdown', onFirst, { capture: true, passive: true })
    window.addEventListener('keydown', onFirst, { capture: true, passive: true })
    window.addEventListener('touchstart', onFirst, { capture: true, passive: true })
  }

  _bindVisibilityListener() {
    if (this._visBound || typeof document === 'undefined') return
    const onVis = () => {
      this._hidden = Boolean(document.hidden)
      if (this._hidden) {
        this.suspend()
      } else if (this.unlocked && !this.settings.muted) {
        this.resume()
      }
    }
    this._visBound = onVis
    document.addEventListener('visibilitychange', onVis)
  }

  _ensureContext() {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined') return null
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    try {
      const ctx = new AC()
      const master = ctx.createGain()
      const sfx = ctx.createGain()
      const amb = ctx.createGain()
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.knee.value = 18
      comp.ratio.value = 4
      comp.attack.value = 0.005
      comp.release.value = 0.14

      sfx.connect(comp)
      amb.connect(comp)
      comp.connect(master)
      master.connect(ctx.destination)

      this.ctx = ctx
      this.masterGain = master
      this.sfxGain = sfx
      this.ambGain = amb
      this._buildNoiseBuffers(ctx)
      this._applyVolumes(true)
      return ctx
    } catch {
      return null
    }
  }

  _buildNoiseBuffers(ctx) {
    const rate = ctx.sampleRate
    const len = rate * 2
    const white = ctx.createBuffer(1, len, rate)
    const wd = white.getChannelData(0)
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1
    this.noiseBuf = white

    const pink = ctx.createBuffer(1, len, rate)
    const pd = pink.getChannelData(0)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.96900 * b2 + w * 0.1538520
      b3 = 0.86650 * b3 + w * 0.3104856
      b4 = 0.55000 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.0168980
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09
      b6 = w * 0.115926
    }
    this.pinkBuf = pink
  }

  _applyVolumes(immediate = false) {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const m = this.settings.muted ? 0 : this.settings.masterVolume
    const s = this.settings.sfxVolume
    const a = this.settings.ambienceVolume
    if (immediate) {
      this.masterGain.gain.setValueAtTime(m, now)
      this.sfxGain.gain.setValueAtTime(s, now)
      this.ambGain.gain.setValueAtTime(a, now)
    } else {
      this.masterGain.gain.setTargetAtTime(m, now, 0.04)
      this.sfxGain.gain.setTargetAtTime(s, now, 0.04)
      this.ambGain.gain.setTargetAtTime(a, now, 0.08)
    }
  }

  unlock() {
    const ctx = this._ensureContext()
    if (!ctx) return false
    if (!this.settings.muted && !this._hidden && ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    this.unlocked = true
    if (!this.settings.muted && this.currentAmbience && this.currentAmbience !== 'none' && !this.ambNodes) {
      this._startAmbienceBed(this.currentAmbience)
    }
    return true
  }

  // ---- 设置 API ----
  getSettings() {
    return { ...this.settings, ambience: this.currentAmbience, unlocked: this.unlocked }
  }

  get muted() { return this.settings.muted }
  get masterVolume() { return this.settings.masterVolume }
  get sfxVolume() { return this.settings.sfxVolume }
  get ambienceVolume() { return this.settings.ambienceVolume }

  setMuted(flag) {
    const next = Boolean(flag)
    this.settings.muted = next
    this._saveSettings()
    this._applyVolumes()
    if (next) {
      // 静音时彻底停掉环境音床与定时器，节省 CPU
      this._stopAmbienceBed(0.18)
      if (this.ctx && this.ctx.state === 'running') {
        setTimeout(() => {
          if (this.settings.muted && this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {})
          }
        }, 220)
      }
    } else if (this.unlocked && !this._hidden) {
      this.resume()
      if (this.currentAmbience && this.currentAmbience !== 'none' && !this.ambNodes) {
        this._startAmbienceBed(this.currentAmbience, 0.4)
      }
    }
    return this.settings.muted
  }

  toggleMute() {
    return this.setMuted(!this.settings.muted)
  }

  setMasterVolume(v) {
    this.settings.masterVolume = clamp01(v, this.settings.masterVolume)
    this._saveSettings()
    this._applyVolumes()
    return this.settings.masterVolume
  }

  setSfxVolume(v) {
    this.settings.sfxVolume = clamp01(v, this.settings.sfxVolume)
    this._saveSettings()
    this._applyVolumes()
    return this.settings.sfxVolume
  }

  setAmbienceVolume(v) {
    this.settings.ambienceVolume = clamp01(v, this.settings.ambienceVolume)
    this._saveSettings()
    this._applyVolumes()
    if (this.settings.ambienceVolume <= 0.005) {
      this._stopAmbienceBed(0.2)
    } else if (!this.settings.muted && this.unlocked && !this._hidden && this.currentAmbience !== 'none' && !this.ambNodes) {
      this._startAmbienceBed(this.currentAmbience, 0.4)
    }
    return this.settings.ambienceVolume
  }

  // ---- 环境音床 ----
  inferAmbienceForMap(map, { raining = true, weather = null } = {}) {
    if (!map) return 'none'
    const w = weather || (raining ? 'rain' : 'clear')
    const label = `${map.area || ''} ${map.subLabel || ''}`
    if (map.indoor) {
      if (map.ambient === 'forge') return 'forge'
      if (map.ambient === 'cool') return 'chapel'
      if (map.ambient === 'royal' || map.ambient === 'castle' || map.region === 'castle' || /堡|殿|厅|廊|王/.test(label)) return 'castle'
      if (map.ambient === 'eerie' || map.ambient === 'mist') return 'marsh'
      if (map.biome === 'cave' || map.ambient === 'dim' || map.ambient === 'damp') return 'cave'
      return 'hearth'
    }
    if (map.region === 'lake' || map.biome === 'lake' || /静湖/.test(label)) return 'lake'
    if (map.biome === 'marsh' || map.region === 'marsh' || map.ambient === 'eerie' || map.ambient === 'mist' || /沼|苇/.test(label)) return 'marsh'
    if (map.biome === 'cave') return 'cave'
    if (map.biome === 'castle' || map.region === 'castle' || /银冠堡/.test(label)) return w === 'storm' ? 'storm' : 'castle'
    if (w === 'storm') return 'storm'
    if (w === 'rain' || w === 'drizzle' || raining) return 'rain'
    return 'clear'
  }

  setAmbience(preset = 'none', { fadeSec = 0.7 } = {}) {
    const norm = preset || 'none'
    if (norm === this.currentAmbience && (this.ambNodes || norm === 'none')) return
    this.currentAmbience = norm
    this._stopAmbienceBed(fadeSec)
    if (norm !== 'none' && this.unlocked && !this.settings.muted && !this._hidden && this.settings.ambienceVolume > 0.005 && this.ctx) {
      this._startAmbienceBed(norm, fadeSec)
    }
  }

  _stopAmbienceBed(fadeSec = 0.5) {
    if (this.ambTimer) {
      clearInterval(this.ambTimer)
      this.ambTimer = null
    }
    if (!this.ambNodes) return
    const prev = this.ambNodes
    this.ambNodes = null
    try {
      const ctx = this.ctx
      if (ctx && prev.fadeGain) {
        const now = ctx.currentTime
        prev.fadeGain.gain.cancelScheduledValues(now)
        prev.fadeGain.gain.setValueAtTime(prev.fadeGain.gain.value, now)
        prev.fadeGain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.06, fadeSec))
      }
      setTimeout(() => {
        for (const n of prev.sources || []) { try { n.stop() } catch {} }
        for (const n of prev.nodes || []) { try { n.disconnect() } catch {} }
      }, Math.ceil((fadeSec + 0.14) * 1000))
    } catch { /* ignore */ }
  }

  _startAmbienceBed(preset, fadeSec = 0.8) {
    const ctx = this._ensureContext()
    if (!ctx || !this.pinkBuf || !this.ambGain || this.settings.muted || this._hidden) return
    const now = ctx.currentTime
    const fadeGain = ctx.createGain()
    fadeGain.gain.setValueAtTime(0.0001, now)
    fadeGain.connect(this.ambGain)

    const sources = []
    const nodes = [fadeGain]

    const addNoise = (buf, filterType, freq, q, gainVal, lfoRate = 0, lfoDepth = 0) => {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const flt = ctx.createBiquadFilter()
      flt.type = filterType
      flt.frequency.setValueAtTime(freq, now)
      flt.Q.setValueAtTime(q, now)
      const g = ctx.createGain()
      g.gain.setValueAtTime(gainVal, now)
      src.connect(flt)
      flt.connect(g)
      g.connect(fadeGain)
      if (lfoRate > 0 && lfoDepth > 0) {
        const lfo = ctx.createOscillator()
        const lg = ctx.createGain()
        lfo.frequency.value = lfoRate
        lg.gain.value = lfoDepth
        lfo.connect(lg)
        lg.connect(flt.frequency)
        lfo.start(now)
        sources.push(lfo)
        nodes.push(lfo, lg)
      }
      src.start(now, Math.random() * 1.4)
      sources.push(src)
      nodes.push(src, flt, g)
    }

    const addDrone = (freq, wave, gainVal, filterFreq = 420) => {
      const osc = ctx.createOscillator()
      osc.type = wave
      osc.frequency.setValueAtTime(freq, now)
      const flt = ctx.createBiquadFilter()
      flt.type = 'lowpass'
      flt.frequency.setValueAtTime(filterFreq, now)
      const g = ctx.createGain()
      g.gain.setValueAtTime(gainVal, now)
      osc.connect(flt)
      flt.connect(g)
      g.connect(fadeGain)
      osc.start(now)
      sources.push(osc)
      nodes.push(osc, flt, g)
    }

    let targetGain = 0.52
    if (preset === 'rain' || preset === 'outdoor') {
      addNoise(this.pinkBuf, 'bandpass', 920, 0.55, 0.36, 0.08, 120)
      addNoise(this.noiseBuf, 'highpass', 3200, 0.7, 0.045)
      targetGain = 0.48
    } else if (preset === 'storm') {
      addNoise(this.pinkBuf, 'lowpass', 720, 0.7, 0.48, 0.14, 180)
      addNoise(this.noiseBuf, 'bandpass', 1800, 0.6, 0.14, 0.22, 320)
      addDrone(62, 'sine', 0.08, 180)
      targetGain = 0.56
    } else if (preset === 'hearth' || preset === 'indoor' || preset === 'warm') {
      addNoise(this.pinkBuf, 'lowpass', 320, 0.7, 0.26, 0.15, 45)
      targetGain = 0.46
      this.ambTimer = setInterval(() => {
        if (!this.ctx || this.settings.muted || this._hidden || this.currentAmbience !== preset) return
        if (Math.random() < 0.6) this._playHearthCrackle(fadeGain)
      }, 460)
    } else if (preset === 'forge') {
      addNoise(this.pinkBuf, 'lowpass', 420, 0.9, 0.34, 0.2, 80)
      addDrone(82, 'triangle', 0.06, 220)
      targetGain = 0.48
      this.ambTimer = setInterval(() => {
        if (!this.ctx || this.settings.muted || this._hidden || this.currentAmbience !== preset) return
        if (Math.random() < 0.65) this._playHearthCrackle(fadeGain, 1.3)
      }, 380)
    } else if (preset === 'chapel' || preset === 'cool' || preset === 'shrine') {
      addNoise(this.pinkBuf, 'lowpass', 420, 0.5, 0.14)
      addDrone(146.83, 'sine', 0.045, 340)
      addDrone(220.0, 'sine', 0.032, 420)
      targetGain = 0.44
    } else if (preset === 'marsh') {
      addNoise(this.pinkBuf, 'bandpass', 480, 1.6, 0.32, 0.11, 140)
      addDrone(98, 'sine', 0.04, 240)
      targetGain = 0.46
      this.ambTimer = setInterval(() => {
        if (!this.ctx || this.settings.muted || this._hidden || this.currentAmbience !== preset) return
        if (Math.random() < 0.24) this._playWaterDrip(fadeGain, 420 + Math.random() * 240)
      }, 1600)
    } else if (preset === 'castle' || preset === 'solemn' || preset === 'royal') {
      addNoise(this.pinkBuf, 'lowpass', 260, 0.6, 0.18)
      addDrone(110.0, 'triangle', 0.045, 240)
      addDrone(164.81, 'sine', 0.032, 320)
      targetGain = 0.45
    } else if (preset === 'cave' || preset === 'dim' || preset === 'damp') {
      addNoise(this.pinkBuf, 'lowpass', 220, 0.9, 0.22)
      addDrone(73.42, 'sine', 0.04, 180)
      targetGain = 0.44
      this.ambTimer = setInterval(() => {
        if (!this.ctx || this.settings.muted || this._hidden || this.currentAmbience !== preset) return
        if (Math.random() < 0.3) this._playWaterDrip(fadeGain, 880 + Math.random() * 440)
      }, 1750)
    } else if (preset === 'lake' || preset === 'quiet_lake') {
      addNoise(this.pinkBuf, 'bandpass', 620, 1.4, 0.16, 0.07, 90)
      addDrone(196.0, 'sine', 0.035, 380)
      addDrone(293.66, 'sine', 0.022, 520)
      targetGain = 0.44
    } else {
      addNoise(this.pinkBuf, 'bandpass', 540, 0.9, 0.14, 0.09, 110)
      targetGain = 0.36
    }

    fadeGain.gain.linearRampToValueAtTime(targetGain, now + Math.max(0.12, fadeSec))
    this.ambNodes = { preset, fadeGain, sources, nodes }
  }

  _playHearthCrackle(dest, intensity = 1) {
    const ctx = this.ctx
    if (!ctx || !this.noiseBuf || this._activeVoices >= MAX_CONCURRENT_VOICES) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf
    const flt = ctx.createBiquadFilter()
    flt.type = 'bandpass'
    flt.frequency.value = 1800 + Math.random() * 2400
    flt.Q.value = 3.2
    const g = ctx.createGain()
    const amp = (0.04 + Math.random() * 0.05) * intensity
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(amp, now + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028 + Math.random() * 0.025)
    src.connect(flt); flt.connect(g); g.connect(dest)
    this._activeVoices++
    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1)
      try { src.disconnect(); flt.disconnect(); g.disconnect() } catch {}
    }
    src.start(now, Math.random() * 1.5, 0.07)
  }

  _playWaterDrip(dest, freq = 960) {
    const ctx = this.ctx
    if (!ctx || this._activeVoices >= MAX_CONCURRENT_VOICES) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq * 0.72, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.065)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.045, now + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
    osc.connect(g); g.connect(dest)
    this._activeVoices++
    osc.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1)
      try { osc.disconnect(); g.disconnect() } catch {}
    }
    osc.start(now); osc.stop(now + 0.1)
  }

  // ---- 基础合成原语（并发上限 + 完播自动断开）----
  _readyForSfx() {
    if (this._hidden || this.settings.muted || this.settings.masterVolume <= 0.001 || this.settings.sfxVolume <= 0.001) return null
    if (!this.unlocked || this._activeVoices >= MAX_CONCURRENT_VOICES) return null
    const ctx = this._ensureContext()
    if (!ctx || ctx.state === 'suspended') return null
    return ctx
  }

  _tone({
    freq = 440,
    freqEnd = null,
    wave = 'triangle',
    start = 0,
    dur = 0.12,
    attack = 0.006,
    gain = 0.16,
    filter = null,
    filterType = 'lowpass',
    detune = 0,
  }) {
    const ctx = this._readyForSfx()
    if (!ctx) return
    const t0 = ctx.currentTime + Math.max(0, start)
    const osc = ctx.createOscillator()
    osc.type = wave
    osc.frequency.setValueAtTime(Math.max(24, freq), t0)
    if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t0 + Math.max(0.01, dur))
    if (detune) osc.detune.setValueAtTime(detune, t0)

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, dur))

    let flt = null
    if (filter) {
      flt = ctx.createBiquadFilter()
      flt.type = filterType
      flt.frequency.setValueAtTime(filter, t0)
      osc.connect(flt); flt.connect(g)
    } else {
      osc.connect(g)
    }
    g.connect(this.sfxGain)
    this._activeVoices++
    osc.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1)
      try { osc.disconnect(); if (flt) flt.disconnect(); g.disconnect() } catch {}
    }
    osc.start(t0)
    osc.stop(t0 + dur + 0.03)
  }

  _noise({
    start = 0,
    dur = 0.08,
    attack = 0.004,
    gain = 0.12,
    filter = 1200,
    filterEnd = null,
    filterType = 'bandpass',
    q = 1.2,
    pink = false,
  }) {
    const ctx = this._readyForSfx()
    if (!ctx || !this.noiseBuf) return
    const t0 = ctx.currentTime + Math.max(0, start)
    const src = ctx.createBufferSource()
    src.buffer = pink && this.pinkBuf ? this.pinkBuf : this.noiseBuf

    const flt = ctx.createBiquadFilter()
    flt.type = filterType
    flt.frequency.setValueAtTime(filter, t0)
    if (filterEnd != null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), t0 + dur)
    flt.Q.setValueAtTime(q, t0)

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, dur))

    src.connect(flt); flt.connect(g); g.connect(this.sfxGain)
    this._activeVoices++
    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1)
      try { src.disconnect(); flt.disconnect(); g.disconnect() } catch {}
    }
    src.start(t0, Math.random() * 1.4, dur + 0.05)
  }

  // ---- SFX 接口 ----
  playSfx(name, opts = {}) {
    switch (name) {
      case 'footstep': return this.footstep(typeof opts === 'string' ? opts : opts.surface)
      case 'voice':
      case 'voiceBlip':
      case 'voice_blip': return this.voiceBlip(opts.actorId, opts.mood)
      case 'voicePhrase':
      case 'voice_phrase': return this.voicePhrase(opts.actorId, opts.count, opts.mood)
      case 'click':
      case 'uiClick':
      case 'ui_click': return this.uiClick()
      case 'back':
      case 'uiBack':
      case 'ui_back': return this.uiBack()
      case 'deny':
      case 'uiDeny':
      case 'ui_deny': return this.uiDeny()
      case 'pageFlip':
      case 'page_flip': return this.pageFlip()
      case 'diceTick':
      case 'dice_tick': return this.diceTick()
      case 'diceRattle':
      case 'dice_rattle': return this.diceRattle(opts.ms)
      case 'diceSettle':
      case 'dice_settle': return this.diceSettle(opts.outcomeId || opts.outcome)
      case 'dice_success': return this.diceSettle('success')
      case 'dice_partial': return this.diceSettle('partial')
      case 'dice_fail': return this.diceSettle('failure')
      case 'clue':
      case 'clueChime':
      case 'clue_chime': return this.clueChime()
      case 'itemGet':
      case 'item_get': return this.itemGet()
      case 'itemGive':
      case 'item_give': return this.itemGive()
      case 'coin':
      case 'coinClink':
      case 'coin_clink': return this.coinClink(opts.up !== false)
      case 'doorOpen':
      case 'door_open': return this.doorOpen()
      case 'doorClose':
      case 'door_close': return this.doorClose()
      case 'doorUnlock':
      case 'door_unlock':
      case 'unlock': return this.doorUnlock()
      case 'thunder': return this.thunder(opts.intensity)
      case 'bell':
      case 'bellToll':
      case 'bell_toll': return this.bellToll(opts.count)
      case 'horn': return this.horn()
      case 'rumble': return this.rumble()
      case 'hit':
      case 'damage': return this.hit()
      case 'collapse': return this.collapse()
      case 'heal':
      case 'rest': return this.heal()
      case 'trust': return this.trust(opts.up !== false)
      case 'emote': return this.emote(opts.icon)
      case 'chapter':
      case 'chapterChord':
      case 'chapter_chord': return this.chapterChord(opts.stageId)
      case 'area':
      case 'areaSting':
      case 'area_sting': return this.areaSting(opts.biome || opts.mood)
      case 'ending':
      case 'endingMotif':
      case 'ending_motif': return this.endingMotif(opts.endingId)
      default: return undefined
    }
  }

  footstep(surface = 'road') {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - this._lastStepAt < 185) return
    this._lastStepAt = now
    const kind = SURFACE_ALIASES[surface] || 'dirt'
    const jit = 0.92 + Math.random() * 0.16

    if (kind === 'wood') {
      this._tone({ freq: 155 * jit, freqEnd: 88 * jit, wave: 'triangle', dur: 0.055, gain: 0.085, filter: 520 })
      this._noise({ dur: 0.032, gain: 0.038, filter: 680 * jit, q: 1.5, pink: true })
    } else if (kind === 'stone') {
      this._tone({ freq: 290 * jit, freqEnd: 170 * jit, wave: 'triangle', dur: 0.036, gain: 0.06, filter: 1400 })
      this._noise({ dur: 0.025, gain: 0.048, filter: 2200 * jit, q: 2.0 })
    } else if (kind === 'water') {
      this._noise({ dur: 0.075, gain: 0.07, filter: 1450 * jit, filterEnd: 650, q: 1.2, pink: true })
      this._tone({ freq: 340 * jit, freqEnd: 520 * jit, wave: 'sine', dur: 0.04, gain: 0.025 })
    } else if (kind === 'carpet') {
      this._noise({ dur: 0.045, gain: 0.03, filter: 420 * jit, q: 0.9, pink: true })
    } else if (kind === 'grass') {
      this._noise({ dur: 0.055, gain: 0.046, filter: 920 * jit, q: 0.8, pink: true })
      this._tone({ freq: 110 * jit, freqEnd: 74 * jit, wave: 'sine', dur: 0.04, gain: 0.04 })
    } else {
      this._noise({ dur: 0.05, gain: 0.052, filter: 1150 * jit, q: 1.1, pink: true })
      this._tone({ freq: 125 * jit, freqEnd: 82 * jit, wave: 'triangle', dur: 0.042, gain: 0.045, filter: 480 })
    }
  }

  voiceBlip(actorId = 'player', mood = null) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - this._lastBlipAt < 46) return
    this._lastBlipAt = now
    const prof = VOICE_PROFILES[actorId] || (() => {
      const h = hashStr(actorId)
      const pent = [196, 220, 246.94, 293.66, 329.63, 392, 440]
      return { freq: pent[h % pent.length] * (0.95 + ((h >> 4) % 12) * 0.01), wave: h % 3 === 0 ? 'sine' : 'triangle', dur: 0.045 }
    })()

    let mult = 0.96 + Math.random() * 0.09
    let endMult = 1.0
    if (mood === '!' || mood === '💢') { mult *= 1.14; endMult = 0.92 }
    else if (mood === '?') { endMult = 1.18 }
    else if (mood === '♥') { mult *= 1.06; endMult = 1.08 }
    else if (mood === '…') { mult *= 0.88; endMult = 0.94 }

    this._tone({
      freq: prof.freq * mult,
      freqEnd: prof.freq * mult * endMult,
      wave: prof.wave,
      dur: prof.dur,
      gain: 0.08,
      filter: prof.filter || 1600,
    })
  }

  voicePhrase(actorId = 'player', count = 3, mood = null) {
    const n = Math.max(1, Math.min(4, count | 0))
    const ctx = this._readyForSfx()
    if (!ctx) return
    const prof = VOICE_PROFILES[actorId] || {
      freq: 220 + (hashStr(actorId) % 210),
      wave: 'triangle',
      dur: 0.042,
    }
    for (let i = 0; i < n; i++) {
      const step = [1, 1.06, 0.95, 1.11][i % 4]
      const endM = i === n - 1 && mood === '?' ? 1.18 : 0.98
      this._tone({
        freq: prof.freq * step,
        freqEnd: prof.freq * step * endM,
        wave: prof.wave,
        start: i * 0.068,
        dur: prof.dur,
        gain: 0.072,
        filter: prof.filter || 1500,
      })
    }
  }

  uiClick() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - this._lastClickAt < 35) return
    this._lastClickAt = now
    this._tone({ freq: 620, freqEnd: 820, wave: 'triangle', dur: 0.036, gain: 0.075, filter: 2200 })
  }

  uiBack() {
    this._tone({ freq: 440, freqEnd: 310, wave: 'triangle', dur: 0.05, gain: 0.07, filter: 1600 })
  }

  uiDeny() {
    this._tone({ freq: 185, freqEnd: 145, wave: 'triangle', dur: 0.09, gain: 0.1, filter: 720 })
    this._tone({ freq: 145, freqEnd: 120, wave: 'triangle', start: 0.075, dur: 0.09, gain: 0.09, filter: 600 })
  }

  pageFlip() {
    this._noise({ dur: 0.11, attack: 0.015, gain: 0.095, filter: 1600, filterEnd: 3200, filterType: 'bandpass', q: 0.9, pink: true })
    this._tone({ freq: 360, freqEnd: 520, wave: 'sine', start: 0.02, dur: 0.055, gain: 0.03 })
  }

  diceTick() {
    const f = 520 + Math.random() * 420
    this._tone({ freq: f, freqEnd: f * 0.65, wave: 'triangle', dur: 0.024, gain: 0.085, filter: 2400 })
    this._noise({ dur: 0.018, gain: 0.06, filter: 2600 + Math.random() * 800, q: 2.4 })
  }

  diceRattle(ms = 480) {
    const hits = Math.max(4, Math.min(7, Math.round(ms / 76)))
    for (let i = 0; i < hits; i++) {
      const delay = (i * (ms / 1000)) / hits + Math.random() * 0.01
      const f = 540 + (i % 3) * 140 + Math.random() * 140
      this._tone({ freq: f, freqEnd: f * 0.62, wave: 'triangle', start: delay, dur: 0.026, gain: 0.08, filter: 2400 })
    }
  }

  diceSettle(outcomeId = 'success') {
    const good = outcomeId === 'success' || outcomeId === 'great'
    const mid = outcomeId === 'partial' || outcomeId === 'mixed'
    if (good) {
      const notes = outcomeId === 'great' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25]
      notes.forEach((f, i) => {
        this._tone({ freq: f, wave: 'triangle', start: i * 0.055, dur: 0.24, gain: 0.13, filter: 2800 })
      })
    } else if (mid) {
      this._tone({ freq: 392, wave: 'triangle', start: 0, dur: 0.18, gain: 0.11 })
      this._tone({ freq: 440, wave: 'sine', start: 0.08, dur: 0.24, gain: 0.11 })
    } else {
      this._tone({ freq: 246.94, freqEnd: 220, wave: 'triangle', start: 0, dur: 0.16, gain: 0.13, filter: 900 })
      this._tone({ freq: 185, freqEnd: 146.83, wave: 'triangle', start: 0.11, dur: 0.28, gain: 0.14, filter: 760 })
    }
  }

  clueChime() {
    const notes = [587.33, 739.99, 880.0, 1174.66]
    notes.forEach((f, i) => {
      this._tone({ freq: f, wave: 'sine', start: i * 0.065, dur: 0.4 - i * 0.04, gain: 0.11 })
    })
  }

  itemGet() {
    const notes = [392.0, 493.88, 587.33, 783.99]
    notes.forEach((f, i) => {
      this._tone({ freq: f, wave: 'triangle', start: i * 0.065, dur: i === 3 ? 0.34 : 0.14, gain: 0.13, filter: 3000 })
    })
  }

  itemGive() {
    this._tone({ freq: 523.25, wave: 'triangle', start: 0, dur: 0.1, gain: 0.09 })
    this._tone({ freq: 392.0, wave: 'triangle', start: 0.07, dur: 0.16, gain: 0.09 })
  }

  coinClink(up = true) {
    if (up) {
      this._tone({ freq: 1567.98, wave: 'sine', start: 0, dur: 0.09, gain: 0.1 })
      this._tone({ freq: 2093.0, wave: 'sine', start: 0.055, dur: 0.22, gain: 0.11 })
    } else {
      this._tone({ freq: 1318.5, wave: 'sine', start: 0, dur: 0.12, gain: 0.085 })
      this._tone({ freq: 1046.5, wave: 'sine', start: 0.05, dur: 0.14, gain: 0.075 })
    }
  }

  doorOpen() {
    this._tone({ freq: 210, freqEnd: 140, wave: 'triangle', start: 0, dur: 0.045, gain: 0.1, filter: 900 })
    this._tone({ freq: 165, freqEnd: 245, wave: 'sawtooth', start: 0.045, dur: 0.16, gain: 0.045, filter: 520 })
    this._noise({ start: 0.03, dur: 0.14, gain: 0.06, filter: 650, filterEnd: 420, pink: true })
  }

  doorClose() {
    this._tone({ freq: 150, freqEnd: 78, wave: 'triangle', start: 0, dur: 0.09, gain: 0.12, filter: 620 })
    this._noise({ start: 0.01, dur: 0.06, gain: 0.07, filter: 520, pink: true })
  }

  doorUnlock() {
    this._tone({ freq: 880, freqEnd: 660, wave: 'square', start: 0, dur: 0.045, gain: 0.055, filter: 2200 })
    this._tone({ freq: 1174.66, wave: 'triangle', start: 0.08, dur: 0.16, gain: 0.1 })
    this._tone({ freq: 1567.98, wave: 'sine', start: 0.15, dur: 0.28, gain: 0.11 })
  }

  thunder(intensity = 1) {
    const k = Math.max(0.5, Math.min(1.5, intensity))
    this._noise({ start: 0, dur: 0.22, attack: 0.008, gain: 0.18 * k, filter: 1100, filterEnd: 260, filterType: 'lowpass', q: 0.7, pink: true })
    this._noise({ start: 0.09, dur: 1.45, attack: 0.06, gain: 0.22 * k, filter: 240, filterEnd: 85, filterType: 'lowpass', q: 0.8, pink: true })
    this._tone({ freq: 64, freqEnd: 36, wave: 'sine', start: 0.04, dur: 1.25, attack: 0.03, gain: 0.18 * k })
  }

  bellToll(count = 1) {
    const n = Math.max(1, Math.min(2, count | 0))
    for (let i = 0; i < n; i++) {
      const off = i * 0.92
      this._tone({ freq: 196.0, wave: 'sine', start: off, dur: 1.75, attack: 0.006, gain: 0.16 })
      this._tone({ freq: 235.2, wave: 'sine', start: off, dur: 1.1, attack: 0.005, gain: 0.07 })
      this._tone({ freq: 392.0, wave: 'triangle', start: off, dur: 0.9, attack: 0.004, gain: 0.065, filter: 1400 })
    }
  }

  horn() {
    this._tone({ freq: 146.83, freqEnd: 149, wave: 'sawtooth', start: 0, dur: 0.95, attack: 0.08, gain: 0.09, filter: 680 })
    this._tone({ freq: 220.0, freqEnd: 222, wave: 'triangle', start: 0.04, dur: 0.9, attack: 0.09, gain: 0.085, filter: 920 })
  }

  rumble() {
    this._noise({ start: 0, dur: 0.85, attack: 0.06, gain: 0.16, filter: 180, filterEnd: 95, filterType: 'lowpass', pink: true })
    this._tone({ freq: 58, freqEnd: 42, wave: 'triangle', start: 0, dur: 0.8, attack: 0.05, gain: 0.14, filter: 140 })
  }

  hit() {
    this._tone({ freq: 140, freqEnd: 46, wave: 'triangle', start: 0, dur: 0.16, gain: 0.24, filter: 480 })
    this._noise({ start: 0, dur: 0.1, gain: 0.16, filter: 780, filterEnd: 220, filterType: 'lowpass', pink: true })
  }

  collapse() {
    this._tone({ freq: 92, freqEnd: 44, wave: 'sine', start: 0, dur: 0.95, attack: 0.02, gain: 0.22 })
    this._tone({ freq: 68, freqEnd: 48, wave: 'sine', start: 0.22, dur: 0.26, gain: 0.16 })
    this._tone({ freq: 64, freqEnd: 42, wave: 'sine', start: 0.55, dur: 0.34, gain: 0.14 })
  }

  heal() {
    const notes = [392.0, 493.88, 587.33, 783.99]
    notes.forEach((f, i) => {
      this._tone({ freq: f, wave: 'sine', start: i * 0.06, dur: 0.34, gain: 0.1 })
    })
  }

  trust(up = true) {
    if (up) {
      this._tone({ freq: 523.25, wave: 'sine', start: 0, dur: 0.16, gain: 0.1 })
      this._tone({ freq: 659.25, wave: 'sine', start: 0.08, dur: 0.28, gain: 0.11 })
    } else {
      this._tone({ freq: 293.66, wave: 'triangle', start: 0, dur: 0.14, gain: 0.09, filter: 1100 })
      this._tone({ freq: 246.94, wave: 'triangle', start: 0.09, dur: 0.22, gain: 0.095, filter: 900 })
    }
  }

  emote(icon) {
    if (icon === '!' || icon === '💢') {
      this._tone({ freq: 660, freqEnd: 880, wave: 'triangle', dur: 0.07, gain: 0.085 })
    } else if (icon === '?') {
      this._tone({ freq: 440, freqEnd: 620, wave: 'sine', dur: 0.08, gain: 0.075 })
    } else if (icon === '♥') {
      this._tone({ freq: 587.33, freqEnd: 783.99, wave: 'sine', dur: 0.1, gain: 0.08 })
    } else if (icon === '✦' || icon === '💡') {
      this._tone({ freq: 880, freqEnd: 1174.66, wave: 'sine', dur: 0.12, gain: 0.085 })
    } else if (icon === '💧') {
      this._tone({ freq: 540, freqEnd: 360, wave: 'sine', dur: 0.09, gain: 0.07 })
    } else if (icon === '…') {
      this._tone({ freq: 310, wave: 'sine', dur: 0.06, gain: 0.045 })
    }
  }

  chapterChord(stageId = 'rumor') {
    const chords = {
      prologue_road: [220.0, 293.66, 329.63, 440.0],
      rumor: [196.0, 246.94, 293.66, 440.0],
      road: [146.83, 220.0, 293.66, 329.63],
      castle: [130.81, 196.0, 233.08, 311.13],
      cause: [146.83, 220.0, 261.63, 349.23],
      ending: [196.0, 293.66, 349.23, 587.33],
    }
    const notes = chords[stageId] || chords.rumor
    notes.forEach((f, i) => {
      this._tone({ freq: f, wave: i < 2 ? 'triangle' : 'sine', start: i * 0.09, dur: 1.2 - i * 0.08, attack: 0.03, gain: 0.11, filter: 1600 })
    })
  }

  areaSting(biome = 'village') {
    const motifs = {
      city: [293.66, 392.0, 440.0],
      castle: [220.0, 261.63, 329.63],
      marsh: [246.94, 233.08, 196.0],
      lake: [392.0, 493.88, 587.33],
      river: [329.63, 392.0, 493.88],
      forest: [261.63, 329.63, 392.0],
      ruins: [220.0, 293.66, 261.63],
      cave: [174.61, 196.0, 164.81],
    }
    const notes = motifs[biome] || [293.66, 329.63, 440.0]
    notes.forEach((f, i) => {
      this._tone({ freq: f, wave: 'sine', start: i * 0.11, dur: 0.55, attack: 0.02, gain: 0.085 })
    })
  }

  endingMotif(endingId = 'king_wakes') {
    const seqs = {
      king_wakes: [
        [293.66, 0.0, 0.45], [369.99, 0.24, 0.45], [440.0, 0.48, 0.55],
        [587.33, 0.78, 0.9], [554.37, 1.12, 0.45], [587.33, 1.42, 1.5],
      ],
      new_ruler: [
        [146.83, 0.0, 0.7], [220.0, 0.26, 0.6], [261.63, 0.56, 0.65],
        [246.94, 0.92, 0.6], [220.0, 1.28, 1.45],
      ],
      secret_kept: [
        [329.63, 0.0, 0.35], [311.13, 0.24, 0.35], [293.66, 0.5, 0.45],
        [246.94, 0.82, 0.5], [220.0, 1.18, 1.25],
      ],
      walked_away: [
        [392.0, 0.0, 0.45], [329.63, 0.28, 0.45], [293.66, 0.56, 0.55],
        [220.0, 0.92, 0.7], [293.66, 1.32, 1.4],
      ],
      undone: [
        [440.0, 0.0, 0.65], [587.33, 0.34, 0.65], [523.25, 0.68, 0.7],
        [493.88, 1.05, 0.75], [392.0, 1.45, 1.6], [293.66, 1.48, 1.6],
      ],
    }
    const seq = seqs[endingId] || seqs.walked_away
    for (const [f, st, dur] of seq) {
      this._tone({ freq: f, wave: 'sine', start: st, dur, attack: 0.03, gain: 0.12 })
      this._tone({ freq: f * 0.5, wave: 'triangle', start: st, dur: dur * 0.9, attack: 0.04, gain: 0.055, filter: 800 })
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {})
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended' && !this.settings.muted && !this._hidden) {
      this.ctx.resume().catch(() => {})
    }
  }

  destroy() {
    this._stopAmbienceBed(0.05)
    if (this._visBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._visBound)
      this._visBound = null
    }
    if (this.ctx) {
      try { this.ctx.close() } catch {}
      this.ctx = null
    }
  }
}
