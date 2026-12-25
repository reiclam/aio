#!/usr/bin/env python3
"""公開ゲート: 全HTMLページの必須タグを全数チェックする。

公開前に必ず実行し、NGが1件でもあれば公開完了と言わない。
チェック項目（2026-12-11 藤井さんの指摘で新設）:
  - og:image（サムネイル）
  - og:title
  - GA4タグ（googletagmanager）
  - meta description
  - canonical
  - トップページへのリンク（左上ロゴの行き先。2026-12-12 藤井さんの指摘で追加）
使い方: python3 publish_check.py [対象ディレクトリ]
検査対象は clone 現行ファイルである（旧スナップショットは対象外）。
  - JSON-LD構文（script type="application/ld+json" 全件が json.loads を通ること。2026-12-25 AIO監-53で追加）
"""
import json
import os
import re
import sys

CHECKS = [
    ("og:image", "og:image"),
    ("og:title", "og:title"),
    ("GA4", "googletagmanager"),
    ("description", 'name="description"'),
    ("canonical", 'rel="canonical"'),
]


def main() -> int:
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    failures = []
    total = 0
    for dirpath, dirnames, filenames in os.walk(root):
        if ".git" in dirpath:
            continue
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for fn in sorted(filenames):
            if not fn.endswith(".html"):
                continue
            total += 1
            path = os.path.join(dirpath, fn)
            with open(path, encoding="utf-8", errors="ignore") as f:
                content = f.read()
            missing = [name for name, needle in CHECKS if needle not in content]
            for block in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', content, re.S):
                try:
                    json.loads(block)
                except Exception:
                    missing.append("jsonld-syntax")
                    break
            home_links = ('href="https://reiclam.com/aio/"', 'href="https://reiclam.com/aio/yohou/"',
                          'href="https://reiclam.com/aio/ai-native/"', 'href="index.html"', 'href="../"')
            if not any(h in content for h in home_links):
                missing.append("toplink")
            if missing:
                failures.append((os.path.relpath(path, root), missing))
    print(f"checked: {total} pages")
    if failures:
        print(f"FAIL: {len(failures)} pages missing required tags")
        for path, missing in failures:
            print(f"  {path}: {', '.join(missing)}")
        return 1
    print("OK: all pages pass the publish gate")
    return 0


if __name__ == "__main__":
    sys.exit(main())
