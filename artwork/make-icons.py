# Draws the extension's icons ("yE", Inter Bold) at every size, in three variants:
#   light/ (A): grey "y", orange "E", transparent: for light toolbars and the manifest icons
#   dark/  (C): white "y", orange "E" on a dark tile: for dark toolbars
#   tile/  (B): white "yE" on an orange tile: not used at the moment
# and copies the ones the extension uses into src/data/icons (light) and src/data/icons/dark.
# Needs: pip install cairocffi, and the Inter font (OFL) installed.
#   python3 artwork/make-icons.py
import cairocffi as cairo, os, shutil, pathlib
ORANGE=(1,0x6c/255,0x09/255); GREY=(0x60/255,)*3; WHITE=(1,1,1); DARK=(0x2b/255,0x2a/255,0x33/255)
def rr(cr,x,y,w,h,r):
    import math
    cr.new_sub_path()
    cr.arc(x+w-r,y+r,r,-math.pi/2,0); cr.arc(x+w-r,y+h-r,r,0,math.pi/2)
    cr.arc(x+r,y+h-r,r,math.pi/2,math.pi); cr.arc(x+r,y+r,r,math.pi,3*math.pi/2); cr.close_path()
def draw(cr,s,variant):
    tile = variant in ('tile','dark')
    if tile:
        m = s*0.04 if s>=32 else 0
        rr(cr,m,m,s-2*m,s-2*m,s*0.22); cr.set_source_rgb(*(ORANGE if variant=='tile' else DARK)); cr.fill()
    cols = {'light':(GREY,ORANGE),'tile':(WHITE,WHITE),'dark':(WHITE,ORANGE)}[variant]
    cr.select_font_face('Inter', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    fs = s*(0.70 if tile else 0.86); cr.set_font_size(fs)
    ey=cr.text_extents('y'); ee=cr.text_extents('E')
    gap = -s*0.01
    w = ey[4]+gap+ee[2]+ee[0]
    # vertical: centre cap height of E plus descender of y
    top = ee[1]; bottom = ey[1]+ey[3]
    h = bottom-top
    x0 = (s-w)/2 - ey[0]*0
    base = (s-h)/2 - top + (s*0.0)
    cr.move_to(x0, base); cr.set_source_rgb(*cols[0]); cr.show_text('y')
    cr.move_to(x0+ey[4]+gap, base); cr.set_source_rgb(*cols[1]); cr.show_text('E')
def icon(s,variant,path):
    surf=cairo.ImageSurface(cairo.FORMAT_ARGB32,s,s); cr=cairo.Context(surf)
    fo=cairo.FontOptions(); fo.set_antialias(cairo.ANTIALIAS_GRAY); fo.set_hint_style(cairo.HINT_STYLE_NONE); cr.set_font_options(fo)
    draw(cr,s,variant); surf.write_to_png(path)
if __name__ == '__main__':
    root = pathlib.Path(__file__).resolve().parent.parent
    out = root / 'artwork' / 'icons'
    sizes = [16, 32, 48, 64, 128, 256, 512]
    for v in ('light', 'dark', 'tile'):
        (out / v).mkdir(parents=True, exist_ok=True)
        for s in sizes:
            icon(s, v, str(out / v / f'{s}.png'))
    ext = root / 'src' / 'data' / 'icons'
    (ext / 'dark').mkdir(exist_ok=True)
    for s in sizes:
        shutil.copyfile(out / 'light' / f'{s}.png', ext / f'{s}.png')
    for s in (16, 32, 48, 64):
        shutil.copyfile(out / 'dark' / f'{s}.png', ext / 'dark' / f'{s}.png')
    shutil.copyfile(out / 'light' / '128.png', root / 'docs' / 'img' / 'icon-128.png')
    shutil.copyfile(out / 'light' / '32.png', root / 'docs' / 'img' / 'favicon-32.png')
    shutil.copyfile(out / 'dark' / '128.png', root / 'docs' / 'img' / 'icon-dark-128.png')
    shutil.copyfile(out / 'dark' / '32.png', root / 'docs' / 'img' / 'favicon-dark-32.png')
    print('icons written')
