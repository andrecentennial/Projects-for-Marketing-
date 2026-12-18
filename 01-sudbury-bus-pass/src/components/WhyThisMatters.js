import { useEffect, useState } from 'react';
import { View, Text, Pressable, Linking, StyleSheet, ActivityIndicator } from 'react-native';
import { BUNDLED, loadContent } from '../services/content';
import { formatDate } from '../lib/content.js';

// "Why this matters": sourced facts, plans and FAQ from the same content.json as
// the website. Every fact shows where it came from and opens the source on tap.
export default function WhyThisMatters({ colors, title = 'Why this matters' }) {
  const [content, setContent] = useState(BUNDLED);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let alive = true;
    loadContent().then((c) => alive && setContent(c)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const s = makeStyles(colors);
  return (
    <View>
      <View style={s.headRow}>
        <Text style={s.h2} accessibilityRole="header">{title}</Text>
        {loading && <ActivityIndicator color={colors.accent} accessibilityLabel="Checking for updates" />}
      </View>

      {content.banner && (
        <View style={s.banner} accessibilityRole="text">
          <Text style={s.bannerTag}>NEW</Text>
          <Text style={s.bannerText}>{content.banner.text}</Text>
        </View>
      )}

      {content.stats.map((st) => (
        <Pressable
          key={st.value + st.label}
          style={s.card}
          disabled={!st.url}
          onPress={() => st.url && Linking.openURL(st.url)}
          accessibilityRole={st.url ? 'link' : 'text'}
          accessibilityLabel={`${st.value}. ${st.label}. Source: ${st.source}${st.url ? '. Opens the source.' : ''}`}
        >
          <Text style={s.value}>{st.value}</Text>
          <Text style={s.body}>{st.label}</Text>
          <Text style={s.source}>
            Source: <Text style={st.url ? s.link : null}>{st.source}</Text>
            {st.asOf ? ` · data as of ${st.asOf}` : ''}
          </Text>
        </Pressable>
      ))}

      {content.plans.length > 0 && <Text style={s.h3} accessibilityRole="header">Plans</Text>}
      {content.plans.map((p) => (
        <View key={p.name} style={[s.card, p.highlight && s.highlight]}>
          <Text style={s.body}>{p.name}</Text>
          <Text style={s.price}>{p.price}</Text>
          {!!p.detail && <Text style={s.small}>{p.detail}</Text>}
        </View>
      ))}

      {content.faq.length > 0 && <Text style={s.h3} accessibilityRole="header">Questions people ask</Text>}
      {content.faq.map((f, i) => (
        <Pressable
          key={f.q}
          style={s.card}
          onPress={() => setOpen(open === i ? null : i)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === i }}
        >
          <Text style={s.body}>{open === i ? '▾ ' : '▸ '}{f.q}</Text>
          {open === i && <Text style={[s.small, { marginTop: 8 }]}>{f.a}</Text>}
        </Pressable>
      ))}

      {!!content.lastUpdated && <Text style={s.small}>Last updated {formatDate(content.lastUpdated)}</Text>}
    </View>
  );
}

const makeStyles = (c) => StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12 },
  h2: { fontSize: 24, fontWeight: '700', color: c.text },
  h3: { fontSize: 19, fontWeight: '700', color: c.text, marginTop: 16, marginBottom: 8 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.accent, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerTag: { fontSize: 11, fontWeight: '800', color: c.onAccent, letterSpacing: 1 },
  bannerText: { flex: 1, fontSize: 15, fontWeight: '600', color: c.onAccent },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 2, borderColor: 'transparent' },
  highlight: { borderColor: c.accent },
  value: { fontSize: 28, fontWeight: '800', color: c.accent, marginBottom: 4 },
  price: { fontSize: 22, fontWeight: '800', color: c.accent, marginVertical: 4 },
  body: { fontSize: 17, color: c.text },
  small: { fontSize: 14, color: c.muted },
  source: { fontSize: 13, color: c.muted, marginTop: 8 },
  link: { textDecorationLine: 'underline' },
});
