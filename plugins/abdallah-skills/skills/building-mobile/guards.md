# Guards — each rule and what fails CI when it's broken

Every rule in `SKILL.md` and in [designing-mobile](../designing-mobile/SKILL.md) a machine can check has a guard;
the rest say why they are review only. What makes a guard trustworthy (proven to fail, fails closed, per-line
allow-lists): `build-software` → [enforcement.md](../build-software/enforcement.md). The house lint config
([lint.md](lint.md)) is the first layer; this file covers what it doesn't.

**Lint** = ESLint. **Static** = a unit test over source, config or locale files. **Component** = jest-expo +
React Native Testing Library. **Smoke** = a Maestro flow on the simulator. **CI** = a script over the PR's diff.

## Building

| Rule | Guard | How |
|---|---|---|
| No raw `Button`, `Switch`, `TextInput`, `ActivityIndicator`, `Alert`, picker outside `src/ui/` | Lint | house config |
| No raw colours or sizes in screens; logical direction only; no hardcoded `Text`; `fetch` only in `src/lib/`; feature walls | Lint | house config |
| Remote images use `expo-image` | Lint | `no-restricted-imports` of `Image` from `react-native`, allowed per line for a bundled asset with a reason |
| `useWindowDimensions`, never `Dimensions.get()` | Lint | `no-restricted-properties` on `Dimensions.get` |
| `toast` only through `reportError` and the kit | Lint | `no-restricted-imports` of `sonner-native` outside `src/ui/` and `src/lib/` |
| Tokens in secure storage, never AsyncStorage | Lint | `no-restricted-imports` of `@react-native-async-storage/async-storage` in the auth and data-client folders |
| No secret in `EXPO_PUBLIC_*` | CI | list the `EXPO_PUBLIC_` names used in code and EAS config against a fixed public list the test spells out; plus the secret scanner |
| `app/` holds routes only | Static | each file under `app/` stays under a small line limit and declares no hook, query or `StyleSheet` of its own |
| Every key exists in every language | Static | compare the locale files' key sets; collect the literal keys used in code and fail on a missing or non-literal one |
| Icon-only pressables have a translated label and a role | Lint + Static | a local rule: a pressable whose children hold no text must have `accessibilityLabel` |
| Hit area ≥ 44pt | Component | the kit's sizes are tested once; a pressable outside the kit is a lint finding |
| Every text field has a placeholder, keyboard type and content type | Lint | a local rule on the kit's `Input`: `placeholder` required, and `inputMode`/`textContentType` for names like phone, email, code |
| Double submit is impossible | Component | two presses send one request, in the shared submit button and in each form that doesn't use it |
| Pickers above 6 options are searchable | Component | the kit's `Select` throws in development and tests when given more than 6 options without search |
| Every list has pull to refresh, an empty state and keeps rows while refetching | Static + Component | server lists go through one shared list component, which is tested; `FlashList`/`FlatList` imported by a feature is a lint finding |
| Confirmations use `AlertDialog`; sheets are routes | Lint | `Alert` banned; `Modal` from `react-native` banned |
| Auth routing: each of the five rules | Component | one test per rule, named after it |
| `extendTailwindMerge` knows every custom type step and font | Static | read the font sizes and families from the Tailwind config; each must be in the merge config |
| No screen hides content under the status bar or home indicator | Smoke | read element bounds (`maestro hierarchy`) on a small and a large device |
| No raw translation key on screen, nothing wider than the screen | Smoke | assert in the shared step every flow uses, so new flows get it too |
| `eslint-disable` has a reason | Lint | `@eslint-community/eslint-comments/require-description`, `no-unlimited-disable` |
| No store build or submission without the user's yes | Lock | the agent's `PreToolUse` hook asks on `eas build --profile production` and `eas submit` |
| Metro restarted with `--clear` before showing a change | **Review only** | nothing in the code shows it; the served bundle is checked by hand when a change looks missing |
| Search before writing; second use extracts | **Review only** | judgement — a duplicate-code report (`jscpd`) lists candidates for the reviewer |

## Designing

| Rule | Guard | How |
|---|---|---|
| Every text and background pair passes AA, in both themes | Static | read the tokens, compute the ratio of each declared pair, 4.5:1 for text and 3:1 for icons and borders |
| Every colour token exists in light and dark | Static | the two sets of variable names are equal |
| No stock icons | Lint | `no-restricted-imports` of `lucide-react-native`, `@expo/vector-icons`, `expo-symbols`; the package is absent from `package.json` |
| A new look is a variant, not a className override | Lint | a local rule: colour, radius and shadow classes on a kit component outside `src/ui/` |
| One radius set, one elevation set, one type scale | Lint | arbitrary values banned (house config); the config defines only the named steps |
| `allowFontScaling={false}` never on content | Lint | `no-restricted-syntax` on the attribute, allowed per line with a reason |
| Haptics and springs from one file each | Lint | `expo-haptics` imported only in `src/lib/haptics.ts`; `withSpring` with an inline config is a finding outside `src/lib/motion.ts` |
| Horizontal motion flips in RTL | Lint | `translateX` with a literal outside the helper that applies the direction |
| One empty state, one confirmation, one form error | Lint | only the shared components may be used: `ListEmptyComponent` must render `EmptyState` |
| Tab screens have no header | Static | read the tabs layout: `headerShown: false` |
| A short sheet is as tall as its content; an empty page doesn't scroll | Smoke | element bounds: the gap under the last button, and no movement after a swipe |
| The direction is bold, the screens feel like one app | **Review only** | taste — the user picks the direction, and the `ui-auditor` agent looks at every screenshot |
