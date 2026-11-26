/*
 * 大纲与公开内容图在基础检查和队伍工具间的格式。
 */
export interface OutlineBlock {
  id: string
  kind: string
  owner: string
  title: string
  bones: { start: string; turn: string; ends: Array<{ choice: string; result: string }> }
  relations: Array<{ type: string; to: string }>
  reads: string[]
  writes: string[]
}
export interface OutlineDependency { key: string; readers: string[]; writers: string[]; initial: boolean; read: boolean; written: boolean; missing?: boolean }
export interface OutlineGraph { blocks: OutlineBlock[]; dependencies: OutlineDependency[] }
export function readOutlines(world: string): { blocks: OutlineBlock[]; problems: string[] }
