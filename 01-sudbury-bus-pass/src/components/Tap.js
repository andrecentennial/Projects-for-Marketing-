import { Pressable } from 'react-native';

// Every plain tappable thing in the app goes through this, so none can ship too small or
// silent: at least a 44 pt target (Apple's minimum; Fitts's law) and a visible dim when
// pressed (feedback). tools/ux_check.py trusts <Tap> because of this.
export default function Tap({ style, children, hitSlop = 8, ...rest }) {
  return (
    <Pressable
      hitSlop={hitSlop}
      {...rest}
      style={({ pressed }) => [
        { minHeight: 44, justifyContent: 'center' },
        typeof style === 'function' ? style({ pressed }) : style,
        pressed && { opacity: 0.55 },
      ]}
    >
      {children}
    </Pressable>
  );
}
