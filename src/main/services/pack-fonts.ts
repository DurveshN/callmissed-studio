import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import type { ModelManifest } from '@shared/ml/models'
import { StudioError } from '@shared/ipc/result'

/** A face of an installed font pack. */
export interface PackFace {
  pack: string
  file: string
  family: string
  weight: [number, number]
  scripts: string[]
  path: string
}

/** Faces of the font packs that are installed (font packs are downloaded like models). */
export class PackFonts {
  constructor(
    private readonly manifest: ModelManifest,
    private readonly models: { isInstalled(id: string): boolean; dir(id: string): string }
  ) {}

  list(): PackFace[] {
    return this.manifest.packs
      .filter((pack) => pack.kind === 'font' && this.models.isInstalled(pack.id))
      .flatMap((pack) =>
        (pack.fonts ?? []).map((font) => ({
          pack: pack.id,
          file: font.file,
          family: font.family,
          weight: font.weight,
          scripts: pack.scripts ?? [],
          path: join(this.models.dir(pack.id), font.file)
        }))
      )
  }

  /** The file of an installed pack face; only faces the manifest lists can be read. */
  async read(pack: string, file: string): Promise<Uint8Array> {
    const face = this.list().find((f) => f.pack === pack && f.file === file)
    if (!face) throw new StudioError('INVALID_INPUT', 'That font pack is not installed')
    return new Uint8Array(await readFile(face.path))
  }
}
