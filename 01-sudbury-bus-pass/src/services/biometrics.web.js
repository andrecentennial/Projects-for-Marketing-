// Browsers have no Face ID prompt for a web page, so the web version opens straight to the
// wallet, like a signed-in website. Signing out (Account) removes the pass from this browser.
export async function unlockWithBiometrics() {
  return true;
}
