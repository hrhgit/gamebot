// a4 · 行数 / 节数的共享口径（a18：两处各算一遍再对账，而不是改用共享函数）
// 用法：import { countLines, countHeads, minSection } from './lib/a4-floor.mjs'

export const countLines = text => text.split(String.fromCharCode(10)).length

export const countHeads = text => {
  const heads = []
  text.split(String.fromCharCode(10)).forEach((line, i) => { if (/^\/\* [一二三四五六七八九十百]+、/.test(line)) heads.push(i) })
  return heads
}

export const minSection = text => {
  const lines = text.split(String.fromCharCode(10))
  const heads = countHeads(text)
  if (!heads.length) return 0
  const sizes = []
  for (let k = 0; k < heads.length; k += 1) sizes.push((k + 1 < heads.length ? heads[k + 1] : lines.length) - heads[k])
  sizes.sort((a, b) => a - b)
  return sizes[0]
}
