"""福岡県「歳入歳出決算事項別明細書」（テキスト PDF）から、歳出の目ごとの予算現額の内訳を抽出する。
設計: docs/local-gov/tasks/20261129_2158_基金のR8試算と予算現額の内訳の設計.md 3章

使い方:
    python3 -P scripts/local-gov/fukuoka-pref/extract_kessan_budget_parts.py <事項別明細書.pdf> <kessan-setsu.json> > kessan-budget-parts.json

内訳の列（目の行の左側。R6 で確認）:
- 一般会計: 当初予算額・補正予算額・継続費及び繰越事業費繰越額・予備費支出及び流用増減額・計（5列）
- 特別会計: 上の4列に弾力条項適用額が加わる（6列。計は最後）
列の右端は 37.5pt 間隔で、計の列の右端は一般会計 317.3（1層だけのページは 294.3）、特別会計 398.6（見開きの右のページは 408.3）。

PDF の癖（R6 で確認）:
- 数字が2つの層で 22.97pt ずらして描かれ、特別会計のページは2つの層の色も同じ（色で層を選べない）。
  1つの層の数字は隙間なく続く（前の字の左端 = 次の字の右端。差 0.02pt 以内）が、もう1つの層の字は 0.16pt ずれるので、
  列の右端から差 0.08pt 以内の字だけをたどって、1つの層だけを読む
- 数字の一部は文字コードなし（(cid:N)。N − 19 が数字。extract_kessan_setsu.digit_of）
- 負の額は数字の左に「▲」が付く（文字コードなしの字で描かれるページもある）

目の行の見つけ方: 節の抽出の出力（kessan-setsu.json）の目の順に、その目のページと前のページの行から、
「内訳の和 = 計 = 予算現額」の行を文書の順に探す（前の目で見つけた行より後ろから探す）。
項・款に予算のある目が1つだけなら、項・款の行は目の行と同じ額・同じ内訳なので、見つけた行から目の行まで読み進める。
行の科目名は文字コードのない字（(cid:N)）で描かれていて読めないので、行の種類は名前でなく項・款の目の数で決める。

確かめ（FAIL で終了コード 1。失敗しても JSON は書き、fails に入れる）:
- すべての目（予算現額が 0 でないもの）に内訳が見つかる
- 内訳の和 = 計 = 節の抽出の予算現額（款項目別明細表の予算現額と照合済み）
- 会計ごとに、予備費支出及び流用増減額の計 = 0（会計の中の付け替え）
"""
import json
import os
import sys
from collections import Counter

import pdfplumber

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract_kessan_setsu import digit_of  # noqa: E402

PITCH = 37.5
# 計の列の右端の候補と列の数（一般会計 5列・特別会計 6列。特別会計は見開きの左右で 9.7pt ずれる）。
# 一般会計で2層で描かれていないページ（R6 p.55・p.156）は、もう1つの層の位置（23pt 左。計 294.3）だけにある
LAYOUTS = [(317.3, 5), (294.3, 5), (398.6, 6), (408.3, 6)]
NAMES = {5: ["initial", "supplementary", "carried_in", "reserve_and_transfer", "total"],
         6: ["initial", "supplementary", "carried_in", "reserve_and_transfer", "elastic", "total"]}
EDGE_TOL = 0.6     # 列の右端と数字の右端の差
CHAIN_TOL = 0.08   # 同じ層の隣の字（前の字の左端 = 次の字の右端）
MINUS = {"▲", "△"}


def row_chars(page) -> list[list[dict]]:
    """ページの字を行（top を 2pt に丸めた値）ごとに分ける。上から順"""
    rows: dict[int, list] = {}
    for c in page.chars:
        rows.setdefault(round(c["top"] / 2) * 2, []).append(c)
    return [cs for _, cs in sorted(rows.items())]


def read_number(cs: list[dict], edge: float) -> int | None:
    """右端が edge の列の数（1つの層だけ）。なければ None"""
    digits = [(c, digit_of(c["text"])) for c in cs]
    digits = [(c, d) for c, d in digits if d is not None]
    start = [x for x in digits if abs(x[0]["x1"] - edge) < EDGE_TOL]
    if not start:
        return None
    cur, d = min(start, key=lambda x: abs(x[0]["x1"] - edge))
    out = [d]
    while True:
        prev = [x for x in digits if abs(x[0]["x1"] - cur["x0"]) < CHAIN_TOL]
        if not prev:
            break
        cur, d = min(prev, key=lambda x: abs(x[0]["x1"] - cur["x0"]))
        out.append(d)
    value = int("".join(reversed(out)))
    # 負の額: 数字の左に隙間なく「▲」。ページによっては文字コードなしの字（(cid:1720) など。数字でないもの）で描かれる
    # （R6 p.255 軽油引取税交付金の流用 ▲29,047,000）。読み違えても内訳の和 = 計の確かめで落ちる
    def is_minus(c):
        return c["text"] in MINUS or (c["text"].startswith("(cid:") and digit_of(c["text"]) is None)
    if any(is_minus(c) and abs(c["x1"] - cur["x0"]) < CHAIN_TOL for c in cs):
        value = -value
    return value


def parse_row(cs: list[dict]) -> dict | None:
    """目の行（内訳の列の和 = 計の行）なら内訳の dict。そうでなければ None"""
    for total_edge, n in LAYOUTS:
        vals = [read_number(cs, total_edge - PITCH * (n - 1 - k)) for k in range(n)]
        if any(v is None for v in vals):
            continue
        if sum(vals[:-1]) == vals[-1]:
            return dict(zip(NAMES[n], vals))
    return None


def zero_with_parts(parts: dict) -> bool:
    """計 0 で内訳が 0 でない行（予算現額 0 の目で、補正と流用が打ち消し合うなど）。項の行の内訳を目の行と違うものにする"""
    return parts["total"] == 0 and any(v != 0 for k, v in parts.items() if k != "total")


def find_parts(pages_rows: dict[int, list], setsu_moku: list[dict]) -> tuple[list[dict], list[str]]:
    """節の抽出の目の順に、内訳の行を探す。pages_rows: ページ番号（1から）→ 行の字のリスト"""
    out, fails = [], []
    cursor = (0, -1)   # 前の目で見つけた行（ページ, 行の番号）。これより後ろから探す
    # 行の内訳は一度だけ読む（目ごとに同じ2ページの行を読み直すと、目の数だけ遅くなる）
    cache: dict[tuple[int, int], dict | None] = {}

    def parsed(p: int, i: int, cs: list[dict]) -> dict | None:
        if (p, i) not in cache:
            cache[(p, i)] = parse_row(cs)
        return cache[(p, i)]

    # 項・款ごとの、予算のある目の数（1つなら、項・款の行が目の行と同じ額・同じ内訳になる）
    sole_kou: Counter = Counter()
    sole_kan: Counter = Counter()
    for m in setsu_moku:
        if m["予算現額"]:
            acc = m.get("会計", "一般会計")
            sole_kou[(acc, m["款"], m["項"])] += 1
            sole_kan[(acc, m["款"])] += 1
    for m in setsu_moku:
        where = f"{m.get('会計', '一般会計')} {m['款']}-{m['項']}-{m['目']} {m['目名']}"
        if not m["予算現額"]:
            continue
        # 探す範囲（前の目の行より後ろ・その目のページと前のページ）の、内訳の読める行
        rows = [(p, i, parts) for p in (m["pdf_page"] - 1, m["pdf_page"]) for i, cs in enumerate(pages_rows.get(p, []))
                if (p, i) > cursor and (parts := parsed(p, i, cs))]
        cands = [r for r in rows if r[2]["total"] == m["予算現額"]]
        if not cands:
            fails.append(f"{where}: 予算現額 {m['予算現額']:,} の内訳の行がない（p.{m['pdf_page'] - 1}〜{m['pdf_page']}）")
            continue
        found = cands[0]
        # 見つけた行のすぐ後の行が同じ額で内訳が違えば、どちらが目の行か決められない（項に予算 0 の目があり、その目の内訳が
        # 0 でないと、項の行は目の行と同じ額で内訳だけ違う。例: 項 [150, ▲50] → 目 A [100, 0]・目 B [50, ▲50]）。推測で選ばない
        k0 = rows.index(found)
        if k0 + 1 < len(rows) and rows[k0 + 1][2]["total"] == found[2]["total"] and rows[k0 + 1][2] != found[2]:
            fails.append(f"{where}: 同じ額 {m['予算現額']:,} で内訳の違う行が続く（p.{found[0]} {found[2]} / p.{rows[k0 + 1][0]} {rows[k0 + 1][2]}）")
            continue
        # 予算現額 0 で内訳が 0 でない目（計 0 の行。例: 補正 50・流用 ▲50）があると、その目が先に並んでいても
        # （項 [150, ▲50] → 目 B [50, ▲50]（計 0）→ 目 A [100, 0]）、項の行は目の行と同じ額で内訳が違う。
        # 節の抽出（kessan-setsu.json）は予算現額・支出済額とも 0 の目を出さないので、目の一覧ではなく PDF の行で見る:
        # 探す範囲にそういう行があり、同じ額の候補の内訳が1つにそろわなければ推測で選ばない
        # （最初の2つだけでなく全部を比べる。款と項の行がどちらも同じ内訳で目の行だけ違う並びもある）
        kinds = {tuple(sorted(c[2].items())) for c in cands}
        if len(kinds) > 1 and any(zero_with_parts(r[2]) for r in rows):
            fails.append(f"{where}: 計 0 で内訳のある行が範囲にあり、同じ額 {m['予算現額']:,} の行の内訳が {len(kinds)} 通りある（"
                         + "・".join(f"p.{c[0]} {c[2]}" for c in cands) + "）")
            continue
        # 項（款）に予算のある目が1つだけなら、項（款）の行は目の行と同じ額・同じ内訳で、目の行の前に並ぶ。
        # 見つけた行がその項（款）の行でも目の行まで読み進める（残すと、次の目を探すときにこの目の行を拾ってしまう）。
        # 読み進めるのは、すぐ後に続く同じ内訳の行を、項・款の分の数まで（同じ内訳の別の目を読み飛ばさない）
        acc = m.get("会計", "一般会計")
        extra = (sole_kou[(acc, m["款"], m["項"])] == 1) + (sole_kan[(acc, m["款"])] == 1)
        k = rows.index(found)
        while extra > 0 and k + 1 < len(rows) and rows[k + 1][2] == found[2]:
            k += 1
            extra -= 1
        cursor = (rows[k][0], rows[k][1])
        e = {k: m[k] for k in ("款", "項", "目", "目名")}
        if "会計" in m:
            e["会計"] = m["会計"]
        out.append({**e, **found[2], "pdf_page": found[0]})
    return out, fails


def main():
    pdf_path, setsu_path = sys.argv[1], sys.argv[2]
    with open(setsu_path, encoding="utf-8") as f:
        setsu = json.load(f)
    moku = setsu["目"]
    need = {p for m in moku for p in (m["pdf_page"] - 1, m["pdf_page"])}
    # 目のページの間のページもすべて読む（節の抽出に出ない目＝予算現額・支出済額とも 0 の目の行も数えるため）
    span = range(min(need), max(need) + 1) if need else range(0)
    with pdfplumber.open(pdf_path) as pdf:
        pages_rows = {p: row_chars(pdf.pages[p - 1]) for p in span if 1 <= p <= len(pdf.pages)}
    parts, fails = find_parts(pages_rows, moku)
    # 計 0 で内訳が 0 でない行（予算現額 0 の目）の数。あれば項の行と目の行の内訳がずれうる（find_parts が範囲ごとに確かめる）
    zero_rows = [p for p, rs in pages_rows.items() for cs in rs if (x := parse_row(cs)) and zero_with_parts(x)]
    # 予備費の充用と流用は会計の中の付け替えなので、会計ごとの「予備費支出及び流用増減額」の計は 0（R6 で一般会計・特別会計とも 0）。
    # 0 でなければ、どこかの目の符号（▲）か桁を読み違えている
    by_account: dict[str, int] = {}
    for x in parts:
        by_account[x.get("会計", "一般会計")] = by_account.get(x.get("会計", "一般会計"), 0) + x["reserve_and_transfer"]
    for acc, s in by_account.items():
        if s != 0:
            fails.append(f"{acc}: 予備費支出及び流用増減額の計が 0 でない（{s:,}）")
    json.dump({"unit": "円", "目": parts, "fails": fails}, sys.stdout, ensure_ascii=False, indent=1)
    sys.stdout.write("\n")
    target = sum(1 for m in moku if m["予算現額"])
    general = [x for x in parts if "会計" not in x]
    special = [x for x in parts if "会計" in x]
    print(f"内訳 {len(parts)}/{target} 目（一般会計 {len(general)}・特別会計 {len(special)}）", file=sys.stderr)
    print(f"計 0 で内訳のある行: {len(zero_rows)}（p.{min(span, default=0)}〜{max(span, default=0)} を読んだ"
          + (f"。p.{sorted(set(zero_rows))}" if zero_rows else "") + "）", file=sys.stderr)
    for label, xs in (("一般会計", general), ("特別会計", special)):
        if xs:
            s = {k: sum(x.get(k, 0) for x in xs) for k in ("initial", "supplementary", "carried_in", "reserve_and_transfer", "elastic", "total")}
            print(f"{label}: 当初 {s['initial']:,}・補正 {s['supplementary']:,}・繰越 {s['carried_in']:,}・"
                  f"予備費と流用 {s['reserve_and_transfer']:,}・弾力条項 {s['elastic']:,}・計 {s['total']:,}", file=sys.stderr)
    for f_ in fails:
        print(f"FAIL {f_}", file=sys.stderr)
    print(f"FAIL={len(fails)}", file=sys.stderr)
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
