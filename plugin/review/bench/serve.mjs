/*
 * 按序执行试玩命令，将宿主转发的公开接口响应交给当前会话。
 */
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { main } from './bench.mjs'
import { attachApiInput } from './api.mjs'
import { checkedDirectory, commandError, withFileChecks } from './files.mjs'

const limit = Number(process.argv[2] ?? 64 * 1024)
if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('invalid bench output limit')
const home = process.cwd()
const reply = process.stdout.write.bind(process.stdout)

function capture() {
  let bytes = Buffer.alloc(0)
  let truncated = false
  return {
    write(chunk, encoding, callback) {
      if (typeof encoding === 'function') { callback = encoding; encoding = undefined }
      const tail = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding)
      const from = Math.max(0, bytes.length + tail.length - limit)
      truncated ||= from > 0
      bytes = tail.length >= limit ? Buffer.from(tail.subarray(-limit))
        : Buffer.concat([bytes.subarray(from), tail])
      if (callback) queueMicrotask(callback)
      return true
    },
    finish() {
      let begin = 0
      while (begin < bytes.length && (bytes[begin] & 0xc0) === 0x80) begin++
      return { text: bytes.toString('utf8', begin), truncated }
    },
  }
}

async function execute({ id = null, cwd, args, type }) {
  const stdout = capture(), stderr = capture()
  const stdoutWrite = process.stdout.write, stderrWrite = process.stderr.write
  process.stdout.write = stdout.write
  process.stderr.write = stderr.write
  let code = 0
  try {
    if (typeof cwd !== 'string' || !cwd) throw new Error('审查台请求缺少有效的 cwd')
    if (type !== 'drop') {
      if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) throw new Error('审查台请求缺少有效的 args')
      const directory = checkedDirectory(resolve(home, cwd), home)
      process.chdir(directory)
      await main(args, directory)
    }
  } catch (error) {
    console.error(commandError(error))
    code = error?.exitCode === 4 ? 4 : 1
  } finally {
    process.stdout.write = stdoutWrite
    process.stderr.write = stderrWrite
    process.chdir(home)
  }
  const out = stdout.finish(), err = stderr.finish()
  return { id, code, stdout: out.text, stderr: err.text, ...(out.truncated || err.truncated ? { truncated: true } : {}) }
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
attachApiInput(input)
let queued = Promise.resolve()
input.on('line', line => {
  if (line.startsWith('GAMEBOT_BENCH_API ')) return
  queued = queued.then(async () => {
    let request
    try { request = JSON.parse(line) } catch { /* Use the same reply as invalid arguments. */ }
    const result = await withFileChecks(() => execute(request && typeof request === 'object' ? request : {}))
    await new Promise((resolve, reject) => reply(JSON.stringify(result) + '\n', error => error ? reject(error) : resolve()))
  })
})
await new Promise(resolve => input.once('close', resolve))
await queued
