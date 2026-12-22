// Crash reports to Sentry, so problems on real phones are found before users report them.
// Privacy: crash and error details only (app version, phone model, OS, the error and where
// it happened). No names, emails, locations, screen recordings or IP addresses, and only in
// release builds: nothing is sent while developing.
// The DSN below is a public, send-only address (Sentry designs it to ship inside apps).
import * as Sentry from '@sentry/react-native';

const DSN = 'https://35966c9753d269f21d70ec173c3b007a@o4512647112884224.ingest.us.sentry.io/4512647156072448';

export function startMonitoring() {
  Sentry.init({
    dsn: DSN,
    enabled: !__DEV__,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      delete event.user;
      if (event.request) {
        delete event.request.headers;
        delete event.request.cookies;
        delete event.request.data;
        if (typeof event.request.url === 'string') event.request.url = event.request.url.split('?')[0];
      }
      return event;
    },
    beforeBreadcrumb(crumb) {
      // Network breadcrumbs: keep the address, drop anything after "?"
      if (typeof crumb.data?.url === 'string') crumb.data.url = crumb.data.url.split('?')[0];
      return crumb;
    },
  });
}

export const withMonitoring = Sentry.wrap;
