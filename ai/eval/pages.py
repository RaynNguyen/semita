"""Draws the fictional notes pages in cases.json as photo-like images, using handwriting-style macOS fonts."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

here = Path(__file__).parent
for i, page in enumerate(json.loads((here / 'cases.json').read_text())['notes']):
    font = next(p for d in ('/System/Library/Fonts/Supplemental', '/System/Library/Fonts') if (p := Path(d) / page['font']).exists())
    img = Image.new('RGB', (1500, 1000), '#f6f1e3')
    draw = ImageDraw.Draw(img)
    for y in range(170, 1000, 60):
        draw.line((0, y, 1500, y), fill='#c3d0dd', width=2)
    for n, line in enumerate(page['lines']):
        draw.text((90 + n * 7 % 20, 100 + n * 120 + n * 5 % 9), line, font=ImageFont.truetype(str(font), 46 if n else 60), fill='#27304f', anchor='ls')
    img.rotate((-2, 1.5, -1, 2.5)[i % 4], expand=True, fillcolor='#8a7f70', resample=Image.Resampling.BICUBIC).save(here / 'pages' / (page['id'] + '.jpg'), quality=80)
