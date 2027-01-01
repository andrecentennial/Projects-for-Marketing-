// The browser version of Alert.alert. React Native for web draws nothing for Alert.alert,
// which would hide errors and, worse, the "Activate this pass?" and "Sign out?" questions.
// One button (or none): a plain message. Two or more: the browser's OK / Cancel box, where
// OK is the first button that does something and Cancel is the cancel (or last) button.
function alert(title, message, buttons) {
  const text = [title, message].filter(Boolean).join('\n\n');
  const list = Array.isArray(buttons) ? buttons : [];
  const doers = list.filter((b) => b && b.style !== 'cancel' && typeof b.onPress === 'function');
  if (list.length < 2 || doers.length === 0) {
    window.alert(text);
    list.find((b) => typeof b?.onPress === 'function')?.onPress();
    return;
  }
  const yes = doers[0];
  const no = list.find((b) => b.style === 'cancel') || list.find((b) => b !== yes);
  const ok = window.confirm(`${text}\n\nOK: ${yes.text}${no?.text ? `\nCancel: ${no.text}` : ''}`);
  (ok ? yes : no)?.onPress?.();
}

export const Alert = { alert };
