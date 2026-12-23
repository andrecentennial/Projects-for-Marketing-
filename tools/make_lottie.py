"""Draw the two loading animations as Lottie JSON (original artwork, no outside files).

    python3 tools/make_lottie.py

Writes:
  01-sudbury-bus-pass/assets/lottie/loading.json  - NorthRoute: a bus rolls along, wheels turning,
                                                    tap-to-ride waves pulsing above it
  02-drecoszns-solar/assets/lottie/loading.json   - Drecoszns: the sun's rays turn, the sun glows,
                                                    three panels bob and shine over a green hill

Both loop seamlessly (3 s at 30 fps) and have a transparent background, so the loading screen's
own colour shows behind them.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
FR, OP, W, H = 30, 90, 400, 400


def hexrgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1]


def static(v):
    return {'a': 0, 'k': v}


def anim(frames):
    """frames: list of (t, value). Smooth ease in and out between keyframes."""
    out = []
    for i, (t, v) in enumerate(frames):
        v = v if isinstance(v, list) else [v]
        k = {'t': t, 's': v}
        if i < len(frames) - 1:
            n = len(v)
            k['o'] = {'x': [0.45] * n, 'y': [0] * n}
            k['i'] = {'x': [0.55] * n, 'y': [1] * n}
        out.append(k)
    return {'a': 1, 'k': out}


def linear(frames):
    a = anim(frames)
    for k in a['k'][:-1]:
        n = len(k['s'])
        k['o'] = {'x': [0] * n, 'y': [0] * n}
        k['i'] = {'x': [1] * n, 'y': [1] * n}
    return a


def tr(a=(0, 0), p=(0, 0), s=None, r=None, o=None):
    return {
        'a': static(list(a)), 'p': p if isinstance(p, dict) else static(list(p)),
        's': s if isinstance(s, dict) else static(s or [100, 100]),
        'r': r if isinstance(r, dict) else static(r or 0),
        'o': o if isinstance(o, dict) else static(100 if o is None else o),
    }


def fill(color, opacity=100):
    return {'ty': 'fl', 'c': static(hexrgb(color)), 'o': static(opacity), 'r': 1}


def stroke(color, width, opacity=100):
    return {'ty': 'st', 'c': static(hexrgb(color)), 'o': opacity if isinstance(opacity, dict) else static(opacity),
            'w': static(width), 'lc': 2, 'lj': 2}


def rect(x, y, w, h, r=0):
    return {'ty': 'rc', 'p': static([x, y]), 's': static([w, h]), 'r': static(r)}


def ellipse(x, y, w, h=None):
    return {'ty': 'el', 'p': static([x, y]), 's': static([w, h if h is not None else w])}


def group(name, shapes, transform=None):
    t = {'ty': 'tr', **(transform or tr())}
    return {'ty': 'gr', 'nm': name, 'it': shapes + [t]}


def layer(ind, name, groups, ks=None):
    return {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': name, 'sr': 1, 'ks': ks or tr(), 'ao': 0,
            'shapes': groups, 'ip': 0, 'op': OP, 'st': 0, 'bm': 0}


def doc(name, layers):
    # Lottie draws the first layer on top, so callers list front-to-back.
    for i, l in enumerate(layers, 1):
        l['ind'] = i
    return {'v': '5.7.4', 'fr': FR, 'ip': 0, 'op': OP, 'w': W, 'h': H, 'nm': name, 'ddd': 0,
            'assets': [], 'layers': layers}


# ---------------------------------------------------------------- Drecoszns: sun and panels
def solar():
    sun_c, ray_c, hill_c, panel_c, line_c = '#E2A52B', '#F2C15B', '#12704A', '#1F8A5F', '#D5E6DC'
    cx, cy = 200, 150
    rays = []
    for i in range(8):
        rays.append(group(f'ray{i}', [rect(0, -88, 12, 30, 6), fill(ray_c)],
                          tr(p=(0, 0), r=i * 45)))
    ray_layer = layer(0, 'rays', rays, tr(p=(cx, cy), r=linear([(0, 0), (OP, 360)])))
    glow = layer(0, 'glow', [group('glow', [ellipse(0, 0, 150), fill(sun_c, 22)])],
                 tr(p=(cx, cy), s=anim([(0, [92, 92]), (45, [108, 108]), (OP, [92, 92])])))
    sun = layer(0, 'sun', [group('sun', [ellipse(0, 0, 112), fill(sun_c)])],
                tr(p=(cx, cy), s=anim([(0, [100, 100]), (45, [105, 105]), (OP, [100, 100])])))
    hill = layer(0, 'hill', [group('hill', [ellipse(200, 335, 380, 120), fill(hill_c)])])
    panels = []
    for i, x in enumerate((112, 200, 288)):
        d = i * 10  # stagger so they ripple
        bob = anim([(0, [x, 300]), (15 + d, [x, 290]), (45 + d, [x, 300]), (OP, [x, 300])])
        shine = group('shine', [rect(-26, 0, 10, 50, 2), fill('#FFFFFF', 0)],
                      tr(p=anim([(0, [0, 0]), (30 + d, [0, 0]), (55 + d, [52, 0]), (OP, [52, 0])]),
                         o=anim([(0, 0), (30 + d, 0), (40 + d, 45), (55 + d, 0), (OP, 0)])))
        body = group('panel', [rect(0, 0, 72, 46, 6), fill(panel_c), stroke(line_c, 3)])
        grid = group('grid', [rect(0, 0, 2, 46), rect(-18, 0, 2, 46), rect(18, 0, 2, 46), rect(0, 0, 72, 2),
                              fill(line_c, 70)])
        panels.append(layer(0, f'panel{i}', [shine, grid, body], tr(p=bob, s=[100, 100])))
        # skew the panel a little so it reads as tilted toward the sun
        panels[-1]['ks']['sk'] = static(-12)
        panels[-1]['ks']['sa'] = static(0)
    return doc('Drecoszns loading', panels + [hill, sun, glow, ray_layer])


# ---------------------------------------------------------------- NorthRoute: bus and tap waves
def bus():
    body_c, glass_c, accent, wheel_c, road_c, wave_c = '#F4F7FB', '#2EC4B6', '#FFB703', '#141E33', '#93A1B8', '#2EC4B6'
    bounce = anim([(0, [200, 205]), (22, [200, 201]), (45, [200, 205]), (67, [200, 201]), (OP, [200, 205])])
    windows = [rect(x, -22, 34, 26, 5) for x in (-62, -20, 22)]
    bus_body = group('body', [rect(0, 0, 200, 96, 18), fill(body_c)])
    bus_glass = group('glass', windows + [rect(70, -12, 26, 46, 5), fill(glass_c)])
    stripe = group('stripe', [rect(-8, 22, 170, 8, 4), fill(accent)])
    lamp = group('lamp', [ellipse(96, 30, 10), fill(accent)])
    bus_layer = layer(0, 'bus', [lamp, stripe, bus_glass, bus_body], tr(p=bounce))
    wheels = []
    for i, x in enumerate((140, 260)):
        spokes = group('spokes', [rect(0, 0, 4, 22, 2), rect(0, 0, 22, 4, 2), fill('#93A1B8')])
        tyre = group('tyre', [ellipse(0, 0, 38), fill(wheel_c), stroke('#93A1B8', 3)])
        wheels.append(layer(0, f'wheel{i}', [spokes, tyre],
                            tr(p=(x, 255), r=linear([(0, 0), (OP, 720)]))))
    # road dashes slide left forever (one dash spacing per loop, so it repeats seamlessly)
    dashes = [rect(x, 0, 34, 6, 3) for x in range(-40, 480, 80)]
    road = layer(0, 'road', [group('dashes', dashes + [fill(road_c, 70)])],
                 tr(p=linear([(0, [0, 292]), (OP, [-80, 292])])))
    waves = []
    for i in range(3):  # three rings, one every second, each growing and fading in 1 s
        a, b = i * 30, i * 30 + 30
        k_s = [(0, [40, 40]), (a, [40, 40]), (b, [170, 170]), (OP, [170, 170])] if a else [(0, [40, 40]), (b, [170, 170]), (OP, [170, 170])]
        k_o = [(0, 0), (a, 0), (a + 4, 90), (b, 0), (OP, 0)] if a else [(0, 0), (4, 90), (b, 0), (OP, 0)]
        waves.append(layer(0, f'wave{i}', [group('ring', [ellipse(0, 0, 60), stroke(wave_c, 4)])],
                           tr(p=(200, 105), s=anim(k_s), o=anim(k_o))))
    return doc('NorthRoute loading', wheels + [bus_layer, road] + waves)


def main():
    for rel, data in (('01-sudbury-bus-pass/assets/lottie/loading.json', bus()),
                      ('02-drecoszns-solar/assets/lottie/loading.json', solar())):
        out = ROOT / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')
        print(f'wrote {rel} ({out.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
