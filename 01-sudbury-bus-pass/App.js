import { Fragment, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { Alert } from './src/lib/alert';
import { useWebHistory } from './src/lib/webHistory';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PaymentsRoot from './src/services/PaymentsRoot';
import PurchasesScreen from './src/screens/PurchasesScreen';
import ChangePasswordScreen from './src/screens/ChangePasswordScreen';
import { takeCheckoutResult } from './src/services/payments';
import { getSession, getPendingCode, getSavedLanguage } from './src/services/session';
import { wakeServer, api } from './src/services/api';
import { prepareLaunch } from './src/services/startup';
import LoadingScreen from './src/components/LoadingScreen';
import { t, setLanguage, getLanguage } from './src/lib/i18n';
import LanguageScreen from './src/screens/LanguageScreen';
import { unlockWithBiometrics } from './src/services/biometrics';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LockedScreen from './src/screens/LockedScreen';
import WalletScreen from './src/screens/WalletScreen';
import BuyPassScreen from './src/screens/BuyPassScreen';
import WhyScreen from './src/screens/WhyScreen';
import AccountScreen from './src/screens/AccountScreen';
import LiveScreen from './src/screens/LiveScreen';
import { startMonitoring, withMonitoring } from './src/services/monitoring';

const STRIPE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;

// Tiny state-machine router: onboarding → locked → wallet ⇄ buy, wallet ⇄ why, wallet ⇄ account, wallet ⇄ live.
// Swap for React Navigation once there are more than a handful of screens.
startMonitoring();

function App() {
  const [screen, setScreen] = useState('loading');
  const [session, setSession] = useState(null);
  const [resume, setResume] = useState(null); // recovery code not yet confirmed as saved

  // Loading screen: stays up while the server wakes, the sign-in is read and (if signed in)
  // the passes download, all at once. Capped in startup.js so it can't hang.
  const [launch, setLaunch] = useState(null);   // result of prepareLaunch once ready
  const [passes, setPasses] = useState(null);    // passes fetched during loading
  // Language: the saved choice, or null on first open (then the picker shows before sign-up).
  const [savedLang, setSavedLang] = useState(undefined); // undefined = still reading
  const [langKey, setLangKey] = useState(getLanguage()); // changing it re-draws every screen
  useEffect(() => {
    getSavedLanguage().then((code) => {
      if (code) { setLanguage(code); setLangKey(code); }
      setSavedLang(code);
    });
    prepareLaunch({ getSession, getPendingCode, wakeUp: wakeServer, fetchPasses: (tok) => api.passes(tok) })
      .then(setLaunch);
  }, []);
  const afterLoading = async () => {
    const r = launch;
    setSession(r.session);
    setPasses(r.passes);
    if (r.resume) setResume(r.resume);
    if (r.route === 'onboarding') return setScreen(savedLang || r.resume ? 'onboarding' : 'language');
    setScreen('locked');
    if (await unlockWithBiometrics()) setScreen('wallet');
  };

  // One step back: from Buy, Why, Live or Account to the wallet; from the language list to Account.
  const PARENT = { buy: 'wallet', why: 'wallet', live: 'wallet', account: 'wallet', 'account-language': 'account', 'account-purchases': 'account', 'account-password': 'account' };
  const DEPTH = { buy: 1, why: 1, live: 1, account: 1, 'account-language': 2, 'account-purchases': 2, 'account-password': 2 };
  const back = () => { if (PARENT[screen]) { setScreen(PARENT[screen]); return true; } return false; };
  // Android back button / gesture: one step back, not out of the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [screen]);
  // Web browser: its Back and Forward buttons do the same. Forward only reopens a screen
  // while signed in.
  useWebHistory(screen, DEPTH[screen] ?? 0, back, (key) => { if (session && DEPTH[key]) setScreen(key); });

  // Web: back from Stripe's checkout page. Say what happened, once, on the wallet.
  const [checkout] = useState(() => takeCheckoutResult());
  useEffect(() => {
    if (screen !== 'wallet' || !checkout) return;
    if (checkout === 'paid') Alert.alert(t('Payment received'), t('Your pass will appear in a moment.'));
    else Alert.alert(t('Payment cancelled'), t('Nothing was charged.'));
  }, [screen === 'wallet']);

  const unlock = async () => {
    if (await unlockWithBiometrics()) setScreen('wallet');
  };

  return (
    <SafeAreaProvider>
      <PaymentsRoot publishableKey={STRIPE_KEY}>
        {screen === 'loading' && (
          <LoadingScreen ready={!!launch && savedLang !== undefined} onDone={afterLoading} source={require('./assets/lottie/loading.json')}
            title="NorthRoute" tagline={t('Your bus pass, ready when you are')} label={t('NorthRoute is loading')}
            colors={{ bg: '#0B1220', text: '#F4F7FB', soft: '#93A1B8' }} />
        )}
        {/* On tablets, foldables and Chromebooks, keep the pass in one comfortable column instead of stretching it. */}
        <View style={{ flex: screen === 'loading' ? 0 : 1, backgroundColor: '#0B1220' }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Fragment key={langKey}>
        {screen === 'language' && (
          <LanguageScreen onDone={(code) => { setSavedLang(code); setLangKey(code); setScreen('onboarding'); }} />
        )}
        {screen === 'account-purchases' && <PurchasesScreen session={session} onBack={() => setScreen('account')} />}
        {screen === 'account-password' && (
          <ChangePasswordScreen session={session} onBack={() => setScreen('account')} onDone={() => setScreen('account')} />
        )}
        {screen === 'account-language' && (
          <LanguageScreen onBack={() => setScreen('account')}
            onDone={(code) => { setSavedLang(code); setLangKey(code); setScreen('account'); }} />
        )}
        {screen === 'onboarding' && (
          <OnboardingScreen
            resume={resume}
            onDone={(newSession) => {
              setResume(null);
              setSession(newSession);
              setScreen('wallet');
            }}
          />
        )}
        {screen === 'locked' && <LockedScreen onUnlock={unlock} />}
        {screen === 'wallet' && <WalletScreen session={session} initialPasses={passes} onBuy={() => setScreen('buy')} onWhy={() => setScreen('why')} onAccount={() => setScreen('account')} onLive={() => setScreen('live')} justPaid={checkout === 'paid'}
          onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />}
        {screen === 'buy' && (
          <BuyPassScreen session={session} onClose={() => setScreen('wallet')} />
        )}
        {screen === 'why' && <WhyScreen onClose={() => setScreen('wallet')} />}
        {screen === 'live' && <LiveScreen onClose={() => setScreen('wallet')} />}
        {screen === 'account' && (
          <AccountScreen session={session} onClose={() => setScreen('wallet')} onLanguage={() => setScreen('account-language')}
            onPurchases={() => setScreen('account-purchases')} onPassword={() => setScreen('account-password')}
            onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />
        )}
        </Fragment>
        </View>
        </View>
      </PaymentsRoot>
    </SafeAreaProvider>
  );
}

export default withMonitoring(App);
