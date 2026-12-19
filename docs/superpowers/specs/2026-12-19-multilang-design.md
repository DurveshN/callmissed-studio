# CallMissed Studio — Multi-language Design Spec

- **Date:** 2026-12-19
- **Status:** Approved by owner 2026-12-19
- **Branch:** `multilang` (from `main` @ d86534d). `main` stays the owner's working version; this work is not merged into it for now.
- **Origin:** GitHub issue #1 (Chinese support, custom font files)
- **Research basis:** HF API, PaddleOCR source and docs, google/fonts and notofonts/noto-cjk repos, npm — gathered 2026-12-19 (§9). Items marked [Unverified] / [Inference] are not confirmed.

## 1. Goals

1. **Load a font file** (`.ttf` / `.otf`) that is not installed, use it on any text layer, keep it with the project and embed it in PDF exports.
2. **UI in more languages**, chosen at first start and in Settings: English (default), Simplified Chinese, Traditional Chinese.
3. **Language packs for text detection**: install several, choose one per Detect Text run, remove any to free space.
4. **CJK text editing that works end to end**: detect → editable text in a fitting CJK font → correct punctuation and spacing → PDF export with the glyphs present.
5. More scripts through the same packs (Korean, Latin languages, Cyrillic, Devanagari, Thai, Greek, Tamil, Telugu).

### Decisions

| Topic | Decision |
|---|---|
| Which models are per-language | Only OCR **recognition**. Detection, SAM, LaMa and BiRefNet are shared by all languages (PaddleOCR's own pipeline uses one det model for every language, §9.2). |
| Default OCR pack | Unchanged: the current `ocr` pack (PP-OCRv5 mobile det + rec) already reads Simplified/Traditional Chinese, English and Japanese. No re-download for existing users. |
| Switching language | Packs install side by side (each rec is 7–17 MB). Switching never needs a delete; delete only frees space. |
| UI language vs document language | Separate settings. The UI language only pre-selects a matching pack on the setup screen. |
| i18n library | `i18next` 27.2.15 + `react-i18next` 18.0.3 (both MIT; peer deps allow React 19 and TS 6). Re-check versions with context7 / `npm view` at install time. |
| CJK fonts | Downloaded font packs (Noto, OFL 1.1), not in the installer (10–25 MB each). |
| Right-to-left scripts (Arabic, Persian, Urdu, Hebrew) | Out of scope: RTL text layout in Konva and in the PDF writer is a separate project. |
| UI languages | English (default), Simplified Chinese (`zh-CN`), Traditional Chinese (`zh-TW`) |
| Added fonts | Font library in `userData` for every project **and** a copy inside each project that uses them |
| Builds for testers | Pre-release installers from `multilang` (`v0.10.0-multilang.<n>`), marked pre-release on GitHub (§2.1) |
| Korean | Its own rec model (`korean_…`, no Chinese ideographs). One rec model per Detect Text run; mixed Korean + Chinese text needs two runs. |

## 2. Milestones (all on `multilang`)

| # | Name | Delivers | Answers issue #1 |
|---|---|---|---|
| L1 | Custom fonts | "Add font file…", project-embedded fonts, PDF embedding, font matching includes them | Q2 |
| L2 | i18n | i18next setup, all UI strings extracted, language picker (first start + Settings), `zh-CN` and `zh-TW` translations | Q1 (UI) |
| L3 | CJK editing | CJK font packs, script-aware font matching, punctuation/spacing fixes, per-glyph fallback in PDF export, CJK fixtures | Q1 (editing) |
| L4 | Language packs | Manifest schema 2, rec-only packs, pack choice in Detect Text bar and Settings | Q1 (other languages) |
| L5 | More scripts | Font packs + fixtures for Korean, Cyrillic, Devanagari, Thai, Greek, Tamil, Telugu | — |

Each milestone ends with typecheck, lint, unit + e2e green, a CONTEXT.md update and a tag `ml-L<n>`. After L1 and after L3 the branch name, the pre-release link and what to test are posted on issue #1 (owner approves each comment first).

### 2.1 Pre-release installers

- Version `0.10.0-multilang.<n>` in `package.json` on `multilang`; tag `v0.10.0-multilang.<n>` (pushed on its own, as RELEASING.md says).
- `release.yml` (on this branch) creates the release with `--prerelease` when the tag contains `-`. Without this, the pre-release becomes the repo's "latest" release and the README download link (`releases/latest`) would serve it to everyone.
- Release notes state: beta from the `multilang` branch, unsigned, and that it shares app data (projects, models, settings) with the normal install.
- **Settings compatibility:** new settings fields are optional with defaults, and the settings parser keeps unknown fields, so going back to a `main` build after trying a pre-release does not reset or break settings. Verify the current parser's behaviour with unknown keys before L2 and fix it if it rejects them.

## 3. L1 — Custom font files

### 3.1 User flow

- Font picker gets a third group **"Added fonts"** and an item **"Add font file…"** (also in Inspector text section).
- Choosing a file adds its family to the picker and applies it to the selected text layer(s). One undo step.
- Added fonts are listed in Settings → Fonts with Remove.

### 3.2 Storage

- **Font library:** `userData/fonts/<sha256>.<ext>` + `fonts.json` (family, weight range, italic, file). Available to every project.
- **Project copy:** when a project uses an added font, its file is stored as a document asset, so the `.cmsp` opens on another PC. `StudioDocument.fonts?: { family, assetId, weight: number | [min,max], italic }[]` (optional; old projects load unchanged).
- Opening a project registers its embedded fonts for that document even if they are not in the library.
- `AssetMeta.mime` gains `font/ttf`, `font/otf`. `.cmsp` entry whitelist and size limits extended (font ≤ 64 MB each).

### 3.3 Main process

- `file:pick-font` (dialog, `.ttf` / `.otf`), `fonts:add` / `fonts:list` / `fonts:remove` channels with zod contracts.
- Validation with fontkit: parses, has a family name, has a `cmap`. Variable `wght` axis → weight range.
- **Embedding permission:** read OS/2 `fsType`. Restricted-licence fonts (bit 1) are refused for PDF embedding with a clear message; they still work on screen. [Inference] users then know why export fails.
- `FontFiles.resolve()` gains a third source: project/library fonts (bytes from the asset or library file).

### 3.4 Renderer

- Register each added font with `FontFace` from its asset URL (`studio://` protocol; CSP `font-src` already covers the app origin — verify).
- Font-match worker receives added fonts as candidates (same IoU scoring).
- Catalog type: `source: 'bundled' | 'system' | 'added' | 'pack'`.

## 4. L2 — Interface languages (i18n)

### 4.1 Setup

- `src/renderer/src/locales/<lang>.json` (`en`, `zh-CN`), bundled (no network; CSP unchanged).
- `i18next` initialised before the first render (the renderer already waits for fonts; same gate).
- Keys by feature: `detect.bar.convertAll`, `settings.models.download`, … Plurals and interpolation through i18next; numbers, sizes and dates through `Intl` with the UI locale.
- **Main-process strings** (native dialogs, unsaved-changes prompt, window menu, installer is out of scope): a small `t()` in main reading the same JSON files; language passed from settings.

### 4.2 Choosing the language

- New `Settings.uiLanguage: 'en' | 'zh-CN' | 'zh-TW'` (optional; default `en`).
- First start opens in English and shows a language step first, before "Set up AI features". Choosing a language switches the UI at once. Existing users (settings without `uiLanguage`) see the step once after updating.
- Settings → General: language select; applies immediately without restart.
- `zh-TW` is converted from `zh-CN` with established Simplified → Traditional terminology (e.g. 檔案, 設定, 影像), not character-by-character conversion, and reviewed by a native reader.

### 4.3 Translation quality

- English is the source. `zh-CN` drafted, then reviewed by a native reader (issue #1 reporter offered).
- Unit test: every key in `en.json` exists in every other locale and placeholders match.
- e2e: switch to `zh-CN`, screenshot start screen and editor; no English strings left in a static scan of components (lint rule or test that flags JSX text literals).

## 5. L3 — CJK text editing

### 5.1 Problems found in the current code

| # | Where | Problem |
|---|---|---|
| 1 | `ml/pipelines/ocr/rec.ts` `normalizeText` | NFKC turns full-width punctuation `，。！？：；（）` into ASCII. |
| 2 | `ml/pipelines/ocr/lines.ts` `groupLines` | Joins word boxes with `' '`; the whole-line re-read only overrides when it is at least as confident. |
| 3 | `ml/pipelines/ocr/rec.ts` `dropFalseSpaces` | Thresholds tuned on Latin glyph gaps; CJK has wide inter-character gaps. |
| 4 | `features/fonts/catalog.ts`, font-match worker | No CJK candidates; best Latin font is chosen, screen falls back per glyph silently. |
| 5 | `features/text-detect/classify.ts` | Poor font fit marks lines as handwriting → CJK lines may be skipped by Convert all. |
| 6 | `main/services/pdf-writer.ts` | One font per layer, fallback Lato: CJK glyphs missing in exported PDFs. |

### 5.2 Fixes

1. **Normalisation:** NFKC only for compatibility characters outside CJK punctuation and full-width forms when the line contains CJK (Han, kana, Hangul). Full-width letters/digits are still folded.
2. **Joining:** no space between two words when the characters on both sides of the join are CJK.
3. **Spaces:** in CJK lines, drop recognized spaces between two CJK characters.
4. **CJK font packs** (§6.2) become font-match candidates. Candidates are filtered by script: a line with Han/kana/Hangul is matched only against fonts whose `cmap` covers its characters (installed Windows CJK fonts included: Microsoft YaHei, SimSun, SimHei, DengXian, Yu Gothic, Meiryo, Malgun Gothic — names verified against the registry at run time).
5. **Handwriting rule:** for CJK lines, use recognition confidence only, not the font-fit score, until fixtures show the fit score is reliable.
6. **Per-glyph fallback in PDF export:** split each text line into runs by font coverage (`font.hasGlyphForCodePoint`): layer font → added/pack fonts for the run's script → Windows CJK fonts → Lato. The same fallback list is set as the Konva `fontFamily` CSS list so the screen and the PDF use the same fonts. Measurements in `pdf-plan.ts` already come from the screen layout; runs reuse those widths.
7. **Vertical text:** keep current behaviour (vertical lines are rotated for recognition); no vertical text layers in this branch.

### 5.3 Fixtures

- Generated, non-personal: `tests/fixtures/cjk-poster.png` (Simplified Chinese with punctuation, mixed English, two sizes), `cjk-doc.pdf` (native CJK text, embedded subset font). Made by a script in `tools/fixtures/` from Noto fonts so they can be regenerated.
- Public samples from the issue reporter, only with permission and only if shareable.

## 6. L4 — Language packs

### 6.1 Manifest schema 2

```jsonc
{
  "schema": 2,
  "packs": [
    { "id": "ocr", "kind": "tool", ... },              // det + default rec (unchanged files)
    { "id": "ocr-ko", "kind": "ocr-language",
      "languages": ["ko", "en"], "script": "Hang",
      "files": [ { "name": "rec.onnx", ... }, { "name": "rec.yml", ... } ] },
    { "id": "font-sc", "kind": "font", "family": "Noto Sans SC", "script": "Hans",
      "files": [ { "name": "NotoSansSC[wght].ttf", ... } ] }
  ]
}
```

- `ModelId` stops being a fixed enum: `^[a-z0-9-]{1,32}$`, validated against the manifest. Existing ids keep their names and versions, so nothing re-downloads.
- The `ocr` pack stays the default language pack ("Chinese, English, Japanese").
- URLs pinned to commits (`/resolve/<sha>/`, `raw.githubusercontent.com/google/fonts/<sha>/…`), SHA-256 computed when added.

### 6.2 Packs

| Pack | Source (PaddlePaddle/… or google/fonts) | Size | Covers |
|---|---|---|---|
| `ocr` (existing) | PP-OCRv5 mobile det + rec | 21 MB | Chinese (S/T), English, Japanese |
| `ocr-ko` | korean_PP-OCRv5_mobile_rec_onnx | 13.5 MB | Korean, English |
| `ocr-latin` | latin_PP-OCRv5_mobile_rec_onnx | 8 MB | French, German, Spanish, Vietnamese, … (46 listed) |
| `ocr-cyrillic` | cyrillic_PP-OCRv5_mobile_rec_onnx | 8 MB | Russian, Ukrainian, Bulgarian, Serbian, Kazakh, … |
| `ocr-devanagari` | devanagari_PP-OCRv5_mobile_rec_onnx | 7.9 MB | Hindi, Marathi, Nepali, Sanskrit, … |
| `ocr-th` / `ocr-el` / `ocr-ta` / `ocr-te` | th_ / el_ / ta_ / te_PP-OCRv5_mobile_rec_onnx | 7.8–7.9 MB each | Thai / Greek / Tamil / Telugu |
| `font-sc` | Noto Sans SC (wght) | 17.8 MB | Simplified Chinese |
| `font-sc-serif` | Noto Serif SC (wght) | 25.1 MB | Simplified Chinese serif |
| `font-tc` | Noto Sans TC (wght) | 11.9 MB | Traditional Chinese |
| `font-jp` | Noto Sans JP (wght) | 9.6 MB | Japanese |
| `font-kr` | Noto Sans KR (wght) | 10.4 MB | Korean |
| L5 script fonts | Noto Sans Devanagari / Thai / Tamil / Telugu, Greek & Cyrillic via existing Latin fonts where covered | [Unverified] sizes | — |

Not offered: `arabic_` (RTL out of scope), `en_` / `eslav_` (covered by default / `cyrillic_`), PP-OCRv6 recs (cover only Chinese, Japanese, English and Latin languages, §9.2; can replace the default later as a separate change).

### 6.3 Worker

- OCR job input gains `pack: string` (default `ocr`). Detection always uses `ocr/det.onnx`; recognition uses `<pack>/rec.onnx` + `<pack>/rec.yml`.
- Dictionary cache keyed by pack. **Class count is read from the model's output shape** and checked against `dict.length + 2` (blank + space) — a mismatch is an error, not a guess.
- Preprocessing unchanged: every listed rec yml uses `RecResizeImg [3,48,320]`, BGR, CTC (§9.3).

### 6.4 UI

- Setup screen: "Text languages" group, pre-selected from the UI language (`zh-CN` → `ocr` + `font-sc`).
- Settings → Models: packs grouped Tools / Text languages / Fonts; download, cancel, remove (existing flows).
- Detect Text bar: language select listing installed packs; choice remembered per document (`doc.ocrPack?`) and as the global default (`Settings.ocrPack`). Choosing a missing pack offers the download (`ensure-model`).
- Searchable-PDF export uses the document's pack.

## 7. Testing

- Unit: normalisation and joining on CJK strings; per-glyph run splitting; manifest schema 2 parsing and migration from schema 1 installed state; locale key parity; font validation (fsType, missing cmap).
- Opt-in real-model tests (`STUDIO_TEST_HEAVY=1`): `cjk-poster.png` exact text including full-width punctuation; Korean fixture with `ocr-ko`.
- e2e: add font file → apply → save → reopen in a fresh profile → export PDF → fonts embedded (pdf-lib reads font names); Detect Text on `cjk-poster.png` → Convert all → PDF export contains the CJK text (pdf.js `getTextContent`).
- Existing regression fixtures (`ocr-poster.png`, `diagram.png`) must keep their current exact results.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Branch drifts from `main` (owner keeps working there) | Rebase or merge `main` into `multilang` at each milestone start. |
| CJK font matching quality unknown ([Unverified]) | Fixtures first; if fit is unreliable, default CJK lines to the script's pack font and let the user override. |
| Large font downloads | Packs optional; Sans only pre-selected. |
| Font licence of user-added fonts | fsType check; the user is responsible for fonts they add (stated in Settings → Fonts). |
| Translation errors | Native review before announcing on the issue. |

## 9. Research facts

1. **Rec repos** (all `license:apache-2.0`, files `inference.onnx` + `inference.yml`, dict in `PostProcess.character_dict`): see §6.2 sizes; commits: korean 5c6f574b, latin 89d3a50e, cyrillic 2cef8814, devanagari 251aec19, th 1d4adbbaf, el 8152b89d, ta 0db89798, te f1197c83 (full hashes recorded at implementation). Default rec dict: 18383 entries, 15565 CJK, kana, 2 Hangul. Korean dict: full Hangul syllable block, no ideographs.
2. **Shared detection / v6 coverage:** PaddleOCR `paddleocr/_pipelines/ocr.py` (main @ 5cf92330) uses one det model for every v5 language; `_PPOCRV6_LANGS` = ch, chinese_cht, en, japan + Latin languages. [Inference] mobile det works for these scripts as server det does; verified by fixtures in L4.
3. **Preprocessing:** all listed recs: `RecResizeImg image_shape [3,48,320]`, BGR, `CTCLabelDecode`.
4. **Fonts:** google/fonts @ ba5b6e57 (`ofl/notosanssc/NotoSansSC[wght].ttf` etc.), licence OFL.
5. **npm (2026-12-19):** i18next 27.2.15 MIT; react-i18next 18.0.3 MIT, peers `react >= 18`, `i18next >= 27.0.1`, `typescript ^5 || ^6 || ^7`.

## 10. Owner answers (2026-12-19)

1. Added fonts: library in `userData` and a copy in each project that uses them.
2. Pre-release installers from `multilang`: yes.
3. UI starts in English; the user is asked to choose a language at first start.
4. Traditional Chinese UI: now (L2).
