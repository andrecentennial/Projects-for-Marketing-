// Platform formats and text limits. Platforms change these: review once a year
// (the limits below were checked in December 2026) and edit here; every app uses this file.
// - YouTube Shorts: vertical or square videos up to 3 minutes count as Shorts.
// - Instagram Reels: can run 20 minutes, but Reels over 3 minutes aren't shown to new audiences.
export const PLATFORMS = {
  tiktok:    { name: 'TikTok',          kind: 'short', captionMax: 4000, hashtagMax: 5,  seconds: '30–60 s', maxSeconds: 600 },
  shorts:    { name: 'YouTube Shorts',  kind: 'short', titleMax: 100, captionMax: 5000, hashtagMax: 3, seconds: '20–60 s (3 min max)', maxSeconds: 180 },
  reels:     { name: 'Instagram Reels', kind: 'short', captionMax: 2200, hashtagMax: 5, seconds: '30–90 s (keep under 3 min)', maxSeconds: 180 },
  youtube:   { name: 'YouTube video',   kind: 'long',  titleMax: 100, captionMax: 5000, hashtagMax: 3, seconds: '5–8 min' },
  linkedin:  { name: 'LinkedIn',        kind: 'post',  captionMax: 3000, hashtagMax: 3 },
  x:         { name: 'X',               kind: 'post',  captionMax: 280,  hashtagMax: 2 },
  threads:   { name: 'Threads',         kind: 'post',  captionMax: 500,  hashtagMax: 1 },
};

export const PLATFORM_IDS = Object.keys(PLATFORMS);

// Which platforms each Growth tracker entry can belong to (adds a few with no studio format).
export const TRACKED = [...PLATFORM_IDS, 'website', 'email', 'other'];
export const label = (id) => PLATFORMS[id]?.name || { website: 'Website', email: 'Email', other: 'Other' }[id] || id;

// Where to switch on each platform's own "made with AI" label. Turn it on whenever a
// video shows realistic AI-made people, voices, places or events. The EU AI Act
// (Article 50, in force since Aug 2, 2026) requires disclosure for this kind of
// content, and the platforms' own rules ask for it too. Wording changes: check the app.
export const AI_LABEL_HOW = {
  tiktok: 'TikTok: turn on the AI-generated content label in the post settings before posting.',
  shorts: 'YouTube: answer "Yes" to the altered or synthetic content question in the upload details.',
  youtube: 'YouTube: answer "Yes" to the altered or synthetic content question in the upload details.',
  reels: 'Instagram: turn on the AI label in the advanced settings before sharing.',
  linkedin: 'LinkedIn: say in the post text that the image or video was made with AI.',
  x: 'X: say in the post text that the image or video was made with AI.',
  threads: 'Threads: turn on the AI label if offered, or say so in the post text.',
};
