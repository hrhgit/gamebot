import { useCallback, useEffect, useState, type CSSProperties } from 'react'

const API = '/gamebot/api'

interface Metrics {
  batch: number; grammarBefore: number; grammarAfter: number; turns: number
  faithfulness: number | null; sameEffect: number | null; coverage: number; lightMatch: number | null
  size: { verbs: number; roles: number; facts: number; numbers: number }
  patches: { proposed: number; accepted: number; rejected: number; covered: number }
  panelSplit: number | null; calls: Record<string, number>; seconds: number
  /** Absent in batches recorded before rules were grown. */
  rule?: {
    rulesBefore: number; rulesAfter: number; rules: number; questions: number
    firstPass: number | null; storedPass: number | null; frozenPass: number | null
    outcomes: Record<string, number>; blocked: number; unwritable: number
    /** Absent in batches recorded before questions could wait for the base. */
    waiting?: { before: number; added: number; retried: number; entered: number; resolved: number; dropped: number; after: number }
    predictorMiss: { missed: number; of: number }
    patches: { proposed: number; accepted: number; rejected: number; needsBase: number }
    neighbours: { asked: number; fit: number }
    repetition: number; conflicts: number; invalidated: number; sameEffectGaps: number
    callShare: { base: number; rule: number }
  }
}
interface RuleRow { id: string; note: string; when: string; if: number; then: string[]; batch: number; stale?: string }
interface State {
  running: boolean; stopping: boolean; phase: string; batch: number; lastBatch: number
  grammar: { version: number; size: Metrics['size']; verbs: string[] }
  switches: { growGrammar: boolean; growRules: boolean }
  pending: { id: string; title: string; layer: string; seen: number; rejected: number }[]
  seats: Record<string, { planted: number; correct: number }>
  poolLeft: number | null; metrics: Metrics[]; log: string[]; lastError: string | null
  rules: { version: number; count: number; stale: number; questions: number; frozen: number; needs: number; waiting?: number; list: RuleRow[] }
  settings?: { repoDir: string; models: { glm: string; hy4: string; roles: Record<string, string> } }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}/${path}`, body === undefined
    ? { headers: { accept: 'application/json' } }
    : { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(result?.error || `请求失败（${response.status}）`)
  return result as T
}

const percent = (value: number | null | undefined): string => value === null || value === undefined ? '–' : `${Math.round(value * 100)}%`

const text = 'var(--dsw-alias-label-primary, #1f2328)'
const dim = 'var(--dsw-alias-label-secondary, #6b7280)'
const line = 'var(--dsw-alias-border-l2, #d9dce1)'
const styles: Record<string, CSSProperties> = {
  root: { height: '100%', overflow: 'auto', padding: '20px 24px 40px', color: text, font: '14px/1.55 system-ui, sans-serif', boxSizing: 'border-box' },
  head: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 },
  title: { fontSize: 18, fontWeight: 600, margin: 0 },
  button: { padding: '7px 16px', borderRadius: 6, border: `1px solid ${line}`, background: 'transparent', color: text, cursor: 'pointer', font: 'inherit' },
  primary: { padding: '7px 18px', borderRadius: 6, border: '1px solid transparent', background: 'var(--dsw-alias-button-primary-fill, #2563eb)', color: 'var(--dsw-alias-label-primary-foreground, #fff)', cursor: 'pointer', font: 'inherit', fontWeight: 600 },
  dim: { color: dim },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, margin: '16px 0' },
  card: { border: `1px solid ${line}`, borderRadius: 8, padding: '10px 14px' },
  number: { fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums' },
  section: { fontSize: 14, fontWeight: 600, margin: '22px 0 8px' },
  table: { borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums' },
  cell: { textAlign: 'left', padding: '5px 10px 5px 0', borderBottom: `1px solid ${line}`, whiteSpace: 'nowrap' },
  log: { margin: 0, padding: 12, border: `1px solid ${line}`, borderRadius: 8, maxHeight: 280, overflow: 'auto', font: '12px/1.6 ui-monospace, Consolas, monospace', whiteSpace: 'pre-wrap' },
  error: { color: 'var(--dsw-alias-state-error-primary, #c0392b)', margin: '8px 0' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { border: `1px solid ${line}`, borderRadius: 4, padding: '1px 7px', font: '12px/1.6 ui-monospace, Consolas, monospace' },
}

function Card({ label, value, hint }: { label: string; value: string; hint: string }) {
  return <div style={styles.card}><div style={styles.dim}>{label}</div><div style={styles.number}>{value}</div><div style={{ ...styles.dim, fontSize: 12 }}>{hint}</div></div>
}

export function GrowthPanel() {
  const [state, setState] = useState<State>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setState(await call<State>('state')); setError(undefined) } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
  }, [])
  useEffect(() => {
    void load()
    const timer = setInterval(() => { if (!document.hidden) void load() }, 3000)
    return () => clearInterval(timer)
  }, [load])

  const act = async (path: string, body: unknown): Promise<void> => {
    setBusy(true)
    try { setState(await call<State>(path, body)); setError(undefined) } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) } finally { setBusy(false) }
  }

  if (!state) return <div style={styles.root}>{error ? <div style={styles.error}>{error}</div> : '正在读取…'}</div>
  const last = state.metrics.at(-1)
  const status = state.running
    ? `${state.stopping ? '正在停止' : '运行中'}：第 ${state.batch} 批，${state.phase}`
    : `未运行，已完成 ${state.lastBatch} 批`
  return <div style={styles.root}>
    <div style={styles.head}>
      <h1 style={styles.title}>Gamebot 生长系统</h1>
      {state.running
        ? <>
            <button style={styles.button} disabled={busy || state.stopping} onClick={() => void act('stop', {})}>这一批跑完后停止</button>
            <button style={styles.button} disabled={busy} onClick={() => void act('stop', { now: true })}>立刻停止</button>
          </>
        : <>
            <button style={styles.primary} disabled={busy} onClick={() => void act('start', {})}>开始</button>
            <button style={styles.button} disabled={busy} onClick={() => void act('start', { batches: 1 })}>只跑一批</button>
          </>}
    </div>
    <div style={styles.dim}>{status} · 语法第 {state.grammar.version} 版 · 规则集第 {state.rules.version} 版 · 原料池还剩 {state.poolLeft ?? '?'} 段</div>
    {error && <div style={styles.error}>{error}</div>}
    {state.lastError && <div style={styles.error}>上次运行因出错停止：{state.lastError}</div>}

    <div style={{ display: 'flex', gap: 20, marginTop: 12, flexWrap: 'wrap' }}>
      <label><input type="checkbox" checked={state.switches.growGrammar} disabled={busy} onChange={event => void act('switches', { growGrammar: event.target.checked })} /> 允许改语法</label>
      <label><input type="checkbox" checked={state.switches.growRules} disabled={busy} onChange={event => void act('switches', { growRules: event.target.checked })} /> 允许改规则</label>
      <span style={styles.dim}>两个开关只管能不能写入改动。每一批都同时标注对话、出规则题目、测量；关掉的那一边只测量，不写补丁。</span>
    </div>

    <div style={styles.cards}>
      <Card label="新题首次通过率" value={percent(last?.rule?.firstPass)} hint={last?.rule ? `这一批 ${last.rule.questions} 道新题，规则不改就答对的比例` : '这一批的新题，规则不改就答对的比例'} />
      <Card label="旧题通过率" value={percent(last?.rule?.storedPass)} hint={`全部 ${state.rules.questions} 道存题在现有规则下答对的比例；其中 ${state.rules.frozen} 道不给提案者看，通过率 ${percent(last?.rule?.frozenPass)}`} />
      <Card label="规则" value={`${state.rules.count} 条`} hint={`${state.rules.stale} 条因语法改动而失效 · 规则提案者指出 ${state.rules.needs} 处语法要先补上`} />
      <Card label="等语法的题" value={`${state.rules.waiting ?? 0} 道`} hint="这一步或预期反应还写不进语法的题。挡住它们的缺口优先交给语法提案者，补上后重出" />
      <Card label="忠实度" value={percent(last?.faithfulness)} hint="被判定的写法里，原话确实这么说的比例" />
      <Card label="作用一致率" value={percent(last?.sameEffect)} hint="两份标注对世界的作用相同的轮次比例" />
      <Card label="覆盖率" value={percent(last?.coverage)} hint="能完整写进语法的轮次标注比例" />
      <Card label="语法规模" value={`${state.grammar.size.verbs} 动词`} hint={`${state.grammar.size.roles} 角色 · ${state.grammar.size.facts} 事实 · ${state.grammar.size.numbers} 数值`} />
    </div>

    <div style={styles.section}>各批的数：规则</div>
    {state.metrics.every(row => !row.rule) ? <div style={styles.dim}>还没有带规则题目的批。</div> : <table style={styles.table}>
      <thead><tr>{['批', '规则', '新题', '首次通过', '没有规则', '反应不对', '写不进语法', '退回语法的题', '旧题通过', '封存题通过', '预期者看错', '补丁 通过/提出', '提案者说缺语法', '相邻场景 通过/出题', '调用占比'].map(head => <th key={head} style={{ ...styles.cell, ...styles.dim, fontWeight: 400 }}>{head}</th>)}</tr></thead>
      <tbody>{[...state.metrics].reverse().filter(row => row.rule).map(row => {
        const rule = row.rule!
        const wrong = (rule.outcomes.missing_must ?? 0) + (rule.outcomes.has_must_not ?? 0) + (rule.outcomes.outside ?? 0)
        return <tr key={row.batch}>
          <td style={styles.cell}>{row.batch}</td>
          <td style={styles.cell}>{rule.rules} 条{rule.rulesAfter !== rule.rulesBefore ? `（v${rule.rulesBefore} → v${rule.rulesAfter}）` : ''}</td>
          <td style={styles.cell}>{rule.questions}</td>
          <td style={styles.cell}>{percent(rule.firstPass)}</td>
          <td style={styles.cell}>{rule.outcomes.no_rule ?? 0}</td>
          <td style={styles.cell}>{wrong}</td>
          <td style={styles.cell}>{rule.blocked} 步 · {rule.unwritable} 个预期</td>
          <td style={styles.cell}>{rule.waiting ? `新增 ${rule.waiting.added} · 重出 ${rule.waiting.retried} · 进引擎 ${rule.waiting.entered} · 写全 ${rule.waiting.resolved} · 放弃 ${rule.waiting.dropped} · 还在等 ${rule.waiting.after}` : '–'}</td>
          <td style={styles.cell}>{percent(rule.storedPass)}</td>
          <td style={styles.cell}>{percent(rule.frozenPass)}</td>
          <td style={styles.cell}>{rule.predictorMiss.missed}/{rule.predictorMiss.of}</td>
          <td style={styles.cell}>{rule.patches.accepted}/{rule.patches.proposed}</td>
          <td style={styles.cell}>{rule.patches.needsBase}</td>
          <td style={styles.cell}>{rule.neighbours.fit}/{rule.neighbours.asked}</td>
          <td style={styles.cell}>{percent(rule.callShare.rule)}</td>
        </tr>
      })}</tbody>
    </table>}

    <div style={styles.section}>各批的数：语法</div>
    {state.metrics.length === 0 ? <div style={styles.dim}>还没有跑完的批。</div> : <table style={styles.table}>
      <thead><tr>{['批', '语法', '轮次', '忠实度', '作用一致', '覆盖', '对上 LIGHT 动作', '裁决分歧', '补丁 通过/提出', '动词', '调用', '用时'].map(head => <th key={head} style={{ ...styles.cell, ...styles.dim, fontWeight: 400 }}>{head}</th>)}</tr></thead>
      <tbody>{[...state.metrics].reverse().map(row => <tr key={row.batch}>
        <td style={styles.cell}>{row.batch}</td>
        <td style={styles.cell}>v{row.grammarBefore}{row.grammarAfter !== row.grammarBefore ? ` → v${row.grammarAfter}` : ''}</td>
        <td style={styles.cell}>{row.turns}</td>
        <td style={styles.cell}>{percent(row.faithfulness)}</td>
        <td style={styles.cell}>{percent(row.sameEffect)}</td>
        <td style={styles.cell}>{percent(row.coverage)}</td>
        <td style={styles.cell}>{percent(row.lightMatch)}</td>
        <td style={styles.cell}>{percent(row.panelSplit)}</td>
        <td style={styles.cell}>{row.patches.accepted}/{row.patches.proposed}</td>
        <td style={styles.cell}>{row.size.verbs}</td>
        <td style={styles.cell}>{Object.values(row.calls).reduce((sum, count) => sum + count, 0)}</td>
        <td style={styles.cell}>{Math.round(row.seconds / 60)} 分</td>
      </tr>)}</tbody>
    </table>}

    <div style={styles.section}>现在的动词</div>
    <div style={styles.chips}>{state.grammar.verbs.map(verb => <span key={verb} style={styles.chip}>{verb}</span>)}</div>

    <div style={styles.section}>现在的规则（{state.rules.list.length}）</div>
    {state.rules.list.length === 0 ? <div style={styles.dim}>还没有规则。</div> : <table style={styles.table}><tbody>{state.rules.list.map(rule => <tr key={rule.id} style={rule.stale ? { opacity: 0.55 } : undefined}>
      <td style={styles.cell}>{rule.id}</td>
      <td style={{ ...styles.cell, whiteSpace: 'normal', font: '12px/1.6 ui-monospace, Consolas, monospace' }}>
        <div>遇到 {rule.when}{rule.if > 0 ? `（另有 ${rule.if} 个条件）` : ''}</div>
        {rule.then.map((reaction, index) => <div key={index}>→ {reaction}</div>)}
      </td>
      <td style={{ ...styles.cell, whiteSpace: 'normal' }}>{rule.note}{rule.stale ? `（已失效：${rule.stale}）` : ''}</td>
      <td style={styles.cell}>第 {rule.batch} 批</td>
    </tr>)}</tbody></table>}

    <div style={styles.section}>还没解决的缺口（{state.pending.length}）</div>
    {state.pending.length === 0 ? <div style={styles.dim}>没有。</div> : <table style={styles.table}><tbody>{state.pending.map(group => <tr key={group.id}>
      <td style={styles.cell}>{group.id}</td><td style={{ ...styles.cell, whiteSpace: 'normal' }}>{group.title}</td>
      <td style={styles.cell}>{group.layer}</td><td style={styles.cell}>出现 {group.seen} 批</td><td style={styles.cell}>补丁被否 {group.rejected} 次</td>
    </tr>)}</tbody></table>}

    {Object.keys(state.seats).length > 0 && <>
      <div style={styles.section}>裁决席在埋题上的表现</div>
      <div style={styles.chips}>{Object.entries(state.seats).map(([seat, score]) => <span key={seat} style={styles.chip}>{seat}: {score.correct}/{score.planted}</span>)}</div>
    </>}

    <div style={styles.section}>运行记录</div>
    <pre style={styles.log}>{state.log.length ? [...state.log].reverse().join('\n') : '还没有记录。'}</pre>
    {state.settings && <div style={{ ...styles.dim, fontSize: 12, marginTop: 14 }}>
      仓库：{state.settings.repoDir} · 标注员、出题者、预期者、检验员 {state.settings.models.hy4} · 核对员 {state.settings.models.roles.checker === 'glm' ? state.settings.models.glm : state.settings.models.hy4} · 裁决组、提案者、管理员 {state.settings.models.glm}
    </div>}
  </div>
}
