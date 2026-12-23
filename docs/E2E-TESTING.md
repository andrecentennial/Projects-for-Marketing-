# Tap-through tests (Maestro)

Unit tests check the code. These check the app the way a rider uses it: they open NorthRoute, tap buttons, type, and check what shows on screen. Expo recommends Maestro for this.

The flows live in `01-sudbury-bus-pass/.maestro/`:

| Flow | What it proves |
|---|---|
| `01-language-then-signup` | A new rider picks a language, creates an account, sees the recovery code and lands on "Hi Maestro" |
| `02-wrong-password` | A wrong password shows "Wrong email or password" and nothing signs in |
| `03-forgot-password` | Forgot password can be reached from Sign in and from the recovery-code screen |
| `04-language-switch` | Tapping a language switches the whole screen at once |

They find fields and buttons by `testID` (like `email`, `sign-in`, `lang-es`), which don't change when the wording or language does, so a translation fix can't break a test.

## Run them on your Windows laptop (Android)

1. Install Android Studio, open **Device Manager**, and start an emulator (any recent Pixel).
2. Install Maestro: follow the Windows steps at <https://docs.maestro.dev/getting-started/installing-maestro> (it needs Java 17+).
3. Build NorthRoute onto the emulator once: in `01-sudbury-bus-pass`, run `npx expo run:android`.
4. Run every flow: `maestro test .maestro/`

iPhone simulators need a Mac, so on Windows, test iOS by hand in Expo Go, or let EAS run the flows in the cloud (EAS Workflows supports Maestro).

## Notes

- Flow 01 creates a real test account on the NorthRoute server each run (a random `@example.com` address). Delete old ones from the admin panel now and then.
- These flows haven't been run on a device yet (the build server here has no emulator). If one fails the first time, send me the Maestro output and I'll fix the flow or the app.
- In Expo Go, `launchApp` can't target NorthRoute's own app ID, so use a development build (step 3) instead.
