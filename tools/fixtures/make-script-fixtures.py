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


FONTS = ROOT / "src" / "renderer" / "public" / "fonts"


def font(pack: str, file: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    # Raqm shapes complex scripts (Devanagari conjuncts, Thai and Tamil marks) as browsers do.
    face = ImageFont.truetype(str(MODELS / pack / file), size, layout_engine=ImageFont.Layout.RAQM)
    # Set the weight explicitly: variable fonts otherwise use their default instance.
    axes = face.get_variation_axes()
    face.set_variation_by_axes([weight if axis["name"] in (b"Weight", "Weight") else axis["default"] for axis in axes])
    return face


def bundled(file: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONTS / file), size, layout_engine=ImageFont.Layout.RAQM)
    axes = face.get_variation_axes()
    face.set_variation_by_axes([weight if axis["name"] in (b"Weight", "Weight") else axis["default"] for axis in axes])
    return face


def small_poster(path: Path, lines: list[tuple[str, ImageFont.FreeTypeFont]]) -> None:
    """Plain dark text on paper, one line per row (for the language-pack fixtures)."""
    image = Image.new("RGB", (900, 120 + 110 * len(lines)), (250, 248, 243))
    draw = ImageDraw.Draw(image)
    for i, (text, face) in enumerate(lines):
        draw.text((60, 60 + 110 * i), text, font=face, fill=(24, 24, 27))
    image.save(path, optimize=True)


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


    inter = "inter/Inter[opsz,wght].ttf"
    small_poster(OUT / "cyrillic-poster.png", [("Привет, мир!", bundled(inter, 48, 700)), ("Редактор изображений", bundled(inter, 40, 400))])
    small_poster(OUT / "greek-poster.png", [("Καλημέρα κόσμε", bundled(inter, 48, 700)), ("Επεξεργασία εικόνας", bundled(inter, 40, 400))])
    small_poster(OUT / "latin-poster.png", [("Éditeur d’images", bundled(inter, 48, 700)), ("Größe ändern, Übersicht", bundled(inter, 40, 400))])
    small_poster(OUT / "devanagari-poster.png", [("नमस्ते दुनिया", font("font-deva", "NotoSansDevanagari[wdth,wght].ttf", 48, 700)), ("चित्र संपादक", font("font-deva", "NotoSansDevanagari[wdth,wght].ttf", 40, 400))])
    small_poster(OUT / "thai-poster.png", [("สวัสดีชาวโลก", font("font-thai", "NotoSansThai[wdth,wght].ttf", 48, 700)), ("โปรแกรมแก้ไขรูปภาพ", font("font-thai", "NotoSansThai[wdth,wght].ttf", 40, 400))])
    small_poster(OUT / "tamil-poster.png", [("வணக்கம் உலகம்", font("font-taml", "NotoSansTamil[wdth,wght].ttf", 48, 700)), ("படத் திருத்தி", font("font-taml", "NotoSansTamil[wdth,wght].ttf", 40, 400))])
    small_poster(OUT / "telugu-poster.png", [("నమస్కారం ప్రపంచం", font("font-telu", "NotoSansTelugu[wdth,wght].ttf", 48, 700)), ("చిత్ర సవరణ", font("font-telu", "NotoSansTelugu[wdth,wght].ttf", 40, 400))])


if __name__ == "__main__":
    main()
