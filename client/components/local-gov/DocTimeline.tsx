'use client';

/**
 * 「データについて」の資料と設計書の関連図の下段: 設計書のつながり。
 * 横は週（最初の文書の日から）、縦はテーマの帯。矢印は「この文書を元に次の文書を書いた」。箱を押すと GitHub で設計書を開く。
 * 設計: docs/local-gov/tasks/20261206_1337_データについてのページに資料と設計書の関連図を載せる設計.md 2.2・4章。
 *
 * PC は横にスクロールできる図（箱は px で置き、矢印は同じ座標の SVG）。スマートフォンは帯ごとに折りたたむ一覧
 */
import { useMemo, useState } from 'react';
import {
  DOCS,
  DOC_LANES,
  PUBLISHED_ON,
  docDate,
  docTitle,
  docUrl,
  docWeek,
  firstDocDate,
  weekLabel,
  type DocEntry,
} from '@/app/lib/local-gov/doc-map';

// ページの本文の幅（約 830px）に5週が収まる大きさ。週が増えたら横にスクロールする
const SIDE_W = 140; // いつも参照する文書の列
const COL_W = 138;
const BOX_W = 122;
const BOX_H = 46;
const ROW = 58;
const HEAD_H = 30; // 週の見出し
const LANE_LABEL_H = 24;
const LANE_PAD = 10;
const LANE_GAP = 10;
const DAY = 24 * 60 * 60 * 1000;

interface Placed {
  doc: DocEntry;
  x: number;
  y: number;
}

/** 箱の位置（日付のない文書は左の列、日付のある文書は帯 × 週。同じ帯・週は日付順に下へ積む） */
function layout(docs: DocEntry[]) {
  const first = firstDocDate(docs);
  const dated = docs.filter(d => d.lane).sort((a, b) => a.path.split('/').pop()!.localeCompare(b.path.split('/').pop()!));
  const weeks = Math.max(...dated.map(d => docWeek(d.path, first)!)) + 1;
  const placed: Placed[] = [];
  const lanes: { id: string; label: string; y: number; h: number }[] = [];
  let y = HEAD_H;
  for (const lane of DOC_LANES) {
    const inLane = dated.filter(d => d.lane === lane.id);
    if (inLane.length === 0) continue;
    const perWeek = new Map<number, number>();
    for (const d of inLane) {
      const w = docWeek(d.path, first)!;
      const row = perWeek.get(w) ?? 0;
      perWeek.set(w, row + 1);
      placed.push({ doc: d, x: SIDE_W + w * COL_W + (COL_W - BOX_W) / 2, y: y + LANE_LABEL_H + row * ROW });
    }
    const rows = Math.max(...perWeek.values());
    const h = LANE_LABEL_H + (rows - 1) * ROW + BOX_H + LANE_PAD;
    lanes.push({ id: lane.id, label: lane.label, y, h });
    y += h + LANE_GAP;
  }
  const side = docs.filter(d => !d.lane);
  side.forEach((d, i) => placed.push({ doc: d, x: 0, y: HEAD_H + LANE_LABEL_H + i * ROW }));
  const height = Math.max(y - LANE_GAP, HEAD_H + LANE_LABEL_H + side.length * ROW);
  const width = SIDE_W + weeks * COL_W;
  // 公開日の縦の線（週の中の位置まで合わせる）
  const pubDays = (Date.parse(PUBLISHED_ON) - Date.parse(first)) / DAY;
  const pubX = SIDE_W + (pubDays / 7) * COL_W;
  return { first, weeks, placed, lanes, height, width, pubX };
}

/** 矢印の道筋。違う週なら右端 → 左端、同じ週なら下端 → 上端（上にあるときは上端 → 下端） */
function arrowPath(a: Placed, b: Placed) {
  if (Math.abs(a.x - b.x) > 1) {
    const x1 = a.x + BOX_W;
    const y1 = a.y + BOX_H / 2;
    const x2 = b.x - 4;
    const y2 = b.y + BOX_H / 2;
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  }
  // 同じ週で隣り合う箱: まっすぐ縦に結ぶ
  if (Math.abs(b.y - a.y) <= ROW) {
    const down = a.y < b.y;
    const x = a.x + BOX_W / 2;
    return `M ${x} ${down ? a.y + BOX_H : a.y} L ${x} ${down ? b.y - 4 : b.y + BOX_H + 4}`;
  }
  // 同じ週で間に別の箱がある: 箱の列の左の隙間を通る「コ」の字にする（途中の箱に重ねない）
  const gx = a.x - (COL_W - BOX_W) / 2 + 2;
  const y1 = a.y + BOX_H / 2;
  const y2 = b.y + BOX_H / 2;
  return `M ${a.x} ${y1} H ${gx} V ${y2} H ${b.x - 4}`;
}

export function DocTimeline() {
  const [active, setActive] = useState<string | null>(null);
  const L = useMemo(() => layout(DOCS), []);
  const byPath = useMemo(() => new Map(L.placed.map(p => [p.doc.path, p])), [L]);
  const edges = useMemo(
    () => L.placed.flatMap(p => (p.doc.from ?? []).filter(f => byPath.has(f)).map(f => ({ from: f, to: p.doc.path }))),
    [L, byPath],
  );
  // 箱に乗せたとき: その文書と、元にした文書・元にされた文書だけ濃くする
  const near = useMemo(() => {
    if (!active) return null;
    const s = new Set([active]);
    for (const e of edges) {
      if (e.from === active) s.add(e.to);
      if (e.to === active) s.add(e.from);
    }
    return s;
  }, [active, edges]);

  return (
    <>
      <div className="hidden overflow-x-auto pb-2 sm:block">
        <div className="relative" style={{ width: L.width, height: L.height }}>
          {/* 帯の背景と名前 */}
          {L.lanes.map((ln, i) => (
            <div
              key={ln.id}
              className={`absolute rounded-2xl ${i % 2 === 0 ? 'bg-primary/[0.06]' : 'bg-primary/[0.03]'}`}
              style={{ left: SIDE_W - 8, top: ln.y, width: L.width - SIDE_W + 8, height: ln.h }}
            >
              <span className="absolute left-3 top-1 text-[11px] font-bold text-primary-accent">{ln.label}</span>
            </div>
          ))}
          {/* いつも参照する文書の列の見出し */}
          <span className="absolute left-0 text-[11px] font-bold text-mirai-text-muted" style={{ top: HEAD_H + 2 }}>
            いつも参照する文書
          </span>
          {/* 週の見出し */}
          {Array.from({ length: L.weeks }, (_, w) => (
            <span
              key={w}
              className="absolute text-[11px] font-bold tabular-nums text-mirai-text-muted"
              style={{ left: SIDE_W + w * COL_W + (COL_W - BOX_W) / 2, top: 6 }}
            >
              {weekLabel(w, L.first)}
            </span>
          ))}
          {/* 公開日の線 */}
          <div className="absolute border-l-2 border-dashed border-primary" style={{ left: L.pubX - 1, top: HEAD_H - 4, height: L.height - HEAD_H + 4 }} />
          <span
            className="absolute rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white"
            style={{ left: L.pubX + 4, top: 4 }}
          >
            公開 {Number(PUBLISHED_ON.slice(5, 7))}/{Number(PUBLISHED_ON.slice(8))}
          </span>

          {/* 矢印 */}
          <svg className="pointer-events-none absolute inset-0" width={L.width} height={L.height} aria-hidden>
            <defs>
              <marker id="doc-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L8 4 L0 8 z" fill="rgb(var(--primary-accent-rgb))" />
              </marker>
            </defs>
            {edges.map(e => {
              // ふだんは同じ帯の中の矢印だけを出す（帯をまたぐ矢印は多く、図が線で埋まる）。箱に乗せると、その文書の矢印をすべて出す
              const touches = e.from === active || e.to === active;
              const sameLane = byPath.get(e.from)!.doc.lane === byPath.get(e.to)!.doc.lane;
              if (active ? !touches : !sameLane) return null;
              return (
                <path
                  key={`${e.from}>${e.to}`}
                  d={arrowPath(byPath.get(e.from)!, byPath.get(e.to)!)}
                  fill="none"
                  stroke="rgb(var(--primary-accent-rgb))"
                  strokeOpacity={active ? 0.9 : 0.45}
                  strokeWidth={active ? 2 : 1.4}
                  markerEnd="url(#doc-arrow)"
                />
              );
            })}
          </svg>

          {/* 箱 */}
          {L.placed.map(p => {
            const d = p.doc;
            const date = docDate(d.path);
            const faded = near && !near.has(d.path);
            return (
              <a
                key={d.path}
                href={docUrl(d.path)}
                target="_blank"
                rel="noreferrer"
                title={`${docTitle(d.path)}${date ? `（${date}）` : ''} — GitHub で開く`}
                className={`absolute flex items-center rounded-xl border px-2.5 text-[11px] font-bold leading-tight transition motion-safe:hover:-translate-y-0.5 hover:shadow-md ${
                  d.base ? 'border-primary/50 bg-primary/20 text-mirai-text' : 'border-mirai-border bg-card text-mirai-text'
                } ${faded ? 'opacity-30' : ''}`}
                style={{ left: p.x, top: p.y, width: BOX_W, height: BOX_H }}
                onMouseEnter={() => setActive(d.path)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(d.path)}
                onBlur={() => setActive(null)}
              >
                {d.short}
                {/* 矢印（SVG は読み上げない）が示すつながりを、読み上げでも分かるようにする */}
                <span className="sr-only">
                  {[
                    date && `（${date}）`,
                    d.from?.length && `元にした文書: ${d.from.map(f => byPath.get(f)?.doc.short ?? docTitle(f)).join('、')}`,
                  ]
                    .filter(Boolean)
                    .join('')}
                </span>
              </a>
            );
          })}
        </div>
      </div>

      {/* スマートフォン: 帯ごとに折りたたむ一覧 */}
      <div className="space-y-2 sm:hidden">
        {DOC_LANES.map(lane => {
          const docs = DOCS.filter(d => d.lane === lane.id).sort((a, b) => (docDate(a.path) ?? '').localeCompare(docDate(b.path) ?? ''));
          if (docs.length === 0) return null;
          return (
            <details key={lane.id} className="rounded-2xl bg-primary/[0.06] px-3 py-2">
              <summary className="cursor-pointer text-xs font-bold text-primary-accent">
                {lane.label}（{docs.length}）
              </summary>
              <ul className="mt-2 space-y-1.5">
                {docs.map(d => (
                  <li key={d.path} className="text-xs">
                    <span className="mr-1 tabular-nums text-mirai-text-muted">{docDate(d.path)!.slice(5).replace('-', '/')}</span>
                    <a href={docUrl(d.path)} target="_blank" rel="noreferrer" className={`underline ${d.base ? 'font-bold' : ''}`}>
                      {d.short}
                    </a>
                    {d.from && d.from.length > 0 && (
                      <span className="block pl-10 text-[11px] text-mirai-text-muted">
                        ← {d.from.map(f => DOCS.find(x => x.path === f)?.short ?? f).join('・')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
        <details className="rounded-2xl bg-primary/[0.03] px-3 py-2">
          <summary className="cursor-pointer text-xs font-bold text-mirai-text-muted">いつも参照する文書</summary>
          <ul className="mt-2 space-y-1.5">
            {DOCS.filter(d => !d.lane).map(d => (
              <li key={d.path} className="text-xs">
                <a href={docUrl(d.path)} target="_blank" rel="noreferrer" className="underline">
                  {d.short}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </>
  );
}
