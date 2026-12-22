// Error reporting to Sentry. Loaded before the server (node --import ./instrument.mjs).
// Off unless SENTRY_DSN is set, and @sentry/node is only loaded then, so the server
// still runs with no packages installed. Mathbuddy is used by teenagers, so reports
// carry no personal data: errors only, no headers, cookies, bodies, user details,
// or anything after "?" in an address (the progress page uses an anonymous device id there).
if (process.env.SENTRY_DSN) {
  const Sentry = await import('@sentry/node');
  const noQuery = (url) => (typeof url === 'string' ? url.split('?')[0] : url);
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || 'production',
    release: process.env.RENDER_GIT_COMMIT ? `mathbuddy@${process.env.RENDER_GIT_COMMIT.slice(0, 7)}` : undefined,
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
