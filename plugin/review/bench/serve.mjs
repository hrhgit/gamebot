// The host only uses this entry point for frozen worlds and kits. Each session
// directory keeps its own engine, while the bench still reloads the disk session.
import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { main } from './bench.mjs'
import { checkedDirectory, commandError, withFileChecks } from './files.mjs'
import { openWorld } from './kit-loader.mjs'

const limit = Number(process.argv[2] ?? 64 * 1024)
if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('invalid bench output limit')
const engineLimit = Number(process.argv[3] ?? 32)
if (!Number.isSafeInteger(engineLimit) || engineLimit < 1) throw new Error('invalid bench engine limit')
const home = process.cwd()
const bench = fileURLToPath(new URL('./bench.mjs', import.meta.url))
const output = new AsyncLocalStorage()
const reply = process.stdout.write.bind(process.stdout)
const engines = new Map()

async function openEngine(directory, cwd, world, { kit } = {}) {
  world = resolve(world)
  if (kit !== undefined) kit = resolve(kit)
  const cached = engines.get(directory)
  const entry = cached && (world === cached.world || world === cached.engine.root) &&
    (kit === cached.kit || kit === cached.engine.kit)
    ? cached : { world, kit, engine: await openWorld(world, { kit }) }
  entry.cwd = cwd
  engines.delete(directory)
  engines.set(directory, entry)
  if (engines.size > engineLimit) engines.delete(engines.keys().next().value)
  return entry.engine
}

function utf8Tail(bytes) {
  // A byte limit can cut the first retained character in the middle.
  let start = 0
  while (start < bytes.length && (bytes[start] & 0xc0) === 0x80) start++
  return bytes.toString('utf8', start)
}

function capture() {
  let buffer
  let length = 0
  let offset = 0
  let truncated = false
  return {
    write(chunk, encoding) {
      if (typeof chunk === 'string' && chunk.length > limit && (!encoding || /^utf-?8$/i.test(encoding))) {
        // Each UTF-16 code unit contributes at least one UTF-8 byte.
        chunk = chunk.slice(-limit)
        truncated = true
      }
      let bytes = typeof chunk === 'string' ? Buffer.from(chunk, encoding)
        : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      if (!bytes.length) return
      buffer ??= Buffer.allocUnsafe(limit)
      if (length + bytes.length > limit) truncated = true
      if (bytes.length > limit) bytes = bytes.subarray(-limit)
      const first = Math.min(bytes.length, limit - offset)
      bytes.copy(buffer, offset, 0, first)
      bytes.copy(buffer, 0, first)
      offset = (offset + bytes.length) % limit
      length = Math.min(limit, length + bytes.length)
    },
    finish() {
      if (!buffer) return { text: '', truncated }
      const start = (offset + limit - length) % limit
      const bytes = start + length <= limit ? buffer.subarray(start, start + length)
        : Buffer.concat([buffer.subarray(start), buffer.subarray(0, offset)], length)
      let text = truncated ? utf8Tail(bytes) : bytes.toString('utf8')
      // Invalid UTF-8 can expand when decoded into replacement characters.
      if (Buffer.byteLength(text) > limit) {
        text = utf8Tail(Buffer.from(text, 'utf8').subarray(-limit))
        truncated = true
      }
      buffer = undefined
      return { text, truncated }
    },
  }
}

// Keep the protocol writer private. A late write from a previous request still
// belongs to that request's async context and cannot land in the next reply.
for (const name of ['stdout', 'stderr']) {
  process[name].write = function (chunk, encoding, callback) {
    if (typeof encoding === 'function') {
      callback = encoding
      encoding = undefined
    }
    output.getStore()?.[name]?.write(chunk, encoding)
    if (callback) queueMicrotask(callback)
    return true
  }
}

// Node also permits writing to stdout/stderr by file descriptor.
const channel = fd => fd === 1 ? 'stdout' : fd === 2 ? 'stderr' : undefined
function writeFd(fd, chunk, offset, length) {
  const stream = output.getStore()?.[channel(fd)]
  if (typeof chunk === 'string') {
    const encoding = typeof length === 'string' ? length : 'utf8'
    stream?.write(chunk, encoding)
    return Buffer.byteLength(chunk, encoding)
  }
  const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
  const options = typeof offset === 'object' ? offset : { offset, length }
  const start = options?.offset ?? 0
  const part = bytes.subarray(start, start + (options?.length ?? bytes.length - start))
  stream?.write(part)
  return part.byteLength
}
const { writeSync, write, writevSync, writev, writeFileSync, writeFile } = fs
fs.writeSync = (fd, ...args) => channel(fd) ? writeFd(fd, ...args) : writeSync(fd, ...args)
fs.write = (fd, chunk, ...args) => {
  if (!channel(fd)) return write(fd, chunk, ...args)
  const callback = args.pop()
  queueMicrotask(() => callback(null, writeFd(fd, chunk, ...args), chunk))
}
function writeMany(fd, chunks) {
  return chunks.reduce((length, chunk) => length + writeFd(fd, chunk), 0)
}
fs.writevSync = (fd, chunks, ...args) => channel(fd) ? writeMany(fd, chunks) : writevSync(fd, chunks, ...args)
fs.writev = (fd, chunks, ...args) => {
  if (!channel(fd)) return writev(fd, chunks, ...args)
  const callback = args.at(-1)
  queueMicrotask(() => callback(null, writeMany(fd, chunks), chunks))
}
const fileEncoding = options => typeof options === 'string' ? options : options?.encoding
fs.writeFileSync = (path, data, options) => {
  if (!channel(path)) return writeFileSync(path, data, options)
  writeFd(path, data, null, fileEncoding(options))
}
fs.writeFile = (path, data, ...args) => {
  if (!channel(path)) return writeFile(path, data, ...args)
  const callback = args.pop()
  queueMicrotask(() => {
    writeFd(path, data, null, fileEncoding(args[0]))
    callback(null)
  })
}

// The protocol reader owns descriptor 0. Ordinary file APIs used by a kit
// see EOF there, even if it bypasses the public process.stdin stream.
const commandStdin = fd => fd === 0 && output.getStore() !== undefined
const { read, readSync, readv, readvSync, readFile, readFileSync, close, closeSync } = fs
fs.readSync = (fd, ...args) => commandStdin(fd) ? 0 : readSync(fd, ...args)
fs.readvSync = (fd, ...args) => commandStdin(fd) ? 0 : readvSync(fd, ...args)
fs.read = (fd, ...args) => {
  if (!commandStdin(fd)) return read(fd, ...args)
  const callback = args.pop()
  const buffer = ArrayBuffer.isView(args[0]) ? args[0] : args[0]?.buffer ?? Buffer.alloc(0)
  queueMicrotask(() => callback(null, 0, buffer))
}
fs.readv = (fd, buffers, ...args) => {
  if (!commandStdin(fd)) return readv(fd, buffers, ...args)
  const callback = args.at(-1)
  queueMicrotask(() => callback(null, 0, buffers))
}
const emptyRead = options => fileEncoding(options) ? '' : Buffer.alloc(0)
fs.readFileSync = (path, options) => commandStdin(path) ? emptyRead(options) : readFileSync(path, options)
fs.readFile = (path, ...args) => {
  if (!commandStdin(path)) return readFile(path, ...args)
  const callback = args.pop()
  queueMicrotask(() => callback(null, emptyRead(args[0])))
}
fs.closeSync = fd => { if (!commandStdin(fd)) closeSync(fd) }
fs.close = (fd, callback) => commandStdin(fd) ? queueMicrotask(() => callback?.(null)) : close(fd, callback)

async function execute({ id = null, cwd, args, type }) {
  const command = { stdout: capture(), stderr: capture() }
  const previous = process.argv
  let code = 0
  await output.run(command, async () => {
    try {
      if (typeof cwd !== 'string' || !cwd) {
        throw new Error('审查台请求缺少有效的 cwd 或 args')
      }
      cwd = resolve(home, cwd)
      if (type === 'drop') {
        // A released directory may already be gone when this request is served.
        for (const [directory, entry] of engines) {
          if (directory === cwd || entry.cwd === cwd) engines.delete(directory)
        }
        return
      }
      if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
        throw new Error('审查台请求缺少有效的 cwd 或 args')
      }
      const directory = checkedDirectory(cwd, home)
      process.chdir(directory)
      process.argv = [process.execPath, bench, ...args]
      await main(args, directory, (world, options) => openEngine(directory, cwd, world, options))
      code = Number(process.exitCode ?? 0)
    } catch (error) {
      process.stderr.write(commandError(error) + '\n')
      code = 1
    } finally {
      process.argv = previous
      process.exitCode = undefined
      process.chdir(home)
    }
  })
  const stdout = command.stdout.finish()
  const stderr = command.stderr.finish()
  delete command.stdout
  delete command.stderr
  return { id, code, stdout: stdout.text, stderr: stderr.text,
    ...(stdout.truncated || stderr.truncated ? { truncated: true } : {}) }
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
Object.defineProperty(process, 'stdin', { value: Readable.from([]), configurable: false, writable: false })
syncBuiltinESMExports()
for await (const line of input) {
  let request
  try { request = JSON.parse(line) } catch { /* Reply with the same command error as an invalid request. */ }
  const result = await withFileChecks(() => execute(request && typeof request === 'object' ? request : { id: null }))
  await new Promise((resolve, reject) => reply(JSON.stringify(result) + '\n',
    error => error ? reject(error) : resolve()))
}
// A kit can leave background handles open. The last response has already been flushed.
process.exit(0)
