// 浏览器里没有 node:fs。引擎的说话模块会先试 node:fs、失败再 fetch；
// 用 import map 把它指到这里，直接抛错走 fetch，控制台就不会报“被 CORS 拦下”。
const nope = () => { throw new Error('浏览器里没有 node:fs') }
export const readFileSync = nope
export const existsSync = () => false
export const readdirSync = nope
export const pathToFileURL = nope
export default { readFileSync, existsSync, readdirSync }
