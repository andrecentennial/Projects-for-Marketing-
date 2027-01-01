// In a web browser, the browser's Back and Forward buttons follow the app's screens.
// On phones this does nothing (the system back gesture is handled with BackHandler).
//
// depth: how deep the current screen is (0 = a main screen, 1 = opened from it, ...).
// Going deeper adds a browser history entry. Going back inside the app (its own Back button)
// removes the entries again, so the browser's Back never replays screens already left.
// onBack: what the app does for one step back. onForward(key): reopen a screen on Forward.
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.history;

export function useWebHistory(key, depth, onBack, onForward) {
  const at = useRef(0);       // how many entries this app has added and not yet removed
  const skip = useRef(0);     // popstate events caused by our own history.go(), to ignore
  const handlers = useRef({ onBack, onForward });
  handlers.current = { onBack, onForward };

  useEffect(() => {
    if (!isWeb) return;
    if (depth > at.current) {
      while (at.current < depth) {
        at.current += 1;
        window.history.pushState({ appDepth: at.current, appKey: key }, '');
      }
    } else if (depth < at.current) {
      const steps = at.current - depth;
      at.current = depth;
      skip.current += 1;
      window.history.go(-steps);
    } else if (depth > 0 && window.history.state?.appKey !== key) {
      // a sideways move at the same depth: keep the entry's screen up to date for Forward
      window.history.replaceState({ appDepth: depth, appKey: key }, '');
    }
  }, [key, depth]);

  useEffect(() => {
    if (!isWeb) return undefined;
    const onPop = (e) => {
      if (skip.current > 0) { skip.current -= 1; return; }
      const target = e.state?.appDepth ?? 0;
      if (target < at.current) {
        const steps = at.current - target;
        at.current = target;
        for (let i = 0; i < steps; i += 1) handlers.current.onBack?.();
      } else if (target > at.current && e.state?.appKey && handlers.current.onForward) {
        at.current = target;
        handlers.current.onForward(e.state.appKey);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
