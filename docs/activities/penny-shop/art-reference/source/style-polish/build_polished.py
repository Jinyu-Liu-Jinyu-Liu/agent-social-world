"""Rebuild only the material-polished files. Requires Python3 + Pillow.

Run from anywhere: python3 /path/to/kit/source/style-polish/build_polished.py
All inputs are included in this package; no source repository/network required.
Geometry, icon files, placements, slots, exterior art and room bases are locked.
"""
from pathlib import Path
from PIL import Image,ImageFilter,ImageChops,ImageDraw
import json,hashlib,math,io

HERE=Path(__file__).resolve().parent
KIT=HERE.parents[1]
ART=KIT/'public/assets/penny-kit'
PRE=KIT/'preview'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
locks=json.loads((HERE/'locked-input-hashes.json').read_text())
assert all(sha(KIT/p)==h for p,h in locks.items()),'Locked input changed'
records=[]

def png(im,path):
    im=im.convert('RGBA' if 'A' in im.getbands() else 'RGB')
    for step in (1,2,3,4,5,6,7,8,10,12,16):
        bands=list(im.split())
        bands[:3]=[b.point(lambda v,s=step:min(255,round(v/s)*s)) for b in bands[:3]]
        q=Image.merge(im.mode,bands);buf=io.BytesIO()
        q.save(buf,format='PNG',optimize=True,compress_level=9)
        if len(buf.getvalue())<=307200:
            path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(buf.getvalue())
            records.append({'path':str(path.relative_to(KIT)),'bytes':len(buf.getvalue()),'mode':im.mode,'channelStep':step,'sha256':sha(path)})
            return q
    raise RuntimeError(f'Cannot fit PNG: {path}')

ref=Image.open(HERE/'reference/sofa-v3-day.webp').convert('L').crop((752,283,784,329))
smooth=ref.filter(ImageFilter.GaussianBlur(2))
residual=[a-b for a,b in zip(ref.getdata(),smooth.getdata())]

def grain(im,rects,strength):
    p=im.load()
    for index,(x0,y0,x1,y1) in enumerate(rects):
        for y in range(y0,y1):
            for x in range(x0,x1):
                xx=(x-x0+index*7)%62;xx=xx if xx<32 else 61-xx
                yy=(y-y0+index*13)%90;yy=yy if yy<46 else 89-yy
                d=max(-8,min(8,residual[yy*32+xx]))*strength
                fade=max(0,min(1,(x-x0)/4,(x1-1-x)/4,(y-y0)/5,(y1-1-y)/5))
                old=p[x,y];p[x,y]=tuple(max(0,min(255,round(c+d*fade))) for c in old[:3])+old[3:]
    return im

def weaken_inner_bevel(im,time):
    p=im.load()
    # Weakens only selected repeated interior highlights; not silhouettes,
    # corners, handles or structural dark join lines.
    for x in (764,852):
        for y in range(100,323):
            amount=.24*(.5+.5*math.sin((y-100)*.077))
            for xx in (x,x+1):
                old=p[xx,y];fill=p[xx+4,y]
                p[xx,y]=tuple(round(a*(1-amount)+b*amount) for a,b in zip(old[:3],fill[:3]))+old[3:]
    return im

for time in ('day','night'):
    raw=Image.open(HERE/f'input-home/closet-{time}.png').convert('RGBA')
    im=grain(raw.copy(),[(767,95,821,324),(853,95,907,324)],.52 if time=='day' else .30)
    im=weaken_inner_bevel(im,time)
    if time=='night':
        p=im.load()
        for y in range(60,367):
            for x in range(739,956):
                r,g,b,a=p[x,y]
                if a<128:continue
                warm=((x-739)/217)**2*math.exp(-((y-235)/200)**2)
                p[x,y]=(min(255,round(r+21*warm)),min(255,round(g+11*warm)),min(255,round(b+2*warm)),a)
    assert im.getchannel('A').tobytes()==raw.getchannel('A').tobytes()
    png(im,ART/f'home/closet-{time}.png')
    inside=Image.open(HERE/f'input-home/closet-inside-{time}.png').convert('RGB')
    inside=grain(inside,[(230,98,858,157),(232,215,590,420),(616,195,858,267),(616,303,858,418),(230,449,858,565)],.38 if time=='day' else .23)
    # Shallow cabinet contact shading belongs just beneath shelves, not on
    # the entire scene or product icons. Shelf geometry is unchanged.
    pix=inside.load()
    for sy,x0,x1 in [(182,228,860),(298,614,860),(442,228,860)]:
        for y in range(sy,sy+6):
            a=(1-(y-sy)/6)*(.026 if time=='day' else .018)
            for x in range(x0,x1):pix[x,y]=tuple(round(v*(1-a)) for v in pix[x,y])
    png(inside,ART/f'home/closet-inside-{time}.png')

def render_items(base,slots,time):
    scene=base.convert('RGBA')
    for name,s in slots.items():
        icon=Image.open(KIT/f'public/assets/wardrobe/icons/{name}@2x.png').convert('RGBA')
        n=round(128*s['scale']);icon=icon.resize((n,n),Image.Resampling.NEAREST)
        if time=='night':
            b=list(icon.split())
            coeff=[(.74,0),(.64,0),(.57,0)]
            b[:3]=[v.point(lambda x,a=a,c=c:max(0,min(255,round(x*a+c)))) for v,(a,c) in zip(b[:3],coeff)]
            icon=Image.merge('RGBA',b)
        scene.alpha_composite(icon,(round(s['xPct']*10.86-n/2),round(s['yPct']*7.24-n)))
    return scene

for time in ('day','night'):
    room=Image.open(ART/f'home/living-room-{time}.png').convert('RGBA')
    room.alpha_composite(Image.open(ART/f'home/closet-{time}.png').convert('RGBA'))
    png(room.convert('RGB'),PRE/f'home-with-closet-{time}.png')
    inner=render_items(Image.open(ART/f'home/closet-inside-{time}.png'),json.loads((ART/'home/closet-slots.json').read_text()),time)
    png(inner.convert('RGB'),PRE/f'closet-inside-with-items-{time}.png')

# Native-material comparison is clearer than shrinking a large multi-room atlas.
for family,name,box in [('home','closet',(738,65,956,345))]:
    sheet=Image.new('RGB',(620,640),'#fffbed');d=ImageDraw.Draw(sheet)
    for row,time in enumerate(('day','night')):
        current=Image.open(ART/f'home/closet-{time}.png').convert('RGBA');reference=Image.open(HERE/f'reference/sofa-v3-{time}.webp').convert('RGBA').crop((724,100,1024,380));crop=current.crop(box)
        backdrop=Image.new('RGBA',crop.size,'#e9b9a1' if time=='day' else '#57455b');backdrop.alpha_composite(crop)
        sheet.paste(backdrop.convert('RGB'),(0,row*320+22));sheet.paste(reference.convert('RGB'),(310,row*320+22))
        d.text((5,row*320+5),f'Polished {family} {time}: native 1x',fill='#604331');d.text((315,row*320+5),'Penny original: native 1x',fill='#604331')
    png(sheet,KIT/f'docs/activities/penny-kit-compare/{name}-compare.png')

assert all(sha(KIT/p)==h for p,h in locks.items()),'A locked asset changed'
report={'version':'home-material-polish-only-1','lockedFilesUnchanged':len(locks),'geometry':'unchanged; all retained placements/slots and exterior art remain byte-identical','alphaPreserved':True,'export':'RGB/RGBA with optional low-amplitude per-channel quantization; no global palette','files':records}
(KIT/'home-build-validation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'written':len(records),'locked':len(locks),'maxPngBytes':max(p['bytes'] for p in records)},indent=2))
