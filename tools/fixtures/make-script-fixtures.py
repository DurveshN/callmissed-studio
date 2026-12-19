"""Renders the non-Latin OCR fixtures from the downloadable Noto font packs.

Usage: python tools/fixtures/make-script-fixtures.py [models-dir]
models-dir defaults to .cache/models (filled by the unit tests' ensureModelPack or a model download).
The PNGs are committed; regenerate them only with this script, and only on purpose.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
MODELS = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".cache" / "models"
OUT = ROOT / "tests" / "fixtures"


def font(pack: str, file: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(MODELS / pack / file), size)
    # Variable fonts default to their thinnest instance.
    face.set_variation_by_axes([weight])
    return face


def poster(path: Path, lines: list[tuple[str, ImageFont.FreeTypeFont, tuple[int, int, int], int]], panel: tuple[int, int, int, int]) -> None:
    image = Image.new("RGB", (900, 560), (250, 248, 243))
    draw = ImageDraw.Draw(image)
    # A coloured band behind the second line, as on real posters.
    draw.rectangle(panel, fill=(32, 64, 120))
    for text, face, colour, y in lines:
        draw.text((60, y), text, font=face, fill=colour)
    image.save(path, optimize=True)


def main() -> None:
    sc = "NotoSansSC[wght].ttf"
    poster(
        OUT / "cjk-poster.png",
        [
            ("欢迎使用图片编辑器", font("font-sc", sc, 56, 700), (24, 24, 27), 50),
            ("你好，世界！这是测试。", font("font-sc", sc, 40, 400), (255, 255, 255), 175),
            ("支持 PDF 和图片（PNG、JPEG）", font("font-sc", sc, 36, 400), (24, 24, 27), 300),
            ("限时优惠：每天营业", font("font-sc", sc, 36, 700), (200, 40, 40), 420),
        ],
        (40, 160, 860, 245),
    )
    kr = "NotoSansKR[wght].ttf"
    poster(
        OUT / "korean-poster.png",
        [
            ("안녕하세요, 세계!", font("font-kr", kr, 56, 700), (24, 24, 27), 50),
            ("한국어 텍스트 인식", font("font-kr", kr, 40, 400), (255, 255, 255), 175),
            ("PDF 편집기 2026", font("font-kr", kr, 36, 400), (24, 24, 27), 300),
            ("매일 영업합니다", font("font-kr", kr, 36, 700), (200, 40, 40), 420),
        ],
        (40, 160, 860, 245),
    )


if __name__ == "__main__":
    main()
