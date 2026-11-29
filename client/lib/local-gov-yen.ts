/**
 * 地方版の額の表示。本家の formatBudgetFromYen は負の額を円の桁のまま出す（「-5000000000円」）ので、
 * 補正の減額などの負の額は「△」と絶対値で出す（予算書の書き方）。
 */
import { formatBudgetFromYen } from '@/client/lib/formatBudget';

export function formatSignedYen(yen: number): string {
  return yen < 0 ? `△${formatBudgetFromYen(-yen)}` : formatBudgetFromYen(yen);
}
