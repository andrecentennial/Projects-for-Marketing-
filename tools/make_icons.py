"""Draws the project icon set: one glass-tile style, each project in its own colours.

Run: python3 tools/make_icons.py
Writes brand/icons/<project>.png (1024 px) and copies sized versions into each
app's assets and each website (favicon.png, apple-touch-icon.png).
"""
import math
import os
import shutil

import cairocffi as cairo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'brand', 'icons')
S = 1024


def hexc(h, a=1.0):
    h = h.lstrip('#')
    return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)


def squircle(ctx, x, y, w, h, r):
    """Continuous-corner rounded square (close to the iOS shape)."""
    k = 0.62  # how far the curve control points reach; higher = smoother corner
    ctx.new_path()
    ctx.move_to(x + r, y)
    ctx.line_to(x + w - r, y)
    ctx.curve_to(x + w - r * (1 - k), y, x + w, y + r * (1 - k), x + w, y + r)
    ctx.line_to(x + w, y + h - r)
    ctx.curve_to(x + w, y + h - r * (1 - k), x + w - r * (1 - k), y + h, x + w - r, y + h)
    ctx.line_to(x + r, y + h)
    ctx.curve_to(x + r * (1 - k), y + h, x, y + h - r * (1 - k), x, y + h - r)
    ctx.line_to(x, y + r)
    ctx.curve_to(x, y + r * (1 - k), x + r * (1 - k), y, x + r, y)
    ctx.close_path()


def rrect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def tile(ctx, top, bottom, glow, full_bleed):
    """Background: diagonal gradient, a soft glow and a glassy top highlight."""
    if full_bleed:
        ctx.rectangle(0, 0, S, S)
    else:
        squircle(ctx, 0, 0, S, S, 230)
    ctx.save()
    ctx.clip_preserve()
    g = cairo.LinearGradient(0, 0, S, S)
    g.add_color_stop_rgba(0, *hexc(top))
    g.add_color_stop_rgba(1, *hexc(bottom))
    ctx.set_source(g)
    ctx.fill()
    rg = cairo.RadialGradient(S * 0.72, S * 0.22, 0, S * 0.72, S * 0.22, S * 0.6)
    rg.add_color_stop_rgba(0, *hexc(glow, 0.45))
    rg.add_color_stop_rgba(1, *hexc(glow, 0))
    ctx.set_source(rg)
    ctx.paint()
    hi = cairo.LinearGradient(0, 0, 0, S * 0.5)
    hi.add_color_stop_rgba(0, 1, 1, 1, 0.20)
    hi.add_color_stop_rgba(1, 1, 1, 1, 0)
    ctx.set_source(hi)
    ctx.rectangle(0, 0, S, S * 0.5)
    ctx.fill()
    ctx.restore()


def shadowed(ctx, draw, dy=18, alpha=0.28):
    """Draw a glyph with a soft drop shadow underneath it."""
    for i, a in ((3, alpha * 0.35), (2, alpha * 0.5), (1, alpha)):
        ctx.save()
        ctx.translate(0, dy * i / 3)
        draw(ctx, (0, 0, 0, a / 3))
        ctx.restore()
    draw(ctx, None)


# ---------- glyphs (drawn inside a 1024 square, centred) ----------

def bus(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#ffffff')); rrect(ctx, 292, 250, 440, 470, 90); ctx.fill()
    ctx.set_source_rgba(*c('#2ec4b6')); rrect(ctx, 340, 310, 344, 200, 34); ctx.fill()
    ctx.set_source_rgba(*c('#0b2a3c')); rrect(ctx, 352, 560, 92, 64, 24); ctx.fill(); rrect(ctx, 580, 560, 92, 64, 24); ctx.fill()
    ctx.set_source_rgba(*c('#ffffff')); rrect(ctx, 320, 700, 96, 92, 30); ctx.fill(); rrect(ctx, 608, 700, 96, 92, 30); ctx.fill()
    ctx.set_source_rgba(*c('#ffb703')); rrect(ctx, 432, 270, 160, 22, 11); ctx.fill()


def sun_panel(ctx, shade):
    c = lambda h, a=1: shade or hexc(h, a)
    ctx.set_source_rgba(*c('#e2a52b'))
    ctx.arc(512, 410, 150, 0, 2 * math.pi); ctx.fill()
    ctx.set_line_width(34); ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(8):
        a = i * math.pi / 4
        ctx.move_to(512 + math.cos(a) * 205, 410 + math.sin(a) * 205)
        ctx.line_to(512 + math.cos(a) * 262, 410 + math.sin(a) * 262)
    ctx.stroke()
    # tilted solar panel in front of the sun
    ctx.save(); ctx.translate(512, 690); ctx.transform(cairo.Matrix(1, 0, -0.35, 1, 0, 0))
    ctx.set_source_rgba(*c('#1e8a5e')); rrect(ctx, -250, -120, 500, 200, 26); ctx.fill()
    if not shade:
        ctx.set_source_rgba(*hexc('#f4d58a', 0.9)); ctx.set_line_width(8); rrect(ctx, -250, -120, 500, 200, 26); ctx.stroke()
        ctx.set_source_rgba(*hexc('#c9f2dc', 0.85)); ctx.set_line_width(12)
        for x in (-125, 0, 125):
            ctx.move_to(x, -110); ctx.line_to(x, 70)
        ctx.move_to(-240, -20); ctx.line_to(240, -20); ctx.stroke()
    ctx.restore()


def clock_bars(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#ffffff')); ctx.arc(512, 470, 250, 0, 2 * math.pi); ctx.fill()
    ctx.set_source_rgba(*c('#1d1d1b')); ctx.set_line_width(40); ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.move_to(512, 470); ctx.line_to(512, 320); ctx.move_to(512, 470); ctx.line_to(620, 540); ctx.stroke()
    ctx.arc(512, 470, 30, 0, 2 * math.pi); ctx.fill()
    ctx.set_source_rgba(*c('#e8902a')); rrect(ctx, 300, 790, 250, 54, 27); ctx.fill()
    ctx.set_source_rgba(*c('#ffffff')); rrect(ctx, 580, 790, 144, 54, 27); ctx.fill()


def court(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#d9a066')); rrect(ctx, 220, 300, 584, 420, 40); ctx.fill()
    if not shade:
        ctx.set_source_rgba(1, 1, 1, 0.9); ctx.set_line_width(14)
        rrect(ctx, 250, 330, 524, 360, 22); ctx.stroke()
        ctx.arc(512, 510, 70, 0, 2 * math.pi); ctx.stroke()
    # curtain coming down between courts
    ctx.set_source_rgba(*c('#f07b2a')); rrect(ctx, 478, 210, 68, 470, 24); ctx.fill()
    ctx.set_source_rgba(*c('#ffffff'))
    ctx.move_to(512, 820); ctx.line_to(462, 760); ctx.line_to(562, 760); ctx.close_path(); ctx.fill()


def slash(ctx, shade):
    c = lambda h, a=1: shade or hexc(h, a)
    if not shade:  # a gold slash streak behind the blade
        ctx.save(); ctx.translate(512, 512); ctx.rotate(math.pi / 4)
        g = cairo.LinearGradient(-380, 0, 380, 0)
        g.add_color_stop_rgba(0, *hexc('#ffca3a', 0)); g.add_color_stop_rgba(.5, *hexc('#ffca3a', .95)); g.add_color_stop_rgba(1, *hexc('#ffca3a', 0))
        ctx.set_source(g); ctx.move_to(-380, 0); ctx.curve_to(-120, -34, 120, -34, 380, 0); ctx.curve_to(120, 14, -120, 14, -380, 0); ctx.fill()
        ctx.restore()
    ctx.save(); ctx.translate(512, 512); ctx.rotate(-math.pi / 4); ctx.scale(1.25, 1.25)
    ctx.set_source_rgba(*c('#f3f0ff')); ctx.move_to(-36, -320); ctx.line_to(0, -370); ctx.line_to(36, -320); ctx.line_to(30, 130); ctx.line_to(-30, 130); ctx.close_path(); ctx.fill()
    if not shade:
        ctx.set_source_rgba(*hexc('#b9b2e6', .9)); ctx.move_to(0, -360); ctx.line_to(0, 125); ctx.set_line_width(8); ctx.stroke()
    ctx.set_source_rgba(*c('#ffca3a')); rrect(ctx, -120, 130, 240, 48, 24); ctx.fill()
    ctx.set_source_rgba(*c('#c62a37')); rrect(ctx, -26, 178, 52, 140, 20); ctx.fill()
    ctx.set_source_rgba(*c('#ffca3a')); ctx.arc(0, 330, 30, 0, 2 * math.pi); ctx.fill()
    ctx.restore()


def math_bubble(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#ffffff')); rrect(ctx, 220, 230, 584, 470, 120); ctx.fill()
    ctx.move_to(330, 690); ctx.line_to(300, 820); ctx.line_to(450, 690); ctx.close_path(); ctx.fill()
    ctx.set_source_rgba(*c('#5b5bd6')); ctx.set_line_width(54); ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.move_to(360, 465); ctx.line_to(664, 465); ctx.stroke()
    ctx.arc(512, 360, 40, 0, 2 * math.pi); ctx.fill(); ctx.arc(512, 570, 40, 0, 2 * math.pi); ctx.fill()
    ctx.set_source_rgba(*c('#c6f432')); ctx.arc(760, 260, 70, 0, 2 * math.pi); ctx.fill()


def monogram(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#ffffff'))
    ctx.select_font_face('DejaVu Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(430)
    xb, yb, w, h, *_ = ctx.text_extents('AB')
    ctx.move_to(512 - w / 2 - xb, 560 + h / 2 - h * 0.35)
    ctx.show_text('AB')
    ctx.set_source_rgba(*c('#ffc23d')); rrect(ctx, 330, 760, 364, 40, 20); ctx.fill()


def toolkit(ctx, shade):
    c = lambda h: shade or hexc(h)
    ctx.set_source_rgba(*c('#ffffff')); rrect(ctx, 250, 290, 524, 400, 70); ctx.fill()
    ctx.set_source_rgba(*c('#c8173f'))
    ctx.move_to(450, 380); ctx.line_to(640, 490); ctx.line_to(450, 600); ctx.close_path(); ctx.fill()
    ctx.set_source_rgba(*c('#ffffff'))
    for i, x in enumerate((300, 420, 540)):
        rrect(ctx, x, 760, 90, 40 + i * 30, 18)
    ctx.fill()


PROJECTS = {
    # name: (top, bottom, glow, glyph, app asset folder, web folders)
    'rideeasy':      ('#123b57', '#071a28', '#2ec4b6', bus, '01-sudbury-bus-pass/assets', ['01-sudbury-bus-pass/website']),
    'drecoszns':     ('#14573f', '#082b21', '#e2a52b', sun_panel, '02-drecoszns-solar/assets', ['02-drecoszns-solar/website']),
    'breakboard':    ('#d8452b', '#9e2a16', '#e8902a', clock_bars, None, ['03-gym-scheduler/website', '03-gym-scheduler/web']),
    'courtcommand':  ('#2b2420', '#120e0c', '#f07b2a', court, None, ['04-gym-automation/website']),
    'banditbreaker': ('#2a1b4d', '#120a24', '#c62a37', slash, None, ['05-roblox-games/website']),
    'mathbuddy':     ('#6a6af0', '#3b3bb0', '#c6f432', math_bubble, None, ['06-math-tutor-chatbot/website', '06-math-tutor-chatbot/public']),
    'portfolio':     ('#2a5ce8', '#1636a8', '#ffc23d', monogram, None, ['07-portfolio-website']),
    'toolkit':       ('#e0244e', '#8f0f2c', '#ffb703', toolkit, None, ['08-creator-toolkit']),
}


def render(name, top, bottom, glow, glyph, full_bleed=False, glyph_only=False, solid=None, bg=None):
    """solid: draw every glyph part in one colour (Android themed icons, iOS tinted).
    bg: plain background colour instead of the gradient tile (iOS dark and tinted)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    ctx = cairo.Context(surf)
    ctx.set_antialias(cairo.ANTIALIAS_BEST)
    if bg:
        ctx.set_source_rgba(*hexc(bg)); ctx.paint()
    elif not glyph_only:
        tile(ctx, top, bottom, glow, full_bleed)
    if glyph_only:  # Android adaptive layers: keep the glyph inside the 66% safe circle
        ctx.translate(S * 0.17, S * 0.17); ctx.scale(0.66, 0.66)
    if solid:
        return one_colour(glyph, glyph_only, bg)
    shadowed(ctx, glyph)
    return surf


def one_colour(glyph, glyph_only, bg):
    """One-colour version that keeps detail: light parts solid, dark parts (windows,
    panel cells) cut out, so the system can tint it without it becoming a blob."""
    from PIL import Image
    import io
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    ctx = cairo.Context(surf); ctx.set_antialias(cairo.ANTIALIAS_BEST)
    if glyph_only:
        ctx.translate(S * 0.17, S * 0.17); ctx.scale(0.66, 0.66)
    glyph(ctx, None)
    buf = io.BytesIO(); surf.write_to_png(buf); buf.seek(0)
    im = Image.open(buf).convert('RGBA')
    lum = im.convert('L').point(lambda v: max(0, min(255, int((v - 60) * 255 / 160))))
    from PIL import ImageChops
    alpha = ImageChops.multiply(im.getchannel('A'), lum)
    out = Image.new('RGBA', (S, S), (255, 255, 255, 0)); out.putalpha(alpha)
    if bg:
        base = Image.new('RGBA', (S, S), hexc_int(bg)); base.alpha_composite(out); out = base
    b = io.BytesIO(); out.save(b, 'PNG'); b.seek(0)
    return cairo.ImageSurface.create_from_png(b)


def hexc_int(h):
    return tuple(int(c * 255) for c in hexc(h))


def background_only(top, bottom, glow):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    tile(cairo.Context(surf), top, bottom, glow, True)
    return surf


def opaque(path):
    """App Store rejects icons with an alpha channel."""
    from PIL import Image
    Image.open(path).convert('RGB').save(path)


def save_resized(src, dst, px):
    from PIL import Image
    Image.open(src).resize((px, px), Image.LANCZOS).save(dst)


TITLES = {'rideeasy': 'RideEasy', 'drecoszns': 'Drecoszns', 'breakboard': 'BreakBoard', 'courtcommand': 'CourtCommand',
          'banditbreaker': 'Bandit Breaker', 'mathbuddy': 'Mathbuddy', 'portfolio': 'Andre Blake', 'toolkit': 'Creator Toolkit'}


def write_manifest(web, name, colour):
    """Lets Android 'Add to Home screen' use the right icon, cut to the phone's own shape."""
    import json
    m = {'name': TITLES[name], 'short_name': TITLES[name], 'start_url': './', 'display': 'standalone',
         'background_color': colour, 'theme_color': colour,
         'icons': [{'src': 'favicon.png', 'sizes': '64x64', 'type': 'image/png'},
                   {'src': 'apple-touch-icon.png', 'sizes': '180x180', 'type': 'image/png'},
                   {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]}
    with open(os.path.join(ROOT, web, 'manifest.webmanifest'), 'w') as f:
        json.dump(m, f, indent=2); f.write('\n')


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, (top, bottom, glow, glyph, app, webs) in PROJECTS.items():
        rounded = os.path.join(OUT, f'{name}.png')
        render(name, top, bottom, glow, glyph).write_to_png(rounded)
        # Store and home-screen icons must be full-bleed squares; the system rounds the corners.
        square = os.path.join(OUT, f'{name}-square.png')
        render(name, top, bottom, glow, glyph, full_bleed=True).write_to_png(square)
        if app:
            a = lambda f: os.path.join(ROOT, app, f)
            shutil.copy(square, a('icon.png')); opaque(a('icon.png'))
            # iOS 18+: dark and tinted Home Screen looks
            render(name, top, bottom, glow, glyph, full_bleed=True, bg='#101114').write_to_png(a('icon-dark.png'))
            opaque(a('icon-dark.png'))
            render(name, top, bottom, glow, glyph, full_bleed=True, bg='#000000', solid='#ffffff').write_to_png(a('icon-tinted.png'))
            opaque(a('icon-tinted.png'))
            # Android: separate layers so every phone maker can cut its own shape (circle, squircle, teardrop)
            render(name, top, bottom, glow, glyph, glyph_only=True).write_to_png(a('adaptive-icon.png'))
            background_only(top, bottom, glow).write_to_png(a('adaptive-background.png'))
            render(name, top, bottom, glow, glyph, glyph_only=True, solid='#ffffff').write_to_png(a('monochrome-icon.png'))
            save_resized(rounded, os.path.join(ROOT, app, 'favicon.png'), 48)
        for web in webs:
            save_resized(rounded, os.path.join(ROOT, web, 'favicon.png'), 64)
            save_resized(square, os.path.join(ROOT, web, 'apple-touch-icon.png'), 180)
            save_resized(square, os.path.join(ROOT, web, 'icon-512.png'), 512)
            write_manifest(web, name, bottom)
        print('drew', name)


if __name__ == '__main__':
    main()
