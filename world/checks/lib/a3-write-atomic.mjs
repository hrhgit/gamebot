// 这里原本是我自己写的一份原子写（writeJsonAtomic）。
// a1 已经在 checks/kit/publish.mjs 提供了共用版，位置在共用接口目录里，别人 import 一次就够。
// 全队各写一份原子写 = 「共用工具」这件事永远不成立，而每个人都会以为自己做了正确的事。
// 所以这里改成一行转发，保留这条路径（我今晚已经写过的脚本不至于断），实现只有一处。
export { publishJSON as writeJsonAtomic } from '../kit/publish.mjs'
