import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DOCS, DOC_LANES, docDate, docTitle, docUrl, docWeek, firstDocDate, weekLabel } from '../app/lib/local-gov/doc-map';
import { VIEWS, buildSourceMap, sourceInGroup, type ViewOrigin } from '../app/lib/local-gov/source-map';
import { SOURCE_USES, type LocalGovIndex, type SourceDocument } from '../types/local-gov';

const DOCS_DIR = path.join(__dirname, '..', 'docs', 'local-gov');

function mdFiles(dir: string, base = ''): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return mdFiles(path.join(dir, e.name), rel);
    return e.name.endsWith('.md') ? [rel] : [];
  });
}

test('関連図の設計書の一覧: docs/local-gov/ の .md がすべて入っていて、ないファイルはない', () => {
  const files = mdFiles(DOCS_DIR).sort();
  const listed = DOCS.map(d => d.path).sort();
  assert.deepEqual(
    files.filter(f => !listed.includes(f)),
    [],
    'docs/local-gov/ に足した設計書を app/lib/local-gov/doc-map.ts の DOCS にも足す',
  );
  assert.deepEqual(listed.filter(f => !files.includes(f)), [], 'DOCS にあるのにファイルがない');
  assert.equal(new Set(listed).size, listed.length, 'DOCS に同じ文書が2回ある');
});

test('関連図の設計書の一覧: 日付のある文書は帯を持ち、日付のない文書は持たない。元にした文書は一覧にあり、日付が前', () => {
  const byPath = new Map(DOCS.map(d => [d.path, d]));
  for (const d of DOCS) {
    const date = docDate(d.path);
    assert.equal(!!d.lane, !!date, `${d.path}: 帯は日付のある文書だけ`);
    if (d.lane) assert.ok(DOC_LANES.some(l => l.id === d.lane), `${d.path}: 帯 ${d.lane}`);
    assert.ok(d.short.length > 0 && d.short.length <= 16, `${d.path}: 短い名前は16字まで（箱に収める）`);
    for (const f of d.from ?? []) {
      assert.ok(byPath.has(f), `${d.path}: 元にした ${f} が一覧にない`);
      const fd = docDate(f);
      assert.ok(fd && date && fd <= date, `${d.path}: 元にした ${f} の日付が後`);
    }
  }
});

test('設計書の日付・題・URL・週', () => {
  assert.equal(docDate('tasks/20261106_0111_地方版予算ビュー全体計画.md'), '2026-11-06');
  assert.equal(docDate('fukuoka/README.md'), null);
  assert.equal(docTitle('tasks/20261106_0111_地方版予算ビュー全体計画.md'), '地方版予算ビュー全体計画');
  assert.equal(
    docUrl('knowhow/テストと回帰の運用.md'),
    'https://github.com/bakumon1107/yosan-view-fukuoka-pref/blob/local-main/docs/local-gov/knowhow/' +
      encodeURIComponent('テストと回帰の運用.md'),
  );
  const first = firstDocDate();
  assert.equal(first, '2026-11-06');
  assert.equal(docWeek('tasks/20261106_0111_x.md', first), 0);
  assert.equal(docWeek('tasks/20261112_0000_x.md', first), 0);
  assert.equal(docWeek('tasks/20261113_0000_x.md', first), 1);
  assert.equal(docWeek('tasks/20261127_1752_x.md', first), 3);
  assert.equal(docWeek('README.md', first), null);
  assert.equal(weekLabel(0, first), '11/6〜');
  assert.equal(weekLabel(3, first), '11/27〜');
});

const src = (id: string, use?: SourceDocument['use']): SourceDocument => ({
  id,
  title: id,
  url: `https://example.com/${id}.pdf`,
  sha256: '0',
  retrieved: '2026-11-06',
  ...(use ? { use } : {}),
});

test('関連図の上段: まとまりごとに数え、資料のないまとまりと、つながらない作り方・画面は出さない', () => {
  const m = buildSourceMap([src('a', ['initial']), src('b', ['initial']), src('c', ['settlement', 'names'])]);
  assert.ok(m);
  assert.deepEqual(
    m.groups.map(g => [g.use, g.count]),
    [
      ['initial', 2],
      ['settlement', 1],
      ['names', 1],
    ],
  );
  assert.deepEqual(m.methods.map(x => x.id), ['ocr', 'text', 'names']);
  assert.deepEqual(m.views.map(x => x.id), ['initial', 'latest', 'settlement', 'simple']);
  // 作り方 → 画面のつながりは、通るまとまりを持つ
  const textToSettlement = m.outLinks.find(l => l.method === 'text' && l.view === 'settlement');
  assert.deepEqual(textToSettlement?.uses, ['settlement']);
  const namesToInitial = m.outLinks.find(l => l.method === 'names' && l.view === 'initial');
  assert.deepEqual(namesToInitial?.uses, ['names']);
  // かんたんの図は決算の資料からもつながる（補正後・決算にもかんたんの図がある）
  assert.ok(m.outLinks.some(l => l.view === 'simple' && l.uses.includes('settlement')));
  assert.equal(sourceInGroup(src('c', ['settlement', 'names']), 'names'), true);
  assert.equal(sourceInGroup(src('d'), 'names'), false);
});

test('関連図の上段: 画面の箱の行き先は来た見方の年度・基準を引き継ぐ', () => {
  const href = (id: string, from: ViewOrigin) => VIEWS.find(v => v.id === id)!.href('fukuoka-pref', from);
  const settle: ViewOrigin = { basis: 'settlement', year: 2024 };
  // 来た見方と同じ基準の図は年度を付ける。別の基準の図は付けない（その基準の最新の年度を開く）
  assert.equal(href('settlement', settle), '/local/fukuoka-pref?basis=settlement&year=2024');
  assert.equal(href('initial', settle), '/local/fukuoka-pref?basis=initial');
  // かんたんの図は来た見方の基準と年度で開く
  assert.equal(href('simple', settle), '/local/fukuoka-pref?basis=settlement&year=2024&mode=simple');
  assert.equal(href('simple', { basis: 'latest', year: 2026 }), '/local/fukuoka-pref?basis=latest&year=2026&mode=simple');
  assert.equal(href('indicators', settle), '/local/fukuoka-pref/funds#indicators');
  // 当初と補正後は同じ年度の予算なので、互いに年度を引き継ぐ
  const initial: ViewOrigin = { basis: 'initial', year: 2025, supplementYears: [2025] };
  assert.equal(href('latest', initial), '/local/fukuoka-pref?basis=latest&year=2025');
  // その年度に補正がなければ、補正後の図へは年度を付けない
  assert.equal(href('latest', { basis: 'initial', year: 2027, supplementYears: [2026] }), '/local/fukuoka-pref?basis=latest');
  assert.equal(href('initial', { basis: 'latest', year: 2025 }), '/local/fukuoka-pref?basis=initial&year=2025');
  assert.equal(href('settlement', initial), '/local/fukuoka-pref?basis=settlement');
});

test('関連図の上段: データのない基準の図（補正後・決算）へは線を引かない', () => {
  const sources = [src('a', ['initial']), src('b', ['names'])];
  const m = buildSourceMap(sources, new Set(['initial']));
  assert.ok(m);
  assert.deepEqual(m.views.map(v => v.id), ['initial', 'simple']);
  // 基準を渡さなければ、これまでどおりすべての図へつなぐ
  // （名前の裏付けの資料は決算にはつながらない。決算の書き出しは名前の全文検索を使わない）
  assert.deepEqual(buildSourceMap(sources)!.views.map(v => v.id), ['initial', 'latest', 'simple']);
});

test('関連図の上段: 使い道のない資料だけなら出さない', () => {
  assert.equal(buildSourceMap([src('a'), src('b')]), null);
  assert.equal(buildSourceMap([]), null);
});

test('関連図の上段: 福岡県の公開データはすべての資料が使い道を持ち、すべてのまとまりが出る', () => {
  const file = path.join(__dirname, '..', 'public', 'data', 'local-gov', 'fukuoka-pref', 'index.json');
  const index = JSON.parse(fs.readFileSync(file, 'utf-8')) as LocalGovIndex;
  for (const s of index.sources) {
    assert.ok(s.use && s.use.length > 0, `${s.id}: use がない`);
    for (const u of s.use) assert.ok(SOURCE_USES.includes(u), `${s.id}: 知らない use ${u}`);
  }
  const m = buildSourceMap(index.sources);
  assert.ok(m);
  assert.deepEqual(m.groups.map(g => g.use), [...SOURCE_USES]);
  assert.equal(m.views.length, 6);
  // 基金の資料は財産に関する調書と基金積立状況だけ（監査委員の基金の意見書は監査・検査）
  assert.equal(m.groups.find(g => g.use === 'fund')?.count, 21);
  assert.ok(!index.sources.find(s => s.id === 'r7-kansa-kikin')?.use?.includes('fund'));
});
