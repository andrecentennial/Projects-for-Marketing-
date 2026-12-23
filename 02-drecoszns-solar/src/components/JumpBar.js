// A sticky row of section buttons at the top of the calculator, so the long page is easy to
// move around on a phone: tap one to glide there, and the section you're in lights up as you
// scroll. A side menu was considered, but on a phone it squeezes the content and sits under
// the thumb that scrolls, so the jump bar sits across the top instead.
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SpringPressable } from './Motion';

const C = { bg: '#FAF6EE', green: '#12704A', ink: '#13201A', line: '#E7DFCC', card: '#FFFFFF' };

export default function JumpBar({ sections, active, onJump }) {
  const row = useRef(null);
  const spots = useRef({});
  // Keep the lit button in view when the page scrolls to a section further along the row.
  useEffect(() => {
    const x = spots.current[active];
    if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
  }, [active]);
  return (
    <View style={s.bar} accessibilityRole="tablist">
      <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        {sections.map(([id, label]) => {
          const on = id === active;
          return (
            <SpringPressable key={id} onPress={() => onJump(id)} style={[s.chip, on && s.chipOn]}
              accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`Jump to ${label}`}
              onLayout={(e) => { spots.current[id] = e.nativeEvent.layout.x; }}>
              <Text style={[s.text, on && s.textOn]} maxFontSizeMultiplier={1.4}>{label}</Text>
            </SpringPressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Floating "See my results" button, shown while the results are off screen. */
export function ResultsPill({ visible, onPress }) {
  if (!visible) return null;
  return (
    <View style={s.pillWrap} pointerEvents="box-none">
      <SpringPressable style={s.pill} hitSlop={8} haptic="impact" onPress={onPress} accessibilityRole="button" accessibilityLabel="See my results">
        <Text style={s.pillText} maxFontSizeMultiplier={1.4}>☀ See my results ↓</Text>
      </SpringPressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.line },
  row: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  text: { color: C.ink, fontSize: 15, fontWeight: '600' },
  textOn: { color: '#FFFFFF' },
  pillWrap: { position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' },
  pill: { minHeight: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center', backgroundColor: C.green,
    shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  pillText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
