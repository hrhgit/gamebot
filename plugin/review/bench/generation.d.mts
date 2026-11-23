export const builders: readonly string[]
export function prepareBuild(copy: string, files: Iterable<string>): void
export function buildOutputs(builder: string, copy: string, files: Iterable<string>, previous?: readonly string[]): string[]
