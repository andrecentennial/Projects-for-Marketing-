import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Brightness from 'expo-brightness';

// Full brightness while a code is on screen, so a scanner or driver can read it in sun
// or a dim bus. Puts the rider's own brightness back afterwards. Failures are ignored:
// a dim screen is better than a crash at the farebox.
export function useBrightScreen(active) {
  useEffect(() => {
    if (!active) return undefined;
    let previous = null;
    let cancelled = false;
    (async () => {
      try {
        previous = await Brightness.getBrightnessAsync();
        if (!cancelled) await Brightness.setBrightnessAsync(1);
      } catch {}
    })();
    return () => {
      cancelled = true;
      (async () => {
        try {
          if (Platform.OS === 'android') await Brightness.restoreSystemBrightnessAsync();
          else if (previous != null) await Brightness.setBrightnessAsync(previous);
        } catch {}
      })();
    };
  }, [active]);
}
