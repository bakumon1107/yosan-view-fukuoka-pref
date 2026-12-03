/**
 * 地方版の額の表示。本家の formatBudgetFromYen は負の額を円の桁のまま出す（「-5000000000円」）ので、
 * 補正の減額などの負の額は「△」と絶対値で出す（予算書の書き方）。
 */
import { formatBudgetFromYen } from '@/client/lib/formatBudget';

/**
 * 億・万の書き方（万未満は四捨五入）。報告書の額を文で書くときに使う（76,983,000 → 「7,698万円」、412,389,000 → 「4億1,239万円」。
 * formatBudgetFromYen は「7698.30万円」と小数で出す）。1万円未満は円で出す
 */
export function formatManYen(yen: number): string {
  if (Math.abs(yen) < 10_000) return `${yen.toLocaleString('ja-JP')}円`;
  const man = Math.round(yen / 10_000);
  const oku = Math.trunc(man / 10_000);
  const rest = man % 10_000;
  if (oku === 0) return `${rest.toLocaleString('ja-JP')}万円`;
  return rest === 0 ? `${oku.toLocaleString('ja-JP')}億円` : `${oku.toLocaleString('ja-JP')}億${rest.toLocaleString('ja-JP')}万円`;
}

export function formatSignedYen(yen: number): string {
  return yen < 0 ? `△${formatBudgetFromYen(-yen)}` : formatBudgetFromYen(yen);
}
