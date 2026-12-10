// 柳渡纸艺 RPG 的服务：静态文件（根目录是 prototypes/，页面在 /paper-rpg/，纸艺库借静湖的 /lake/lib/）
// + POST /api 转给 world/api.mjs 的 respond。
//   node prototypes/paper-rpg/serve.mjs            → http://127.0.0.1:8133/
//   node prototypes/paper-rpg/serve.mjs --port 9000
import { createServer } from 'node:http'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')                          // prototypes/
const worldDir = resolve(here, '..', '..', 'world')
process.chdir(worldDir)                                   // 引擎按相对 world/ 的路径读内容
const { createApi } = await import(pathToFileURL(join(worldDir, 'api.mjs')).href)
const made = createApi()
const respond = typeof made === 'function' ? made : made.respond.bind(made)

const args = process.argv.slice(2)
const at = args.indexOf('--port')
const port = Number(at >= 0 ? args[at + 1] : 8133)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
}
const send = (res, type, body) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }
const readBody = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => { b += c }); req.on('end', () => ok(b)) })

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/') { res.writeHead(302, { location: '/paper-rpg/' }); return res.end() }
  if (url.pathname === '/api' && req.method === 'POST') {
    let answer
    try { answer = await respond(JSON.parse(await readBody(req))) } catch (e) { answer = { error: String(e.message || e) } }
    return send(res, TYPES['.json'], JSON.stringify(answer))
  }
  if (url.pathname === '/start.json') {                  // 柳渡就是开局的地方：新开一局，不用先走一段
    return send(res, TYPES['.json'], JSON.stringify({ name: '柳渡', why: '你到了柳渡村口。雨刚停，河那边的雾还没散。', seed: 1, actions: [] }))
  }
  if (url.pathname === '/shot' && req.method === 'POST') {   // 调试：页面把画好的一帧（data URL）发来，存到系统临时目录
    const file = join(tmpdir(), 'paper-rpg-shot.png')
    writeFileSync(file, Buffer.from((await readBody(req)).replace(/^data:image\/\w+;base64,/, ''), 'base64'))
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(file)
  }
  if (url.pathname === '/names.json') {                  // 编号 → 中文名，和 shown_when（条件不成立的东西不立在场上）
    const names = { $shown: {} }
    const files = [join(worldDir, 'content', 'world.json'), ...readdirSync(join(worldDir, 'content', 'parts')).filter((n) => n.endsWith('.json')).map((n) => join(worldDir, 'content', 'parts', n))]
    for (const f of files) {
      try {
        const part = JSON.parse(readFileSync(f, 'utf8'))
        for (const e of [...(part.places || []), ...(part.entities || [])]) {
          if (e.id && e.name) names[e.id] = e.name
          if (e.id && e.shown_when) names.$shown[e.id] = e.shown_when
        }
      } catch { /* 坏文件跳过 */ }
    }
    return send(res, TYPES['.json'], JSON.stringify(names))
  }
  let path = decodeURIComponent(url.pathname)
  if (path.endsWith('/')) path += 'index.html'
  const file = normalize(join(root, path))
  if (!file.startsWith(root + sep)) { res.writeHead(403); return res.end('no') }
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end(`not found: ${path}`) }
  send(res, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', readFileSync(file))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
