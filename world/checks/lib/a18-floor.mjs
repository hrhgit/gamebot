// a18 的行数/节数口径（2026-12-03）
//
// 为什么单独一个文件：检查内部和同步工具各算一遍「行数 / 最小节」时，
// 两边【写法恰好一样】不是判据——它只是巧合。一旦有人把其中一处的 split 改掉，两边就分了。
// 所以口径做成共享函数：两处 import 同一个实现，偏差不可能存在（a8 那条「逐字相同」的落地）。

export const countLines = (src) => src.split('\n').length

export const sectionSizes = (src) => {
  const lines = src.split('\n')
  const idx = []
  lines.forEach((l, i) => { if (l.startsWith('// ---------- ')) idx.push(i) })
  return idx.map((s, k) => (idx[k + 1] ?? lines.length) - s)
}

export const minSectionSize = (src) => {
  const sizes = sectionSizes(src)
  return sizes.length ? Math.min(...sizes) : Infinity
}

// 最小可行值：余量 = 最小节 − 1。保守值是它 +1（余量 = 最小节 − 2），两者都合法。
export const idealFloor = (src) => {
  const min = minSectionSize(src)
  return min === Infinity ? null : countLines(src) - min + 1
}