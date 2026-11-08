"""Deterministic Penny plaza shop, using only Python stdlib and Pillow.

Run from the repository root:
  python3 .art-scratch/w4-1/generate_shop.py --round 1
  python3 .art-scratch/w4-1/generate_shop.py --round 2
  python3 .art-scratch/w4-1/generate_shop.py --round 3 --deliver

All source images are read-only. Source pixel locations and camera registration
are recorded here so the overlays and screenshot reviews can be rebuilt.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageChops
import argparse
import hashlib
import json
import math
import random

ROOT = Path(__file__).resolve().parents[2]
SCRATCH = ROOT / '.art-scratch/w4-1'
ASSETS = ROOT / 'public/assets/penny-demo/assets'
W, H = 176, 200
LEFT, TOP = 8, 88
DAY = Image.open(ASSETS / 'plaza-day.webp').convert('RGBA')
NIGHT = Image.open(ASSETS / 'plaza-night.webp').convert('RGBA')
PALETTE = json.loads((ROOT / 'public/assets/penny-kit/palette.json').read_text())


def rgb(c):
    return tuple(bytes.fromhex(c.lstrip('#')))


def save_png(im, path, colors=256):
    """A palette PNG retains soft alpha while keeping every delivery <300 KiB."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if im.mode == 'RGBA':
        # Small transparent overlays fit losslessly and keep a true RGBA channel.
        im.save(path,optimize=True)
        if path.stat().st_size <= 300*1024:
            return
        out = im.quantize(colors=colors, method=Image.Quantize.FASTOCTREE,
                         dither=Image.Dither.NONE)
    else:
        out = im.convert('RGB').quantize(colors=colors,
                method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out.save(path, optimize=True)
    assert path.stat().st_size <= 300 * 1024, (path, path.stat().st_size)


def texture_poly(im, points, source_box, tint=(1, 1, 1), outline='#543727'):
    """Map Penny's existing wood grain onto a new stepped silhouette."""
    mask = Image.new('L', im.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    box = mask.getbbox()
    tex = DAY.crop(source_box).resize((box[2]-box[0], box[3]-box[1]),
                                     Image.Resampling.BICUBIC)
    tex = Image.merge('RGBA', tuple(tex.getchannel(c).point(
        lambda v, mul=mul: round(v*mul)) for c,mul in enumerate(tint)) +
        (tex.getchannel('A'),))
    layer = Image.new('RGBA', im.size)
    layer.paste(tex, box[:2])
    im.paste(layer, (0, 0), mask)
    ImageDraw.Draw(im).line(points + [points[0]], fill=outline, width=2)


def canopy():
    # Penny's own stepped canvas and wooden ridge, mirrored to face the plaza.
    box = (550, 27, 736, 110)
    top = DAY.crop(box)
    mask = Image.new('L', top.size)
    points = [(587,29),(729,40),(731,56),(719,59),(714,83),
              (708,86),(706,99),(703,105),(693,107),(687,106),
              (681,100),(674,101),(670,105),(658,104),(651,100),
              (643,97),(636,97),(631,99),(620,97),(614,92),
              (608,93),(603,96),(592,96),(586,91),(582,89),
              (577,92),(567,91),(559,87),(553,82),(550,75),
              (552,70),(580,34)]
    ImageDraw.Draw(mask).polygon([(x-box[0],y-box[1]) for x,y in points],fill=255)
    px=top.load()
    for y in range(top.height):
        for x in range(top.width):
            r,g,b,a=px[x,y]
            if b > r+6 and b > g-4:
                # Preserve fabric shading and grain; shift its blue ramp to sage.
                lum = .25*r + .5*g + .25*b
                px[x,y]=(round(lum*.90), round(lum*.99), round(lum*.76), a)
    top.putalpha(mask)
    return ImageOps.mirror(top).resize((116,52),Image.Resampling.BICUBIC)


def hat(d, x, y, kind, color):
    edge='#543727'
    if kind == 'straw':
        d.polygon([(x+3,y+7),(x+4,y+2),(x+7,y),(x+13,y+1),
                   (x+16,y+6),(x+19,y+8),(x+17,y+10),
                   (x+1,y+10),(x,y+8)],fill=edge)
        d.polygon([(x+5,y+6),(x+6,y+2),(x+12,y+2),(x+14,y+6)],fill=color)
        d.line([(x+5,y+5),(x+13,y+5)],fill='#5e769c',width=2)
        d.line([(x+2,y+8),(x+17,y+8)],fill='#fad4a8')
        d.line([(x+7,y+2),(x+11,y+2)],fill='#fddebd')
    else:
        d.polygon([(x,y+7),(x+1,y+3),(x+5,y+1),(x+9,y+1),
                   (x+13,y+4),(x+13,y+8),(x+11,y+10),
                   (x+2,y+10)],fill=edge)
        d.polygon([(x+2,y+6),(x+3,y+3),(x+8,y+2),(x+11,y+4),
                   (x+11,y+7)],fill=color)
        d.line([(x+3,y+8),(x+10,y+8)],fill='#c3bf97')
        d.line([(x+5,y+3),(x+7,y+3)],fill='#fddebd')


def build_day(revision):
    # Broad forms painted at half resolution, then bicubic and native retouches.
    full=Image.new('RGBA',(W,H))
    texture_poly(full,[(9,42),(28,51),(28,150),(9,137)],
                 (733,108,744,173),(.89,.91,.87))
    texture_poly(full,[(28,51),(112,43),(112,141),(28,151)],
                 (565,177,619,192),(1.05,1.04,1.04))
    d=ImageDraw.Draw(full)
    # Vertical plank joints, recessed panels, and a broad upper/front highlight.
    for x in (14,21):
        d.line([(x,51),(x,138)],fill='#70462f')
    for x in (32,52,74,94,108):
        d.line([(x,55),(x,146-(x-28)//8)],fill='#94623d')
        d.line([(x+1,57),(x+1,145-(x-28)//8)],fill='#ca945e')
    d.polygon([(29,55),(111,47),(111,59),(29,68)],fill='#69442f')
    # Wood lintel / footing follow the original stall's shallow perspective.
    d.line([(28,52),(112,44)],fill='#e9ab68',width=2)
    d.line([(29,146),(112,136)],fill='#70442d',width=3)
    full=full.resize((W//2,H//2),Image.Resampling.BICUBIC).resize((W,H),Image.Resampling.BICUBIC)
    d=ImageDraw.Draw(full)
    if revision >= 2:
        # Broken strokes describe five timber tones without a flat bevel effect.
        for x,y,length,c in [(31,69,37,'#bf8854'),(31,70,17,'#d59b60'),
                              (33,132,19,'#bc8050'),(56,129,16,'#c18a55'),
                              (34,140,17,'#91613e'),(57,137,14,'#91613e'),
                              (13,91,13,'#9e6b42'),(13,94,7,'#8c5a38'),
                              (34,72,22,'#ae794c')]:
            d.line([(x,y),(x+length,y-length//10)],fill=c)
    # Display window (the source scene has no glass sky here, only reflected shade).
    d.polygon([(35,73),(75,69),(75,118),(35,122)],fill='#543727')
    d.polygon([(38,76),(72,73),(72,115),(38,118)],fill='#8a8461')
    d.polygon([(38,76),(72,73),(72,82),(38,86)],fill='#6b7156')
    d.polygon([(39,91),(71,88),(71,114),(39,118)],fill='#9fa184')
    d.line([(38,77),(70,74)],fill='#c3bf97')
    # Display rails with a pair of little pet-sized hats and a hanging blue scarf.
    d.line([(39,95),(71,92)],fill='#573c2c',width=2)
    d.line([(39,94),(71,91)],fill='#d4aa72')
    hat(d,40,81,'straw','#d5a182')
    hat(d,58,80,'knit','#9fa37e')
    d.line([(49,99),(53,99),(55,102)],fill='#816248')
    d.polygon([(48,101),(54,100),(55,107),(58,114),(54,117),
               (51,110),(49,116),(45,115),(47,108)],fill='#3e597e')
    d.line([(49,103),(50,108),(48,113)],fill='#9294a8',width=2)
    d.line([(53,104),(55,112)],fill='#5e769c',width=2)
    d.line([(46,115),(48,116)],fill='#eec5a6')
    d.polygon([(32,121),(77,116),(78,120),(33,126)],fill='#714a31')
    d.line([(33,121),(76,117)],fill='#efb06d',width=2)
    # Door is on the right, with a tiny blue-violet glazed panel and brass latch.
    d.polygon([(81,69),(106,66),(106,138),(81,141)],fill='#573727')
    d.polygon([(84,72),(103,70),(103,136),(84,138)],fill='#ab7248')
    if revision >= 2:
        texture_poly(full,[(84,72),(103,70),(103,136),(84,138)],
                     (571,176,609,193),(.98,1.02,1.04),outline='#835735')
        d=ImageDraw.Draw(full)
    d.polygon([(87,75),(100,74),(100,100),(87,102)],fill='#5e7690')
    d.polygon([(88,76),(99,75),(99,86),(88,89)],fill='#799398')
    d.line([(89,77),(95,76)],fill='#c2c8b0')
    d.line([(87,103),(101,101)],fill='#e0a462')
    d.polygon([(87,112),(100,110),(100,132),(87,134)],outline='#815233')
    d.ellipse((97,105,100,108),fill='#70442d')
    d.point((98,105),fill='#f9cb6c'); d.point((98,106),fill='#d6953b')
    d.line([(82,140),(107,137)],fill='#e7bc9e',width=2)
    # One warm-hue 1px restamp over the softened broad edges.
    for line in [[(9,44),(9,135),(28,149)],[(28,53),(28,150),(111,140)],
                 [(112,50),(112,139)]]:
        d.line(line,fill='#62402d')
    # Hanging wooden hanger sign, fixed to the left wall, entirely pictographic.
    d.line([(10,61),(2,58),(2,71)],fill='#60432e',width=2)
    d.line([(6,64),(6,71)],fill='#60432e')
    d.polygon([(1,72),(20,74),(20,90),(1,88)],fill='#543727')
    d.polygon([(3,74),(18,76),(18,88),(3,86)],fill='#d5a182')
    d.line([(9,79),(9,77),(12,77),(12,79),(15,83),(5,82),(9,79)],
           fill='#70462f',width=1)
    d.line([(3,74),(17,76)],fill='#fad4a8')
    # Awning comes last to cover timber and cast its little valance shadow.
    d.polygon([(26,51),(112,43),(112,57),(28,66)],fill='#63452e')
    full.alpha_composite(canopy(),(2,7))
    # Small wall lantern, deliberately away from the hanger sign.
    d=ImageDraw.Draw(full)
    d.line([(79,57),(79,62)],fill='#573c2c')
    d.polygon([(75,65),(79,61),(83,64),(82,67),(76,68)],fill='#543727')
    d.polygon([(76,67),(82,66),(82,77),(76,78)],fill='#6b4c2e')
    d.polygon([(78,68),(80,68),(80,75),(78,76)],fill='#f4d49b')
    d.line([(75,79),(83,78)],fill='#543727')
    if revision >= 2:
        # Reuse Penny's own tiny daisies, leaves and earthen pot instead of a flat icon.
        box=(667,112,713,155)
        plant=DAY.crop(box)
        m=Image.new('L',plant.size)
        pts=[(680,114),(688,114),(691,120),(698,119),(700,123),
             (707,123),(707,128),(713,129),(710,136),(704,137),
             (706,142),(701,145),(701,151),(681,153),(677,147),
             (677,139),(671,139),(670,133),(667,130),(670,124),
             (677,124),(677,119)]
        ImageDraw.Draw(m).polygon([(x-box[0],y-box[1]) for x,y in pts],fill=255)
        plant.putalpha(m)
        full.alpha_composite(plant.resize((25,24),Image.Resampling.BICUBIC),(92,129))
    if revision >= 3:
        # Correct the overly tall canopy shadow and enrich tiny textile folds.
        d=ImageDraw.Draw(full)
        d.line([(39,119),(72,115)],fill='#b7b18d')
        d.line([(60,85),(62,83),(66,83)],fill='#c3bf97')
        d.line([(61,87),(67,87)],fill='#83896c')
        d.line([(50,109),(48,114)],fill='#627da3')
        # Top/front warm wood strokes, short and irregular rather than vector bevels.
        for x,y,n in [(34,134,5),(58,129,7),(35,128,3),(87,118,3),(14,113,3)]:
            d.line([(x,y),(x+n,y-1)],fill='#c18a55')
    if revision >= 2:
        # Penny's scene details have soft ~1.5px density, not prop-crisp vectors.
        # Round-trip only the new window/door details; keep the source awning.
        box=(32,68,108,141)
        detail=full.crop(box)
        detail=detail.resize((61,58),Image.Resampling.BICUBIC).resize(
            detail.size,Image.Resampling.BICUBIC)
        full.paste(detail,box[:2])
    # Grain follows the original scene; no noise on alpha or the dark outlines.
    rng=random.Random(4101)
    pix=full.load()
    for y in range(H):
        for x in range(W):
            r,g,b,a=pix[x,y]
            if a>=245 and max(r,g,b)>100:
                n=round(rng.gauss(0,1.3 if revision>=2 else .5))
                pix[x,y]=(max(0,min(255,r+n)),max(0,min(255,g+n)),max(0,min(255,b+n)),253)
    return full


def night_version(day, revision):
    out=day.copy(); px=out.load()
    fit=PALETTE['environment']['night_tint']['fit_all_scenes']
    for y in range(H):
        for x in range(W):
            r,g,b,a=px[x,y]
            fall=1-.055*min(1,math.hypot((x-74)/100,(y-90)/150))
            v=[round(max(0,min(255,(fit[c][0]*n+fit[c][1])*fall)))
               for c,n in zip(('R','G','B'),(r,g,b))]
            # Repaint a local lantern pool on wood, NOT the whole facade.
            glow=math.exp(-(((x-79)/24)**2+((y-80)/35)**2))* .50
            if a>0:
                v=[round(vv*(1-glow)+lit*glow) for vv,lit in zip(v,(224,148,74))]
            px[x,y]=(*v,a)
    d=ImageDraw.Draw(out)
    d.polygon([(87,75),(100,74),(100,100),(87,102)],fill='#061537')
    d.line([(89,77),(94,76)],fill='#1d334b')
    d.point((96,80),fill='#71829e')
    # The display, rather than the sky-reflecting door, is lit from inside.
    if revision >= 2:
        if revision >= 3:
            # Repaint the displayed fabrics from the day colours so they keep
            # readable folds and warm highlights, like the book stall shelves.
            mask=Image.new('L',out.size)
            ImageDraw.Draw(mask).polygon([(38,76),(72,73),(72,115),(38,118)],fill=255)
            p=out.load(); source=day.load()
            for y in range(73,119):
                for x in range(38,73):
                    if mask.getpixel((x,y)):
                        r,g,b,a=source[x,y]; current=p[x,y]
                        lit=(min(255,r*.93+24),min(255,g*.72+35),min(255,b*.50+25))
                        p[x,y]=tuple(round(c*.30+l*.70) for c,l in zip(current[:3],lit))+(a,)
        window=Image.new('RGBA',out.size); wd=ImageDraw.Draw(window)
        wd.polygon([(38,76),(72,73),(72,115),(38,118)],
                   fill=(251,187,103,28 if revision>=3 else 42))
        out=Image.alpha_composite(out,window)
    d=ImageDraw.Draw(out)
    d.polygon([(77,67),(81,67),(81,76),(77,77)],fill='#fbbb67')
    d.line([(79,68),(79,75)],fill='#fedd92',width=1)
    d.point((79,69),fill='#fef9d9')
    return out


def foreground_cutout(im):
    # Original tree-bed leaves stay IN FRONT of the shop. Erase the overlay at
    # their original silhouette; do not paste an opaque rectangle over the art.
    im=im.copy(); a=im.getchannel('A'); d=ImageDraw.Draw(a)
    boundary=[(0,218),(10,218),(13,211),(19,213),(25,216),(30,213),
              (36,215),(42,211),(49,213),(56,217),(63,214),(70,218),
              (77,220),(84,222),(91,224),(101,226),(110,227),
              (114,230),(113,236),(104,240),(90,246),(0,260)]
    d.polygon([(x-LEFT,y-TOP) for x,y in boundary],fill=0)
    im.putalpha(a)
    return im


def floor_glow(revision):
    im=Image.new('RGBA',(W,H)); p=im.load()
    for y in range(H):
        for x in range(W):
            # Pool on the paving beyond the threshold (native coords 116,250).
            radius=((x-104)/35)**2+((y-167)/13)**2
            glow=math.exp(-radius*1.5)
            if revision >= 3:
                approach=((x-101)/20)**2+((y-151)/11)**2
                glow=min(1,glow+.42*math.exp(-approach*1.5))
            if radius<4:
                p[x,y]=(251,187,103,round(glow*(100 if revision>=2 else 90)))
    return im


def overlay(day, revision, night=False):
    result=Image.new('RGBA',(W,H))
    if night:
        result=Image.alpha_composite(result,floor_glow(revision))
    else:
        shadow=Image.new('RGBA',(W,H));d=ImageDraw.Draw(shadow)
        d.ellipse((12,139,124,158),fill=(81,58,41,31))
        result=Image.alpha_composite(result,shadow.filter(ImageFilter.GaussianBlur(2)))
    art=night_version(day,revision) if night else day
    result=Image.alpha_composite(result,art)
    return foreground_cutout(result)


def composite(base, layer):
    out=base.copy();out.alpha_composite(layer,(LEFT,TOP));return out.convert('RGB')


def screenshot(base, layer, size):
    """Register the overlay onto the supplied screenshot without replacing UI.

    Both references use the complete 3:2 scene, with a 1px border and rounded
    corners. Their existing exposure is between day and night. For an honest
    day/night review, replace only background pixels and retain UI and the pet.
    """
    shot=Image.open(ROOT/f'docs/activities/w106-live-preview/plaza-{size}.png').convert('RGB')
    w,h=shot.size; bounds=(1,1,w-1,h-1)
    scene=composite(base,layer).resize((w-2,h-2),Image.Resampling.BICUBIC)
    mask=Image.new('L',(w-2,h-2),255);d=ImageDraw.Draw(mask)
    # Observed chips and cat (preserve their exact screenshot pixels).
    if size=='desktop':
        protected=[(9,9,109,32,12),(243,53,319,94,8),
                   (478,53,544,94,8),(5,405,57,420,3),
                   (539,405,632,420,3),(122,68,173,83,3)]
        pet_box=(94,85,107,80)
    else:
        protected=[(9,9,109,32,12),(124,28,199,69,8),
                   (242,28,307,69,8),(5,196,57,211,3),
                   (225,196,319,211,3),(50,28,101,43,3)]
        pet_box=(48,43,54,41)
    for a,b,c,e,radius in protected:
        d.rounded_rectangle((a-1,b-1,c-1,e-1),radius=radius,fill=0)
    pet=Image.open(ASSETS/'animation/pet-5-idle.png').convert('RGBA')
    pet_mask=pet.getchannel('A').resize(pet_box[2:],Image.Resampling.NEAREST)
    # Include the source sprite's 1px soft fringe and CSS drop shadow.
    pet_mask=pet_mask.filter(ImageFilter.MaxFilter(3)).point(lambda a:255 if a else 0)
    pet_layer=Image.new('L',mask.size)
    pet_layer.paste(pet_mask,(pet_box[0]-1,pet_box[1]-1))
    mask=ImageChops.subtract(mask,pet_layer)
    rounded=Image.new('L',(w-2,h-2));ImageDraw.Draw(rounded).rounded_rectangle(
        (0,0,w-3,h-3),radius=15,fill=255)
    mask=ImageChops.multiply(mask,rounded)
    shot.paste(scene,bounds[:2],mask)
    return shot


def compare(day_scene,night_scene):
    out=Image.new('RGB',(510,414),'#fffbed')
    for row,(original,new) in enumerate(((DAY,day_scene),(NIGHT,night_scene))):
        out.paste(original.crop((518,20,768,223)).convert('RGB'),(2,row*207+2))
        out.paste(new.crop((0,82,250,285)),(258,row*207+2))
    return out


def placement():
    data = {'image':{'w':768,'h':512},
            'overlay':{'leftPct':LEFT/768*100,'topPct':TOP/512*100,'widthPct':W/768*100},
            'hotspot':{'leftPct':16/768*100,'topPct':134/512*100,
                       'widthPct':112/768*100,'heightPct':110/512*100},
            'door':{'xPct':108/768*100,'yPct':254/512*100}}
    return {key:{k:round(v,6) for k,v in value.items()} for key,value in data.items()}


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--round',type=int,choices=(1,2,3),default=3)
    parser.add_argument('--deliver',action='store_true');args=parser.parse_args()
    rd=SCRATCH/f'round-{args.round}';rd.mkdir(parents=True,exist_ok=True)
    day=build_day(args.round)
    overlays={t:overlay(day,args.round,t=='night') for t in ('day','night')}
    scenes={t:composite(b,overlays[t]) for t,b in (('day',DAY),('night',NIGHT))}
    for t in ('day','night'):
        save_png(overlays[t],rd/f'exterior-{t}.png')
        save_png(scenes[t],rd/f'plaza-with-shop-{t}.png')
        for size in ('desktop','mobile'):
            save_png(screenshot(DAY if t=='day' else NIGHT,overlays[t],size),
                     rd/f'plaza-with-shop-{t}-{size}.png')
    comp=compare(scenes['day'],scenes['night']);save_png(comp,rd/'compare.png')
    if args.deliver:
        target=ROOT/'public/assets/penny-kit/shop'
        compare_path=ROOT/'docs/activities/penny-kit-compare/shop-exterior-compare.png'
        # Final outputs are only created once; refuse accidental source overwrites.
        for name in ('exterior-day.png','exterior-night.png','placement.json'):
            assert not (target/name).exists(), f'Refusing to overwrite {name}'
        assert not compare_path.exists(), 'Refusing to overwrite an existing comparison'
        target.mkdir(parents=True,exist_ok=True)
        for t in ('day','night'):
            save_png(overlays[t],target/f'exterior-{t}.png')
            overlays[t]=Image.open(target/f'exterior-{t}.png').convert('RGBA')
            scenes[t]=composite(DAY if t=='day' else NIGHT,overlays[t])
            save_png(scenes[t],SCRATCH/f'plaza-with-shop-{t}.png')
            for size in ('desktop','mobile'):
                save_png(screenshot(DAY if t=='day' else NIGHT,overlays[t],size),
                         SCRATCH/f'plaza-with-shop-{t}-{size}.png')
        save_png(compare(scenes['day'],scenes['night']),compare_path)
        (target/'placement.json').write_text(json.dumps(placement(),indent=2)+'\n')
    print(json.dumps(placement(),indent=2))
    print('Review images:',rd.relative_to(ROOT))


if __name__=='__main__':
    main()
