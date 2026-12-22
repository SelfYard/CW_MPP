const PALETTE = ['#10b981', '#38bdf8', '#f472b6', '#f59e0b', '#a78bfa', '#fb7185', '#22d3ee', '#84cc16'];

export function colorFor(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}
