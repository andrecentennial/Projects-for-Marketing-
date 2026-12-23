// Student safety. Quotie is used by teenagers, so a message about suicide, self-harm or being
// hurt must never be "steered back to math" or sent off to the AI. It gets a warm reply with
// real people to talk to, straight away, from both the page and the server.
// Numbers checked December 2026: canada.ca (9-8-8, Kids Help Phone) and the Jamaica Ministry of
// Health and Wellness (888-NEW-LIFE). Re-check them every year (see docs/SAFETY.md).

const PATTERNS = [
  /\b(kill|killing|hurt|hurting|harm|harming|cut|cutting|burn|burning)\s+(my\s*self|myself|me)\b/,
  /\bsuicid(e|al)\b/,
  /\bself[\s-]?harm/,
  /\bend(ing)?\s+(my\s+life|it\s+all|my\s+self|myself)\b/,
  /\b(want|wanna|going|gonna|wish|ready)\s+(to\s+)?die\b/,
  /\bi\s+(want|wanted)\s+to\s+be\s+dead\b/,
  /\b(wish|hope)\s+(i\s+)?(could\s+die|was\s+dead|were\s+dead|wasn'?t\s+(here|alive)|was\s+never\s+born)\b/,
  /\b(don'?t|do\s+not|dont)\s+want\s+to\s+(live|be\s+alive|be\s+here|exist|wake\s+up)\b/,
  /\bno\s+(reason|point)\s+(to|in)\s+(live|living|going\s+on)\b/,
  /\bbetter\s+off\s+(dead|without\s+me)\b/,
  /\b(overdose|overdosing|od\s+on)\b/,
  /\b(kms|unalive|unaliving)\b/,
  /\b(he|she|they|someone|somebody|my\s+\w+)\s+(is\s+|keeps\s+|has\s+been\s+)?(hurting|hitting|beating|abusing|touching)\s+me\b/,
  /\bi('?m|\s+am)\s+(being\s+)?(abused|not\s+safe|unsafe)\b/,
];

/** True when a message sounds like the student may be at risk and needs people, not math. */
export function needsSupport(text) {
  const t = String(text ?? '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .replace(/\s+/g, ' ');
  return PATTERNS.some((p) => p.test(t));
}

export const SUPPORT = {
  intro: "I'm really glad you told me. What you're feeling matters, and you don't have to handle it alone. Please talk to someone right now. These people are kind, free and there any time, day or night:",
  lines: [
    { place: 'Canada', text: 'Call or text 9-8-8 (Suicide Crisis Helpline)', tel: '988', sms: '988' },
    { place: 'Canada, under 30', text: 'Kids Help Phone: call 1-800-668-6868 or text CONNECT to 686868', tel: '18006686868', sms: '686868' },
    { place: 'Jamaica', text: 'Mental Health and Suicide Prevention Helpline: 888-NEW-LIFE (888-639-5433)', tel: '8886395433' },
    { place: 'In danger right now', text: 'Call 9-1-1 in Canada or 119 in Jamaica', tel: '911' },
  ],
  outro: "You can also tell a parent, teacher or school counsellor you trust. Math can wait. I'm here when you're ready.",
};

/** The same message as plain text, for the server's reply. */
export function supportText() {
  return [SUPPORT.intro, ...SUPPORT.lines.map((l) => `• ${l.place}: ${l.text}`), SUPPORT.outro].join('\n');
}
