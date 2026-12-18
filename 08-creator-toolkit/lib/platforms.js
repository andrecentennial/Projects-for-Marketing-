// Platform formats and text limits. Platforms change these: review once a year
// (the limits below were set in December 2026) and edit here; every app uses this file.
export const PLATFORMS = {
  tiktok:    { name: 'TikTok',          kind: 'short', captionMax: 4000, hashtagMax: 5,  seconds: '30–45 s' },
  shorts:    { name: 'YouTube Shorts',  kind: 'short', titleMax: 100, captionMax: 5000, hashtagMax: 3, seconds: 'under 60 s' },
  reels:     { name: 'Instagram Reels', kind: 'short', captionMax: 2200, hashtagMax: 5, seconds: '30–45 s' },
  youtube:   { name: 'YouTube video',   kind: 'long',  titleMax: 100, captionMax: 5000, hashtagMax: 3, seconds: '5–8 min' },
  linkedin:  { name: 'LinkedIn',        kind: 'post',  captionMax: 3000, hashtagMax: 3 },
  x:         { name: 'X',               kind: 'post',  captionMax: 280,  hashtagMax: 2 },
  threads:   { name: 'Threads',         kind: 'post',  captionMax: 500,  hashtagMax: 1 },
};

export const PLATFORM_IDS = Object.keys(PLATFORMS);

// Which platforms each Growth tracker entry can belong to (adds a few with no studio format).
export const TRACKED = [...PLATFORM_IDS, 'website', 'email', 'other'];
export const label = (id) => PLATFORMS[id]?.name || { website: 'Website', email: 'Email', other: 'Other' }[id] || id;
