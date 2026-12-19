#!/usr/bin/env python3
"""旗艦数字の自動一致チェック（2026-12-19、命令11で新設）。

正本 data/stats.json と、index.html / dashboard.html の表示値を突き合わせる。
使い方: python3 check_stats_consistency.py
- 一致: OK を表示し終了コード 0
- 不一致: NG の行を表示し終了コード 1（公開前に必ず解消する）
数字を取り直したら stats.json を更新し、両ページの表示を同じ値へ直してから実行する。
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def to_text(path: Path) -> str:
    html = path.read_text(encoding="utf-8")
    text = re.sub(r"<script.*?</script>|<style.*?</style>", "", html, flags=re.S)
    text = re.sub(r"<[^>]+>", "|", text)
    text = re.sub(r"\|+", "|", text)
    return re.sub(r"\s+", " ", text)


def find1(text: str, pattern: str):
    m = re.search(pattern, text)
    return int(m.group(1)) if m else None


def main() -> int:
    stats = json.loads((ROOT / "data" / "stats.json").read_text(encoding="utf-8"))
    top = to_text(ROOT / "index.html")
    dash = to_text(ROOT / "dashboard.html")

    checks = [
        ("訪問セッション（旗艦） index", find1(top, r"訪問セッション\|(\d+)\|"), stats["sessions_flagship"]["value"]),
        ("訪問セッション（旗艦） dashboard", find1(dash, r"SESSIONS\|(\d+)\|"), stats["sessions_flagship"]["value"]),
        ("AI引用 index", find1(top, r"AI CITATIONS\|(\d+)\|"), stats["ai_citations"]["value"]),
        ("トレンド予報 index", find1(top, r"FORECASTS\|(\d+)\|"), stats["forecasts"]["value"]),
        ("トレンド予報 dashboard", find1(dash, r"予報 (\d+)件／逆引き"), stats["forecasts"]["value"]),
        ("逆引き dashboard", find1(dash, r"逆引き (\d+)件／困りごと"), stats["reverse"]["value"]),
        ("困りごと dashboard", find1(dash, r"困りごと (\d+)件"), stats["problems"]["value"]),
    ]
    ng = 0
    for name, actual, expected in checks:
        if actual == expected:
            print(f"OK   {name}: {actual}")
        else:
            ng += 1
            print(f"NG   {name}: 表示={actual} 正本={expected}")
    print(f"--- {len(checks) - ng}/{len(checks)} 一致（正本の更新日 {stats['updated']}）")
    return 1 if ng else 0


if __name__ == "__main__":
    sys.exit(main())
