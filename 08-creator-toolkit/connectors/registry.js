// What it takes for the toolkit to post for you, per platform.
// `status` is what Content Studio shows on its Post button. Change a status to
// 'connected' once a connector server is set up (see connectors/README.md).
export const CONNECTORS = {
  youtube: {
    name: 'YouTube (videos and Shorts)',
    status: 'ready-to-build',
    api: 'YouTube Data API v3, videos.insert with OAuth (youtube.upload scope)',
    approval: 'Google Cloud project + OAuth consent screen. Since Nov 2, 2026, uploads from unverified projects are no longer forced to private. Uploads have their own daily quota bucket.',
    source: 'https://developers.google.com/youtube/v3/revision_history',
  },
  tiktok: {
    name: 'TikTok',
    status: 'needs-audit',
    api: 'Content Posting API, Direct Post (video.publish scope)',
    approval: 'Until TikTok audits the app, posts are private-only, the posting account must be private, and at most 5 users can post per day. Apply for the audit with a live website, privacy policy, terms and a demo video.',
    source: 'https://developers.tiktok.com/doc/content-sharing-guidelines',
  },
  reels: {
    name: 'Instagram Reels',
    status: 'ready-to-build',
    api: 'Instagram API with Instagram Login, content publishing (instagram_business_content_publish)',
    approval: 'Needs an Instagram professional (creator or business) account. An app that only posts to your own account needs Standard Access, no App Review. Video must be at a public URL Meta can fetch.',
    source: 'https://developers.facebook.com/docs/instagram/instagram-only-api/overview',
  },
  shorts: { alias: 'youtube' },
  linkedin: {
    name: 'LinkedIn',
    status: 'manual',
    api: 'Posts API (w_member_social)',
    approval: 'Post by hand for now; revisit once the other three work.',
  },
  x: { name: 'X', status: 'manual', api: 'X API (paid tiers)', approval: 'Post by hand; API access costs money.' },
  threads: { name: 'Threads', status: 'manual', api: 'Threads API', approval: 'Post by hand for now.' },
};

export const connectorFor = (platform) => {
  const c = CONNECTORS[platform];
  return c?.alias ? CONNECTORS[c.alias] : c;
};

export const STATUS_TEXT = {
  connected: 'Post now',
  'ready-to-build': 'Auto-post: ready to connect',
  'needs-audit': 'Auto-post: needs TikTok audit',
  manual: 'Post by hand',
};
