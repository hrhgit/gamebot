// 在本机起一个静态服务，把网页版跑起来（只用 Node.js 自带的东西）。
//
//   node serve.mjs              →  http://127.0.0.1:8123/
//   node serve.mjs --port 9000
//   node serve.mjs --no-build   不重新打包 web/world-data.js
//
// 只是把工作目录里的文件按路径发出去，不做别的事。引擎还是同一套：网页里 import 的是 engine/ 下的模块。

import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { buildBundle } from './build/bundle.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(name)
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback
}
const port = Number(option('--port', 8123))
const root = resolve('.')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
}

if (!args.includes('--no-build')) {
  const built = await buildBundle()
  console.log(`世界已打包：${built.rules} 条规则，${(built.bytes / 1024).toFixed(0)} KB`)
}

const server = createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`)
  let path = decodeURIComponent(url.pathname)
  if (path === '/' || path === '') path = '/web/index.html'
  if (path === '/play') path = '/web/index.html'
  const file = normalize(join(root, path))
  if (!file.startsWith(root + sep) && file !== root) {
    response.writeHead(403).end('不行')
    return
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end(`没有这个文件：${path}`)
    return
  }
  response.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  })
  response.end(readFileSync(file))
})

server.listen(port, '127.0.0.1', () => {
  console.log(`打开 http://127.0.0.1:${port}/ 开始玩（Ctrl+C 停）`)
})
