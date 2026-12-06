'use client';

/**
 * 「データについて」の資料と設計書の関連図の上段: 資料のまとまり → 作り方 → 画面。
 * 設計: docs/local-gov/tasks/20261206_1337_データについてのページに資料と設計書の関連図を載せる設計.md 2.2・3章。
 *
 * 箱は HTML（左右の位置は %、上下は px）、帯はその上に重ねた SVG（横は 0〜100、縦は px。preserveAspectRatio="none" で幅に合わせて
 * 伸ばし、線の太さは vector-effect で変えない）。箱に乗せる・フォーカスすると、つながる帯と箱だけを濃くする。
 * スマートフォンの幅では3つの列を縦に積み、帯は描かない
 */
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import type { SourceMap, MethodId, ViewId, ViewOrigin } from '@/app/lib/local-gov/source-map';
import type { SourceUse } from '@/types/local-gov';

/** まとまりの色（帯の線・箱の面）。強い色は「来た見方」の箱だけに使う（設計 2.2） */
const GROUP_COLOR: Record<SourceUse, string> = {
  initial: '#8b7fd0',
  supplementary: '#c08ad3',
  settlement: '#6fa6d6',
  names: '#9aa3ad',
  fund: '#58b39b',
  indicator: '#dca35a',
  audit: '#d98b8b',
};

const BOX_H = 52;
const GAP = 10;
/** 列の左右の端（%） */
const COL = { left: [0, 30], mid: [36, 64], right: [70, 100] } as const;

type Active = { kind: 'group'; id: SourceUse } | { kind: 'method'; id: MethodId } | { kind: 'view'; id: ViewId } | null;

/** n 個の箱を高さ h の中で上下の真ん中にそろえたときの、i 番目の箱の上端 */
function boxTop(i: number, n: number, h: number) {
  return (h - (n * BOX_H + (n - 1) * GAP)) / 2 + i * (BOX_H + GAP);
}

/** 左の列の右端から右の列の左端への帯（横は %、縦は px） */
function band(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

export function SourceFlowMap({
  gov,
  map,
  origin,
  checkLine,
  onPickGroup,
}: {
  gov: string;
  map: SourceMap;
  /** 来た見方（その基準の画面の箱を強調し、画面の箱の行き先の年度・かんたんの図の基準に使う） */
  origin: ViewOrigin;
  /** 検算の結果の一言（「目 1,107 件のうち 1,107 件で、行った検算がすべて一致」など） */
  checkLine?: string;
  /** 資料のまとまりの箱を押したとき（資料の一覧を絞り込んで、そこへ移る） */
  onPickGroup: (use: SourceUse) => void;
}) {
  const [active, setActive] = useState<Active>(null);
  // 強調する画面の箱は、来た見方の基準の図（当初・補正後・決算）
  const current: ViewId = origin.basis;
  const { groups, methods, views, inLinks, outLinks } = map;
  const h = Math.max(groups.length, methods.length, views.length) * (BOX_H + GAP) - GAP;
  const y = {
    group: new Map(groups.map((g, i) => [g.use, boxTop(i, groups.length, h)])),
    method: new Map(methods.map((m, i) => [m.id, boxTop(i, methods.length, h)])),
    view: new Map(views.map((v, i) => [v.id, boxTop(i, views.length, h)])),
  };

  // 濃くする帯（inLinks・outLinks の添字）と箱
  const lit = useMemo(() => {
    if (!active) return null;
    const inSet = new Set<number>();
    const outSet = new Set<number>();
    inLinks.forEach((l, i) => {
      if (active.kind === 'group' && l.use === active.id) inSet.add(i);
      if (active.kind === 'method' && l.method === active.id) inSet.add(i);
      if (active.kind === 'view' && outLinks.some(o => o.view === active.id && o.method === l.method && o.uses.includes(l.use)))
        inSet.add(i);
    });
    outLinks.forEach((l, i) => {
      if (active.kind === 'group' && l.uses.includes(active.id)) outSet.add(i);
      if (active.kind === 'method' && l.method === active.id) outSet.add(i);
      if (active.kind === 'view' && l.view === active.id) outSet.add(i);
    });
    const nodes = new Set<string>();
    for (const i of inSet) nodes.add(`g:${inLinks[i].use}`).add(`m:${inLinks[i].method}`);
    for (const i of outSet) nodes.add(`m:${outLinks[i].method}`).add(`v:${outLinks[i].view}`);
    nodes.add(`${active.kind[0]}:${active.id}`);
    return { inSet, outSet, nodes };
  }, [active, inLinks, outLinks]);
  const dim = (key: string) => (lit && !lit.nodes.has(key) ? 'opacity-35' : '');
  const hover = (a: Active) => ({
    onMouseEnter: () => setActive(a),
    onMouseLeave: () => setActive(null),
    onFocus: () => setActive(a),
    onBlur: () => setActive(null),
  });

  return (
    <div className="space-y-3">
      <style>{FLOW_CSS}</style>

      {/* 列の見出し */}
      <div className="relative hidden h-5 text-[11px] font-bold tracking-wide text-mirai-text-muted sm:block">
        <span className="absolute" style={{ left: `${COL.left[0]}%` }}>県などの資料</span>
        <span className="absolute" style={{ left: `${COL.mid[0]}%` }}>作り方</span>
        <span className="absolute" style={{ left: `${COL.right[0]}%` }}>このサイトの画面</span>
      </div>

      {/* PC: 3列と帯 */}
      <div className="relative hidden sm:block" style={{ height: h }}>
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" aria-hidden>
          {inLinks.map((l, i) => {
            const d = band(COL.left[1], y.group.get(l.use)! + BOX_H / 2, COL.mid[0], y.method.get(l.method)! + BOX_H / 2);
            const on = !lit || lit.inSet.has(i);
            return <FlowPath key={`in${i}`} d={d} color={GROUP_COLOR[l.use]} on={on} strong={!!lit && on} />;
          })}
          {outLinks.map((l, i) => {
            const d = band(COL.mid[1], y.method.get(l.method)! + BOX_H / 2, COL.right[0], y.view.get(l.view)! + BOX_H / 2);
            const on = !lit || lit.outSet.has(i);
            // 1つのまとまりだけが通る帯はその色、複数なら作り方の色（ラベンダー）
            const color = l.uses.length === 1 ? GROUP_COLOR[l.uses[0]] : 'rgb(var(--primary-rgb))';
            return <FlowPath key={`out${i}`} d={d} color={color} on={on} strong={!!lit && on} />;
          })}
        </svg>

        {groups.map(g => (
          <button
            key={g.use}
            type="button"
            onClick={() => onPickGroup(g.use)}
            title={`${g.note}（押すと下の資料の一覧で該当の資料を示します）`}
            className={`absolute flex items-center gap-2 rounded-2xl border px-3 text-left transition motion-safe:hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 ${dim(`g:${g.use}`)}`}
            style={{
              left: `${COL.left[0]}%`,
              width: `${COL.left[1] - COL.left[0]}%`,
              top: y.group.get(g.use),
              height: BOX_H,
              background: `${GROUP_COLOR[g.use]}1f`,
              borderColor: `${GROUP_COLOR[g.use]}66`,
            }}
            {...hover({ kind: 'group', id: g.use })}
          >
            <Dot color={GROUP_COLOR[g.use]}>
              <DocIcon />
            </Dot>
            <span className="min-w-0 flex-1 truncate text-xs font-bold">{g.label}</span>
            <span className="shrink-0 text-base font-bold tabular-nums" style={{ color: GROUP_COLOR[g.use] }}>
              {g.count}
              <span className="ml-0.5 text-[10px] font-normal text-mirai-text-muted">点</span>
            </span>
          </button>
        ))}

        {methods.map(m => (
          <div
            key={m.id}
            tabIndex={0}
            title={m.note}
            className={`absolute flex items-center gap-2 rounded-2xl border border-primary/30 bg-card px-3 shadow-sm transition ${dim(`m:${m.id}`)}`}
            style={{ left: `${COL.mid[0]}%`, width: `${COL.mid[1] - COL.mid[0]}%`, top: y.method.get(m.id), height: BOX_H }}
            {...hover({ kind: 'method', id: m.id })}
          >
            <Dot color="rgb(var(--primary-rgb))">
              <MethodIcon id={m.id} />
            </Dot>
            <span className="min-w-0 flex-1 text-xs font-bold leading-tight">{m.label}</span>
          </div>
        ))}

        {views.map(v => {
          const isCurrent = v.id === current;
          return (
            <Link
              key={v.id}
              href={v.href(gov, origin)}
              title={isCurrent ? '今見ているデータの画面' : undefined}
              className={`absolute flex items-center gap-2 rounded-2xl border px-3 transition motion-safe:hover:-translate-y-0.5 hover:shadow-md ${
                isCurrent ? 'border-primary bg-primary text-white shadow-md' : 'border-primary/30 bg-card text-mirai-text'
              } ${dim(`v:${v.id}`)}`}
              style={{ left: `${COL.right[0]}%`, width: `${COL.right[1] - COL.right[0]}%`, top: y.view.get(v.id), height: BOX_H }}
              {...hover({ kind: 'view', id: v.id })}
            >
              <Dot color={isCurrent ? '#ffffff' : 'rgb(var(--primary-rgb))'} light={isCurrent}>
                <ViewIcon id={v.id} />
              </Dot>
              <span className="min-w-0 flex-1 truncate text-xs font-bold">{v.label}</span>
              <span aria-hidden className={isCurrent ? 'text-white/80' : 'text-primary-accent'}>
                →
              </span>
            </Link>
          );
        })}
      </div>

      {/* スマートフォン: 3つの列を縦に積む */}
      <div className="space-y-2 sm:hidden">
        <p className="text-[11px] font-bold text-mirai-text-muted">県などの資料</p>
        <div className="grid grid-cols-2 gap-2">
          {groups.map(g => (
            <button
              key={g.use}
              type="button"
              onClick={() => onPickGroup(g.use)}
              className="flex items-center justify-between gap-1 rounded-2xl border px-3 py-2 text-left"
              style={{ background: `${GROUP_COLOR[g.use]}1f`, borderColor: `${GROUP_COLOR[g.use]}66` }}
            >
              <span className="text-xs font-bold leading-tight">{g.label}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: GROUP_COLOR[g.use] }}>
                {g.count}
                <span className="text-[10px] font-normal text-mirai-text-muted">点</span>
              </span>
            </button>
          ))}
        </div>
        <Down />
        <p className="text-[11px] font-bold text-mirai-text-muted">作り方</p>
        <ul className="space-y-1.5">
          {methods.map(m => (
            <li key={m.id} className="flex items-start gap-2 rounded-2xl border border-primary/30 bg-card px-3 py-2">
              <Dot color="rgb(var(--primary-rgb))">
                <MethodIcon id={m.id} />
              </Dot>
              <span className="text-xs">
                <b>{m.label}</b>
                <span className="block text-[11px] text-mirai-text-muted">{m.note}</span>
              </span>
            </li>
          ))}
        </ul>
        <Down />
        <p className="text-[11px] font-bold text-mirai-text-muted">このサイトの画面</p>
        <div className="grid grid-cols-2 gap-2">
          {views.map(v => (
            <Link
              key={v.id}
              href={v.href(gov, origin)}
              className={`rounded-2xl border px-3 py-2 text-xs font-bold ${
                v.id === current ? 'border-primary bg-primary text-white' : 'border-primary/30 bg-card'
              }`}
            >
              {v.label} →
            </Link>
          ))}
        </div>
      </div>

      {checkLine && (
        <p className="flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs">
          <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] text-white">
            ✓
          </span>
          <span>
            読み取った数字は、資料の合計と突き合わせる検算で確かめています（合わない箇所が残ったデータは、画面に注意を出します）。{checkLine}
          </span>
        </p>
      )}
    </div>
  );
}

/** 帯。薄い面の線の上に、流れる点線を重ねる（動きを減らす設定では止める） */
function FlowPath({ d, color, on, strong }: { d: string; color: string; on: boolean; strong: boolean }) {
  return (
    <g style={{ opacity: on ? 1 : 0.12, transition: 'opacity 150ms' }}>
      <path d={d} fill="none" stroke={color} strokeOpacity={strong ? 0.55 : 0.28} strokeWidth={strong ? 7 : 5} vectorEffect="non-scaling-stroke" />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray="2 10"
        vectorEffect="non-scaling-stroke"
        className="lg-flow"
      />
    </g>
  );
}

const FLOW_CSS = `
.lg-flow { animation: lg-flow 1.6s linear infinite; }
@keyframes lg-flow { to { stroke-dashoffset: -24; } }
@media (prefers-reduced-motion: reduce) { .lg-flow { animation: none; } }
`;

function Dot({ color, light, children }: { color: string; light?: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
      style={{ background: light ? 'rgba(255,255,255,0.22)' : `color-mix(in srgb, ${color} 18%, white)`, color }}
    >
      {children}
    </span>
  );
}

function Down() {
  return (
    <p aria-hidden className="text-center text-lg leading-none text-primary">
      ↓
    </p>
  );
}

const ICON = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function DocIcon() {
  return (
    <svg {...ICON}>
      <path d="M4 1.5h5l3 3v10H4z" />
      <path d="M9 1.5v3h3M6 8h4M6 10.5h4" />
    </svg>
  );
}

function MethodIcon({ id }: { id: MethodId }) {
  if (id === 'ocr')
    return (
      <svg {...ICON}>
        <path d="M1.5 5V2.5a1 1 0 0 1 1-1H5M11 1.5h2.5a1 1 0 0 1 1 1V5M14.5 11v2.5a1 1 0 0 1-1 1H11M5 14.5H2.5a1 1 0 0 1-1-1V11" />
        <path d="M5 6h6M5 8h6M5 10h4" />
      </svg>
    );
  if (id === 'text')
    return (
      <svg {...ICON}>
        <path d="M3 3.5h10M8 3.5v9M5.5 12.5h5" />
      </svg>
    );
  if (id === 'names')
    return (
      <svg {...ICON}>
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
    );
  return (
    <svg {...ICON}>
      <path d="M2 3.5c2-1 4-1 6 0v10c-2-1-4-1-6 0zM8 3.5c2-1 4-1 6 0v10c-2-1-4-1-6 0z" />
    </svg>
  );
}

function ViewIcon({ id }: { id: ViewId }) {
  if (id === 'funds')
    return (
      <svg {...ICON}>
        <ellipse cx="8" cy="4" rx="5" ry="2" />
        <path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8" />
      </svg>
    );
  if (id === 'indicators')
    return (
      <svg {...ICON}>
        <path d="M2 13.5h12M4 11V8M7 11V5M10 11V7M13 11V3" />
      </svg>
    );
  // サンキー図の見方（当初・補正後・決算・かんたん）: 流れる帯
  return (
    <svg {...ICON}>
      <path d="M1.5 3.5c6 0 6 6 13 6M1.5 7c5 0 6 5.5 13 5.5M1.5 11c4 0 6-7.5 13-7.5" />
    </svg>
  );
}
