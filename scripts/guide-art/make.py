"""Key out the paper background of a cut-paper illustration and scale it to the shared visual weight.
python3 scripts/guide-art/make.py out.png media/guides/<name>.png"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

C, TARGET, MAX = 600, 0.30, 0.96  # canvas px, share of canvas covered, max share of either side

def key(im):
    im = im.convert('RGB'); a = np.asarray(im).astype(int); h, w, _ = a.shape
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    d = np.sqrt(((a - bg) ** 2).sum(2))
    mark = Image.fromarray(((d < 26) * 255).astype('uint8')).copy()  # fromarray can share read-only memory; floodfill needs its own copy
    for x in range(0, w, 8):
        for y in (0, h - 1):
            if mark.getpixel((x, y)) == 255: ImageDraw.floodfill(mark, (x, y), 128)
    for y in range(0, h, 8):
        for x in (0, w - 1):
            if mark.getpixel((x, y)) == 255: ImageDraw.floodfill(mark, (x, y), 128)
    alpha = np.where(np.asarray(mark) == 128, np.clip((d - 8) / 18, 0, 1), 1.0)
    out = im.convert('RGBA'); out.putalpha(Image.fromarray((alpha * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8)))
    return out

def scale(im):
    a = np.asarray(im.getchannel('A')) > 90
    rows, cols = np.where(a.sum(1) > 6)[0], np.where(a.sum(0) > 6)[0]  # ignore stray specks
    pad = 12; y0, y1, x0, x1 = max(0, rows.min() - pad), rows.max() + pad + 1, max(0, cols.min() - pad), cols.max() + pad + 1
    al = np.zeros_like(np.asarray(im.getchannel('A'))); al[y0:y1, x0:x1] = np.asarray(im.getchannel('A'))[y0:y1, x0:x1]
    im.putalpha(Image.fromarray(al)); im = im.crop((x0, y0, x1, y1))
    area = (np.asarray(im.getchannel('A')) > 40).sum(); w, h = im.size
    s = min(C * np.sqrt(TARGET / area), MAX * C / w, MAX * C / h)
    im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    out = Image.new('RGBA', (C, C), (0, 0, 0, 0)); out.paste(im, ((C - im.width) // 2, (C - im.height) // 2), im)
    return out

if __name__ == '__main__':
    scale(key(Image.open(sys.argv[1]))).save(sys.argv[2], optimize=True)
    print('wrote', sys.argv[2])
