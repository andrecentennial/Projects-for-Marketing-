// The loading screen: a Lottie animation that keeps playing until the app's data is ready
// (`ready` turns true), then fades away. It always shows for at least MIN_MS so it never just
// flickers, and the app itself caps how long it waits (see services/startup.js), so it can't
// stay forever. With the phone's Reduce Motion on, it shows a still frame instead.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import LottieView from 'lottie-react-native';

export const MIN_MS = 1200;

export default function LoadingScreen({ ready, onDone, source, title, tagline, label, colors }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const gone = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setReduceMotion(!!v)).catch(() => {});
    const t = setTimeout(() => setMinDone(true), MIN_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready || !minDone || gone.current) return;
    gone.current = true;
    Animated.timing(fade, { toValue: 0, duration: reduceMotion ? 1 : 280, useNativeDriver: true }).start(() => onDone?.());
  }, [ready, minDone, reduceMotion, fade, onDone]);

  return (
    <Animated.View style={[s.root, { backgroundColor: colors.bg, opacity: fade }]}
      accessible accessibilityRole="progressbar" accessibilityLabel={label ?? `${title} is loading`}
      accessibilityState={{ busy: !ready }}>
      <View style={s.art}>
        <LottieView source={source} style={s.lottie} autoPlay={!reduceMotion} loop={!reduceMotion}
          progress={reduceMotion ? 0.5 : undefined} resizeMode="contain" />
      </View>
      <Text style={[s.title, { color: colors.text }]} maxFontSizeMultiplier={1.4}>{title}</Text>
      {tagline ? <Text style={[s.tag, { color: colors.soft }]} maxFontSizeMultiplier={1.6}>{tagline}</Text> : null}
      {reduceMotion && !ready ? <ActivityIndicator color={colors.soft} style={{ marginTop: 16 }} /> : null}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 10 },
  art: { width: 260, height: 260 },
  lottie: { width: '100%', height: '100%' },
  title: { fontSize: 36, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center', marginTop: 4 },
  tag: { fontSize: 16, textAlign: 'center', marginTop: 4 },
});
