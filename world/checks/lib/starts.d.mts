/*
 * 提供登记起点清单给整体试玩调度器。
 */
export function listStarts(world: string): string[]
export function readStart(world: string, id: string): { name: string; author: string }
export function readStartAuthor(world: string, id: string): string | undefined
