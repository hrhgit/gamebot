// 共享文件的读-改-写（a21 原意，我第一版判据写错，已改）
//
// 「单文件写只丢自己的内容，共享文件写会丢别人的。」
// publishJSON 的无损往返校验防不了这个——它防的是『我这份写坏了』，不是『别人那份被我盖掉了』。
//
// 我第一版的错：写完再比指纹。而写完之后，文件的条目数必然等于我写进去的数——
// 它证明不了「有没有人在这中间改过」。
// 正确判据：**写之前**再读一次，与我最初读到的那份比；变了就丢弃重做。
import fs from 'node:fs'
import { publishJSON } from '../../checks/kit/publish.mjs'

const snap = (j) => JSON.stringify(j)

export function editSharedJson(file, mutate, attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    const raw1 = fs.readFileSync(file, 'utf8')
    const j = JSON.parse(raw1)
    const next = mutate(JSON.parse(raw1))
    if (next === undefined || next === null) throw new Error('mutate 必须返回新对象')
    // 写之前再读一次：如果别人在这几毫秒里改过，就丢弃重做
    const raw2 = fs.readFileSync(file, 'utf8')
    if (raw2 !== raw1) { console.error('⚠ 第 ' + (i + 1) + ' 次：读与写之间文件变了，重做'); continue }
    publishJSON(file, next)
    // a29：『回读核对 === 我写的』只证明我写对了，证不了我有没有盖掉别人。这两件是两件事。
    // 所以还要核：原本有的键/条目，一条没少。
    const keysBefore = Array.isArray(j) ? j.map((_, i) => i) : Object.keys(j)
    const keysAfter = Array.isArray(next) ? next.map((_, i) => i) : Object.keys(next)
    const lost = keysBefore.filter(k => !keysAfter.includes(k))
    if (lost.length) throw new Error('我盖掉了别人的 ' + lost.length + ' 条：' + lost.slice(0, 5).join(', '))
    // 写完回读核对：必须等于我写的那份
    const after = fs.readFileSync(file, 'utf8')
    if (after !== snap(next) + '\n' && after.replace(/\s+/g, '') !== snap(next).replace(/\s+/g, '')) {
      throw new Error('写完之后回读和我写的不一致——有人在同一刻写')
    }
    return { ok: true, attempts: i + 1 }
  }
  throw new Error('重试 ' + attempts + ' 次仍在与别人冲突')
}