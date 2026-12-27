import { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, Animated, Easing, AccessibilityInfo, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

// A dropdown that fits a phone: the field shows the current choice; tapping it slides a sheet up
// from the bottom with every option, each with an optional line of explanation. Picking one closes
// it. Tapping outside, the close button or Android's back button closes it without changing.
const C = { bg: '#FAF6EE', sun: '#E2A52B', green: '#12704A', ink: '#13201A', card: '#FFFFFF', muted: '#555C56', line: '#E7DFCC', tint: '#EAF3EE' };

// options: [{ id, label, hint? }]
export default function Dropdown({ title, options, value, onChange, testID }) {
  const [open, setOpen] = useState(false);
  const [reduced, setReduced] = useState(false);
  const slide = useRef(new Animated.Value(0)).current; // 0 = hidden, 1 = shown
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.id === value) || options[0];

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled?.().then(setReduced).catch(() => {}); }, []);
  useEffect(() => {
    if (!open) return;
    slide.setValue(reduced ? 1 : 0);
    if (!reduced) Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduced, slide]);

  const close = (then) => {
    const done = () => { setOpen(false); then?.(); };
    if (reduced) return done();
    Animated.timing(slide, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(done);
  };
  const pick = (id) => {
    Haptics.selectionAsync().catch(() => {});
    close(() => { if (id !== value) onChange(id); });
  };

  return (
    <>
      <Pressable
        testID={testID}
        onPress={() => { Haptics.selectionAsync().catch(() => {}); setOpen(true); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${current.label}`}
        accessibilityHint="Opens a list to choose from"
        style={({ pressed }) => [s.field, pressed && s.fieldPressed]}
      >
        <View style={{ flex: 1 }}>
          <Text style={s.value} numberOfLines={2} maxFontSizeMultiplier={1.6}>{current.label}</Text>
          {current.hint ? <Text style={s.fieldHint} numberOfLines={2} maxFontSizeMultiplier={1.6}>{current.hint}</Text> : null}
        </View>
        <Text style={s.chevron} accessibilityElementsHidden importantForAccessibility="no">⌄</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => close()}>
        <Animated.View style={[s.backdrop, { opacity: slide }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }) }] }]}
        >
          <View style={s.grabber} />
          <View style={s.head}>
            <Text style={s.title} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{title}</Text>
            <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={s.closeBtn}>
              <Text style={s.closeText}>✕</Text>
            </Pressable>
          </View>
          <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: 4 }}>
            {options.map((o) => {
              const on = o.id === current.id;
              return (
                <Pressable
                  key={o.id}
                  onPress={() => pick(o.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, selected: on }}
                  accessibilityLabel={o.hint ? `${o.label}. ${o.hint}` : o.label}
                  style={({ pressed }) => [s.option, on && s.optionOn, pressed && s.optionPressed]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[s.optionLabel, on && { color: C.green }]} maxFontSizeMultiplier={1.6}>{o.label}</Text>
                    {o.hint ? <Text style={s.optionHint} maxFontSizeMultiplier={1.6}>{o.hint}</Text> : null}
                  </View>
                  <View style={[s.radio, on && s.radioOn]}>{on ? <Text style={s.tick}>✓</Text> : null}</View>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14,
    backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, shadowColor: '#0B3B2E', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  fieldPressed: { borderColor: C.green, backgroundColor: C.tint },
  value: { fontSize: 17, fontWeight: '700', color: C.ink },
  fieldHint: { marginTop: 2, fontSize: 14, color: C.muted },
  chevron: { fontSize: 22, lineHeight: 22, color: C.green, fontWeight: '800', marginTop: -8 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,59,46,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '78%', backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 16, paddingTop: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: -6 }, elevation: 12 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: C.ink },
  closeBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  closeText: { fontSize: 18, color: C.ink, fontWeight: '700' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 12, marginTop: 8, borderRadius: 14,
    backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line },
  optionOn: { borderColor: C.green, backgroundColor: C.tint },
  optionPressed: { opacity: 0.85 },
  optionLabel: { fontSize: 17, fontWeight: '700', color: C.ink },
  optionHint: { marginTop: 2, fontSize: 14, color: C.muted },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.green, backgroundColor: C.green },
  tick: { color: '#FFFFFF', fontWeight: '800', fontSize: 14, lineHeight: 16 },
});
