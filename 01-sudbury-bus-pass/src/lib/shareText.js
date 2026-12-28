// Hand some text to the phone's share sheet (save to Notes, Files, email...).
// shareText.web.js is the browser version.
import { Share } from 'react-native';

export function shareText({ title, message }) {
  return Share.share(title ? { title, message } : { message });
}
