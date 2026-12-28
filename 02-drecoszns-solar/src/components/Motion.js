// Small motion helpers in the spirit of the best iOS apps: spring presses,
// light haptics and numbers that count to their new value.
// Everything respects the phone's "Reduce Motion" setting.
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, AccessibilityInfo, Easing, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduceMotion = !!v; }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { reduceMotion = !!v; });

/** A Pressable that springs down when pressed and gives a light haptic tap. */
export function SpringPressable({ style, onPress, children, haptic = 'selection', ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v) => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 12 : 0 }).start();
  };
  // Size and spacing belong on the outer pressable, or a full-width button would shrink to its
  // text (the outer box decides the width). The look stays on the inner, scaling view.
  const { outer, inner } = splitLayout(style);
  return (
    <Pressable
      hitSlop={6}
      style={outer}
      {...rest}
      onPressIn={() => to(0.95)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic === 'selection') Haptics.selectionAsync().catch(() => {});
        else if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

const LAYOUT = /^(alignSelf|flex|flexGrow|flexShrink|flexBasis|width|minWidth|maxWidth|margin.*)$/;
export function splitLayout(style) {
  const flat = StyleSheet.flatten(style) || {};
  const outer = {}; const inner = {};
  for (const [k, v] of Object.entries(flat)) (LAYOUT.test(k) ? outer : inner)[k] = v;
  return { outer, inner };
}

const NUM = /-?\d[\d,]*(\.\d+)?/;

/** Text whose number counts from its old value to the new one, e.g. "JMD 225,363". */
export function TickerText({ children, style, duration = 600, ...rest }) {
  const text = String(children);
  const [shown, setShown] = useState(text);
  const prev = useRef(text);
  useEffect(() => {
    const m = text.match(NUM);
    const p = prev.current.match(NUM);
    prev.current = text;
    if (reduceMotion || !m || !p) { setShown(text); return undefined; }
    const from = parseFloat(p[0].replace(/,/g, ''));
    const to = parseFloat(m[0].replace(/,/g, ''));
    const dec = m[1] ? m[1].length - 1 : 0;
    const comma = m[0].includes(',') || Math.abs(to) >= 10000;
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => {
      const n = from + (to - from) * value;
      const s = comma ? n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec);
      setShown(text.replace(m[0], s));
    });
    Animated.timing(v, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false })
      .start(() => setShown(text));
    return () => { v.removeListener(id); v.stopAnimation(); };
  }, [text, duration]);
  // Screen readers hear the final value, not every step.
  return <Text {...rest} style={[style, { fontVariant: ['tabular-nums'] }]} accessibilityLabel={text}>{shown}</Text>;
}

/** Fades and springs its children up when they first appear. */
export function Appear({ children, delay = 0, style }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export const prefersReducedMotion = () => reduceMotion;
