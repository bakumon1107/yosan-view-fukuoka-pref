"""予算現額の内訳の抽出（extract_kessan_budget_parts.py）の単体テスト。
目の行の字を小さく再現する（R6 の決算事項別明細書で実際に起きた形: 2つの層が 22.97pt ずれて重なる・負の額の印が文字コードなし）"""
from conftest import load

bp = load("extract_kessan_budget_parts.py", "extract_kessan_budget_parts")

W = 2.567          # 数字1字の幅（R6 実測）
SHIFT = 22.97      # もう1つの層のずれ


def num(value: str, right: float) -> list[dict]:
    """右端が right の数字の字（1つの層）"""
    out = []
    x1 = right
    for ch in reversed(value):
        out.append({"text": ch, "x0": x1 - W, "x1": x1})
        x1 -= W
    return out


def row(values: list[str], total_edge: float, two_layers: bool = True) -> list[dict]:
    """内訳の列（左から）と計の行。two_layers なら、22.97pt 左にもう1つの層を重ねる"""
    n = len(values)
    cs = []
    for k, v in enumerate(values):
        cs += num(v, total_edge - bp.PITCH * (n - 1 - k))
    if two_layers:
        cs += [{**c, "x0": c["x0"] - SHIFT, "x1": c["x1"] - SHIFT} for c in list(cs)]
    return cs


def test_general_row_with_two_layers():
    cs = row(["776148000", "2586687000", "2666070000", "0", "6028905000"], 317.3)
    assert bp.parse_row(cs) == {"initial": 776148000, "supplementary": 2586687000, "carried_in": 2666070000,
                                "reserve_and_transfer": 0, "total": 6028905000}


def test_negative_with_a_cid_mark():
    # R6 p.255 軽油引取税交付金: 流用 ▲29,047,000 の「▲」が文字コードなしの字
    cs = row(["11311692000", "150297000", "0", "29047000", "11432942000"], 317.3, two_layers=False)
    first = min((c for c in cs if c["x1"] <= 279.7 + 0.1 and c["x1"] > 250), key=lambda c: c["x0"])
    cs.append({"text": "(cid:1720)", "x0": first["x0"] - 4.5, "x1": first["x0"]})
    assert bp.parse_row(cs)["reserve_and_transfer"] == -29047000


def test_special_row_has_six_columns_and_single_layer_page():
    cs = row(["6701285000", "21893000", "0", "0", "0", "6723178000"], 398.6)
    p = bp.parse_row(cs)
    assert p["initial"] == 6701285000 and p["supplementary"] == 21893000 and p["elastic"] == 0
    # 一般会計で1層だけのページ（計の右端 294.3）
    cs = row(["2148308000", "49758000", "0", "20374000", "2218440000"], 294.3, two_layers=False)
    assert bp.parse_row(cs)["reserve_and_transfer"] == 20374000


def test_row_that_does_not_add_up_is_not_a_moku_row():
    assert bp.parse_row(row(["100", "1", "0", "0", "102"], 317.3)) is None


def test_find_parts_in_document_order_and_fails_when_missing():
    rows = {10: [row(["100", "0", "0", "0", "100"], 317.3), row(["100", "0", "0", "0", "100"], 317.3)],
            11: [row(["50", "10", "0", "0", "60"], 317.3)]}
    moku = [{"款": 1, "項": 1, "目": 1, "目名": "甲", "予算現額": 100, "pdf_page": 10},
            {"款": 1, "項": 1, "目": 2, "目名": "乙", "予算現額": 100, "pdf_page": 10},
            {"款": 1, "項": 2, "目": 1, "目名": "丙", "予算現額": 60, "pdf_page": 11},
            {"款": 1, "項": 2, "目": 2, "目名": "丁", "予算現額": 70, "pdf_page": 11}]
    parts, fails = bp.find_parts(rows, moku)
    # 同じ額の目が並んでも、前の目で見つけた行より後ろから探す
    assert [(p["目名"], p["pdf_page"]) for p in parts] == [("甲", 10), ("乙", 10), ("丙", 11)]
    assert len(fails) == 1 and "丁" in fails[0]


def test_find_parts_skips_the_kou_row_of_a_sole_moku():
    """項に目が1つだけなら、項の行は目の行と同じ。項 A の行を目 A の行として拾っても、目 A の行まで読み進め、
    目 B が目 A の行（同じ額・違う内訳）を拾わない（CodeRabbit の指摘の形）"""
    rows = {10: [row(["100", "0", "0", "0", "100"], 317.3), row(["100", "0", "0", "0", "100"], 317.3),
                 row(["80", "20", "0", "0", "100"], 317.3), row(["80", "20", "0", "0", "100"], 317.3)]}
    moku = [{"款": 1, "項": 1, "目": 1, "目名": "A", "予算現額": 100, "pdf_page": 10},
            {"款": 1, "項": 2, "目": 1, "目名": "B", "予算現額": 100, "pdf_page": 10}]
    parts, fails = bp.find_parts(rows, moku)
    assert fails == []
    assert [(p["目名"], p["supplementary"]) for p in parts] == [("A", 0), ("B", 20)]


def test_find_parts_fails_when_kou_row_has_same_total_but_other_parts():
    """項に予算 0 で内訳が 0 でない目があると、項の行は目の行と同じ額で内訳が違う（CodeRabbit の再指摘の形）。推測で選ばずに FAIL"""
    rows = {10: [row(["150", "▲50", "0", "0", "100"], 317.3), row(["100", "0", "0", "0", "100"], 317.3),
                 row(["50", "▲50", "0", "0", "0"], 317.3)]}
    moku = [{"款": 1, "項": 1, "目": 1, "目名": "A", "予算現額": 100, "pdf_page": 10},
            {"款": 1, "項": 1, "目": 2, "目名": "B", "予算現額": 0, "pdf_page": 10}]
    parts, fails = bp.find_parts(rows, moku)
    assert parts == [] and len(fails) == 1 and "内訳の違う行が続く" in fails[0]


def test_find_parts_fails_when_zero_moku_comes_first():
    """予算 0 の目が対象の目より先に並ぶ形（CodeRabbit の再々指摘）。項の行と目の行が隣り合わなくても、推測で選ばずに FAIL"""
    rows = {10: [row(["150", "▲50", "0", "0", "100"], 317.3), row(["50", "▲50", "0", "0", "0"], 317.3),
                 row(["100", "0", "0", "0", "100"], 317.3)]}
    moku = [{"款": 1, "項": 1, "目": 1, "目名": "B", "予算現額": 0, "pdf_page": 10},
            {"款": 1, "項": 1, "目": 2, "目名": "A", "予算現額": 100, "pdf_page": 10}]
    parts, fails = bp.find_parts(rows, moku)
    assert parts == [] and len(fails) == 1 and "計 0 で内訳のある行" in fails[0]
    # 節の抽出に予算 0 の目が出ない（予算現額・支出済額とも 0 の目は除かれる）実際の入力経路でも、PDF の行で見つける
    parts, fails = bp.find_parts(rows, moku[1:])
    assert parts == [] and len(fails) == 1 and "計 0 で内訳のある行" in fails[0]
    # 款と項の行が同じ内訳で、その下に計 0 の目と対象の目が並ぶ形（CodeRabbit の指摘）。最初の2つが同じでも FAIL
    rows2 = {10: [row(["150", "▲50", "0", "0", "100"], 317.3), row(["150", "▲50", "0", "0", "100"], 317.3),
                  row(["50", "▲50", "0", "0", "0"], 317.3), row(["100", "0", "0", "0", "100"], 317.3)]}
    parts, fails = bp.find_parts(rows2, [{"款": 1, "項": 1, "目": 2, "目名": "B", "予算現額": 100, "pdf_page": 10}])
    assert parts == [] and len(fails) == 1 and "2 通り" in fails[0]
    assert bp.zero_with_parts({"initial": 50, "supplementary": -50, "total": 0})
    assert not bp.zero_with_parts({"initial": 0, "supplementary": 0, "total": 0})
