/*
 * 留白守卫的判据（a7）：每个分件给一张「点破留白」的敏感词表。
 * 抽成模块是为了能被 a7-gates 与 canary 自测同时用——自测不必起子进程。
 */
export const SENSITIVE = {
  'a7-river.json': ['狐狸', '獾', '貂', '黄鼠狼', '野猫', '山猫', '老关', '姓赵', '姓王', '姓李', '是他自己的', '本来就是他的', '属于他', '他自己养的'],
  'a7-chapel.json': ['塞维尔', '总管', '御医', '伊尔玛', '抄本'],
  'a7-south.json': ['柳渡', '上游', '村庄', '驿站', '城镇'],
  'a7-lane.json': ['男人叫', '德顺', '夫叫']
}

export function blankHits(file, rows) {
  const list = SENSITIVE[file] ?? []
  const hits = []
  for (const word of list) for (const row of rows) if (row.includes(word)) hits.push({ word, row })
  return hits
}

export function textRows(data) {
  const rows = []
  const visit = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(visit); return }
    for (const key of ['text', 'label', 'saidText']) if (typeof node[key] === 'string') rows.push(node[key])
    Object.values(node).forEach(visit)
  }
  visit(data)
  return rows
}