import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auditsByFund, fundEstimate, fundFlows, fundProfiles, fundRows, fundRulesFor, mergeFlows, niceStep, visibleBreakdown } from '../app/lib/local-gov/funds';
import type { LocalBudgetFile, LocalFiscalFile, LocalFunds, LocalGovIndex, MokuRow, Value } from '../types/local-gov';

test('基金ごとのグラフの目盛りの間隔は 1・2・5 × 10^k で、最大値を 4 本前後で区切る', () => {
  assert.equal(niceStep(749_256_000_000), 200_000_000_000); // 減債基金 7492.56億円 → 2000億円ごと
  assert.equal(niceStep(56_427_000), 10_000_000); // 5642.7万円 → 1000万円ごと（6 本）
  assert.equal(niceStep(4_000), 1_000);
  assert.equal(niceStep(0), 1);
  // 1円より細かくしない（円の表示で「0円・0円・1円」と並んでしまう）
  assert.equal(niceStep(1), 1);
  assert.equal(niceStep(3), 1);
  for (const max of [37, 999, 1_234_567, 9_999_999_999]) {
    const s = niceStep(max);
    const lead = s / 10 ** Math.floor(Math.log10(s));
    assert.ok([1, 2, 5].includes(Math.round(lead)), `${max} → ${s}`);
    assert.ok(max / s >= 2.4 && max / s <= 7, `${max} → ${s} は ${max / s} 本`);
  }
});

const v = (n: number | null): Value => ({ v: n, src: 'ocr' });

function row(id: string, side: 'revenue' | 'expense', moku: string, amount: number | null, items: MokuRow['items'] = undefined): MokuRow {
  const [kan, kou, no] = id.split('/')[2].split('-').map(Number);
  return { id, account: 'general', side, kan: { no: kan, name: '' }, kou: { no: kou, name: '' }, moku: { no, name: moku },
    amount: v(amount), pages: [], ...(items ? { items } : {}) } as MokuRow;
}

const budget = {
  rows: [
    row('general/revenue/12-2-1', 'revenue', '財政調整基金繰入金', 21_899_939_000),
    row('general/revenue/12-1-3', 'revenue', '市町村振興基金特別会計繰入金', 52_018_000),
    row('general/revenue/12-2-9', 'revenue', '県債管理基金繰入金', null),
    row('general/expense/2-1-1', 'expense', '一般管理費', 1, [
      { name: '減債基金積立金', amount: v(259_215_000) },
      { name: '減債基金積立金', amount: v(1_000), parent: 0 },
      { name: '地方公務員災害補償基金負担金', amount: v(5) },
    ]),
    row('general/expense/2-4-4', 'expense', '地域振興費', 1, [{ name: '文化芸術振興基金積立金', amount: v(4_841_361_000) }]),
    // 特別会計としての基金への繰出しは、目でも事項でも積み立てに数える（目のときは事項を重ねて数えない）
    row('general/expense/13-2-1', 'expense', '財政調整基金特別会計繰出金', 100, [{ name: '財政調整基金特別会計繰出金', amount: v(100) }]),
    row('general/expense/13-2-2', 'expense', '特別会計繰出金', 7, [{ name: '市町村振興基金特別会計繰出金', amount: v(7) }]),
    // 親が基金の名前でない事項（「基金積立金」）の内訳は数える
    row('general/expense/2-1-9', 'expense', '財産管理費', 30, [
      { name: '基金積立金', amount: v(30) },
      { name: '公共施設整備基金積立金', amount: v(30), parent: 0 },
      // 数えた事項の内訳の内訳は重ねない（3段）
      { name: '内訳', amount: v(30), parent: 1 },
      { name: '公共施設整備基金積立金', amount: v(30), parent: 2 },
    ]),
    // 子が親より前に並んでいても重ねない
    row('general/expense/2-1-8', 'expense', '財産管理費', 40, [
      { name: '共助社会づくり基金積立金', amount: v(40), parent: 1 },
      { name: '共助社会づくり基金積立金', amount: v(40) },
    ]),
  ],
} as unknown as LocalBudgetFile;

test('fundFlows: 繰入金・特別会計繰入金・積立金を名前で基金に結ぶ。負担金・内訳・読めない額は入れない', () => {
  const { byFund } = fundFlows(budget);
  assert.deepEqual(byFund.get('財政調整基金')?.withdraw.map(x => x.amount), [21_899_939_000]);
  assert.deepEqual(byFund.get('市町村振興基金')?.withdraw.map(x => x.amount), [52_018_000]);
  assert.deepEqual(byFund.get('減債基金')?.deposit.map(x => x.amount), [259_215_000]);
  assert.deepEqual(byFund.get('財政調整基金')?.deposit.map(x => x.amount), [100]);
  assert.deepEqual(byFund.get('市町村振興基金')?.deposit.map(x => x.amount), [7]);
  assert.deepEqual(byFund.get('公共施設整備基金')?.deposit.map(x => x.amount), [30]);
  assert.deepEqual(byFund.get('共助社会づくり基金')?.deposit.map(x => x.amount), [40]);
  assert.equal(byFund.has('地方公務員災害補償基金'), false);
  assert.equal(byFund.has('県債管理基金'), false);
  // 額の読めない取り崩しは額に入れず、読めない印を付ける（0 円として試算しない）
  assert.deepEqual(fundFlows(budget).unknown.get('県債管理基金'), ['県債管理基金繰入金']);
});

test('fundEstimate: 額の読めない出入りがある基金は試算しない', () => {
  const balances = { year: 2025, source: 'r7-kikin', page: 2, items: [{ name: '県債管理基金', end: 1_000 }] };
  const e = fundEstimate({ name: '県債管理基金', deposit: 0, withdraw: 0, unknown: ['県債管理基金繰入金'] }, balances, 2026);
  assert.ok(e.latest && e.estimate === null && /読めない/.test(e.reason ?? ''));
  const rows = fundRows({ items: [{ name: '県債管理基金', kind: 'stock', no: 1, holdings: [], end: 1, after_closing: 1, history: [] }] } as unknown as LocalFunds,
    fundFlows(budget));
  assert.deepEqual(rows.find(r => r.name === '県債管理基金')?.unknown, ['県債管理基金繰入金']);
});

test('fundFlows: 額の読めない事項の下で同じ基金の額を拾えたら、読めないとしない。読めない出入りだけの新設の基金も表に出す', () => {
  const f = { basis: 'initial', accounts: [{ id: 'general', name: '一般会計' }],
    rows: [
      row('general/expense/2-1-7', 'expense', '宿泊税基金積立金', null, [
        { name: '宿泊税基金積立金', amount: v(null) },
        { name: '宿泊税基金積立金', amount: v(100), parent: 0 },
      ]),
      row('general/revenue/12-2-40', 'revenue', '新設基金繰入金', null),
    ] } as unknown as LocalBudgetFile;
  const fl = fundFlows(f);
  assert.deepEqual(fl.byFund.get('宿泊税基金')?.deposit.map(x => x.amount), [100]);
  assert.equal(fl.unknown.has('宿泊税基金'), false);
  const rows = fundRows({ items: [] } as unknown as LocalFunds, fl);
  assert.deepEqual(rows.find(r => r.name === '新設基金')?.unknown, ['新設基金繰入金']);
});

test('fundFlows: 数えない繰出金の事項の下の積立金は、親の額が読めなくても重ねない', () => {
  const f = { basis: 'initial', accounts: [{ id: 'general', name: '一般会計' }],
    rows: [row('general/expense/13-2-9', 'expense', '特別会計繰出金', 100, [
      { name: '財政調整基金特別会計繰出金', amount: v(null) },
      { name: '財政調整基金積立金', amount: v(100), parent: 0 },
    ])] } as unknown as LocalBudgetFile;
  assert.equal(fundFlows(f, fundRulesFor('fukuoka-pref')).byFund.has('財政調整基金'), false);
});

test('fundRows: 年度末現在高の多い順。予算にだけある基金は最後', () => {
  const fund = (name: string, end: number) => ({ name, kind: 'stock', no: 1, holdings: [], end, after_closing: end, history: [] });
  const funds = { items: [fund('財政調整基金', 66_716_408_000), fund('減債基金', 749_255_770_000)] } as unknown as LocalFunds;
  const rows = fundRows(funds, fundFlows(budget));
  assert.deepEqual(rows.slice(0, 2).map(r => r.name), ['減債基金', '財政調整基金']);
  // 県債管理基金は額の読めない繰入金だけ（読めない予定があることを表で示す）
  assert.deepEqual(rows.slice(2).map(r => r.name).sort(), ['県債管理基金', '公共施設整備基金', '共助社会づくり基金', '市町村振興基金', '文化芸術振興基金'].sort());
  assert.equal(rows[1].withdraw, 21_899_939_000);
  const culture = rows.find(r => r.name === '文化芸術振興基金');
  assert.equal(culture?.fund, null);
  assert.equal(culture?.deposit, 4_841_361_000);
});

function srow(account: string, id: string, side: 'revenue' | 'expense', moku: string, amount: number | null, items: MokuRow['items'] = undefined): MokuRow {
  return { ...row(`general/${side}/${id}`, side, moku, amount, items), id: `${account}/${side}/${id}`, account } as MokuRow;
}

const special = {
  basis: 'initial',
  accounts: [{ id: 'general', name: '一般会計' }, { id: 'special:kosai-kanri', name: '公債管理特別会計' },
    { id: 'special:zaisei-chosei-kikin', name: '財政調整基金特別会計' }, { id: 'special:kokumin-kenko-hoken', name: '国民健康保険特別会計' }],
  rows: [
    // R8 当初の形（2026-11-29 に確かめた名前と額）
    srow('special:kosai-kanri', '2-1-1', 'revenue', '減債基金繰入金', 78_831_025_000),
    srow('special:kosai-kanri', '2-1-1', 'expense', '元金', 494_587_882_000, [
      { name: '県債元金償還金', amount: v(369_363_292_000) },
      { name: '県債元金償還金積立金', amount: v(125_224_590_000) },
    ]),
    srow('special:kosai-kanri', '2-1-2', 'expense', '利子', 44_536_401_000, [
      { name: '県債利子償還金', amount: v(37_907_376_000) },
      { name: '県債利子償還金積立金', amount: v(6_629_025_000) },
    ]),
    srow('special:zaisei-chosei-kikin', '1-1-1', 'expense', '積立金', 451_898_000),
    // 会計そのものが基金の特別会計への繰出金は、特別会計の積立金と重なるので数えない
    srow('general', '13-2-1', 'expense', '財政調整基金特別会計繰出金', 100, [{ name: '財政調整基金特別会計繰出金', amount: v(100) }]),
    srow('special:kokumin-kenko-hoken', '6-1-1', 'revenue', '財政安定化基金繰入金', 4_695_000_000),
    srow('special:kokumin-kenko-hoken', '2-1-1', 'expense', '財政安定化基金積立金', 171_312_000),
    // 特別会計の「一般会計繰入金」は基金の取り崩しではない
    srow('special:kosai-kanri', '1-1-1', 'revenue', '一般会計繰入金', 260_149_738_000),
    // 市町村振興基金特別会計の諸収入を一般会計へ移すもの（基金の額は動かない）。福岡県の規則では数えない
    srow('general', '12-1-3', 'revenue', '市町村振興基金特別会計繰入金', 52_018_000),
    // 公共用地先行取得事業特別会計の「積立金」は土地開発基金への積み立て
    srow('special:kokyo-yochi-senko-shutoku', '2-1-1', 'expense', '積立金', 5_415_000),
  ],
} as unknown as LocalBudgetFile;

test('fundFlows: 特別会計の中の基金の出入りを、自治体の規則で基金に結ぶ。会計としての基金への繰出金は重ねない', () => {
  const { byFund } = fundFlows(special, fundRulesFor('fukuoka-pref'));
  assert.deepEqual(byFund.get('減債基金')?.withdraw.map(x => x.amount), [78_831_025_000]);
  assert.deepEqual(byFund.get('減債基金')?.deposit.map(x => x.amount), [125_224_590_000, 6_629_025_000]);
  assert.deepEqual(byFund.get('財政調整基金')?.deposit.map(x => x.amount), [451_898_000]);
  assert.deepEqual(byFund.get('国民健康保険財政安定化基金')?.withdraw.map(x => x.amount), [4_695_000_000]);
  assert.deepEqual(byFund.get('国民健康保険財政安定化基金')?.deposit.map(x => x.amount), [171_312_000]);
  assert.equal(byFund.has('財政安定化基金'), false);
  assert.equal(byFund.has('市町村振興基金'), false);
  assert.deepEqual(byFund.get('土地開発基金')?.deposit.map(x => x.amount), [5_415_000]);
  const ref = byFund.get('減債基金')!.withdraw[0];
  assert.equal(ref.accountName, '公債管理特別会計');
  assert.equal(ref.basis, '当初');
  // 規則がない自治体では、会計としての基金も名前の規則だけで数える（繰出金は積み立て）
  const plain = fundFlows(special).byFund;
  assert.deepEqual(plain.get('財政調整基金')?.deposit.map(x => x.amount), [100]);
  assert.equal(plain.has('減債基金') && plain.get('減債基金')!.deposit.length > 0, false);
});

test('fundFlows: 積み立ての目の額が読めないときは、読めた事項の額を数える', () => {
  const f = { basis: 'initial', accounts: [{ id: 'general', name: '一般会計' }],
    rows: [row('general/expense/2-1-7', 'expense', '宿泊税基金積立金', null, [{ name: '宿泊税基金積立金', amount: v(1_839_000_000) }])] } as unknown as LocalBudgetFile;
  assert.deepEqual(fundFlows(f).byFund.get('宿泊税基金')?.deposit.map(x => x.amount), [1_839_000_000]);
});

test('mergeFlows: 当初と補正の回ごとの出入りを足す（補正の減額は負）', () => {
  const sup = { basis: 'supplementary', supplementary: { round: '9月補正（第3号）', kind: '定例' }, accounts: [{ id: 'general', name: '一般会計' }],
    rows: [row('general/revenue/12-2-1', 'revenue', '財政調整基金繰入金', -5_000_000_000)] } as unknown as LocalBudgetFile;
  const merged = mergeFlows([fundFlows(budget), fundFlows(sup)]);
  const w = merged.byFund.get('財政調整基金')!.withdraw;
  assert.deepEqual(w.map(x => [x.basis, x.amount]), [['当初', 21_899_939_000], ['9月補正（第3号）', -5_000_000_000]]);
});

test('fundEstimate: 最新の年度末 + 積み立て − 取り崩し。数え方の違う基金・載っていない基金・0 円未満は試算しない', () => {
  const balances = { year: 2025, source: 'r7-kikin', page: 2, items: [
    { name: '減債基金', end: 759_872_514_000 },
    { name: '財政調整基金', end: 71_668_655_000, differs: '一般会計への貸付金を含まない' },
    { name: '子育て応援基金', end: 834_405_000 },
  ] };
  const e = fundEstimate({ name: '減債基金', deposit: 132_113_615_000, withdraw: 87_038_605_000 }, balances, 2026);
  assert.deepEqual(e.latest, { year: 2025, end: 759_872_514_000 });
  assert.equal(e.estimate?.end, 759_872_514_000 + 132_113_615_000 - 87_038_605_000);
  assert.equal(e.reason, null);
  const f = fundEstimate({ name: '財政調整基金', deposit: 0, withdraw: 1 }, balances, 2026);
  assert.equal(f.latest, null);
  assert.match(f.reason ?? '', /貸付金/);
  assert.match(fundEstimate({ name: '県営林造成事業振興基金', deposit: 0, withdraw: 0 }, balances, 2026).reason ?? '', /載っていない/);
  const neg = fundEstimate({ name: '子育て応援基金', deposit: 0, withdraw: 900_000_000 }, balances, 2026);
  assert.ok(neg.latest && neg.estimate === null && /0 円未満/.test(neg.reason ?? ''));
  // 予算の年度が最新の年度の次でなければ、実績だけ（読めていないのか年度が違うのかを分けて書く）
  const off = fundEstimate({ name: '減債基金', deposit: 0, withdraw: 0 }, balances, 2027);
  assert.ok(off.latest && off.estimate === null && /令和9年度.*次の年度でない/.test(off.reason ?? ''));
  assert.match(fundEstimate({ name: '減債基金', deposit: 0, withdraw: 0 }, balances, null).reason ?? '', /予算を読み込めていない/);
  assert.match(fundEstimate({ name: '減債基金', deposit: 0, withdraw: 0 }, undefined, 2026).reason ?? '', /取り込んでいない/);
  // 予算の出入りを確かめていない基金（自治体の規則）は、実績だけで試算しない
  const rules = { fundAccounts: {}, aliases: [], noEstimate: { 子育て応援基金: '確かめていない' } };
  const un = fundEstimate({ name: '子育て応援基金', deposit: 0, withdraw: 0 }, balances, 2026, rules);
  assert.ok(un.latest && un.estimate === null && un.reason === '確かめていない');
});

// 公開データ（R8 当初＋補正・R6 の調書・R7 の基金積立状況）で、拾い方と試算が崩れていないか（データがまだなければ飛ばす）
const PREF = path.join(process.cwd(), 'public', 'data', 'local-gov', 'fukuoka-pref');
const readJson = <T,>(name: string) => JSON.parse(fs.readFileSync(path.join(PREF, name), 'utf-8')) as T;
const hasData = fs.existsSync(path.join(PREF, 'index.json'));
test('公開データ: 補正後の出入りで各基金の試算が 0 円以上になり、減債基金に公債管理特別会計の出入りが入る', { skip: hasData ? false : 'データがない' }, () => {
  const index = readJson<LocalGovIndex>('index.json');
  const files = index.datasets.filter(d => d.year === 2026 && d.basis !== 'settlement').map(d => readJson<LocalBudgetFile>(d.file));
  const flows = mergeFlows(files.map(f => fundFlows(f, fundRulesFor('fukuoka-pref'))));
  const settlement = readJson<LocalBudgetFile>('settlement-2024.json');
  const rows = fundRows(settlement.funds!, flows);
  const debt = rows.find(r => r.name === '減債基金')!;
  assert.ok(debt.refs.some(x => x.account === 'special:kosai-kanri' && x.label === '県債元金償還金積立金'));
  assert.ok(debt.withdraw > 78_831_025_000);
  if (!index.fiscal) return;
  const fiscal = readJson<LocalFiscalFile>(index.fiscal);
  if (!fiscal.fund_balances) return;
  const bad = rows
    .map(r => [r.name, fundEstimate(r, fiscal.fund_balances, 2026, fundRulesFor('fukuoka-pref'))] as const)
    // 規則で試算しないと決めた基金（理由を書いたもの）は除く
    .filter(([n, e]) => e.latest && !e.estimate && !fundRulesFor('fukuoka-pref').noEstimate?.[n]);
  assert.deepEqual(bad.map(([n, e]) => `${n}: ${e.reason}`), []);
  // 設置目的: 調書で残高のある基金に目的がある。調書の後に設けた基金（new_funds）は予算の行の名前で結べる
  // （R8 予算で新しく出てくる文化芸術振興基金は、R7 の基金積立状況にまだ載らないので目的がない）。検査・監査の基金は表の行にある
  if (fiscal.fund_balances.purpose_page === undefined) return;
  const profiles = fundProfiles(fiscal.fund_balances);
  assert.deepEqual(rows.filter(r => r.fund && r.fund.end > 0 && !profiles.has(r.name)).map(r => r.name), []);
  const names = new Set(rows.map(r => r.name));
  assert.deepEqual((fiscal.fund_balances.new_funds ?? []).map(n => n.name).filter(n => !names.has(n)), []);
  assert.deepEqual([...auditsByFund(fiscal.audits).keys()].filter(n => !names.has(n)), []);
});

test('検査・監査の内数は、枠（調書の次の年度）と同じ年度で枠の額を超えないときだけ描く', () => {
  const b = { year: 2025, checked: 400, checked_label: 'c', unused: 70, unused_label: 'u' };
  const est = { latest: { year: 2025, end: 700 } };
  assert.equal(visibleBreakdown(b, est, 2024), b);
  assert.equal(visibleBreakdown(b, est, 2023), null); // 枠の年度が調書の次でない（グラフが枠を描かない）
  assert.equal(visibleBreakdown(b, est, null), null);
  assert.equal(visibleBreakdown({ ...b, year: 2024 }, est, 2024), null);
  assert.equal(visibleBreakdown({ ...b, checked: 800 }, est, 2024), null);
  assert.equal(visibleBreakdown(b, { latest: null }, 2024), null);
  assert.equal(visibleBreakdown(undefined, est, 2024), null);
});

test('設置目的は調書の後に設けた基金も予算の名前で引け、検査・監査は基金ごとに指摘を先に並べる', () => {
  const p = fundProfiles({
    year: 2025, source: 's', page: 2,
    items: [{ name: '減債基金', end: 1, purpose: '償還', owner: '総務部 財政課' }, { name: '財政調整基金', end: 1 }],
    new_funds: [{ name: 'ふるさと応援基金', purpose: 'ふるさと納税', owner: '政策企画部 企画総務課' }],
  });
  assert.deepEqual([...p.keys()], ['減債基金', 'ふるさと応援基金']);
  assert.equal(fundProfiles(undefined).size, 0);
  const a = (id: string, finding: boolean, funds: string[]) => ({
    id, body: '監査委員' as const, report: 'r', date: 'd', title: 't', kind: 'k', finding, summary: 's', source: 's', page: 1, funds,
  });
  const m = auditsByFund([a('x', false, ['A', 'B']), a('y', true, ['A'])]);
  assert.deepEqual(m.get('A')!.map(x => x.id), ['y', 'x']);
  assert.deepEqual(m.get('B')!.map(x => x.id), ['x']);
});
