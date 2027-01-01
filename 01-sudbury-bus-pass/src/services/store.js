// Where the app keeps its small private values: the phone's secure storage
// (Keychain / Keystore). store.web.js is the browser version.
export { getItemAsync, setItemAsync, deleteItemAsync } from 'expo-secure-store';
