#!/usr/bin/env python3
from pathlib import Path
import re, sys

ROOT=Path(__file__).resolve().parents[1]
text_ext={".md",".txt",".js",".json",".html",".css",".yml",".yaml",".ps1",".sha256"}
fail=[]
for p in ROOT.rglob("*"):
    if not p.is_file() or ".git" in p.parts or ".local" in p.parts or p.suffix.lower() not in text_ext:
        continue
    s=p.read_text(encoding="utf-8",errors="ignore")
    if re.search(r"zpd",s,re.I):
        fail.append(f"SUPERSEDED_NAME:{p.relative_to(ROOT)}")

app=(ROOT/"app.js").read_text(encoding="utf-8")
if 'const STORAGE_KEY="hide_seek_state";' not in app and 'const BASE_STORAGE_KEY="hide_seek_state";' not in app:
    fail.append('MISSING_MIGRATION_OR_NATIVE_ID:STORAGE_KEY/BASE_STORAGE_KEY="hide_seek_state"')
for needle in [
    'const SESSION_API_KEY="hide_seek_runtime_api_key";',
    'const ASSET_DB_NAME="hide-seek-assets";',
    'function discoverCompatibleLegacyState()',
    'function discoverCompatibleLegacyAsset(k)'
]:
    if needle not in app:
        fail.append("MISSING_MIGRATION_OR_NATIVE_ID:"+needle)

if fail:
    print("FAIL: Hide & Seek product-name purge")
    for x in fail: print(x)
    raise SystemExit(1)
print("PASS: current Hide & Seek text surfaces contain no superseded product name and native storage migration hooks exist")
