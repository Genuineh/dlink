export type GridPreference = 'auto' | 'row' | 'column' | 'grid';

export interface GridSpec {
  cols: number;
  rows: number;
}

export function layoutFor(count: number, preference: GridPreference, landscape: boolean): GridSpec {
  const total = Math.max(1, Math.min(9, Math.trunc(count)));
  if (total === 1) return { cols: 1, rows: 1 };
  if (preference === 'row') return { cols: total, rows: 1 };
  if (preference === 'column') return { cols: 1, rows: total };
  if (preference === 'grid') {
    const cols = Math.ceil(Math.sqrt(total));
    return { cols, rows: Math.ceil(total / cols) };
  }
  if (landscape) {
    const cols = total === 2 ? 2 : total <= 4 ? 2 : 3;
    return { cols, rows: Math.ceil(total / cols) };
  }
  const cols = total <= 2 ? 1 : 2;
  return { cols, rows: Math.ceil(total / cols) };
}
