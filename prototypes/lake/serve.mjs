// 静湖纸艺试玩的服务：静态文件（根目录是本文件夹）+ POST /api 转给 world/api.mjs 的 respond。
// 引擎按文件读内容，只能在 Node 里跑，所以页面通过这个接口玩。
//   node prototypes/lake/serve.mjs            → http://127.0.0.1:8131/
//   node prototypes/lake/serve.mjs --port 9000
import { createServer } from 'node:http'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const worldDir = resolve(here, '..', '..', 'world')
process.chdir(worldDir)                                   // 引擎按相对 world/ 的路径读内容
const { createApi } = await import(pathToFileURL(join(worldDir, 'api.mjs')).href)
const { respond } = createApi()

const args = process.argv.slice(2)
const at = args.indexOf('--port')
const port = Number(at >= 0 ? args[at + 1] : 8131)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/api' && req.method === 'POST') {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      let answer
      try { answer = respond(JSON.parse(body)) } catch (e) { answer = { error: String(e.message || e) } }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(answer))
    })
    return
  }
  if (url.pathname === '/start.json') {                  // 进静湖的开局记录
    res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' })
    return res.end(readFileSync(join(worldDir, 'records', 'starts', 'lake.json')))
  }
  if (url.pathname === '/shot' && req.method === 'POST') {   // 调试：页面把画好的一帧（data URL）发来，存到系统临时目录
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      const file = join(tmpdir(), 'lake-shot.png')
      writeFileSync(file, Buffer.from(body.replace(/^data:image\/\w+;base64,/, ''), 'base64'))
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(file)
    })
    return
  }
  if (url.pathname === '/names.json') {                  // 内容里各地点、人物、物件的名字，给“随身”等界面用
    const names = {}
    for (const f of readdirSync(join(worldDir, 'content', 'parts')).filter((n) => n.endsWith('.json'))) {
      try {
        const part = JSON.parse(readFileSync(join(worldDir, 'content', 'parts', f), 'utf8'))
        for (const e of [...(part.places || []), ...(part.entities || [])]) {
          if (e.id && e.name) names[e.id] = e.name
          if (e.id && e.shown_when) (names.$shown ??= {})[e.id] = e.shown_when   // 什么时候还摆在那儿
        }
      } catch { /* 坏文件跳过 */ }
    }
    res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' })
    return res.end(JSON.stringify(names))
  }
  let path = decodeURIComponent(url.pathname)
  if (path.endsWith('/')) path += 'index.html'
  const file = normalize(join(here, path))
  if (!file.startsWith(here + sep)) return res.writeHead(403).end('no')
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end(`not found: ${path}`)
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
