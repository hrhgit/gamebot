/* 审读任务的可取消时限。 */
export function playerDeadline(parent: AbortSignal, milliseconds: number) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), milliseconds)
  return {
    signal: AbortSignal.any([parent, timeout.signal]),
    close() { clearTimeout(timer) },
  }
}
