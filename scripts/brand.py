from pathlib import Path
from PIL import Image, ImageDraw

# Raster app icons derived from the simple vector brand mark in assets/icon.svg.
root = Path(__file__).resolve().parents[1]
image = Image.new('RGB', (1024, 1024), '#167d65')
draw = ImageDraw.Draw(image)
points = [(215,531),(366,531),(455,313),(579,713),(662,531),(809,531)]
draw.line(points, fill='white', width=59, joint='curve')
for x,y in points:
    draw.ellipse((x-29,y-29,x+29,y+29), fill='white')
image.save(root / 'assets' / 'icon.png')
image.resize((64,64), Image.Resampling.LANCZOS).save(root / 'assets' / 'favicon.png')
