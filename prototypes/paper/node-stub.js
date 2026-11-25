// 浏览器里没有 node:fs。引擎的 grammar/talk.mjs 会先试 node:fs、失败了再用 fetch 读 talk.json；
// 这里把 node:fs 映射成一个直接失败的空模块，免得浏览器为跨协议 import 在控制台报 CORS 错。
const no = () => { throw new Error('node:fs is not available in the browser'); };
export const readFileSync = no, existsSync = () => false, readdirSync = no;
export default { readFileSync, existsSync, readdirSync };
