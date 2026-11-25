// 三个前端试做的静态服务：根目录是 gamebot/，这样页面能直接 import ../../world/engine/ 下的引擎。
//   node prototypes/serve.mjs            → http://127.0.0.1:8130/prototypes/
//   node prototypes/serve.mjs --port 9000
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const at = args.indexOf('--port')
const port = Number(at >= 0 ? args[at + 1] : 8130)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
}
createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (path === '/' || path === '/prototypes' ) path = '/prototypes/'
  if (path.endsWith('/')) path += 'index.html'
  const file = normalize(join(root, path))
  if (!file.startsWith(root + sep)) return res.writeHead(403).end('no')
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end(`not found: ${path}`)
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/prototypes/`))
