/*
 * 显示成员分工、支线试玩、审查进度和队伍配置。
 */
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { ModelRoute, ModelView, PoolModel } from '../../team/pool.ts'
import type { RoleModelKey, RoleModelSettings } from '../../team/role_models.ts'
import type { MemberView, TeamStatus } from '../../team/types.ts'

const API = '/gamebot/api/team'

interface State extends TeamStatus {
  settings?: { agentPool: ModelView[]; teamDir: string; roles?: RoleModelSettings }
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
const ROLE_LABEL: Record<RoleModelKey, string> = {
  reviewPlayer: '审查试玩者', reviewFixer: '审查修复者', branchReviewer: '支线试玩者',
  memberPlaytest: '成员发起的试玩者', digest: '工作摘要', playerReaction: '玩家反应工具',
}

function readModelDraft(key: string, initial: PoolModel): PoolModel {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    if (typeof value?.provider === 'string' && typeof value.model === 'string' && (value.effort === undefined || typeof value.effort === 'string')) {
      return { provider: value.provider, model: value.model, effort: value.effort }
    }
  } catch { /* storage can be unavailable */ }
  return initial
}

type CatalogEntry = { id: string; name: string }
type Catalog = Partial<Record<'providers' | 'models' | 'efforts', CatalogEntry[]>>

function useModelOptions(provider: string | null = '', model: string | null = ''): Catalog {
  const path = provider === null || model === null ? null : `model-options?${new URLSearchParams({ provider, model })}`
  const [result, setResult] = useState<{ path: string; rows: Catalog }>()
  useEffect(() => {
    if (!path) return
    let active = true
    const timer = setTimeout(() => {
      void call<Catalog>(path).then(rows => { if (active) setResult({ path, rows }) }).catch(() => {})
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [path])
  return result?.path === path ? result.rows : {}
}

function ModelForm({ draftKey, initial, inherit, label, save, cancel, actions }: {
  draftKey: string; initial: PoolModel; inherit?: boolean; label: string; save(draft: PoolModel): Promise<void>; cancel(): void
  actions?: Array<{ label: string; run(): Promise<void> }>
}) {
  const [draft, setDraft] = useState(() => readModelDraft(draftKey, initial))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const optionsId = useId()
  const { providers } = useModelOptions()
  const { models } = useModelOptions(draft.provider.trim() || null)
  const { efforts } = useModelOptions(draft.provider.trim() || null, draft.model.trim() || null)
  const change = (next: PoolModel) => {
    setDraft(next)
    try { window.localStorage.setItem(draftKey, JSON.stringify(next)) } catch { /* storage can be unavailable */ }
  }
  const submit = async (action: () => Promise<void>) => {
    setSaving(true)
    setError(undefined)
    try {
      await action()
      try { window.localStorage.removeItem(draftKey) } catch { /* storage can be unavailable */ }
      cancel()
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { setSaving(false) }
  }
  const labelStyle = { display: 'grid', flex: '1 1 145px', minWidth: 0, gap: 3, fontSize: 12, color: dim }
  const effort = draft.effort ?? (inherit ? null : '')
  return <form style={{ display: 'flex', alignItems: 'end', gap: 8, flexWrap: 'wrap', margin: '8px 0' }} onSubmit={event => {
    event.preventDefault()
    if (!saving && draft.provider.trim() && draft.model.trim()) {
      void submit(() => save({ provider: draft.provider.trim(), model: draft.model.trim(), effort: draft.effort }))
    }
  }}>
    <label style={labelStyle}>服务商
      <input style={styles.field} list={`${optionsId}-providers`} required value={draft.provider} disabled={saving} onChange={event => change({ provider: event.target.value, model: '', effort: '' })} />
    </label>
    <datalist id={`${optionsId}-providers`}>{providers?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</datalist>
    <label style={{ ...labelStyle, flexBasis: 220 }}>模型
      <input style={styles.field} list={`${optionsId}-models`} required value={draft.model} disabled={saving} onChange={event => change({ ...draft, model: event.target.value, effort: '' })} />
    </label>
    <datalist id={`${optionsId}-models`}>{models?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</datalist>
    <label style={labelStyle}>思考强度
      <select style={{ ...styles.field, colorScheme: 'light dark' }} disabled={saving} value={JSON.stringify(effort)} onChange={event => change({ ...draft, effort: JSON.parse(event.target.value) ?? undefined })}>
        <option value='""'>模型默认</option>
        {inherit && <option value="null">沿用队伍设置</option>}
        {effort && !efforts?.some(row => row.id === effort) && <option value={JSON.stringify(effort)}>{effort}</option>}
        {efforts?.map(({ id, name }) => <option key={id} value={JSON.stringify(id)}>{id === name ? name : `${name}（${id}）`}</option>)}
      </select>
    </label>
    <button style={styles.primary} disabled={saving || !draft.provider.trim() || !draft.model.trim()}>{saving ? '保存中…' : label}</button>
    {actions?.map(({ label, run }) => <button key={label} type="button" style={styles.button} disabled={saving} onClick={() => void submit(run)}>{label}</button>)}
    <button type="button" style={styles.button} onClick={cancel} disabled={saving}>收起</button>
    {error && <div role="alert" style={{ ...styles.error, flexBasis: '100%' }}>{error}</div>}
  </form>
}

const modelText = (route: PoolModel) => `${route.provider} / ${route.model} · ${route.effort || (route.effort === '' ? '模型默认' : '沿用配置')}`
const settingsRow: CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }
const routeText: CSSProperties = { ...styles.dim, flex: '1 1 230px', minWidth: 0, overflowWrap: 'anywhere' }

type RoleEdit = { role: RoleModelKey } & ({ model: PoolModel | null } | { reset: true })

function RoleModelsPanel({ roles, teamDir, save }: { roles: RoleModelSettings; teamDir: string; save(edit: RoleEdit): Promise<void> }) {
  const [editing, setEditing] = useState<RoleModelKey>()
  const draftKey = (role: RoleModelKey) => `gamebot.team.${encodeURIComponent(teamDir)}.role-${role}.v1`
  return <section style={{ ...styles.card, marginTop: 16 }}>
    <h2 style={{ ...styles.section, marginTop: 0 }}>角色模型</h2>
    <p style={{ ...styles.dim, fontSize: 12, margin: '4px 0 8px' }}>审查试玩和修复从下一轮生效，其余角色从下一次任务或调用生效。</p>
    {(Object.keys(ROLE_LABEL) as RoleModelKey[]).map(role => {
      const route = roles.models[role]
      const overridden = roles.overridden.includes(role)
      return <div key={role} style={styles.message}>
        <div style={settingsRow}>
          <strong style={{ flex: '0 0 135px' }}>{ROLE_LABEL[role]}</strong>
          <span style={routeText}>{route ? modelText(route) : '跟随成员模型池'}{role === 'memberPlaytest' && !overridden ? '（跟随审查试玩者）' : ''}</span>
          <button style={styles.small} aria-label={`配置${ROLE_LABEL[role]}`} disabled={editing !== undefined} onClick={() => setEditing(role)}>配置</button>
        </div>
        {editing === role && <ModelForm draftKey={draftKey(role)} initial={route ?? EMPTY_MODEL} label="保存"
          save={model => save({ role, model: { ...model, effort: model.effort ?? '' } })} cancel={() => setEditing(undefined)}
          actions={[
            ...(role === 'branchReviewer' && route ? [{ label: '使用成员模型池', run: () => save({ role, model: null }) }] : []),
            ...(overridden ? [{ label: '恢复原有配置', run: () => save({ role, reset: true }) }] : []),
          ]} />}
      </div>
    })}
  </section>
}

function ModelPoolPanel({ models, teamDir, save }: { models: ModelView[]; teamDir: string; save(models: PoolModel[]): Promise<void> }) {
  const [editing, setEditing] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const rows = models.map(({ provider, model, effort, enabled }) => ({ provider, model, effort, enabled }))
  const update = async (next: PoolModel[]): Promise<void> => {
    setSaving(true)
    try {
      await save(next)
      setError(undefined)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setSaving(false) }
  }
  const draftKey = (id: string) => `gamebot.team.${encodeURIComponent(teamDir)}.pool-${encodeURIComponent(id)}.v1`
  return <section style={{ ...styles.card, marginTop: 16 }}>
    <div style={styles.head}>
      <h2 style={{ ...styles.section, margin: 0 }}>成员模型池</h2>
      <button style={styles.small} disabled={saving || editing !== undefined} onClick={() => setEditing('new')}>添加模型</button>
    </div>
    <p style={{ ...styles.dim, fontSize: 12, margin: '4px 0 8px' }}>成员优先使用排在最前的可用模型。</p>
    {models.length === 0 && <div style={styles.dim}>当前没有模型。</div>}
    {models.map((entry, index) => {
      const id = JSON.stringify([entry.provider, entry.model])
      const disabled = saving || editing !== undefined
      return <div key={id} style={styles.message}>
        <div style={settingsRow}>
          <span style={{ ...routeText, color: text }}>{modelText(entry)}</span>
          <span style={styles.dim}>{MODEL_STATE[entry.status]}{entry.restUntil ? ` · 休息到 ${new Date(entry.restUntil).toLocaleString('zh-CN')}` : ''}</span>
          <button style={styles.small} disabled={disabled || index === 0} aria-label={`上移 ${entry.model}`} onClick={() => void update([...rows.slice(0, index - 1), rows[index]!, rows[index - 1]!, ...rows.slice(index + 1)])}>上移</button>
          <button style={styles.small} disabled={disabled} aria-label={`编辑 ${entry.model}`} onClick={() => setEditing(id)}>编辑</button>
          <button style={styles.small} disabled={disabled} onClick={() => void update(rows.map((row, i) => i === index ? { ...row, enabled: row.enabled === false } : row))}>{entry.enabled === false ? '启用' : '停用'}</button>
          <button style={styles.small} disabled={disabled} onClick={() => void update(rows.filter((_row, i) => i !== index))}>删除</button>
        </div>
        {editing === id && <ModelForm draftKey={draftKey(id)} initial={entry} inherit label="保存" cancel={() => setEditing(undefined)} save={model => save(rows.map((row, i) => i === index ? { ...row, ...model } : row))} />}
      </div>
    })}
    {editing === 'new' && <ModelForm draftKey={`gamebot.team.${encodeURIComponent(teamDir)}.modelDraft.v1`} initial={EMPTY_MODEL} inherit label="添加" cancel={() => setEditing(undefined)} save={model => save([...rows, model])} />}
    {error && <div role="alert" style={styles.error}>保存模型池失败：{error}</div>}
  </section>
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
  const saveRoles = async (edit: RoleEdit): Promise<void> => {
    const roles = await call<RoleModelSettings>('role-models', edit)
    applied.current = ++revision.current
    setState(current => current?.settings ? { ...current, settings: { ...current.settings, roles } } : current)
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
      {status} · {state.members.length} 个成员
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
        {state.reviewRulesLeft === null ? '可手动发起下一轮审查' : `离下一轮审查还差 ${state.reviewRulesLeft} 条有效规则`}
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
      {state.maxRules > 0 && ` · 计入 ${state.countedRules ?? '未取得'} 条，有效规则上限 ${state.maxRules} 条`}
    </div>
    {state.checkError && <div style={styles.error}>{state.checkError}</div>}

    {state.settings?.roles && <RoleModelsPanel key={`roles:${state.settings.teamDir}`} teamDir={state.settings.teamDir} roles={state.settings.roles} save={saveRoles} />}
    {state.settings && <ModelPoolPanel key={`pool:${state.settings.teamDir}`} teamDir={state.settings.teamDir} models={state.settings.agentPool} save={saveModels} />}

    {state.members.length === 0 && <div style={{ ...styles.dim, marginTop: 16 }}>队伍还没有成员。点“启动”后会建立最初的几个成员。</div>}
    {state.members.length > 0 && <section>
      <h2 style={styles.section}>成员</h2>
      <div style={styles.cards}>
        {state.members.map(member => <div key={member.id} style={styles.card}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={styles.name}>{member.id}</span>
            <span style={member.state === 'working' && !member.waitingFor ? undefined : styles.dim}>{member.waitingFor ? `在等 ${member.waitingFor === 'all' ? '任何人' : member.waitingFor} 回话` : STATE[member.state]}</span>
            <button style={{ ...styles.small, marginLeft: 'auto' }} onClick={() => void look(member.id)}>看</button>
          </div>
          <div style={{ ...styles.dim, fontSize: 12, overflowWrap: 'anywhere' }}>{member.model ? `${member.provider} / ${member.model}` : '还没有分配模型'}</div>
          {member.character && <div style={{ overflowWrap: 'anywhere' }}>负责人物：{member.character}</div>}
          <div style={{ margin: '6px 0', overflowWrap: 'anywhere' }}>{member.headline || <span style={styles.dim}>还没有可说的进展</span>}</div>
          {member.last && <div style={{ ...styles.dim, fontSize: 12, overflowWrap: 'anywhere' }}>最近：{member.last}</div>}
          {member.error && <div style={{ ...styles.error, fontSize: 12, overflowWrap: 'anywhere' }}>上一次出错：{member.error}</div>}
        </div>)}
      </div>
    </section>}

    {state.branches.length > 0 && <section>
      <h2 style={styles.section}>支线试玩</h2>
      {state.branches.map(branch => {
        const job = state.queue.find(entry => entry.branchId === branch.id)
        const label = job ? (job.active ? '验收中' : '等待验收')
          : branch.conclusion === 'passed' ? '通过' : branch.conclusion === 'failed' ? '未通过' : '没查成'
        return <div key={branch.id} style={{ overflowWrap: 'anywhere' }}>
          {branch.id} · {branch.title} · <span style={styles.dim}>{branch.memberId} · {label}</span>
        </div>
      })}
    </section>}

    {looking && <>
      <div style={styles.section}>{looking.id} 在做什么 <button style={styles.small} onClick={() => void look(looking.id)}>刷新</button> <button style={styles.small} onClick={() => setLooking(undefined)}>收起</button></div>
      <pre style={styles.log}>{looking.text}</pre>
    </>}

    <div style={styles.section}>对队伍说话</div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <select style={styles.field} value={to} onChange={event => setTo(event.target.value)}>
        <option value="all">全队广播</option>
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
      工作目录：{state.workDir}
    </div>
  </div>
}
