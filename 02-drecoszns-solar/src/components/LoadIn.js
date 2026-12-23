// The load-in: the sun rises over the hills, its rays turn, three panels slide up and the name
// fades in. About 1.6 s, then it hands over. It starts on the same deep green as the phone's own
// splash screen, so there's no flash between them. A tap skips it (the screen dims as feedback), and "Reduce Motion" shows a
// reduceMotion version for a moment instead.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Tap from './Tap';
import { prefersReducedMotion } from './Motion';

const C = { deep: '#0B3B2E', sun: '#E2A52B', green: '#12704A', panel: '#1F8A5F', line: '#0B3B2E', text: '#FAF6EE', soft: '#D5E6DC' };
const RAYS = Array.from({ length: 8 }, (_, i) => i * 45);

export default function LoadIn({ onDone }) {
  const reduceMotion = prefersReducedMotion(); // the phone's Reduce Motion setting
  const sun = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;    // rises
  const spin = useRef(new Animated.Value(0)).current;                // rays turn
  const panels = useRef([0, 1, 2].map(() => new Animated.Value(reduceMotion ? 1 : 0))).current;
  const words = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const out = useRef(new Animated.Value(1)).current;                 // whole screen fades away
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    Animated.timing(out, { toValue: 0, duration: reduceMotion ? 1 : 260, useNativeDriver: true }).start(() => onDone?.());
  };

  useEffect(() => {
    if (reduceMotion) { const t = setTimeout(finish, 500); return () => clearTimeout(t); }
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true }));
    spinLoop.start();
    Animated.sequence([
      Animated.spring(sun, { toValue: 1, useNativeDriver: true, speed: 6, bounciness: 7 }),
      Animated.stagger(110, panels.map((p) => Animated.spring(p, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 8 }))),
      Animated.timing(words, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(380),
    ]).start(({ finished }) => { if (finished) finish(); });
    return () => spinLoop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rise = sun.interpolate({ inputRange: [0, 1], outputRange: [90, 0] });
  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View style={[st.root, { opacity: out }]}>
      <Tap style={st.fill} onPress={finish} accessibilityRole="button"
        accessibilityLabel="Drecoszns is opening. Double-tap to skip.">
        <View style={st.scene}>
          <Animated.View style={[st.sunWrap, { opacity: sun, transform: [{ translateY: rise }] }]}>
            <Animated.View style={[st.rays, { transform: [{ rotate: turn }] }]}>
              {RAYS.map((deg) => (
                <View key={deg} style={[st.ray, { transform: [{ rotate: `${deg}deg` }, { translateY: -62 }] }]} />
              ))}
            </Animated.View>
            <View style={st.sun} />
          </Animated.View>
          <View style={st.hill} />
          <View style={st.panelRow}>
            {panels.map((p, i) => (
              <Animated.View key={i} style={[st.panel, {
                opacity: p,
                transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { skewX: '-12deg' }],
              }]}>
                <View style={st.gridV} /><View style={st.gridH} />
              </Animated.View>
            ))}
          </View>
        </View>
        <Animated.View style={{ opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          <Text style={st.brand} maxFontSizeMultiplier={1.4}>Drecoszns</Text>
          <Text style={st.tag} maxFontSizeMultiplier={1.6}>Solar for every season</Text>
        </Animated.View>
      </Tap>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: C.deep, zIndex: 10 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  scene: { width: 240, height: 200, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginBottom: 28 },
  sunWrap: { position: 'absolute', top: 18, width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 8, height: 22, borderRadius: 4, backgroundColor: C.sun },
  sun: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.sun },
  hill: { position: 'absolute', bottom: -120, width: 420, height: 190, borderRadius: 210, backgroundColor: C.green },
  panelRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  panel: { width: 58, height: 36, borderRadius: 5, backgroundColor: C.panel, borderWidth: 2, borderColor: C.soft, overflow: 'hidden' },
  gridV: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1.5, backgroundColor: C.soft, opacity: 0.6 },
  gridH: { position: 'absolute', top: '50%', left: 0, right: 0, height: 1.5, backgroundColor: C.soft, opacity: 0.6 },
  brand: { color: C.text, fontSize: 40, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  tag: { color: C.soft, fontSize: 16, textAlign: 'center', marginTop: 4 },
});
