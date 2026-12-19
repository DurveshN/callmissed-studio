# L1 — Custom font files (plan)

- **Spec:** `docs/superpowers/specs/2026-12-19-multilang-design.md` §3
- **Branch:** `multilang`
- **Done when:** a `.ttf` / `.otf` that is not installed can be added, used on text, saved in the project, reopened on a profile that never saw it, and embedded in an exported PDF. Typecheck, lint, unit and e2e green. Tag `ml-L1`.

## Behaviour

- Font picker (`FontSelect`, used by TextBar and Inspector): groups **Included fonts**, **Windows fonts**, **Added fonts**, then an item **Add font file…**. Choosing it opens a file dialog (`.ttf`, `.otf`), adds the font and applies it to the current text layer(s) in one undo step.
- A file may add a new family, or a new weight/italic of an added family (e.g. `MyFont-Regular.ttf` then `MyFont-Bold.ttf`).
- A family name that is already an included or Windows-catalog font is refused: "“Arial” is already available". [Inference] Overriding a known family would change existing text silently.
- Settings → **Fonts** section: list of added fonts (family, styles, size) with Remove. Removing from the library does not touch projects that carry their own copy.
- A font whose licence forbids embedding (OS/2 `fsType` bit 1, "restricted") can be added and used on screen; PDF export then stops with: "“X” does not allow embedding in PDFs. Choose another font for that text."

## Data

| Where | What |
|---|---|
| `userData/fonts/<sha256>.<ttf\|otf>` + `fonts.json` | Library: `{ id: sha256, family, weight, italic, file, bytes, embeddable }[]` |
| `StudioDocument.fonts?` (new, optional) | `{ id: sha256, family, weight, italic, assetId, embeddable }[]` — faces used by this project |
| Project assets | The font file, mime `font/ttf` or `font/otf` (`AssetMeta.mime` + `assetFileName` extensions) |

- Face identity is the file's SHA-256, so adding the same file twice is a no-op and the library and projects agree.
- Weight: variable `wght` axis → that face is registered once with its range; otherwise OS/2 `usWeightClass`. Italic: OS/2 `fsSelection` bit 0 or `post.italicAngle ≠ 0`.
- **When a face is copied into the project:** the first time a text layer in the document uses its family (on apply, and on open/import for library faces already referenced). All faces of that family that are in the library are copied, so bold/italic keep working elsewhere.
- **Project schema:** `SCHEMA_VERSION` stays 1 for documents without `fonts`; a document with `fonts` is saved as schema 2 (migration 1→2 is identity). `main` builds then say "saved by a newer version" instead of failing on the unknown asset type. [Inference] this is the clearest failure for the owner's `main` app.

## Files

### Shared
- `src/shared/fonts/added.ts` (new): zod `AddedFace`, `AddedFont` types, `FONT_MIMES`, `MAX_FONT_BYTES = 64 MB`.
- `src/shared/fonts/catalog.ts`: `FontFamily.source` adds `'added'`; `availableWeights` handles added faces.
- `src/shared/document/model.ts`: `AssetMeta.mime` + `font/ttf`, `font/otf`; `StudioDocument.fonts` optional.
- `src/shared/project/format.ts`: `ttf`/`otf` extensions; `SCHEMA_VERSION = 2`, identity migration; `schemaFor(document)` (1 without fonts).
- `src/shared/ipc/channels.ts` + `contracts.ts`: `file:pick-font`, `fonts:list`, `fonts:add` (`{ path }` → `AddedFace[]`), `fonts:remove` (`{ id }`), `fonts:read` (`{ id }` → bytes).
- `src/shared/pdf/plan.ts`: `PdfPlan.fonts` — `{ family, weight, italic, assetId }[]`.

### Main
- `src/main/services/font-library.ts` (new): add (read file ≤ 64 MB, fontkit parse, require family name + cmap, sha256, copy, update `fonts.json` atomically), list, remove, read. Rejects catalog family names.
- `src/main/dialogs.ts`: `pickFont()`.
- `src/main/ipc/font-handlers.ts` (new) + registration in `src/main/index.ts`.
- `src/main/services/font-files.ts`: `resolve()` accepts the plan's added faces (bytes via `readAsset`), checked before bundled/system; nearest weight + synthetic bold/italic like bundled.
- `src/main/services/pdf-writer.ts`: pass plan fonts to `FontFiles`; refuse non-embeddable faces with the message above.
- `src/main/services/project-file.ts` / `project-service.ts`: write the manifest's `schemaVersion` from `schemaFor(document)`.

### Renderer
- `src/renderer/src/features/fonts/added-fonts.ts` (new, Zustand): library list; `registerFace(bytes, face)` with `new FontFace(family, bytes, { weight, style })` on `document.fonts` (no URL, so CSP is unchanged); `ensureDocumentFonts(doc)` registers project faces on open; `useAddedFont(family)` copies library faces into the project (`asset:write` + `doc.fonts`) inside the caller's commit.
- `src/renderer/src/features/fonts/FontSelect.tsx`: third group + "Add font file…"; families from document + library.
- `src/renderer/src/features/fonts/font-match.worker.ts` + protocol: message `{ type: 'add-faces', faces: { family, weight, italic, bytes }[] }`; added faces join `usable` candidates.
- `src/renderer/src/features/export/pdf-plan.ts`: fill `plan.fonts` from `doc.fonts` for families used.
- `src/renderer/src/features/settings/SettingsDialog.tsx` + `FontsSection.tsx` (new): list and Remove.
- Session open/recover (`features/session/session.ts`): call `ensureDocumentFonts` before the canvas renders text.

## Tests

- **Unit**
  - `font-library.test.ts`: add a static TTF and a variable TTF (bundled OFL fixtures copied under a new family name in a temp dir), dedupe by hash, refuse catalog names, refuse a non-font, read fsType.
  - `project-file.test.ts`: schema 1 without fonts, schema 2 with; font asset names accepted; schema 2 rejected by a schema-1 reader (simulated).
  - `pdf-writer.test.ts`: text in an added face is embedded (font name present in the PDF); non-embeddable face → error.
  - `contracts.test.ts`: new channels.
- **e2e (`tests/e2e/fonts.spec.ts`)**: stub dialog → add font → apply to a text box → save `.cmsp` → close → open in a **fresh profile** → text still uses the font (computed `fontFamily` + `document.fonts.check`) → export PDF → pdf.js lists the font.
- Regression: existing e2e and unit suites unchanged.

## Order of work

1. Shared schemas + project schema 2 (+ unit tests).
2. Font library service + IPC + dialog (+ unit tests).
3. Renderer registration, picker, apply + copy into project.
4. Font matching candidates.
5. PDF plan + writer (+ unit tests).
6. Settings → Fonts.
7. e2e, CONTEXT.md, tag `ml-L1`.

## Not in L1

- Pre-release version bump and `release.yml` `--prerelease` change: done right before the first pre-release (after L1 passes), as its own commit.
- WOFF/WOFF2 and `.ttc` collections: not accepted in L1 (`.ttc` needs a face chooser).
