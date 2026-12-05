"""Read high-contrast label plaques from checkerboard UV layouts."""
from pathlib import Path
import re
import sys

RUNTIME = Path(__file__).resolve().parent / "local-results" / "ocr-runtime"
sys.path.insert(0, str(RUNTIME))
import cv2
import numpy as np
from PIL import Image

def plaques(rgb, light):
    mask = (rgb.min(2) > 220) if light else (rgb.max(2) < 32)
    mask = cv2.morphologyEx(mask.astype("uint8"), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) if light else mask.astype("uint8")
    _, _, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=4)
    for x, y, w, h, area in stats[1:]:
        if min(w,h) >= 8 and max(w,h) >= 36 and area >= .42*w*h:
            yield tuple(map(int,(x,y,w,h)))

def read_lines(read, rgb):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    words = []
    for light in [False, True]:
        for x,y,w,h in plaques(rgb, light):
            crop = gray[y:y+h,x:x+w]
            for rotated in (0, -90, 90):
                tile = np.rot90(crop,rotated//90) if rotated else crop
                rows, cols = tile.shape
                if cols < 1.65*rows and not (rows >= 40 and cols >= 40):
                    continue
                paper = tile.copy() if light else 255-tile
                paper[:1,:] = paper[-1:,:] = 255
                paper[:,:1] = paper[:,-1:] = 255
                ink = (paper < 145).sum(1) >= max(2,cols*.018)
                starts = np.flatnonzero(ink & ~np.r_[False,ink[:-1]])
                ends = np.flatnonzero(ink & ~np.r_[ink[1:],False])+1
                for a,b in zip(starts, ends):
                    if b-a < 6 or cols < 1.8*(b-a): continue
                    line = paper[max(0,a-2):min(rows,b+3),:]
                    # Upscale small labels before single-line OCR and pad clipped glyphs.
                    scale = min(5,max(1,46/(b-a)))
                    line=cv2.resize(line,None,fx=scale,fy=scale,interpolation=cv2.INTER_CUBIC)
                    line=cv2.copyMakeBorder(line,12,12,14,14,cv2.BORDER_CONSTANT,value=255)
                    text,confidence = read(line)
                    text=" ".join(text.split())
                    if light and not FULL.fullmatch(text) and any(c.isdigit() for c in text):
                        # A tighter crop can disambiguate the thin slash separators.
                        tight=cv2.resize(paper[a:b,:],None,fx=scale,fy=scale,interpolation=cv2.INTER_CUBIC)
                        retry,score=read(np.pad(tight,12,constant_values=255))
                        retry=" ".join(retry.split())
                        if FULL.fullmatch(retry): text,confidence=retry,score
                    if not text: continue
                    offset=float(a+b)/2
                    cx,cy=(x+(offset if rotated==-90 else w-offset),y+h/2) if rotated else (x+w/2,y+offset)
                    words.append(dict(text=text,x=cx,y=cy,rot=rotated,light=light,conf=confidence,size=int(b-a)))
    return words

PAIR = r"(\d+)\s*(?:[,.;:]\s*|\s+)(\d+)"
SIZE = r"(\d+)\s*[xX×]\s*(\d+)"
FULL = re.compile(PAIR + r"\s*[/|]{1,3}\s*" + SIZE)

def assemble(words):
    names, positions, sizes, complete = [], [], [], []
    for word in words:
        value = word["text"].strip()
        for pattern, group in [(FULL,complete),(PAIR,positions),(SIZE,sizes)]:
            match=re.fullmatch(pattern,value)
            if match:
                group.append((word, tuple(map(int,match.groups()))))
                break
        else:
            if re.search("[A-Za-z]",value): names.append(word)
    output=[]
    def emit(label, values, anchors):
        x,y,w,h=values
        rotation=anchors[0]["rot"]
        if rotation: w,h=h,w
        output.append(dict(name=label["text"] if label else "",left=x,top=y,width=w,height=h,rotation=rotation,
                           confidence=min(word["conf"] for word in anchors+([label] if label else []))))
        if label: names.remove(label)

    for word, values in complete:
        # Name sits above the coordinate plaque, or to its left for rotated text.
        candidates=[]
        for n in names:
            if n["rot"]!=word["rot"]: continue
            dx,dy=word["x"]-n["x"],word["y"]-n["y"]
            along,across=(-dx if word["rot"]==90 else dx,dy) if word["rot"] else (dy,dx)
            if 0<along<=5*max(word["size"],n["size"]) and abs(across)<=max(6,word["size"]):
                candidates.append((along+abs(across),n))
        label=min(candidates,key=lambda c:c[0])[1] if candidates else None
        emit(label,values,[word])

    # Thin strips place position, name and dimensions in three separate plaques.
    for pos,xy in positions:
        choices=[]
        for size,wh in sizes:
            if size["rot"]!=pos["rot"]: continue
            axis,cross=("y","x") if pos["rot"] else ("x","y")
            align=max(3,min(pos["size"],size["size"])*.45)
            if abs(pos[cross]-size[cross])>align: continue
            lo,hi=sorted((pos[axis],size[axis]))
            for n in names:
                if n["rot"]==pos["rot"] and lo<n[axis]<hi and abs(n[cross]-pos[cross])<=align:
                    score=abs(n[axis]-(lo+hi)/2)+(hi-lo)*.02
                    choices.append((score,size,wh,n))
        if choices:
            _,size,wh,label=min(choices,key=lambda c:c[0])
            emit(label,xy+wh,[pos,size])
            sizes.remove((size,wh))
    return sorted(output,key=lambda row:(row["top"],row["left"]))

def recognize(image):
    import tesserocr
    with tesserocr.PyTessBaseAPI(path=str(RUNTIME),lang="eng",psm=tesserocr.PSM.SINGLE_LINE) as api:
        def read(line):
            api.SetImage(Image.fromarray(line))
            return api.GetUTF8Text(), api.MeanTextConf()
        return assemble(read_lines(read,np.asarray(image.convert("RGB"))))
