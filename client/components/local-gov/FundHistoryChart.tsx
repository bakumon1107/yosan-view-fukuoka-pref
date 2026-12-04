'use client';

/**
 * 1つの基金の年度末現在高の推移（表示専用）。基金の表で行を開いたときに出す大きめの棒グラフ。
 * 全体の推移（FundsTrendChart）と同じ見た目にそろえる（目盛り・年度のラベル・OCR の年度の *）。
 * 調書の年度（塗った棒）のあとに、最新の年度末の実績（基金積立状況。出納閉鎖日。塗らない実線の枠）と
 * 次の年度末の試算（点線の枠）を足す（設計: docs/local-gov/tasks/20261129_2158_基金のR8試算と予算現額の内訳の設計.md 2章）。
 * 最初・最後・最大の年度は棒の上に額を出し、ほかの年度は棒を押すと図の上に出す（ツールチップの <title> はスマートフォンで出ないため）。
 */
import { useId, useState } from 'react';
import type { FundYearValue, LocalAudit } from '@/types/local-gov';
import { niceStep, visibleBreakdown, type FundEstimate } from '@/app/lib/local-gov/funds';
import { formatBudgetFromYen } from '@/client/lib/formatBudget';
import { formatManYen, formatSignedYen } from '@/client/lib/local-gov-yen';
import { eraLabel } from './FundsTrendChart';

/** 目盛りの額の末尾の 0 を外す（「1.50億円」→「1.5億円」、「2.00億円」→「2億円」） */
function tickLabel(v: number): string {
  if (v === 0) return '0';
  return formatBudgetFromYen(v).replace(/(\.\d*?[1-9])0+(?=\D)/, '$1').replace(/\.0+(?=\D)/, '');
}

interface Bar {
  year: number;
  end: number;
  /** statement: 調書（3月31日） / closing: 基金積立状況（出納閉鎖日） / estimate: このサイトの試算 */
  kind: 'statement' | 'closing' | 'estimate';
  /** 押したときと <title> の説明 */
  text: string;
  ocr?: boolean;
}

interface Props {
  name: string;
  history: FundYearValue[];
  /** 最新の年度末と次の年度末の試算（なければ調書の年度だけ） */
  estimate?: FundEstimate;
  /** 試算に使った予算の名前（「令和8年度補正後（当初＋補正4回）」） */
  budgetLabel?: string;
  /**
   * 調書の最後の年度の出納閉鎖日（5月31日）現在高。R7 の棒（基金積立状況。出納閉鎖日）と同じ時点で比べられるよう、
   * R7 の棒を出すときだけ、最後の年度の列に枠で並べる（3月31日の塗った棒と並べないと、R6 → R7 の増減の向きが逆に見える
   * 基金がある。減債基金: 3月31日 7,493億 → R7 7,599億は増えて見えるが、出納閉鎖日どうしでは 7,775億 → 7,599億で減った）
   */
  closingEnd?: number;
  /**
   * 最新の年度末の棒の中に描く内数（会計検査院が調べた分と、そのうち使う見込みがないとされた分）。
   * 棒（基金積立状況の年度末）と同じ年度のときだけ描く。設計: docs/local-gov/tasks/20261204_0418_会計検査院の指摘と基金の設置目的の設計.md
   */
  inner?: LocalAudit['breakdown'];
}

export function FundHistoryChart({ name, history, estimate, budgetLabel = '予算', closingEnd, inner }: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const hatchId = `hatch-${useId().replace(/:/g, '')}`;
  const bars: Bar[] = history.map(h => ({
    year: h.year,
    end: h.end,
    kind: 'statement',
    text: `${eraLabel(h.year)}年度末 ${formatBudgetFromYen(h.end)}${h.src === 'ocr' ? '（画像の調書を OCR で読んだ年度）' : ''}`,
    ocr: h.src === 'ocr',
  }));
  const lastStatement = history.length - 1;
  // 調書の最後の年度の次の年度だけを足す（年度が飛ぶ・重なるときは足さない）
  const latest = estimate?.latest && history.length > 0 && estimate.latest.year === history[lastStatement].year + 1 ? estimate.latest : null;
  // 最後の調書の年度の出納閉鎖日の額（R7 の棒を出すときだけ並べる）
  const closing = latest && closingEnd !== undefined ? closingEnd : null;
  if (closing !== null) {
    const h = history[lastStatement];
    bars[lastStatement] = {
      ...bars[lastStatement],
      text: `${eraLabel(h.year)}年度末 ${formatBudgetFromYen(h.end)}（3月31日）・出納閉鎖日（5月31日） ${formatBudgetFromYen(closing)}`,
    };
  }
  // 内数は、最新の年度末の棒と同じ年度で、棒の額を超えないときだけ描く（時点の違う額を棒に重ねない）
  const innerShown = visibleBreakdown(inner, estimate, history.length > 0 ? history[lastStatement].year : null);
  if (latest) {
    bars.push({ year: latest.year, end: latest.end, kind: 'closing',
      text: `${eraLabel(latest.year)}年度末 ${formatBudgetFromYen(latest.end)}（基金積立状況。出納閉鎖日の額）` +
        (innerShown
          ? `。うち${innerShown.checked_label} ${formatManYen(innerShown.checked)}、そのうち${innerShown.unused_label} ${formatManYen(innerShown.unused)}`
          : '') });
    const est = estimate?.estimate;
    if (est && est.year === latest.year + 1) {
      const signed = formatSignedYen;
      bars.push({ year: est.year, end: est.end, kind: 'estimate',
        text: `${eraLabel(est.year)}年度末の試算 ${formatBudgetFromYen(est.end)}（${eraLabel(latest.year)}年度末 ＋ ${budgetLabel}の積み立て ${signed(est.deposit)} − 取り崩し ${signed(est.withdraw)}。このサイトの試算で、県の見込みではありません）` });
    }
  }
  const max = Math.max(...bars.map(b => b.end), closing ?? 0, 0);
  // 額のある年度がなければ描かない（全年度 0 の基金で、棒のない図と「1円」の目盛りが出る）
  if (history.length === 0 || max === 0) return null;
  // 幅 560 の図を、スマートフォンでは縮めずに横へずらして見る（縮めると 15 年分の年度のラベルが読めない大きさになる）。
  // 広い画面では 720px までに抑える（広げすぎると文字が大きくなりすぎる）
  const W = 560;
  const H = 210;
  const PAD = { l: 60, r: 8, t: 20, b: 32 };
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top);
  // 棒は年度の位置に置く（配列の順に詰めると、取り込んでいない年度が抜けても続けて見える）
  const first = bars[0].year;
  const slots = bars[bars.length - 1].year - first + 1;
  const bw = (W - PAD.l - PAD.r) / slots;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  // 棒の上に額を出す年度: 最初・最後・最大（最大の額は、最初・最後の額の文字に重なるなら出さない。下の labeled）
  const last = bars.length - 1;
  // 額を出す「最大」の棒は棒の額だけで選ぶ（目盛りの max は R6 の出納閉鎖日の枠も含むので、棒に同じ額がないことがある。
  // 公立学校情報機器整備基金は枠の 144億円が最大で、見つからない位置 -1 を読んで落ちた）
  const barMax = Math.max(...bars.map(b => b.end));
  const maxIndex = bars.findIndex(b => b.end === barMax);
  const slotOf = (i: number) => bars[i].year - first;
  // 棒の上の額の文字の置き場所: 文字の幅（11px の字。全角 11・半角 6.5 で見積もる）から左右の端を出し、
  // 文字がかかる棒（と R6 の枠）のうち一番高いものの上に置く（端の年度の額は隣の高い棒にかかる。試算の額は「試算 」の分だけ長い）
  const textWidth = (s: string) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) < 0x80 ? 6.5 : 11), 0);
  const label = (i: number) => {
    const b = bars[i];
    const text = `${b.kind === 'estimate' ? '試算 ' : ''}${formatBudgetFromYen(b.end)}`;
    const x0 = PAD.l + slotOf(i) * bw + bw * 0.15;
    const anchor: 'start' | 'end' | 'middle' = i === 0 ? 'start' : i === last ? 'end' : 'middle';
    const ax = i === 0 ? x0 : i === last ? x0 + bw * 0.7 : x0 + bw * 0.35;
    const w = textWidth(text);
    const left = anchor === 'start' ? ax : anchor === 'end' ? ax - w : ax - w / 2;
    // 文字の左右にかかる棒の列（年度の位置）
    const tops = bars
      .map((p, j) => ({ p, j }))
      .filter(({ j }) => {
        const s0 = PAD.l + slotOf(j) * bw + bw * 0.15;
        return s0 < left + w && s0 + bw * 0.7 > left;
      })
      .map(({ p, j }) => (j === lastStatement && closing !== null ? Math.min(y(p.end), y(closing)) : y(p.end)));
    return { text, anchor, ax, left, right: left + w, y: Math.min(y(b.end), ...tops) - 4 };
  };
  // 最大の年度の額は、最初・最後の年度の額に重なるなら出さない（押せば出る）。0 円の端は額を描かないので数えない。
  // 出納閉鎖日の枠を並べた最後の調書の年度は、額を出さない（3月31日の額が隣の枠の上に乗り、枠の額に読める。
  // 公立学校情報機器整備基金: 3月31日 52.40億・出納閉鎖日 144.23億）。押せば両方の額が出る
  const ends = [0, last].filter(i => bars[i].end > 0).map(label);
  const maxOk = maxIndex !== 0 && maxIndex !== last && !(closing !== null && maxIndex === lastStatement);
  const maxLabel = maxOk ? label(maxIndex) : null;
  const overlaps = (a: ReturnType<typeof label>, b: ReturnType<typeof label>) =>
    a.left < b.right + 4 && b.left < a.right + 4 && Math.abs(a.y - b.y) < 14;
  const labeled = new Set([0, last, ...(maxLabel && !ends.some(e => overlaps(e, maxLabel)) ? [maxIndex] : [])]);
  const pickedBar = picked !== null ? bars[picked] : null;
  return (
    <figure className="space-y-1">
      <p className="min-h-4 text-[11px] text-mirai-text" aria-live="polite">
        {pickedBar ? pickedBar.text : ''}
      </p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px] max-w-[720px]" role="img" aria-label={`${name}の年度末現在高の推移（年度ごとの棒）`}>
          {innerShown && (
            <defs>
              <pattern id={hatchId} patternUnits="userSpaceOnUse" width={4} height={4} patternTransform="rotate(45)">
                <rect width={4} height={4} className="fill-amber-100" />
                <line x1={0} y1={0} x2={0} y2={4} className="stroke-amber-600" strokeWidth={2} />
              </pattern>
            </defs>
          )}
          {ticks.map(t => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="stroke-mirai-border" strokeWidth={1} />
              <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" className="fill-mirai-text-muted text-[11px]">
                {tickLabel(t)}
              </text>
            </g>
          ))}
          {bars.map((b, i) => {
            const x = PAD.l + slotOf(i) * bw + bw * 0.15;
            const y0 = y(b.end);
            const h = Math.max(0, y(0) - y0);
            const isPicked = picked === i;
            return (
              <g key={b.year} onClick={() => setPicked(isPicked ? null : i)} className="cursor-pointer">
                <title>{b.text}</title>
                {/* 押しやすいよう、棒の列全体を押せる範囲にする（透明） */}
                <rect x={PAD.l + slotOf(i) * bw} y={PAD.t} width={bw} height={H - PAD.t - PAD.b} fill="transparent" />
                {b.kind === 'statement' && closing !== null && i === lastStatement ? (
                  // 最後の調書の年度: 左半分に 3月31日（塗る）、右半分に出納閉鎖日（枠。R7 の棒と同じ見た目・同じ時点）
                  <>
                    <rect x={x} y={y0} width={bw * 0.35} height={h} className="fill-primary-accent" opacity={isPicked ? 1 : 0.8} />
                    <rect
                      x={x + bw * 0.35 + 0.75}
                      y={y(closing) + 1}
                      width={Math.max(0, bw * 0.35 - 1.5)}
                      height={Math.max(0, y(0) - y(closing) - 1)}
                      className="fill-mirai-surface stroke-primary-accent"
                      strokeWidth={isPicked ? 2.5 : 1.5}
                    />
                  </>
                ) : b.kind === 'statement' ? (
                  <rect x={x} y={y0} width={bw * 0.7} height={h} className="fill-primary-accent" opacity={isPicked ? 1 : 0.8} />
                ) : (
                  // 調書でない年度は塗らない（実績は実線の枠、試算は点線の枠）。枠の線の分だけ内側に描く
                  <rect
                    x={x + 1}
                    y={y0 + 1}
                    width={Math.max(0, bw * 0.7 - 2)}
                    height={Math.max(0, h - 1)}
                    className="fill-mirai-surface stroke-primary-accent"
                    strokeWidth={isPicked ? 2.5 : 1.5}
                    strokeDasharray={b.kind === 'estimate' ? '4 3' : undefined}
                  />
                )}
                {b.kind === 'closing' && innerShown && (
                  // 内数: 下から検査院が調べた分（薄く塗る）、その上の端に使う見込みがないとされた分（斜線）
                  <>
                    <rect
                      x={x + 1.5}
                      y={y(innerShown.checked)}
                      width={Math.max(0, bw * 0.7 - 3)}
                      height={Math.max(0, y(0) - y(innerShown.checked))}
                      className="fill-primary-accent"
                      opacity={0.3}
                    />
                    <rect
                      x={x + 1.5}
                      y={y(innerShown.checked)}
                      width={Math.max(0, bw * 0.7 - 3)}
                      height={Math.max(1.5, y(innerShown.checked - innerShown.unused) - y(innerShown.checked))}
                      fill={`url(#${hatchId})`}
                      className="stroke-amber-600"
                      strokeWidth={1}
                    />
                  </>
                )}
                {labeled.has(i) && b.end > 0 && (() => {
                  // 端の年度は棒の端にそろえる（真ん中にそろえると、最初は目盛りの文字に重なり、最後は図の右端で切れる）。
                  // 高さは文字がかかる棒のうち一番高いものの上（label）。
                  // 額の文字は押せる範囲にしない（隣の年度の上にかかった文字を押すと、別の年度が選ばれてしまう）
                  const l = label(i);
                  return (
                    <text x={l.ax} y={l.y} textAnchor={l.anchor} className="pointer-events-none fill-mirai-text text-[11px]">
                      {l.text}
                    </text>
                  );
                })()}
                <text x={x + bw * 0.35} y={H - PAD.b + 14} textAnchor="middle" className={`text-[11px] ${isPicked ? 'fill-mirai-text font-bold' : 'fill-mirai-text-muted'}`}>
                  {eraLabel(b.year)}
                  {b.ocr ? '*' : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="space-y-0.5 text-[11px] text-mirai-text-muted">
        <span className="block">
          塗った棒は年度末（3月31日）の現在高（財産に関する調書）。棒を押すとその年度の額を上に出します。* は画像の調書を OCR で読んだ年度
        </span>
        {latest && (
          <span className="block">
            {closing !== null
              ? `枠は出納閉鎖日（5月31日）の額で、枠どうしで比べられます（${eraLabel(history[lastStatement].year)}の右の枠は調書の出納閉鎖日現在高${closing === 0 ? 'で 0 円のため高さがない' : ''}、${eraLabel(latest.year)}は基金積立状況の年度末）`
              : `${eraLabel(latest.year)}は基金積立状況の年度末（出納閉鎖日の5月31日の額。塗らない枠）`}
            {bars[last].kind === 'estimate' &&
              `、${eraLabel(bars[last].year)}は${eraLabel(latest.year)}年度末に${budgetLabel}の積み立てを足し取り崩しを引いた、このサイトの試算（点線の枠。県の見込みではありません）`}
          </span>
        )}
        {latest && innerShown && (
          <span className="block">
            <svg width="10" height="10" aria-hidden="true" className="mr-1 inline-block align-middle">
              <rect width="10" height="10" className="fill-primary-accent" opacity={0.3} />
            </svg>
            {eraLabel(latest.year)}の枠の中の薄い塗りは{innerShown.checked_label} {formatManYen(innerShown.checked)}、
            <svg width="10" height="10" aria-hidden="true" className="mx-1 inline-block align-middle">
              <rect width="10" height="10" className="fill-amber-100 stroke-amber-600" strokeWidth={1} />
              <line x1="0" y1="10" x2="10" y2="0" className="stroke-amber-600" strokeWidth={2} />
            </svg>
            斜線はそのうち{innerShown.unused_label} {formatManYen(innerShown.unused)}（会計検査院。どちらも{eraLabel(innerShown.year)}年度末の額の内数）
          </span>
        )}
        {estimate?.reason && estimate.reason !== '基金積立状況を取り込んでいない' && (
          <span className="block">
            {latest ? '試算を出していません' : '基金積立状況の年度末と試算を出していません'}: {estimate.reason}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
