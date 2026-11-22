import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ModelRoute, ModelView, PoolModel } from '../../team/pool.ts'
import type { MemberView, TeamStatus } from '../../team/types.ts'

const API = '/gamebot/api/team'

interface State extends TeamStatus {
  settings?: { agentPool: ModelView[]; teamDir: string; playerModel: string; mode: string }
}
interface Models { models: ModelView[]; assignments: Record<string, ModelRoute | null> }

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}/${path}`, body === undefined
    ? { headers: { accept: 'application/json' } }
    : { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(result?.error || `请求失败（${response.status}）`)
  return result as T
}

const text = 'var(--dsw-alias-label-primary, #1f2328)'
const dim = 'var(--dsw-alias-label-secondary, #6b7280)'
const line = 'var(--dsw-alias-border-l2, #d9dce1)'
const styles: Record<string, CSSProperties> = {
  root: { height: '100%', overflow: 'auto', padding: '20px 24px 40px', color: text, font: '14px/1.55 system-ui, sans-serif', boxSizing: 'border-box' },
  head: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 },
  title: { fontSize: 18, fontWeight: 600, margin: 0 },
  button: { padding: '7px 16px', borderRadius: 6, border: `1px solid ${line}`, background: 'transparent', color: text, cursor: 'pointer', font: 'inherit' },
  small: { padding: '2px 10px', borderRadius: 6, border: `1px solid ${line}`, background: 'transparent', color: text, cursor: 'pointer', font: 'inherit', fontSize: 12 },
  primary: { padding: '7px 18px', borderRadius: 6, border: '1px solid transparent', background: 'var(--dsw-alias-button-primary-fill, #2563eb)', color: 'var(--dsw-alias-label-primary-foreground, #fff)', cursor: 'pointer', font: 'inherit', fontWeight: 600 },
  dim: { color: dim },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, margin: '16px 0' },
  card: { border: `1px solid ${line}`, borderRadius: 8, padding: '10px 14px', minWidth: 0 },
  name: { fontSize: 16, fontWeight: 600 },
  section: { fontSize: 14, fontWeight: 600, margin: '22px 0 8px' },
  log: { margin: 0, padding: 12, border: `1px solid ${line}`, borderRadius: 8, maxHeight: 420, overflow: 'auto', font: '12px/1.6 ui-monospace, Consolas, monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  error: { color: 'var(--dsw-alias-state-error-primary, #c0392b)', margin: '8px 0' },
  field: { padding: '7px 10px', borderRadius: 6, border: `1px solid ${line}`, background: 'transparent', color: text, font: 'inherit', boxSizing: 'border-box' },
  message: { borderBottom: `1px solid ${line}`, padding: '6px 0', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' },
}

const STATE: Record<MemberView['state'], string> = { working: '正在工作', idle: '停着', gone: '不在运行' }
const PHASE = { generating: '生成', settling: '收尾', reviewing: '审查', handback: '交回' }
const REVIEW_PHASE = { snapshot: '准备快照', stages: '寻找阶段起点', playing: '试玩', fixing: '收集修复结果', gate: '检查修改', finished: '已完成' }
const FIXER_STATE = { waiting: '等待', working: '正在处理', done: '已完成', failed: '会话失败' }
const clock = (at: string | null): string => { if (!at) return ''; const date = new Date(at); return Number.isNaN(date.getTime()) ? '' : date.toTimeString().slice(0, 5) }
const MODEL_STATE: Record<ModelView['status'], string> = { available: '可用', disabled: '已停用', missing: '查不到', resting: '休息中', blocked: '被拒绝' }
const EMPTY_MODEL = { provider: '', model: '', effort: '' }

function readModelDraft(key: string): typeof EMPTY_MODEL {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    if (typeof value?.provider === 'string' && typeof value.model === 'string' && typeof value.effort === 'string') {
      return { provider: value.provider, model: value.model, effort: value.effort }
    }
  } catch { /* storage can be unavailable */ }
  return EMPTY_MODEL
}

function ModelPoolPanel({ models, teamDir, save }: { models: ModelView[]; teamDir: string; save(models: PoolModel[]): Promise<void> }) {
  const key = `gamebot.team.${encodeURIComponent(teamDir)}.modelDraft.v1`
  const [draft, setDraft] = useState(() => readModelDraft(key))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(draft)) } catch { /* storage can be unavailable */ }
  }, [draft, key])

  const rows = models.map(({ provider, model, effort, enabled }) => ({ provider, model, effort, enabled }))
  const update = async (next: PoolModel[], adding = false): Promise<void> => {
    setSaving(true)
    try {
      await save(next)
      if (adding) setDraft(EMPTY_MODEL)
      setError(undefined)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setSaving(false) }
  }
  const fields = { provider: '服务商', model: '模型', effort: '思考强度（可选）' }
  return <>
    <h2 style={styles.section}>模型池</h2>
    {models.length === 0 && <div style={styles.dim}>当前没有模型。</div>}
    {models.map((entry, index) => <div key={JSON.stringify([entry.provider, entry.model])} style={{ ...styles.message, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
      <span style={{ flex: '1 1 240px', minWidth: 0 }}>{entry.provider} / {entry.model}{entry.effort ? ` · ${entry.effort}` : ''}</span>
      <span style={styles.dim}>{MODEL_STATE[entry.status]}{entry.restUntil ? ` · 休息到 ${new Date(entry.restUntil).toLocaleString('zh-CN')}` : ''}</span>
      <button style={styles.small} disabled={saving} onClick={() => void update(rows.map((row, i) => i === index ? { ...row, enabled: row.enabled === false } : row))}>{entry.enabled === false ? '启用' : '停用'}</button>
      <button style={styles.small} disabled={saving} onClick={() => void update(rows.filter((_row, i) => i !== index))}>删除</button>
    </div>)}
    <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }} onSubmit={event => {
      event.preventDefault()
      const { provider, model, effort } = draft
      if (saving || !provider.trim() || !model.trim()) return
      void update([...rows, { provider: provider.trim(), model: model.trim(), effort: effort.trim() || undefined }], true)
    }}>
      {(Object.keys(fields) as Array<keyof typeof fields>).map(field => <input key={field} style={{ ...styles.field, flex: '1 1 145px', minWidth: 0 }} aria-label={fields[field]} placeholder={fields[field]} value={draft[field]} disabled={saving} onChange={event => setDraft({ ...draft, [field]: event.target.value })} />)}
      <button style={styles.button} disabled={saving || !draft.provider.trim() || !draft.model.trim()}>添加</button>
    </form>
    {error && <div role="alert" style={styles.error}>保存模型池失败：{error}</div>}
  </>
}

export function TeamPanel() {
  const [state, setState] = useState<State>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [looking, setLooking] = useState<{ id: string; text: string }>()
  const [to, setTo] = useState('all')
  const [draft, setDraft] = useState('')
  const [sent, setSent] = useState<string>()
  const revision = useRef(0)
  const applied = useRef(0)

  const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause))
  const load = useCallback(async () => {
    const requested = ++revision.current
    try {
      const next = await call<State>('state')
      if (requested > applied.current) { applied.current = requested; setState(next); setError(undefined) }
    } catch (cause) { if (requested > applied.current) fail(cause) }
  }, [])
  useEffect(() => {
    void load()
    const timer = setInterval(() => { if (!document.hidden) void load() }, 3000)
    return () => clearInterval(timer)
  }, [load])

  const act = async (path: string): Promise<void> => {
    setBusy(true)
    try {
      const next = await call<State>(path, {})
      applied.current = ++revision.current
      setState(next)
      setError(undefined)
    } catch (cause) { fail(cause) } finally { setBusy(false) }
  }
  const saveModels = async (models: PoolModel[]): Promise<void> => {
    const result = await call<Models>('models', { models })
    applied.current = ++revision.current
    setState(current => {
      if (!current?.settings) return current
      return {
        ...current, settings: { ...current.settings, agentPool: result.models },
        members: current.members.map(member => {
          const route = result.assignments[member.id]
          return { ...member, provider: route?.provider ?? null, model: route?.model ?? null }
        }),
      }
    })
    void load()
  }
  const look = async (id: string): Promise<void> => {
    setLooking({ id, text: '正在读取…' })
    try { setLooking({ id, text: (await call<{ text: string }>(`look?agent=${encodeURIComponent(id)}`)).text }) } catch (cause) { setLooking(undefined); fail(cause) }
  }
  const send = async (): Promise<void> => {
    if (draft.trim() === '') return
    setBusy(true)
    try { setSent((await call<{ result: string }>('tell', { to, text: draft })).result); setDraft(''); setError(undefined); void load() } catch (cause) { fail(cause) } finally { setBusy(false) }
  }

  if (!state) return <div style={styles.root}>{error ? <div style={styles.error}>{error}</div> : '正在读取…'}</div>
  const status = state.running ? '运行中' : state.members.length === 0 ? '还没有启动过' : `已停止${state.reason ? `：${state.reason}` : ''}`
  const progress = state.reviewProgress
  const previous = state.lastReview
  const canAbort = state.phase === 'settling' || state.phase === 'reviewing'
  return <div style={styles.root}>
    <div style={styles.head}>
      <h1 style={styles.title}>Gamebot 队伍</h1>
      {state.running
        ? <button style={styles.button} disabled={busy} onClick={() => void act('stop')}>全部停下</button>
        : <button style={styles.primary} disabled={busy} onClick={() => void act('start')}>{state.members.length === 0 ? '启动' : '继续'}</button>}
    </div>
    <div style={styles.dim}>
      {status} · {state.members.length} 个成员 · 这次启动后走了 {state.steps} 步{state.maxSteps > 0 ? `（上限 ${state.maxSteps}）` : ''} · 玩家工具被调用 {state.playerCalls} 次
      {state.startedAt && ` · 这次运行从 ${new Date(state.startedAt).toLocaleString()} 开始${state.maxHours > 0 ? `，最多 ${state.maxHours} 小时` : ''}`}
      {state.stallMinutes > 0 && ` · 工作目录 ${state.stallMinutes} 分钟没变化就停`}
    </div>
    <div style={{ ...styles.dim, fontSize: 12 }}>每个成员都是会话列表里“gamebot 世界”下的一个普通会话（标题就是它的编号），可以点进去看全过程，也可以直接在里面对它说话。</div>
    {error && <div style={styles.error}>{error}</div>}

    <section aria-label="审查轮" style={{ ...styles.card, marginTop: 16 }}>
      <div style={styles.head}>
        <h2 style={{ ...styles.section, margin: 0 }}>{PHASE[state.phase]}{state.round > 0 && ` · 第 ${state.round} 轮`}</h2>
        <button style={styles.small} disabled={busy || !state.running || state.phase !== 'generating'} onClick={() => void act('review')}>现在审查</button>
        {canAbort && <button style={styles.small} disabled={busy || !state.running || state.reviewAborting} onClick={() => void act('review/abort')}>{state.reviewAborting ? '正在中止' : '中止这一轮审查'}</button>}
      </div>
      {state.phase === 'generating' && <div style={styles.dim}>
        离下一轮审查{state.reviewStepsLeft === null ? ' · 按步数触发已关闭' : ` · 还差 ${state.reviewStepsLeft} 步`}
        {state.reviewRulesLeft === null ? ' · 规则增量未设或未取得' : ` · 还差 ${state.reviewRulesLeft} 条规则`}
      </div>}
      {state.phase === 'reviewing' && progress && <div style={styles.dim} aria-live="polite">
        {REVIEW_PHASE[progress.phase]} · 试玩 {progress.playersRunning} 个在跑、{progress.playersFinished} 个结束 · 待派分支 {progress.branchesPending} · 问题 {progress.issues} · 修复者{FIXER_STATE[progress.fixer]}
        {progress.detail && <div>{progress.detail}</div>}
      </div>}
      {previous && <div style={{ ...styles.dim, marginTop: 6 }}>
        第 {previous.round} 轮 · {previous.result?.mergeError ? '合并出错' : previous.aborted ? '已中止' : previous.result?.notStarted ? '没开始试玩' : previous.result?.gate.passed ? '关口通过' : '关口未通过'}
        {previous.result?.mergeError?.map(row => <div key={row}>{row}</div>)}
        {!!previous.result?.warnings?.length && <div>未确认停止 {previous.result.warnings.join('、')}</div>}
        {!!previous.result?.triageMissing?.length && <div>未交处置结论 {previous.result.triageMissing.join('、')}</div>}
        {previous.error && <div>{previous.error}</div>}
        {!!previous.result?.gate.reasons.length && <ul style={{ margin: '4px 0' }}>{previous.result.gate.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
        {!!previous.result?.gate.files?.length && <div style={{ overflowWrap: 'anywhere' }}>涉及文件 {previous.result.gate.files.join('、')}</div>}
        {previous.result?.feedbackPath && <div>反馈 <code>{previous.result.feedbackPath}</code></div>}
      </div>}
    </section>

    <div style={{ ...styles.head, marginTop: 16 }}>
      <h2 style={{ ...styles.section, margin: 0 }}>基础检查</h2>
      <button style={styles.small} disabled={busy || state.checking} onClick={() => void act('check')}>{state.checking ? '正在检查…' : '跑一次检查'}</button>
    </div>
    <div style={styles.dim}>
      {state.checks ? <>
        {new Date(state.checks.at).toLocaleString('zh-CN')} · {state.checks.baseError ?? `${state.checks.passed}/${state.checks.total} 项通过`}
        {state.checks.failed.length > 0 && ` · 未通过 ${state.checks.failed.join('、')}`}
        {' · '}规则 {state.checks.ruleCount ?? '未取得'} 条
      </> : '还没有检查结果'}
      {state.maxRules > 0 && ` · 计入 ${state.checks?.counted ?? '未取得'} 条，有效规则上限 ${state.maxRules} 条`}
    </div>
    {state.checkError && <div style={styles.error}>{state.checkError}</div>}

    {state.members.length === 0 && <div style={{ ...styles.dim, marginTop: 16 }}>队伍还没有成员。点“启动”后会建立最初的几个成员。</div>}
    {([false, true] as const).map(isFork => {
      const members = state.members.filter(member => member.isFork === isFork)
      if (!members.length) return null
      return <section key={String(isFork)}>
      <h2 style={styles.section}>{isFork ? '分身' : '成员'}</h2>
      <div style={styles.cards}>
      {members.map(member => <div key={member.id} style={styles.card}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={styles.name}>{member.id}</span>
          <span style={member.state === 'working' && !member.waitingFor ? undefined : styles.dim}>{member.resting ? '待机' : member.waitingFor ? `在等 ${member.waitingFor === 'all' ? '任何人' : member.waitingFor} 回话` : STATE[member.state]}</span>
          <span style={{ ...styles.dim, fontSize: 12, marginLeft: 'auto' }}>{member.steps} 步</span>
          <button style={styles.small} onClick={() => void look(member.id)}>看</button>
        </div>
        <div style={{ ...styles.dim, fontSize: 12, overflowWrap: 'anywhere' }}>{member.model ? `${member.provider} / ${member.model}` : '还没有分配模型'}</div>
        {member.branch && <div style={{ overflowWrap: 'anywhere' }}>{member.parent} 的分身 · {member.branch.brief}</div>}
        <div style={{ margin: '6px 0', overflowWrap: 'anywhere' }}>{member.headline || <span style={styles.dim}>还没有可说的进展</span>}</div>
        {member.branchConclusion === 'unavailable' && <div style={styles.dim}>这条支线没查成，本次未确认走完。</div>}
        {member.last && <div style={{ ...styles.dim, fontSize: 12, overflowWrap: 'anywhere' }}>最近：{member.last}</div>}
        {member.error && <div style={{ ...styles.error, fontSize: 12, overflowWrap: 'anywhere' }}>上一次出错：{member.error}</div>}
      </div>)}
      </div>
      </section>
    })}

    {state.settings && <ModelPoolPanel key={state.settings.teamDir} teamDir={state.settings.teamDir} models={state.settings.agentPool} save={saveModels} />}

    {looking && <>
      <div style={styles.section}>{looking.id} 在做什么 <button style={styles.small} onClick={() => void look(looking.id)}>刷新</button> <button style={styles.small} onClick={() => setLooking(undefined)}>收起</button></div>
      <pre style={styles.log}>{looking.text}</pre>
    </>}

    <div style={styles.section}>对队伍说话</div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <select style={styles.field} value={to} onChange={event => setTo(event.target.value)}>
        <option value="all">所有成员</option>
        {state.members.map(member => <option key={member.id} value={member.id}>{member.id}</option>)}
      </select>
      <textarea style={{ ...styles.field, flex: '1 1 320px', minHeight: 60, resize: 'vertical' }} value={draft} placeholder="正在工作的成员会在下一步之前看到；停着的会被叫起。" onChange={event => setDraft(event.target.value)} />
      <button style={styles.button} disabled={busy || draft.trim() === ''} onClick={() => void send()}>发送</button>
    </div>
    {sent && <div style={{ ...styles.dim, fontSize: 12, marginTop: 4 }}>{sent}</div>}

    <div style={styles.section}>成员之间说过的话（{state.messages.length}）</div>
    {state.messages.length === 0 ? <div style={styles.dim}>还没有。</div> : <div style={{ maxHeight: 420, overflow: 'auto' }}>
      {[...state.messages].reverse().map((message, index) => <div key={`${message.at}-${index}`} style={styles.message}>
        <span style={styles.dim}>{clock(message.at)} </span><b>{message.from}</b> → <b>{message.to === 'all' ? '所有人' : message.to}</b>：{message.text}
      </div>)}
    </div>}

    <div style={styles.section}>运行记录</div>
    <pre style={{ ...styles.log, maxHeight: 240 }}>{state.log.length ? [...state.log].reverse().join('\n') : '还没有记录。'}</pre>
    <div style={{ ...styles.dim, fontSize: 12, marginTop: 14 }}>
      工作目录：{state.workDir}{state.settings ? ` · 玩家工具 ${state.settings.playerModel}` : ''}
    </div>
  </div>
}
