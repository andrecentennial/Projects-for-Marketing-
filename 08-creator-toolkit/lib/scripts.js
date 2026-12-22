// Turns a project's content.json into ready-to-film scripts and captions.
// Pure functions: no DOM, so they run in the browser and in `node --test`.
import { PLATFORMS } from './platforms.js';
import { LINKS_PAGE } from './projects.js';
import { withUtm } from './utm.js';

const first = (arr, i) => (arr && arr.length ? arr[((i % arr.length) + arr.length) % arr.length] : null);
const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

// Hook angles rotate so a week of posts about one project doesn't repeat itself.
const HOOKS = [
  (st) => `${st.value}. ${st.label}.`,
  (st) => `Did you know: ${lowerFirst(st.label)}? That's ${st.value}.`,
  (st) => `Here's a number nobody talks about: ${st.value}.`,
];

export function buildPost({ project, content, platform, angle = 0, usesAi = false }) {
  const p = PLATFORMS[platform];
  if (!p) throw new Error(`Unknown platform: ${platform}`);
  const stat = first(content?.stats, angle);
  const faq = first(content?.faq, angle);
  const plan = (content?.plans || []).find((x) => x.highlight) || first(content?.plans, 0);
  const link = withUtm(LINKS_PAGE, { source: platform, campaign: project.id, content: `angle${angle}` });
  const hook = stat ? HOOKS[angle % HOOKS.length](stat) : `I'm building ${project.pitch}.`;
  const source = stat ? `Source: ${stat.source}${stat.asOf ? ` (${stat.asOf})` : ''}` : '';
  const tags = project.tags.slice(0, p.hashtagMax);

  let title = `${project.name}: ${project.pitch}`;
  if (p.titleMax && title.length > p.titleMax) title = title.slice(0, p.titleMax - 1) + '…';

  let script;
  let shots;
  if (p.kind === 'short') {
    script = [
      { time: '0–3 s', part: 'Hook', say: hook },
      { time: '3–10 s', part: 'Problem', say: faq ? `People keep asking: "${faq.q}"` : `Here's the problem I'm solving.` },
      { time: '10–30 s', part: 'Show it', say: `So I built ${project.name}, ${project.pitch}. Watch.` },
      { time: '30–40 s', part: 'Call to action', say: plan ? `${plan.name}: ${plan.price}. Link in my bio to try it.` : 'Link in my bio to try it.' },
    ];
    shots = [`On-screen text in the first 3 seconds: "${project.search}" (people search these words)`, 'Face to camera for the hook, number on screen in big text', 'Screen recording of the app or site doing its main job', `Caption on screen: "${source}"`, 'Burn in captions for the whole video (many people watch muted)', 'End card: your handle and "link in bio"'];
  } else if (p.kind === 'long') {
    script = [
      { time: '0:00', part: 'Hook', say: hook },
      { time: '0:30', part: 'The problem', say: faq ? faq.q : 'What is broken today' },
      { time: '1:30', part: 'How I built it', say: `Walk through ${project.name}: the code on GitHub and the design choices` },
      { time: '4:00', part: 'Demo', say: 'Use it start to finish, on a phone and a laptop' },
      { time: '6:00', part: 'What is next + ask', say: plan ? `Plans start at ${plan.price}. Tell me in the comments what to build next.` : 'Tell me in the comments what to build next.' },
    ];
    shots = [`Say "${project.search}" in the first 15 seconds and put it in the title`, 'Talking head intro', 'Screen recording of code and the running app', 'B-roll of the real place it helps (bus stop, gym, rooftop, classroom)', 'Chapters added in the description', 'Upload or check the captions file'];
  } else {
    script = [
      { part: 'Opening line', say: hook },
      { part: 'Story', say: `I'm building ${project.name}, ${project.pitch}.${faq ? ` The first question everyone asks: ${faq.q} ${faq.a}` : ''}` },
      { part: 'Ask', say: 'What would make you use it? Link in comments.' },
    ];
    shots = ['One screenshot or a 10-second screen recording'];
  }

  // Captions lead with the search phrase so social search and AI search can match it.
  const lead = project.search ? `${project.search.charAt(0).toUpperCase()}${project.search.slice(1)}: ` : '';
  const aiNote = usesAi ? 'Made with help from AI.' : '';
  const captionParts = p.kind === 'post'
    ? [`${lead}${hook}`, `I'm building ${project.name}: ${project.pitch}.`, source, aiNote, link]
    : [`${lead}${hook}`, `${project.name}: ${project.pitch}.`, source, aiNote, p.kind === 'long' ? `Try it: ${link}` : 'Link in bio.'];
  let caption = captionParts.filter(Boolean).join('\n\n');
  const tagLine = tags.join(' ');
  caption = fitCaption(caption, tagLine, p.captionMax);

  if (p.kind !== 'post' && project.search && !title.toLowerCase().includes(project.search.toLowerCase())) {
    const t = `${project.name}: ${project.search}`;
    title = p.titleMax && t.length > p.titleMax ? title : t;
  }
  return { platform, projectId: project.id, title, script, shots, caption, link, hashtags: tags, source, searchPhrase: project.search || '', usesAi };
}

// Keep caption + hashtags inside the platform limit, trimming the body first.
export function fitCaption(body, tagLine, max) {
  const full = tagLine ? `${body}\n\n${tagLine}` : body;
  if (full.length <= max) return full;
  if (tagLine.length + 3 < max) {
    const room = max - tagLine.length - 3;
    return `${body.slice(0, room - 1).trimEnd()}…\n\n${tagLine}`;
  }
  return body.slice(0, max - 1) + '…';
}

export const scriptAsText = (post) =>
  [post.title, '', ...post.script.map((s) => `${s.time ? `[${s.time}] ` : ''}${s.part}: ${s.say}`), '', 'Shots:', ...post.shots.map((s) => `- ${s}`)].join('\n');
