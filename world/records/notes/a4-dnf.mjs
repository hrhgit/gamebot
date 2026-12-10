import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from './api.mjs'
const { respond } = createApi()

// DNF: 返回若干组；每组 = { need: [..], notNeed: [..] }；任一组同时成立即可
function dnf(w) {
  if (!w || typeof w !== 'object') return [{}]
  if (Array.isArray(w)) return w.flatMap(x => dnf(x))
  if (w.not !== undefined) {
    const inner = w.not
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      if (inner.or) return [mergeDnf(inner.or.flatMap(x => dnf({ not: x })))]
      if (inner.and) return inner.and.flatMap(x => dnf({ not: x }))
    }
    return [{ notFact: leafOf(inner) }]
  }
  if (w.or) return w.or.flatMap(x => dnf(x))
  if (w.and) return [mergeDnf(w.and.flatMap(x => dnf(x)))]
  if (w.fact) return [{ fact: w.fact }]
  return [{}]
}
function leafOf(x) { return (x && typeof x === 'object' && x.fact) ? x.fact : String(x) }
function mergeDnf(groups) {
  return groups.reduce((acc, g) => ({
    fact: [...(acc.fact ?? []), ...(g.fact ?? [])],
    notFact: [...(acc.notFact ?? []), ...(g.notFact ?? [])],
  }), {})
}
console.log('or:', JSON.stringify(dnf({ or: [{ fact: 'a' }, { fact: 'b' }] })))
console.log('and:', JSON.stringify(dnf({ and: [{ fact: 'a' }, { fact: 'b' }] })))
console.log('and+or:', JSON.stringify(dnf({ and: [{ or: [{ fact: 'a' }, { fact: 'b' }] }, { fact: 'c' }] })))
console.log('not or:', JSON.stringify(dnf({ not: { or: [{ fact: 'a' }, { fact: 'b' }] } })))
console.log('not and:', JSON.stringify(dnf({ not: { and: [{ fact: 'a' }, { fact: 'b' }] } })))
