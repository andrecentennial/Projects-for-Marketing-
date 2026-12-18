# Auto-posting: the plan

Content Studio already knows what each platform needs (`registry.js`) and shows it on the **Post** button. Real posting needs a small server, because sign-in tokens for YouTube, TikTok and Instagram must never sit in a browser.

## How it will work

```
Content Studio  --(post: video file, caption, platform)-->  Connector server  --> YouTube / TikTok / Instagram
     ^                                                          | keeps tokens safely
     '-------------- status: posted, post link ----------------'
```

1. Studio sends a post: platform, video file, title, caption, hashtags, `utm` link.
2. The server publishes it with that platform's official API and returns the post link.
3. Studio marks the plan item "posted" and fills the Growth Tracker link.

One adapter per platform, all with the same shape, so adding or replacing a platform never touches the apps:

```js
// connectors/server/adapters/<platform>.js
export async function publish({ videoPath, title, caption, privacy }, { accessToken }) {
  // returns { id, url }
}
```

## What each platform needs (checked December 2026)

| Platform | API | What you need first | Can post publicly right away? |
|---|---|---|---|
| YouTube and Shorts | Data API v3 `videos.insert`, OAuth scope `youtube.upload` | Google Cloud project, OAuth consent screen | Yes. Since Nov 2, 2026, uploads from unverified projects are no longer forced to private ([revision history](https://developers.google.com/youtube/v3/revision_history)) |
| TikTok | Content Posting API, Direct Post | TikTok developer app, then TikTok's audit (needs a live website, privacy policy, terms and a demo video) | No. Before the audit, posts are private-only and the account must be private ([guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines)) |
| Instagram Reels | Instagram API with Instagram Login, content publishing | Instagram professional (creator) account; Meta developer app | Yes, for your own account: Standard Access, no App Review ([overview](https://developers.facebook.com/docs/instagram/instagram-only-api/overview)). The video must be at a public URL |
| LinkedIn, X, Threads | Their own APIs | Varies; X charges for API access | Post by hand for now |

## Order to build in

1. **YouTube first.** Public posting works without an audit, and Shorts reach is strong.
2. **Instagram Reels second.** Works for your own account without review.
3. **TikTok last.** Build it, test privately, then apply for the audit. The Links page, privacy notices and this repo help with the application.

## Rules the connector must follow

- Tokens are encrypted at rest and never logged. Revoking access in the platform's settings must stop posting.
- Every post is something you approved in Studio. No automatic posting of content you haven't seen.
- Label AI-generated video when a platform asks (Instagram's publishing API has an `is_ai_generated` flag).
- If a platform changes its rules, only its adapter changes.
