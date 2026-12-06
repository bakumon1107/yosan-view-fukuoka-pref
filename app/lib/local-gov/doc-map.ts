/**
 * 「データについて」の資料と設計書の関連図の下段（設計書のつながり）。docs/local-gov/ の設計書・調査メモの一覧。
 * 設計: docs/local-gov/tasks/20261206_1337_データについてのページに資料と設計書の関連図を載せる設計.md 4章。
 *
 * 設計書を足したら、ここにも足す（tests/local-gov-doc-map.test.ts が docs/local-gov/ のすべての .md があるかを確かめる）。
 * 日付はファイル名の YYYYMMDD_HHMM_ から取る。日付のない文書は「いつも参照する文書」に並べる
 */
import { localSiteConfig } from './site';

export type DocLane = 'plan' | 'data' | 'kinds' | 'screen' | 'fund';

export const DOC_LANES: { id: DocLane; label: string }[] = [
  { id: 'plan', label: '計画と公開' },
  { id: 'data', label: 'データの読み取りと形式' },
  { id: 'kinds', label: '補正予算と決算' },
  { id: 'screen', label: 'サンキー図の画面' },
  { id: 'fund', label: '基金と財政の指標' },
];

export interface DocEntry {
  /** docs/local-gov/ からのパス */
  path: string;
  /** 箱に出す短い名前（来た人向けの言い換え） */
  short: string;
  /** 日付のある文書の帯。日付のない文書（いつも参照する文書）は持たない */
  lane?: DocLane;
  /** 土台の文書（後の文書が前提にする） */
  base?: true;
  /** 元にした文書（path） */
  from?: string[];
}

/** この一覧が対象とする自治体（「データについて」で下段を出す自治体。他の自治体の汎用化のときに見直す） */
export const DOC_MAP_GOV_ID = 'fukuoka-pref';

/** 公開した日（帯に縦の線を引く） */
export const PUBLISHED_ON = '2026-11-27';

const T = 'tasks/';
const F = 'fukuoka/';

export const DOCS: DocEntry[] = [
  // いつも参照する文書
  { path: 'README.md', short: '地方版の方針と一覧' },
  { path: `${F}README.md`, short: '福岡県の資料の出どころ' },
  { path: `${F}データの作り方.md`, short: 'データの作り方' },
  { path: 'knowhow/自治体データ調査の手順.md', short: '自治体のデータの調べ方' },
  { path: 'knowhow/テストと回帰の運用.md', short: 'テストの運用' },
  { path: `${F}補助金の交付先の公表状況.md`, short: '補助金の交付先の公表状況' },
  { path: '本家指摘候補.md', short: 'もとのソフトへの指摘の候補' },

  // 計画と公開
  { path: `${T}20261106_0111_地方版予算ビュー全体計画.md`, short: '全体の計画', lane: 'plan', base: true },
  {
    path: `${T}20261106_0122_福岡県予算ビュー計画書.md`,
    short: '福岡県の計画（資料の棚卸し）',
    lane: 'plan',
    base: true,
    from: [`${T}20261106_0111_地方版予算ビュー全体計画.md`],
  },
  {
    path: `${T}20261106_1241_PR前のセルフレビュー計画.md`,
    short: '見直しの進め方',
    lane: 'plan',
    from: [`${T}20261106_0111_地方版予算ビュー全体計画.md`],
  },
  {
    path: `${T}20261127_1752_サイト全体から国版を外す設計.md`,
    short: '福岡県版だけのサイトにして公開',
    lane: 'plan',
    from: [`${T}20261106_0111_地方版予算ビュー全体計画.md`, `${T}20261121_0100_公開前のサンキー図の足しと公営企業会計の設計.md`],
  },
  {
    path: `${T}20261206_1337_データについてのページに資料と設計書の関連図を載せる設計.md`,
    short: 'この関連図',
    lane: 'plan',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`],
  },

  // データの読み取りと形式
  {
    path: `${T}20261106_0240_データ抽出と検証の作業報告.md`,
    short: '資料を集めて読み取る',
    lane: 'data',
    from: [`${T}20261106_0122_福岡県予算ビュー計画書.md`],
  },
  {
    path: `${T}20261106_0841_共通JSON形式の設計.md`,
    short: 'データの形を決める',
    lane: 'data',
    base: true,
    from: [`${T}20261106_0111_地方版予算ビュー全体計画.md`, `${T}20261106_0122_福岡県予算ビュー計画書.md`],
  },
  {
    path: `${T}20261106_1241_名前の補正の設計.md`,
    short: '読み違えた名前を直す',
    lane: 'data',
    from: [`${T}20261106_0240_データ抽出と検証の作業報告.md`],
  },
  {
    path: `${T}20261114_0843_読み取りのみの名前の裏付けの設計.md`,
    short: '名前をすべて裏付ける',
    lane: 'data',
    from: [`${T}20261106_1241_名前の補正の設計.md`],
  },
  {
    path: `${T}20261114_1301_OCRの別ツール検証の設計.md`,
    short: '別の OCR を試す',
    lane: 'data',
    from: [`${T}20261114_0843_読み取りのみの名前の裏付けの設計.md`],
  },
  {
    path: `${T}20261114_2353_名前の読み取りにNDLOCR-Liteを組み込む設計.md`,
    short: '名前を読む OCR を足す',
    lane: 'data',
    from: [`${T}20261114_1301_OCRの別ツール検証の設計.md`],
  },
  {
    path: `${T}20261128_1339_前年度にだけあった款をデータに足す設計.md`,
    short: '前年度だけの款を足す',
    lane: 'data',
    from: [`${T}20261106_0841_共通JSON形式の設計.md`],
  },

  // 補正予算と決算
  {
    path: `${T}20261106_0834_補正予算の取り込み設計.md`,
    short: '補正予算の取り込み方',
    lane: 'kinds',
    base: true,
    from: [`${T}20261106_0122_福岡県予算ビュー計画書.md`],
  },
  {
    path: `${T}20261114_0043_R6決算の書き出しと見方の設計.md`,
    short: '決算の図',
    lane: 'kinds',
    from: [`${T}20261106_0122_福岡県予算ビュー計画書.md`, `${T}20261106_0841_共通JSON形式の設計.md`],
  },
  {
    path: `${T}20261114_1317_R8補正予算の抽出の設計.md`,
    short: '補正予算を読み取る',
    lane: 'kinds',
    from: [`${T}20261106_0834_補正予算の取り込み設計.md`],
  },
  {
    path: `${T}20261115_0420_R6補正予算の資料の調査.md`,
    short: '前の年の補正予算の資料',
    lane: 'kinds',
    from: [`${T}20261106_0834_補正予算の取り込み設計.md`],
  },
  {
    path: `${T}20261127_2337_補正後予算の当初からの増減の表示の設計.md`,
    short: '補正でいくら増えたか',
    lane: 'kinds',
    from: [`${T}20261114_1317_R8補正予算の抽出の設計.md`],
  },

  // サンキー図の画面
  {
    path: `${T}20261106_0850_他の地方版予算可視化の事例調査.md`,
    short: 'ほかの自治体の例',
    lane: 'screen',
  },
  {
    path: `${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`,
    short: 'サンキー図の画面',
    lane: 'screen',
    base: true,
    from: [`${T}20261106_0122_福岡県予算ビュー計画書.md`, `${T}20261106_0850_他の地方版予算可視化の事例調査.md`],
  },
  {
    path: `${F}20261114_0005_財源内訳と歳入の款の差の調査.md`,
    short: '財源と歳入が合わないわけ',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`],
  },
  {
    path: `${T}20261114_1320_一般財源の中身の設計.md`,
    short: '一般財源の中身',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`, `${F}20261114_0005_財源内訳と歳入の款の差の調査.md`],
  },
  {
    path: `${F}20261114_1330_純計の下調べ.md`,
    short: '会計間の重なり（純計）',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`],
  },
  {
    path: `${T}20261121_0100_公開前のサンキー図の足しと公営企業会計の設計.md`,
    short: '公開前の仕上げと公営企業',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`, `${F}20261114_1330_純計の下調べ.md`],
  },
  {
    path: `${T}20261128_0905_スマートフォンのサンキー図と簡易表示の設計.md`,
    short: 'スマートフォンとかんたんの図',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`],
  },
  {
    path: `${T}20261128_1130_選んだ箱の内訳の表と前年度比の設計.md`,
    short: '選んだ箱の内訳と前年度比',
    lane: 'screen',
    from: [`${T}20261106_1327_地方版サンキー図の画面とグラフの設計.md`],
  },
  {
    path: `${T}20261128_1408_かんたんの図に歳入から財源への振り分けを足す設計.md`,
    short: 'かんたんの図に歳入を足す',
    lane: 'screen',
    from: [`${T}20261114_1320_一般財源の中身の設計.md`, `${T}20261128_0905_スマートフォンのサンキー図と簡易表示の設計.md`],
  },
  {
    path: `${T}20261204_1525_かんたんの図を補正後と決算に広げる調査.md`,
    short: 'かんたんの図を広げる下調べ',
    lane: 'screen',
    from: [`${T}20261128_1408_かんたんの図に歳入から財源への振り分けを足す設計.md`],
  },
  {
    path: `${T}20261204_1614_かんたんの図を補正後に広げる設計.md`,
    short: 'かんたんの図を補正後にも',
    lane: 'screen',
    from: [`${T}20261204_1525_かんたんの図を補正後と決算に広げる調査.md`],
  },

  // 基金と財政の指標
  {
    path: `${F}20261120_1100_基金と契約先の資料の調査.md`,
    short: '基金と契約先の資料',
    lane: 'fund',
  },
  {
    path: `${T}20261120_1200_地方版の基金の設計.md`,
    short: '基金のタブ',
    lane: 'fund',
    base: true,
    from: [`${F}20261120_1100_基金と契約先の資料の調査.md`],
  },
  {
    path: `${T}20261128_1415_基金の見込みと財政の指標の調査.md`,
    short: '基金の見込みと財政の指標',
    lane: 'fund',
    from: [`${T}20261120_1200_地方版の基金の設計.md`],
  },
  {
    path: `${T}20261128_1646_基金と財政の指標のタブの設計.md`,
    short: '基金と財政の指標のタブ',
    lane: 'fund',
    from: [`${T}20261128_1415_基金の見込みと財政の指標の調査.md`],
  },
  {
    path: `${T}20261129_2146_いただいたコメント（執行率と財政調整基金の積立）の調査.md`,
    short: 'いただいたコメントを調べる',
    lane: 'fund',
    from: [`${T}20261128_1646_基金と財政の指標のタブの設計.md`],
  },
  {
    path: `${T}20261129_2158_基金のR8試算と予算現額の内訳の設計.md`,
    short: '今年度末の基金の試算',
    lane: 'fund',
    from: [`${T}20261129_2146_いただいたコメント（執行率と財政調整基金の積立）の調査.md`],
  },
  {
    path: `${T}20261204_0418_会計検査院の指摘と基金の設置目的の設計.md`,
    short: '検査院の指摘と基金の目的',
    lane: 'fund',
    from: [`${T}20261128_1646_基金と財政の指標のタブの設計.md`],
  },
];

/** ファイル名の YYYYMMDD_HHMM_ からの日付（YYYY-MM-DD）。ない文書は null */
export function docDate(path: string): string | null {
  const m = path.split('/').pop()!.match(/^(\d{4})(\d{2})(\d{2})_\d{4}_/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** 元の題（ファイル名から日付と拡張子を除いたもの）。箱に乗せたときの説明に出す */
export function docTitle(path: string): string {
  return path
    .split('/')
    .pop()!
    .replace(/^\d{8}_\d{4}_/, '')
    .replace(/\.md$/, '');
}

/** GitHub で読む URL（local-main の docs/local-gov/…） */
export function docUrl(path: string): string {
  return `${localSiteConfig.repositoryUrl}/blob/local-main/docs/local-gov/${path.split('/').map(encodeURIComponent).join('/')}`;
}

const DAY = 24 * 60 * 60 * 1000;

/** 最初の文書の日から何週目か（帯の列）。日付のない文書は null */
export function docWeek(path: string, firstDate: string): number | null {
  const d = docDate(path);
  if (!d) return null;
  return Math.floor((Date.parse(d) - Date.parse(firstDate)) / (7 * DAY));
}

/** 日付のある文書のうち最初の日 */
export function firstDocDate(docs: DocEntry[] = DOCS): string {
  return docs
    .map(d => docDate(d.path))
    .filter((d): d is string => !!d)
    .sort()[0];
}

/** 週の列の見出し（その週の始まりの日。M/D〜） */
export function weekLabel(week: number, firstDate: string): string {
  const d = new Date(Date.parse(firstDate) + week * 7 * DAY);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}〜`;
}
