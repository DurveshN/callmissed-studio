# L3 + L4 — Language packs, script fonts and CJK editing (plan)

- **Spec:** `docs/superpowers/specs/2026-12-19-multilang-design.md` §5, §6. L3 (CJK editing) needs font packs, which need the manifest change from L4, so both are planned and built together; L5 (more scripts) reuses all of it.
- **Branch:** `multilang`
- **Done when:** language and font packs download/remove like models; Detect Text reads with the chosen pack; Chinese/Japanese/Korean text converts with correct punctuation and spacing into a CJK font; exported PDFs contain every glyph (per-glyph fallback, also for invisible OCR text); fixtures for Chinese and Korean pass exactly; existing fixtures unchanged. Tags `ml-L3`, `ml-L4`.

## 1. Manifest schema 2 (`src/shared/ml/models.ts`, `resources/models.manifest.json`)

- `ModelId`: `^[a-z0-9-]{1,32}$` (was a fixed enum). Code that means a specific tool keeps using literal ids (`'ocr'`, `'segment'`, …).
- `ModelPack.kind`: `'tool' | 'ocr-language' | 'font'` (default `'tool'`).
- `ocr-language` packs: `languages: string[]` (BCP 47, shown translated in the UI), files `rec.onnx` + `rec.yml`. The existing `ocr` pack (det + default rec) gets `languages: ['zh-Hans', 'zh-Hant', 'en', 'ja']` and is the default language pack; its files and version are unchanged, so nobody re-downloads.
- `font` packs: `fonts: { file, family, weight: [min, max] }[]`, `scripts: string[]` (ISO 15924: `Hans`, `Hant`, `Jpan`, `Kore`, `Deva`, `Thai`, `Taml`, `Telu`).
- `group`: `essential | optional`; the setup screen groups by `kind`.
- `schema: 2`; the manager accepts 1 and 2.
- URLs pinned to commits; SHA-256 and sizes computed from the downloaded files (scratchpad hashes).

## 2. Packs (L3: CJK; L4: other OCR languages; L5: their fonts)

| id | kind | source | languages / scripts |
|---|---|---|---|
| `ocr` | tool + default language | existing | zh-Hans, zh-Hant, en, ja |
| `ocr-ko` | ocr-language | korean_PP-OCRv5_mobile_rec_onnx | ko, en |
| `ocr-latin` | ocr-language | latin_… | fr, de, es, it, pt, nl, pl, tr, vi, … |
| `ocr-cyrillic` | ocr-language | cyrillic_… | ru, uk, be, bg, sr, kk, mn, … |
| `ocr-devanagari` | ocr-language | devanagari_… | hi, mr, ne, sa |
| `ocr-th` / `ocr-el` / `ocr-ta` / `ocr-te` | ocr-language | th_ / el_ / ta_ / te_ | th / el / ta / te |
| `font-sc`, `font-sc-serif`, `font-tc`, `font-jp`, `font-kr` | font | google/fonts @ ba5b6e57 (Noto, OFL) | Hans, Hans, Hant, Jpan, Kore |
| L5: `font-deva`, `font-thai`, `font-taml`, `font-telu` | font | google/fonts (Noto Sans …) | Deva, Thai, Taml, Telu |

Greek and Cyrillic use bundled fonts that cover them (checked with fontkit at implementation; a pack is added only if coverage is missing).

## 3. Worker (`src/ml`)

- `ocr` job input: `pack?: string` (default `'ocr'`). Detection always `ocr/det.onnx`; recognition `<pack>/rec.onnx` + `<pack>/rec.yml`; dictionary cache keyed by path.
- After the first recognition run, check `classes === dict.length + 2` (blank + space); mismatch → `MODEL_MISMATCH` error.
- `probe` works for any pack id (loads its `.onnx` files); font packs are not probed.
- **CJK text handling** (`pipelines/ocr/rec.ts`, `lines.ts`):
  - `isCjk(ch)`: Han, Hiragana, Katakana, Hangul, CJK symbols/punctuation, full-width forms.
  - `normalizeText`: NFKC per character except CJK punctuation `\u3000-\u303F` and full-width punctuation `\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65` when the line contains Han/kana (Korean uses ASCII punctuation, so Hangul-only lines normalise as before).
  - `groupLines`: join words without a space when both sides of the join are Han/kana.
  - `dropFalseSpaces`: also drop a recognised space between two Han/kana characters.

## 4. Fonts

### Catalog
- `FontFamily.scripts?: string[]` (default `['Latn']`; bundled Latin fonts may add `Grek`/`Cyrl` when they cover them) and `source: 'pack'`.
- Windows CJK fonts added as `system` entries with scripts (used only if installed, as today): Microsoft YaHei (Hans), SimSun (Hans), SimHei (Hans), DengXian (Hans), Microsoft JhengHei (Hant), Yu Gothic (Jpan), Meiryo (Jpan), Malgun Gothic (Kore). Exact family names are checked against the registry at implementation.

### Font packs at run time
- Main: `fonts:packs` lists installed font packs with their faces; `fonts:read-pack {id, file}` returns bytes (path checked against the manifest). Renderer registers them like added fonts; the font-match worker receives them.
- `FontFiles.resolve` finds pack faces in `userData/models/<id>/`.
- Pack fonts are not copied into projects: the project records nothing new. A project using `Noto Sans SC` opened where the pack is missing renders with the fallback stack and offers the pack download (ensure-model) when text in that family is selected.

### Script-aware matching (renderer)
- `scriptOf(text)`: dominant script of the line (Han+kana → `Jpan` if kana present else `Hani`; Hangul → `Kore`; Devanagari, Thai, Tamil, Telugu, Greek, Cyrillic; else `Latn`).
- Font-match candidates: Latin lines → unchanged list (keeps `ocr-poster.png` and `diagram.png` exact); other scripts → fonts whose `scripts` cover the line (pack + installed system + added fonts covering every character, checked in the worker with `FontFace` + `document.fonts.check`-free coverage via measuring against a fallback). If no candidate exists, the line gets the first installed font for its script, else stays with the best Latin font and the UI offers the script's font pack.
- `classify.ts`: non-Latin lines are handwriting only by recognition confidence.

### Fallback stack (screen = PDF)
- `fontStack(family, text)` (shared): `[family, …installed pack/system fonts for the scripts in text, 'Lato']`.
- Canvas (`LayerNode`, `TextEditor`) sets Konva `fontFamily` to the stack (Konva quotes each name). Stored `layer.fontFamily` stays the single chosen family.
- PDF plan text carries `fallbacks: string[]`; the writer splits each line into runs by `hasGlyphForCodePoint` over the stack and draws each run with its face, advancing by the face's own advance width scaled to the line's measured width. Invisible OCR text uses the stack of the line's script instead of always Lato.

## 5. UI

- Setup screen: groups **Tools**, **Text languages**, **Fonts**; pre-selection from the UI language (`zh-CN` → `font-sc`; `zh-TW` → `font-tc`; `en` → none of the extra packs).
- Settings → AI models: same groups; download / cancel / remove as today.
- Detect Text bar: **Language** select listing the default pack and installed language packs (names from `models.languages.*`), plus "More languages…" opening Settings. Choice stored on the document (`doc.ocrPack?`, optional field; `main` builds ignore it) and as the default (`Settings.ocrPack?`).
- Searchable PDF export uses the document's pack.
- All new strings in `models`, `detect`, `settings` areas (en, zh-CN, zh-TW).

## 6. Fixtures and tests

- `tools/fixtures/make-script-fixtures.py` (Pillow) renders `tests/fixtures/cjk-poster.png` (Simplified Chinese with `，。！？：（）`, a mixed English line, two sizes, Noto Sans SC) and `korean-poster.png` (Noto Sans KR) from the downloaded pack fonts. Committed PNGs, regenerated only by the script.
- Unit: CJK normalisation/joining/space rules; `scriptOf`; `fontStack`; run splitting by coverage; manifest schema 2 parsing (both schemas); class-count check.
- Heavy (`STUDIO_TEST_HEAVY=1`): exact text for both fixtures with their packs; existing OCR fixtures unchanged.
- e2e: seed `ocr` + `font-sc` → Detect Text on `cjk-poster.png` → Convert all → layer text has full-width punctuation, family `Noto Sans SC` → PDF export text (pdf.js) equals the Chinese lines. Korean with `ocr-ko` + `font-kr`.

## Order of work

1. Manifest schema 2 + packs (hashes) + manager/worker/UI grouping, language select in Detect Text (L4 core).
2. CJK pipeline text rules + fixtures + heavy tests.
3. Font packs at run time, catalog scripts, script-aware matching, classify rule.
4. Fallback stack on canvas and in the PDF writer (runs), invisible OCR text.
5. e2e, CONTEXT.md, tags `ml-L3`, `ml-L4`.
