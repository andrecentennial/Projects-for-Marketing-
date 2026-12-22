// Error reporting to Sentry. Loaded before the app (node --import ./instrument.mjs).
// Off unless SENTRY_DSN is set, so tests and local runs send nothing.
// Privacy: errors only (no tracing, no recordings), and every report is stripped of
// request headers (sign-in tokens), cookies, request bodies and user details.
import * as Sentry from '@sentry/node';

// Drop everything after "?" in an address: query strings can carry emails or ids.
const noQuery = (url) => (typeof url === 'string' ? url.split('?')[0] : url);

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || 'production',
    release: process.env.RENDER_GIT_COMMIT ? `rideeasy-api@${process.env.RENDER_GIT_COMMIT.slice(0, 7)}` : undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.headers;
        delete event.request.cookies;
        delete event.request.data;
        delete event.request.query_string;
        event.request.url = noQuery(event.request.url);
      }
      delete event.user;
      return event;
    },
    beforeBreadcrumb(crumb) {
      if (crumb.data?.url) crumb.data.url = noQuery(crumb.data.url);
      if (crumb.message) crumb.message = crumb.message.replace(/\?\S*/g, '');
      return crumb;
    },
  });
}
