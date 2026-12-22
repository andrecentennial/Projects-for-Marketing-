import * as LocalAuthentication from 'expo-local-authentication';
import { t } from '../lib/i18n';

/**
 * Face ID / Touch ID / Android fingerprint unlock.
 * Falls back to the device passcode so riders are never locked out of their pass.
 * Biometric data never leaves the phone — the OS just tells us yes or no.
 */
export async function unlockWithBiometrics() {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (!hasHardware || !enrolled) return true; // no biometrics set up → don't block the rider

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: t('Unlock your bus pass'),
    fallbackLabel: t('Use passcode'),
    disableDeviceFallback: false,
  });
  return result.success;
}
