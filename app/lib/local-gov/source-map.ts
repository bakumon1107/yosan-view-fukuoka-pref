/**
 * 「データについて」の資料と設計書の関連図の上段（資料 → 作り方 → 画面）。
 * 資料のまとまり（index.json の sources[].use）・作り方・画面の箱と、そのあいだのつながりを作る純関数。
 * 設計: docs/local-gov/tasks/20261206_1337_データについてのページに資料と設計書の関連図を載せる設計.md 3章
 */
import { SOURCE_USES, type SourceDocument, type SourceUse } from '@/types/local-gov';

export type MethodId = 'ocr' | 'text' | 'names' | 'manual';
export type ViewId = 'initial' | 'latest' | 'settlement' | 'simple' | 'funds' | 'indicators';

/** 資料のまとまり。note は箱に乗せたときの説明 */
export const SOURCE_GROUP_LABEL: Record<SourceUse, { label: string; note: string }> = {
  initial: { label: '当初予算の資料', note: '予算に関する説明書・予算書の本体・当初予算計上額調' },
  supplementary: { label: '補正予算の資料', note: '補正予算の議案と説明書（回ごと）' },
  settlement: { label: '決算の資料', note: '歳入歳出決算概要説明書・事項別明細書' },
  names: { label: '名前の裏付けの資料', note: '款・項・目や事項の名前が正しく読めたかを、別の資料の中から探して確かめるために使います' },
  fund: { label: '基金の資料', note: '財産に関する調書・基金積立状況（過去の年度の分も）' },
  indicator: { label: '財政の指標の資料', note: '総務省の主要財政指標一覧・財政状況資料集（Excel）' },
  audit: { label: '監査・検査の報告', note: '会計検査院の決算検査報告・監査委員の意見書・包括外部監査の報告書' },
};

export const METHODS: { id: MethodId; label: string; note: string }[] = [
  {
    id: 'ocr',
    label: '画像を文字に読む',
    note: 'スキャン画像の PDF を文字認識（OCR）で読み取ります。読み方の違う複数の OCR で同じ値になるかを数え、合わないものは画像を見て確かめます',
  },
  { id: 'text', label: 'PDF・Excel の文字を取り出す', note: '文字の入った PDF や Excel から、印字された数字をそのまま取り出します' },
  { id: 'names', label: '名前を確かめる', note: '読み取った名前を、別の資料の文字の中から探して裏付けます' },
  { id: 'manual', label: '人が読んでまとめる', note: '報告書の該当の箇所を読み、基金に関わる指摘を拾います' },
];

/** 来た見方（「データについて」を開いたサンキー図の基準と年度）。画面の箱の行き先と、強調する箱を決める */
export interface ViewOrigin {
  basis: 'initial' | 'latest' | 'settlement';
  year: number;
  /** 補正予算のデータがある年度（index.json の datasets）。当初から補正後の図へ年度を引き継ぐのは、その年度に補正があるときだけ */
  supplementYears?: readonly number[];
}

/** 当初と補正後は同じ年度の予算（サンキー図のページも、この2つの切り替えでは年度を引き継ぐ） */
const sameYears = (a: ViewOrigin['basis'], b: ViewOrigin['basis']) => a === b || (a !== 'settlement' && b !== 'settlement');

/** サンキー図のクエリ。来た見方と同じ年度の基準なら年度も付ける（決算と予算は年度が違うので付けず、その基準の最新の年度を開く） */
function sankeyHref(gov: string, basis: ViewOrigin['basis'], from: ViewOrigin, mode?: 'simple') {
  const q = new URLSearchParams({ basis });
  // 補正のない年度の補正後の図へは年度を付けない（補正後の図は、補正のある最新の年度を開く）
  const noSupplement = basis === 'latest' && from.basis !== 'latest' && !(from.supplementYears ?? []).includes(from.year);
  if (sameYears(basis, from.basis) && !noSupplement) q.set('year', String(from.year));
  if (mode) q.set('mode', mode);
  return `/local/${gov}?${q.toString()}`;
}

/** 画面。href は自治体の id と来た見方から組み立てる（basePath は Link が付ける） */
export const VIEWS: { id: ViewId; label: string; href: (gov: string, from: ViewOrigin) => string }[] = [
  { id: 'initial', label: '当初予算の図', href: (gov, from) => sankeyHref(gov, 'initial', from) },
  { id: 'latest', label: '補正後の図', href: (gov, from) => sankeyHref(gov, 'latest', from) },
  { id: 'settlement', label: '決算の図', href: (gov, from) => sankeyHref(gov, 'settlement', from) },
  // かんたんの図は当初・補正後・決算のどれにもある。来た見方のかんたんの図を開く
  { id: 'simple', label: 'かんたんの図', href: (gov, from) => sankeyHref(gov, from.basis, from, 'simple') },
  { id: 'funds', label: '基金', href: gov => `/local/${gov}/funds` },
  { id: 'indicators', label: '財政の指標', href: gov => `/local/${gov}/funds#indicators` },
];

/** まとまりごとの、通る作り方と行き先の画面（作り方 → 画面のつながりは、ここから集める） */
const ROUTES: Record<SourceUse, { method: MethodId; views: ViewId[] }[]> = {
  initial: [
    { method: 'ocr', views: ['initial', 'latest', 'simple'] },
    { method: 'text', views: ['initial', 'latest', 'simple'] },
  ],
  supplementary: [
    { method: 'ocr', views: ['latest', 'simple'] },
    { method: 'text', views: ['latest', 'simple'] },
  ],
  settlement: [{ method: 'text', views: ['settlement', 'simple'] }],
  // 名前の全文検索は当初予算の書き出しだけが使う（補正後は当初の目の名前をそのまま使う。決算は文字の PDF の名前をそのまま使う）
  names: [{ method: 'names', views: ['initial', 'latest'] }],
  fund: [
    { method: 'text', views: ['funds'] },
    { method: 'ocr', views: ['funds'] },
  ],
  indicator: [{ method: 'text', views: ['indicators'] }],
  audit: [{ method: 'manual', views: ['funds'] }],
};

export interface SourceGroup {
  use: SourceUse;
  label: string;
  note: string;
  count: number;
}

export interface SourceMap {
  groups: SourceGroup[];
  methods: typeof METHODS;
  views: typeof VIEWS;
  /** まとまり → 作り方 */
  inLinks: { use: SourceUse; method: MethodId }[];
  /** 作り方 → 画面（その作り方を通るまとまりを持つ） */
  outLinks: { method: MethodId; view: ViewId; uses: SourceUse[] }[];
}

/** サンキー図の基準ごとの画面（データのない基準の画面は出さない） */
const BASIS_VIEW: Partial<Record<ViewId, 'initial' | 'supplementary' | 'settlement'>> = {
  initial: 'initial',
  latest: 'supplementary',
  settlement: 'settlement',
};

/**
 * 資料の一覧から関連図の箱とつながりを作る。使い道（use）のない資料しかない自治体は null（上段を出さない）。
 * 資料が1点もないまとまり・どこからもつながらない作り方と画面は出さない。
 * bases（index.json の datasets にある基準）を渡すと、データのない基準の図（補正後・決算）へは線を引かない
 */
export function buildSourceMap(sources: SourceDocument[], bases?: ReadonlySet<string>): SourceMap | null {
  const hasView = (v: ViewId) => {
    const b = BASIS_VIEW[v];
    return !bases || !b || bases.has(b);
  };
  const counts = new Map<SourceUse, number>();
  for (const s of sources) for (const u of new Set(s.use ?? [])) counts.set(u, (counts.get(u) ?? 0) + 1);
  if (counts.size === 0) return null;
  const groups = SOURCE_USES.filter(u => counts.has(u)).map(u => ({ use: u, ...SOURCE_GROUP_LABEL[u], count: counts.get(u)! }));
  const inLinks: SourceMap['inLinks'] = [];
  const out = new Map<string, { method: MethodId; view: ViewId; uses: SourceUse[] }>();
  for (const g of groups) {
    for (const r of ROUTES[g.use]) {
      const views = r.views.filter(hasView);
      if (views.length === 0) continue;
      inLinks.push({ use: g.use, method: r.method });
      for (const v of views) {
        const key = `${r.method}/${v}`;
        const link = out.get(key) ?? { method: r.method, view: v, uses: [] };
        link.uses.push(g.use);
        out.set(key, link);
      }
    }
  }
  const outLinks = [...out.values()];
  const methods = METHODS.filter(m => inLinks.some(l => l.method === m.id));
  const views = VIEWS.filter(v => outLinks.some(l => l.view === v.id));
  // 作り方・画面の並び順で並べる（線の重なりを毎回同じにする）
  const mi = (m: MethodId) => METHODS.findIndex(x => x.id === m);
  const vi = (v: ViewId) => VIEWS.findIndex(x => x.id === v);
  outLinks.sort((a, b) => mi(a.method) - mi(b.method) || vi(a.view) - vi(b.view));
  return { groups, methods, views, inLinks, outLinks };
}

/** 資料がそのまとまりに入るか（資料の一覧で強調する行） */
export function sourceInGroup(s: SourceDocument, use: SourceUse): boolean {
  return (s.use ?? []).includes(use);
}
