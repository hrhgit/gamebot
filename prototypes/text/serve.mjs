// 文字为主的试玩界面：静态文件（根目录是本文件夹）+ POST /api 转给 world/api.mjs 的 respond。
//   node prototypes/text/serve.mjs            → http://127.0.0.1:8132/
//   node prototypes/text/serve.mjs --port 9000
import { createServer } from 'node:http'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const worldDir = resolve(here, '..', '..', 'world')
process.chdir(worldDir)                                   // 引擎按相对 world/ 的路径读内容
const { createApi } = await import(pathToFileURL(join(worldDir, 'api.mjs')).href)
const made = createApi()
const respond = typeof made === 'function' ? made : made.respond.bind(made)

const args = process.argv.slice(2)
const at = args.indexOf('--port')
const port = Number(at >= 0 ? args[at + 1] : 8132)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
}
const send = (res, type, body) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }

createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/api' && req.method === 'POST') {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', async () => {
      let answer
      try { answer = await respond(JSON.parse(body)) } catch (e) { answer = { error: String(e.message || e) } }
      send(res, TYPES['.json'], JSON.stringify(answer))
    })
    return
  }
  if (url.pathname === '/names.json') {                  // 编号 → 中文名。页面只对玩家已经知道的编号用它
    const names = {}
    for (const f of readdirSync(join(worldDir, 'content', 'parts')).filter((n) => n.endsWith('.json'))) {
      try {
        const part = JSON.parse(readFileSync(join(worldDir, 'content', 'parts', f), 'utf8'))
        for (const e of [...(part.places || []), ...(part.entities || [])]) if (e.id && e.name) names[e.id] = e.name
      } catch { /* 坏文件跳过 */ }
    }
    return send(res, TYPES['.json'], JSON.stringify(names))
  }
  let path = decodeURIComponent(url.pathname)
  if (path.endsWith('/')) path += 'index.html'
  const file = normalize(join(here, path))
  if (!file.startsWith(here + sep)) return res.writeHead(403).end('no')
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end(`not found: ${path}`)
  send(res, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', readFileSync(file))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
