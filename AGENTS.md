# AGENTS.md — Sloth Android Finance App

> **Reasoning-model compatible.** Every section is written as explicit, machine-parseable
> constraints. No implicit assumptions. Ambiguity is a bug — file an issue instead.

---

## 0 · Meta / Purpose

Sloth is a **privacy-first, fully offline, multi-account personal finance tracker** for
Android (iOS deferred). All financial data lives **on-device only**, encrypted via
SQLCipher. There is no cloud sync, no analytics endpoint, no third-party login.

> **⚠️ Pure TypeScript / JSX project:** Every source file uses `.ts` or `.tsx`
> extensions. No plain JavaScript files exist in `src/`. All React Native / Expo
> UI is written with JSX syntax and strictly typed throughout.

> **⚠️ pnpm-only project:** This project uses **pnpm 12.30.1** as its package manager.
> Never use another package manager. See §1 for details.

- **Repo:** `github.com/MarJose123/sloth`
- **License:** GPLv3 — all derivative works must publish source changes.
- **Mockup reference:** Not committed. Design follows the `Sloth app mockup.html`
  concept — when design and code conflict, the **mockup wins** unless explicitly
  overridden in `AGENTS.md`.

---

## 1 · Stack & Toolchain (non-negotiable)

| Concern | Package / Version | Notes |
|---|---|---|
| Runtime | React Native + Expo SDK 57 (0.86.0) | |
| Router | `expo-router` (file-based) | `src/app/` layout; route group is `(app)` not `(tabs)` |
| Styling | NativeWind v5.0.0-preview.4 + Tailwind CSS v4.3.2 | CSS-first `@theme` in `global.css`; **no `tailwind.config.js`**; PostCSS plugin `@tailwindcss/postcss` |
| Metro config | `nativewind/metro` wrapper in `metro.config.js` | Uses `withNativewind(config)` |
| Database | `@op-engineering/op-sqlite` v17.1.1 + SQLCipher | `sqlcipher:true`, `performanceMode:true` in `package.json` only — **never in `app.json` plugins** |
| Encryption key | `expo-crypto` random 256-bit hex → `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) | Fully decoupled from PIN / biometric layer. Code in `src/lib/db/key.ts` |
| Animation | `react-native-reanimated` v4.5.0, `react-native-gesture-handler` ~2.32.0, `lottie-react-native` ~7.3.8 | |
| Graphics | `react-native-svg` 15.15.4 | |
| Auth | `expo-local-authentication` ~57.0.0, `expo-secure-store` ~57.0.0 | |
| Screen capture | `expo-screen-capture` ~57.0.0 | `usePreventScreenCapture` hook in settings |
| Camera / OCR | `expo-camera@~57.0.1` | **Not** `expo-vision-camera` (does not exist) |
| Form validation | `react-hook-form` ^7.82.0 + `@hookform/resolvers` ^5.4.0 + `zod` ^4.4.3 | `useForm` + `Controller` + `useWatch` pattern; `zodResolver` |
| Toast / notifications | `sonner-native` ^0.26.4 | Wrapped by `useToast()` hook in `src/hooks/useToast.tsx` |
| Color utilities | `color` ^5.0.3 | Hex manipulation in badge and logo components |
| Testing | Jest via `jest-expo` ~57.0.2 | Run with `pnpm test` (the `test` script invokes Jest). 210+ tests across 21 suites |
| Lint | ESLint flat config + Prettier | `eslint-config-expo` + `eslint-plugin-prettier` + `eslint-plugin-unused-imports` |
| Package manager | pnpm 12.30.1 (declared in `package.json`, pinned in `eas.json`) | Use `pnpm install`, `pnpm add`, `pnpm remove`. Lock file: `pnpm-lock.yaml`; workspace settings: `pnpm-workspace.yaml`. `pnpm lint` runs `prettier --write . && expo lint . --fix`; `pnpm test` runs `jest` |
| Build | EAS CLI ≥ 20.5.1, `eas build --local` | GH Actions ubuntu-latest |
| Java | JDK 17 (hard requirement for AGP + RN 0.86) | |
| Android SDK | Compile/target 36, minSdk 31, buildTools 36.0.0 (via `expo-build-properties` in `app.json`) | |
| Additional Expo plugins | `expo-router`, `expo-secure-store`, `expo-font`, `expo-local-authentication`, `expo-splash-screen`, `expo-camera`, `expo-build-properties`, `expo-image`, `expo-status-bar`, `expo-web-browser`, `expo-dev-client`, `expo-device`, `expo-constants`, `expo-system-ui`, `expo-document-picker`, `expo-image-manipulator`, `expo-image-picker`, `expo-media-library`, `expo-linking`, `expo-file-system`, `@react-native-vector-icons/lucide` | All configured in `app.json` plugins array |
| Runtime helpers | `react-native-reanimated` 4.5.0, `react-native-gesture-handler` ~2.32.0, `react-native-worklets` 0.10.0, `react-native-safe-area-context` 5.7.0, `react-native-css` ^3.0.7, `react-native-screens` 4.25.2 | |
| Dev client | `expo-dev-client` ~57.0.7 | Used in development profile |

### Registered font names (must match exactly in code)

The font map lives in `src/hooks/useAppFonts.ts`. The key is the alias name (left side),
mapped to the Google Fonts object (right side):

```
Fraunces_400Regular       → Fraunces_400Regular
Fraunces_450              → Fraunces_500Medium   (closest available weight)
Fraunces_600SemiBold      → Fraunces_600SemiBold
Manrope_400               → Manrope_400Regular
Manrope_500Medium         → Manrope_500Medium
Manrope_600SemiBold       → Manrope_600SemiBold
Manrope_700Bold           → Manrope_700Bold
Manrope_800ExtraBold      → Manrope_800ExtraBold
IBMPlexMono_400           → IBMPlexMono_400Regular
IBMPlexMono_500Medium     → IBMPlexMono_500Medium
```

**CSS `--font-*` keys in `global.css` must match the alias keys above** (left column).
React Native requires exact font-file key names, no fallbacks.

---

## 2 · Design System (source of truth: `global.css` `@theme` + mockup)

### 2.1 Color Tokens

The theme is driven by two layers: the `--sloth-*` CSS variables in `global.css` (compile-time fallbacks only) and the JS palettes in `src/theme/` which drive the runtime theme. **Apply theme colours via `useColors()` + inline `style` — Tailwind colour classes do NOT follow the dark/light theme** (see §8.6).

| Token | CSS variable (`@theme` alias) | `--sloth-*` variable | Usage |
|---|---|---|---|
| Surface bg | `--color-surface-bg` | `--sloth-surface-bg` | Screen background |
| Surface card | `--color-surface-card` | `--sloth-surface-card` | Card surface |
| Surface elevated | `--color-surface-elevated` | `--sloth-surface-elevated` | Input bg, icon bg |
| Text primary | `--color-text-primary` | `--sloth-text-primary` | Primary text |
| Text secondary | `--color-text-secondary` | `--sloth-text-secondary` | Secondary text, labels |
| Brass | `--color-brass` | `--sloth-brass` | Primary accent, CTA buttons |
| Brass soft | `--color-brass-soft` | `--sloth-brass-soft` | Pressed state |
| Brass text | `--color-brass-text` | `--sloth-brass-text` | Brass used as text/label on surfaces — readable variant (light: `#8F5636`, dark: `#C87B54`) |
| Brass button | `--color-brass-button` | `--sloth-brass-button` | CTA button fill (light: `#A3542E` deep brass so the label reads; dark: `#C87B54`) |
| Button label | `--color-button-label` | `--sloth-button-label` | Text/icon on brass CTA buttons (light: `#F3EEE1` cream; dark: `#1B1F1A` ink) |
| Sage | `--color-sage` | `--sloth-sage` | Income, success, secondary accent |
| Rust | `--color-rust` | `--sloth-rust` | Alerts, negative balance, errors |
| Hairline | `--color-hairline` | `--sloth-hairline` | Borders, dividers (utility: `hairline`) |
| Dusty blue | `--color-dusty-blue` | `--sloth-dusty-blue` | Transit category ring |
| Ochre | `--color-ochre` | `--sloth-ochre` | Dining category ring |
| Ink (static) | `--color-ink` | `--sloth-ink` | CTA text on brass (#1B1F1A, same in both themes) |
| Parchment (static) | `--color-parchment` | `--sloth-parchment` | QR / badge bg (#F3EEE1, same in both themes) |

**Dark mode defaults:** surfaceBg=#1B1F1A, surfaceCard=#242920, surfaceElevated=#2E3428, textPrimary=#F3EEE1, textSecondary=#A79F8C, hairline=rgba(243,238,225,0.09), tabBar=rgba(18,20,28,0.95), sage=#7FA06B, brassSoft=#8F5636, brassText=#C87B54, brassButton=#C87B54, buttonLabel=#1B1F1A.

**Light mode defaults:** surfaceBg=#F5F0E4, surfaceCard=#EBE6D8, surfaceElevated=#E0DBCB, textPrimary=#1B1F1A, textSecondary=#6B6352, hairline=rgba(27,31,26,0.09), tabBar=rgba(235,230,216,0.95), sage=#6B8D58, brassSoft=#A96B42, brassText=#8F5636, brassButton=#A3542E, buttonLabel=#F3EEE1.

JS counterpart: `src/theme/colors.ts` exports the same values as typed `ColorPalette` for inline `style={}` use. The `useColors()` hook (imported from `ThemeContext`) returns the active palette at runtime.

### 2.2 Typography

| Role | CSS font key (class) | Weight | Size (reference) |
|---|---|---|---|
| Balance / headline | `font-fraunces` or `font-fraunces-medium` | 400 / 450 (500) | 44 px (dashboard), 32 px (onboarding) |
| UI body / bold | `font-manrope` / `font-manrope-bold` | 400 / 700 | 13–15 px |
| Labels / mono data | `font-mono` / `font-mono-medium` | 400 / 500 | 10–12 px |

### 2.3 Spacing & Radius Conventions (from mockup)

- Screen padding: `56px top, 22px horizontal, 28px bottom`
- Card radius: `16px` (class `rounded-2xl`)
- Button radius: `14px` (pill/action), `20px` (pill toggle)
- FAB tab bar: rounded `32px` (`rounded-[32px]`)
- Key circle: explicit `KEY_SIZE = (screenWidth - padding - gaps) / 3`,
  `borderRadius: KEY_SIZE / 2`

### 2.4 Visual Motifs

- **Progress / biometric ring:** plain soft ring only — **no dashed ticks, no segments**.
  Border only: `border: 1px solid rgba(200,123,84,0.3)`.
- **FAB:** Tab bar variant, centered pill button within the custom tab bar, `margin-top:-20px`
  effect applied by `AddTabButton` component. Floating variant `bottom:94px right:22px`
  on Dashboard with `brass-glow` shadow utility.
- **Lottie badge:** screens 01, 02, 03, 13 use `lottie-react-native` animations, not
  static graphics.
- **Sloth icon:** moss-green rounded-rect bg (`#7FA06B`, rx=220/1024), caramel fur, cream
  face patch, dark eye patches. Defined as `SlothAppIcon.tsx` — a **single shared SVG
  component** reused across Splash (00), Onboarding Welcome (01), Lock screen (11/15),
  About (18), ErrorBoundary. Must not drift between screens.
- **Fingerprint icon:** Uses Lucide `fingerprint` glyph via `@react-native-vector-icons/lucide`.
  Coloured with `colors.brass` by default, theme-aware. Component: `FingerprintIcon.tsx`.
  Used on Onboarding Welcome (03) only — the lock screen ring shows `SlothAppIcon` instead.

---

## 3 · Navigation Architecture

```
Root Layout (src/app/_layout.tsx):
  Stack:
    ├── (app)           → Tab group (src/app/(app)/_layout.tsx)
    ├── onboarding      → Stack group (src/app/onboarding/_layout.tsx)
    ├── add-account     → Screen 09 (flat route)
    ├── edit-account    → Screen (flat route, push from accounts list)
    ├── add-category → Screen 10 (flat route)
    ├── edit-category   → Screen (flat route, push from categories list)
    ├── add-transaction → Screen 05 (push form, flat route)
    ├── transaction/create → Screen 05 (legacy compat, redirects to /add-transaction)
    ├── about           → Screen 18
    ├── receipt-scan    → Screen 13
    ├── import          → Screen 14
    ├── lock            → Screens 11 + 15
    ├── pin-setup       → Screen 19 (backup PIN, theme-aware)
    ├── fab-sheet       → Screen 12 (modal)
    ├── select-account  → Screen (transparentModal picker)
    └── select-category → Screen (transparentModal picker)

Onboarding Layout (src/app/onboarding/_layout.tsx):
  Stack (gesture disabled, animation managed by carousel):
    ├── welcome         → Screens 01–02–03 carousel (unified)
    ├── pin-setup       → PIN creation screen (slide_from_right)
    ├── privacy         → redirects to welcome (legacy compat)
    └── biometric       → redirects to welcome (legacy compat)

Tab Group (src/app/(app)/_layout.tsx):
  Custom pill tab bar (Slot + manual navigation buttons):
    [dashboard] [accounts] [+/FAB] [transactions] [settings]

  Tab mapping:
    dashboard    → src/app/(app)/dashboard.tsx   (Screen 04)
    accounts     → src/app/(app)/accounts.tsx    (Screen 06)
    add (FAB)    → /fab-sheet.tsx                (Screen 12, pushed via router)
    transactions → src/app/(app)/transactions.tsx
    settings     → src/app/(app)/settings.tsx    (Screen 07)

Root-level push screens (no tab bar):
  Splash               → src/app/index.tsx         (Screen 00)
  Lock / PIN           → src/app/lock.tsx          (Screens 11, 15)
  Backup PIN Setup     → src/app/pin-setup.tsx     (Screen 19, theme-aware)
  Add Account          → src/app/add-account.tsx   (Screen 09)
  Edit Account         → src/app/edit-account.tsx
  Add Category         → src/app/add-category.tsx (Screen 10)
  Edit Category        → src/app/edit-category.tsx
  Add Transaction      → src/app/add-transaction.tsx (Screen 05)
  Receipt Scan         → src/app/receipt-scan.tsx  (Screen 13)
  CSV/OFX Import       → src/app/import.tsx        (Screen 14)
  FAB Action Sheet     → src/app/fab-sheet.tsx     (Screen 12)
  Select Account       → src/app/select-account.tsx (transparentModal)
  Select Category      → src/app/select-category.tsx (transparentModal)
  About                → src/app/about.tsx         (Screen 18)
```

**Route structure note:** Most screens are **flattened** at `src/app/` root rather than
in subdirectories. Only two route groups exist: `(app)` (tab bar) and `onboarding`
(carousel stack). This differs from earlier documented plans — always check actual files.

**Safe area rule:** Use `<View className="pt-safe">` (custom `@utility` in `global.css`
backed by `react-native-css` SafeAreaProvider's CSS variables).
**Never** `<SafeAreaView>` — double-inset occurs when combined with Expo Router's
existing `SafeAreaProvider`.

---

## 4 · Screen Inventory & Specifications

### Screen 00 — Splash (cold start)
- **File:** `src/app/index.tsx` (also routes to onboarding or lock)
- **Component:** `src/screens/SplashScreen.tsx`
- **Layout:** centered column, `bg: #1B1F1A`
- **Elements:** SlothAppIcon SVG 112×112 (`drop-shadow`), wordmark "Sloth" (Fraunces 450
  26px), tagline "Private by default" (IBM Plex Mono 10.5px uppercase 0.1em
  `--text-secondary`), three loading dots `bottom:64px` (dot 2 active `--brass`, others
  `rgba(200,123,84,0.35)`)
- **Behaviour:** On mount → opens encrypted DB (runs migrations) → checks
  `storage.getOnboardingComplete()` → redirects to `/onboarding/welcome` (first run),
  `/lock` (returning user with a PIN/biometric unlock method — cold-start lock gate),
  or `/(app)/dashboard` (returning user with no unlock method configured)

### Screen 01 — Onboarding Welcome
- **File:** `src/app/onboarding/welcome.tsx` (carousel slide 0)
- **Elements:** Lottie animation zone, "Sloth" mono eyebrow (`--brass`), SlothAppIcon
  fallback 120×120, H2 "Your money.\nYour device.\nNobody else's." (Fraunces 450 30px
  lh:1.18), subtext (Manrope 14px `--text-secondary` lh:1.55), pagination dots (3 dots,
  dot 1 active: `--brass` w:18px r:3px), "Continue" brass button
- **Carousel:** Shared horizontal swipe carousel for slides 01–02–03 (all in
  `welcome.tsx`). Uses `useColorScheme()` + inline `createStyles()` factory at module scope.

### Screen 02 — Privacy Explainer
- **File:** `src/app/onboarding/welcome.tsx` (carousel slide 1)
- **Elements:** Lottie badge, "How it works" mono eyebrow, H2 "Three ways Sloth keeps
  this yours." (Fraunces 450 25px), 3 feature rows (hairline top border, brass circle icon,
  bold title + dim description), dots (dot 2 active), "Continue" brass button
- **Feature rows:** rendered inline by the local `FeatureRow` function in `welcome.tsx` (carousel slide 1)
  1. Icon "1" — "No bank credentials, ever"
  2. Icon "2" — "Processed on your phone"
  3. Icon "3" — "Fully offline, always"

### Screen 03 — Biometric Setup
- **File:** `src/app/onboarding/welcome.tsx` (carousel slide 2)
- **Elements:** Lottie badge, "Step 3 of 3" eyebrow, H2 "Lock Sloth to your\nface or fingerprint." (Fraunces 450 31px lh:37), body text (Manrope 16.5px `--text-secondary` lh:25), biometric ring (150px plain soft ring with `DialFrame`), Lucide `fingerprint` icon 120px (FingerprintIcon.tsx, theme brass color), caption "Touch the sensor to continue" (brass mono 15px 0.06em), "Enable Face / Touch ID" brass button, "Use a 6-digit PIN instead" underlined dim fallback → navigates to `/onboarding/pin-setup`
- **Layout:** Top text group → flex spacer → centered DialFrame + caption → flex spacer → bottom buttons (biometricStack)`

### Screen 04 — Dashboard
- **File:** `src/app/(app)/dashboard.tsx`
- **Elements:**
    - Greeting "Good morning/afternoon/evening" (12.5px `--text-secondary`) with a
      time-of-day emoji (🌅 morning, ☀️ afternoon, 🌇 ~6pm, 🌙 night), an eye
      toggle (hide/show amounts as "₱ ••••••" via `HIDDEN_AMOUNT`; app-wide via
      `AmountsVisibilityProvider`/`useAmountsVisibility`, persisted in
      SecureStore as `sloth.amounts_hidden`, starts masked until loaded) and a
      lock button on the right; the screen sits over the shared `GlowBackdrop`
      (glow layer anchored to the full screen, `pointerEvents="none"`)
    - "Local Processing" pill (sage) — blocks enter with staggered `FadeInDown`
      (reanimated) for a lively feel
    - "This month" card: total expense + income for the current month
      (mono labels/values; income in `sage`)
    - Account switcher chips (horizontal scroll; component: `AccountSwitcher.tsx`)
    - "Total balance" label (12px dim), balance (Fraunces 450 44px -0.01em tracking);
      the balance counts up over ~550ms when it changes (`AnimatedBalance`).
      All-accounts view = Σ positive (asset) balances minus loan balances (loans are
      stored negative, so they reduce the total); credit-card debt stays excluded.
      Selecting a single account shows that account's own signed balance
    - "Activity · last 7 days" card (`WeeklyActivityCard.tsx`): interactive donut
      with a sage "earned" arc and a brass "spent" arc; tapping an arc lists the
      per-account breakdown (badge, name, amount). Fed by `getExpenseByAccount()` /
      `getIncomeByAccount()` in `src/lib/db/repositories/transactions.ts`
      (kind-filtered — loan-payment transactions are excluded)
    - Ring row: 3 ring cards (`--surface-card`, 16px radius), rings are `border:3px solid <color>`
      circles with percentage text (IBM Plex Mono 10px) — no fill (component: `CategoryRingCard.tsx`)
    - Recent section header with inline "+ Add" brass pill button (700, 11px, 14px radius)
    - Transaction rows: name (Manrope 600 13.5px) + meta (11px dim); amount (IBM Plex Mono
      13.5px; negative=`--parchment`, positive=`--sage`) (component: `TransactionRow.tsx`)\`;
    - Empty state card when no accounts exist (component: `EmptyAccountsCard.tsx`)
    - **No** tab bar (tabs are rendered by the custom pill bar in `(app)/_layout.tsx`)

### Screen 05 — Add Transaction (push route)
- **File:** `src/app/add-transaction.tsx` (push form); action sheet at `src/app/fab-sheet.tsx`
- **Elements:** Cancel / "New expense" / Save header (title flips to "New income" when the
  selected category is an income type, or "Loan payment" when it's a loan-payment type),
  amount display (Fraunces 450 46px,
  cursor `--brass`), method pills (Manual/Scan receipt/Import; active:
  `rgba(200,123,84,0.14)` bg brass border), four field blocks (`--surface-card`, 14px radius),
  scan hint row (sage, "◎" prefix), **no** tab bar
- **Category picker:** lists categories filtered by the selected account type
  (time-deposit → income only, loan → expense + loan-payment, else expense + income);
  the guard queries the DB live at tap time (only blocks when zero matching categories exist).
  Saved amount sign follows the selected category's kind: expense → negative,
  income → positive, loan-payment → positive (reduces a loan balance).
- **Account-type rules (enforced in the picker, the form, and `insertTransaction`):**
  time-deposit accounts cannot have expense transactions; loan-payment categories
  only apply to loan accounts. Loan-payment transactions are excluded from expense,
  income, ring, and weekly-chart aggregates.
- **Hook:** `useAddTransactionData` (refetches on focus so pickers and guards never see stale data)

### Screen 06 — Accounts List
- **File:** `src/app/(app)/accounts.tsx`
- **Elements:** "Accounts" (Fraunces 450 20px) + "+ Add" brass link, **Net worth card**
  (Σ signed balances — loan and credit debt reduce it; rust when negative), account cards
  (`--surface-card`, 16px radius, 38×38 logo tile 11px radius), balance (IBM Plex Mono 14px;
  loan/credit balances rust when negative), time-deposit cards append `· 3.50% · 12 MO`
  (rate + term) to the type line, "Add another account" dashed card, footnote
  (11px dim centered), tab bar
- **Logo tile (badge):** 3-mode selector (Color / Bank Logo / Custom Upload). Color mode: one of 12
  swatches rendered in a 6-column scrollable grid (`BADGE_COLORS`) — brass, sage, rust, dusty blue,
  text secondary, ochre, brass soft, rose, violet, teal, warm yellow, muted mint. Logo mode: 16 bundled
  bank `.png` images from `assets/bank/` shown in a scrollable 3-column grid. Custom mode: upload via
  `expo-document-picker` with crop/resize via `expo-image-manipulator`. Preview badge (64×64 rounded-2xl)
  updates live: transparent background for logos/images, colored background + initials for color mode.
  `logoKey` stored in DB as `"bank/<filename>"` or `"custom/<timestamp>.png"`. Resolved via
  `resolveLogoSrc()` in `src/lib/logoResolver.ts`.

### Screen 07 — Settings
- **File:** `src/app/(app)/settings.tsx`
- **Groups:** Appearance, Security, Data, Support, About
- **Toggle:** on=`rgba(200,123,84,0.9)` thumb right; off=`--surface-elevated` + hairline border thumb
  left `--text-secondary` (component: `Toggle.tsx`)
- **Security rows:** Face/Touch ID, Backup PIN, Lock now, Allow screenshots, and Hide amounts
  (bound to `useAmountsVisibility` — the same persisted app-wide eye toggle as the dashboard)
- **Segment control (Theme):** `--surface-elevated` bg, active segment `--brass` bg `--ink` text,
  10.5px 700

### Screen 08 — Categories / Expense Types
- **File:** `src/app/(app)/categories.tsx`
- **Elements:** "Categories" title + "+ Add" link, "This month" sub label (11px dim),
  category rows (34×34 rounded-full emoji tile, name 14.5px 700, kind badge — IBM Plex Mono
  11px dim uppercase, spend + tx count — IBM Plex Mono 12.5px), dashed "Create a new expense
  type" card, empty state "Create expense, income, and loan payment types…"
- **Kind handling:** expense/income categories show their spend; **loan-payment categories
  show ₱0 spend** (loan payments are excluded from spend aggregates — `CASE WHEN c.kind IN
  ('expense','income')` in `listAllCategoriesWithSpend`) but stay listed and manageable.

### Screen 09 — Add Account
- **File:** `src/app/add-account.tsx` (flat route)
- **Elements:** Cancel / "New account" / Save header, name field, type grid
  (Wallet/Savings/Credits/Investment/Loan/Time Deposit), logo preview (64×64 `--surface-card` dashed), logo grid
  (4×2 tiles), upload tile (dashed brass text), starting balance field (relabels to "Placement amount"
  for time deposits, "Loan amount owed" for loans), conditional time-deposit details block
  (interest rate % / placement term months / interest payout pills / optional note — shown only for
  Time Deposit, shared `TimeDepositFields` component), "Add account" brass
  button
- **Active type tile:** `rgba(200,123,84,0.1)` bg, brass border, `--parchment` text

### Screen 10 — Category Editor + Icon Picker
- **File:** `src/app/add-category.tsx` (flat route)
- **Elements:** Cancel / "New category" / Save header, category preview row (58×58 brass
  circle + inline name field), icon grid (6 cols, 12 icons + "···" overflow), colour dot
  row (5 dots; active: double ring `--ink` inner then `--brass` outer), type tiles
  (Expense / Income / Loan payment 3-col)

### Screen 11 — PIN Entry / Lock Screen
- **File:** `src/app/lock.tsx`
- **Elements:** "Sloth locked" mono eyebrow (centered), "Enter your PIN" (Fraunces 450
  20px centered), 6 PIN dots (14×14, `border:1.5px solid rgba(200,123,84,0.5)`,
  filled=`--brass`) (component: `PinDots.tsx`), 3×4 keypad (component: `Keypad.tsx`)
- **Keypad circles:** `KEY_SIZE = (screenWidth - 44 - 14*2) / 3`, `borderRadius: KEY_SIZE / 2`
  (component: `DialFrame.tsx`)
- **Layout:** `flex:1` spacer between PIN dots and keypad → keypad anchors to bottom
- **Ghost keys:** bottom-left=empty, bottom-right=backspace; transparent bg, no border

### Screen 12 — FAB Action Sheet
- **File:** `src/app/(app)/fab-sheet.tsx` (modal action sheet)
- **Elements:** scrim `rgba(8,9,13,0.6)`, bottom sheet (`--surface-card`, 22px top radius,
  hairline border), drag handle (36×4px `rgba(237,233,224,0.2)`), "Add to Sloth" title
  (Fraunces 450 18px), 4 action rows (icon tile `--surface-elevated` brass border + bold label + dim
  description)
- **Actions:** Manual transaction / Scan receipt / New account / Import CSV/OFX

### Screen 13 — Receipt Scan / OCR
- **File:** `src/app/receipt-scan.tsx`
- **Camera:** `expo-camera@~57.0.0` still-image capture — **not** `react-native-vision-camera`
- **OCR:** `expo-mlkit-ocr v0.2.7` — Google ML Kit Text Recognition, on-device, no network.
  Receipt heuristics in `src/lib/ocr.ts` extract merchant, total (in cents), and date from
  raw text blocks. API: `recognizeText(imageUri) → { blocks: [{ text, lines }] }`.
- **Flow:** capture → OCR → detected results card (merchant, amount, date) →
  "Use these details" → pre-fills `/add-transaction` via `router.replace` with params
  (`merchant`, `amountCents`, `date`, `source: "scan"`).
- **Elements:** camera viewport overlay gradient, ✕ close + "Flash: Auto" top bar,
  "Align receipt in frame · processed on-device" caption, dashed receipt frame with brass scan-line,
  detected results card (`--surface-card`, sage "Detected on-device" tag),
  shutter ring (64px, 3px parchment border, brass fill circle), retake button.

### Screen 14 — CSV / OFX Import
- **File:** `src/app/import.tsx`
- **Elements:** Cancel / "Import" / Import header, file drop zone (dashed border, filename
    + row count), "Import into" account selector, column mapping table (CSV col → arrow →
      field), preview rows (first 3 transactions)

### Screen 15 — Returning User Launch / Lock
- **File:** `src/app/lock.tsx` (same as Screen 11, handles both unlock flows)
- **Elements:** "Sloth" brass mono brand-mark top, biometric ring (110×110 plain soft
  ring `border:1px solid rgba(200,123,84,0.55)`) with SlothAppIcon logo (80px) inside, "Welcome back"
  (Fraunces 450 22px), "Unlock to see your accounts" (13px dim), "Unlock with Biometric"
  brass button (no auto-prompt — biometrics fire only on tap), "Use PIN instead"
  dim underlined fallback (shown when a PIN is set)

### Screen 16 — Donate QR Modal 🔲 Not yet implemented
- **Planned file:** `src/app/donate.tsx`

### Screen 18 — About
- **File:** `src/app/about.tsx`
- **Elements:** ← back + "About" header, SlothAppIcon 64×64 (16px radius), "Sloth"
  (Fraunces 450 20px), "Version 1.0.0" (IBM Plex Mono 11px dim), description paragraph
  (12.5px dim centered lh:1.6), about rows (label + value or chevron), footer "Made
  slowly, on purpose." (11px dim centered)
- **Rows:** Check for updates / License (GPLv3) / Source code / Acknowledgments

### Screen 19 — Backup PIN Setup
- **File:** `src/app/pin-setup.tsx` (flat route, root-level push)
- **Theme:** Follows user theme (light/dark/auto) via `useColors()`
- **Access:** Settings → Security → Backup PIN (and biometric toggle guard when no PIN set)
- **Elements:** ← back arrow + "Set backup PIN" header (Fraunces 450 22px), "Create a 6-digit backup PIN" subtitle (Fraunces 450 24px centered), PinDots (6 dots), Keypad (3×4 circle keypad)
- **Flow:** Enter PIN → Confirm PIN → `storage.setPinHash()` → `router.back()` to settings
- **Does NOT** call `storage.setOnboardingComplete()` — that's onboarding-only

---

## 5 · Data Layer

### 5.1 Database Path

All database code lives under `src/lib/db/`, not a top-level `src/db/`.

```
src/lib/db/
  client.ts               ← opens/initialises DB (getDb singleton), runs migrations
  key.ts                  ← expo-crypto SecureStore key generation
  schema.ts               ← SQL CREATE TABLE statements as strings
  migrations.ts           ← PRAGMA user_version gate pattern
  repositories/
    accounts.ts           ← account CRUD
    categories.ts         ← category CRUD
    transactions.ts       ← transaction CRUD + aggregation queries
    settings.ts           ← key-value settings store
```

### 5.2 Database Schema (op-sqlite + SQLCipher, STRICT mode)

All ids are TEXT UUIDs generated via `expo-crypto`'s `randomUUID()`. Amounts are integer cents only. The running balance is computed at query time (`starting_balance + SUM(transactions.amount_cents)`), not stored in a cached column.

```sql
PRAGMA journal_mode = WAL;

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

CREATE TABLE accounts (
  id                     TEXT PRIMARY KEY NOT NULL,
  name                   TEXT NOT NULL,
  type                   TEXT NOT NULL CHECK (type IN ('wallet','savings','credit','investment','loan','time-deposit')),
  starting_balance       INTEGER NOT NULL DEFAULT 0,
  logo_key               TEXT,
  color_hex              TEXT NOT NULL,
  created_at             INTEGER NOT NULL,
  archived_at            INTEGER,
  interest_rate_bps      INTEGER,
  placement_term_months  INTEGER,
  interest_payout        TEXT CHECK (interest_payout IN ('monthly','quarterly','semi-annual','annual','maturity')),
  note                   TEXT
) STRICT;

CREATE TABLE categories (
  id         TEXT PRIMARY KEY NOT NULL,
  name       TEXT NOT NULL,
  icon       TEXT NOT NULL,
  color_hex  TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('expense','income','loan-payment')),
  created_at INTEGER NOT NULL,
  archived_at INTEGER
) STRICT;

CREATE TABLE transactions (
  id           TEXT PRIMARY KEY NOT NULL,
  account_id   TEXT NOT NULL REFERENCES accounts(id),
  category_id  TEXT NOT NULL REFERENCES categories(id),
  merchant     TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  occurred_at  INTEGER NOT NULL,
  note         TEXT,
  source       TEXT NOT NULL CHECK (source IN ('manual','scan','import')),
  created_at   INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_transactions_account
  ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category
  ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at
  ON transactions(occurred_at);

-- Migration history (src/lib/db/migrations.ts). Never mutate or renumber
-- a shipped entry — append a new version instead (hard rule 17).
--   v1: full SCHEMA_STATEMENTS
--   v2: transactions.category_id → NOT NULL (table rebuild)
--   v3: account types checking/cash → wallet/savings/credit/investment (rebuild)
--   v4: accounts += 'loan' + 'time-deposit' types, += interest_rate_bps,
--       placement_term_months, interest_payout, note (rebuild)
--   v6: idempotent ALTER TABLE ADD COLUMN for the v4 detail columns on installs
--       that skipped v4 (function-based; PRAGMA table_info guard)
--   v7: accounts CHECK rebuild (final type list, for stale v4/v5 installs)
--   v8: categories CHECK rebuild (adds 'loan-payment' kind)
```

**Rules:**
- Amounts: **integer cents only** — never floats.
- Migrations: `PRAGMA user_version` gate pattern in `migrations.ts`. Entries are either
  `statements[]` or an `apply(tx)` function (runtime logic, e.g. idempotent
  `PRAGMA table_info`-guarded `ALTER TABLE ADD COLUMN`). **Never mutate or renumber a
  shipped entry — append a new version** (hard rule 17).
- Key storage: `expo-crypto` random 256-bit hex → `SecureStore`, key name `sloth.db_encryption_key`,
  accessibility `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (see `key.ts`).

### 5.3 Hook Rules

| Current hook | File | Purpose |
|---|---|---|
| `useAccountsData` | `src/hooks/useAccountsData.ts` | Account list + balances |
| `useTransactionsData` | `src/hooks/useTransactionsData.ts` | Transaction list (filtered) |
| `useCategoriesData` | `src/hooks/useCategoriesData.ts` | Category list |
| `useDashboardData` | `src/hooks/useDashboardData.ts` | Aggregated dashboard data (balance + rings + recent txs) |
| `useAddTransactionData` | `src/hooks/useAddTransactionData.ts` | Accounts + categories for Add Transaction pickers |
| `useIdleLock` | `src/hooks/useIdleLock.ts` | App-wide 15-min idle lock (locks session → /lock); `recordActivity()` fed by a root-layout touch wrapper |
| `useAmountsVisibility` | `src/hooks/useAmountsVisibility.tsx` | App-wide hide/show-amounts state (dashboard eye toggle), persisted in SecureStore; `AmountsVisibilityProvider` mounted in the root layout |
| `useAppFonts` | `src/hooks/useAppFonts.ts` | Font loading (runs in root layout) |
| `useToast` | `src/hooks/useToast.tsx` | Themed toast/snackbar (wraps sonner-native) |

- `useFocusEffect` for list/dashboard hooks that must refresh on screen return.
- Plain `useEffect` for in-progress form screens (Add Account) to avoid
  state flash. Add Transaction refetches on focus (`useAddTransactionData`)
  because the screen can stay mounted while accounts/categories change
  elsewhere — mount-only data would leave picker guards stale.

---

## 6 · Animation Conventions

| Pattern | Implementation |
|---|---|
| Swipe gesture (onboarding carousel) | `useColorScheme()` + `createStyles()` factory at module scope |
| Lottie screens (01, 02, 03, 13) | `lottie-react-native` — not static graphics |
| Progress / biometric rings | SVG `<Circle>` strokeDasharray or `Animated`; biometric ring = plain border |
| Bottom sheet dismiss | `react-native-reanimated` v4 translateY + `Gesture.Pan()` |

**Reanimated ESLint rule:** If you encounter the Reanimated immutability lint error, use `makeMutable(value)` at module scope instead of `useSharedValue` inside the component body.

---

## 7 · Security Architecture

```
Layer 1: DB Encryption
  @op-engineering/op-sqlite + SQLCipher AES-256
  Key: 256-bit random hex (expo-crypto) → SecureStore (WHEN_UNLOCKED_THIS_DEVICE_ONLY)
  Key is COMPLETELY INDEPENDENT of PIN / biometrics
  Implementation: src/lib/db/key.ts

Layer 2: App Lock (expo-local-authentication)
  Biometric (Face ID / Touch ID) — primary
  6-digit PIN fallback — hashed and stored in SecureStore
  Implementation: src/lib/biometrics.ts, src/lib/pin.ts
  Lock state managed in app root; Lock screen at /lock
  Cold-start gate: boot routing + root layout (shouldLockGate in sessionLock.ts)
  Idle lock: 15 min without activity → session locked → /lock (src/hooks/useIdleLock.ts)
  Settings guards: biometrics cannot be disabled without a backup PIN set

Layer 3: Screenshot Prevention
  Implemented via expo-screen-capture's `usePreventScreenCapture()`
  Settings toggle → `usePreventScreenCapture(!screenshotsEnabled)`
  Default: ON (screenshots blocked by default)

Layer 4: PIN Management (Settings)
  Backup PIN setup at /pin-setup (theme-aware, separate from onboarding)
  Change PIN: re-runs the setup flow, overwrites hash
  Remove PIN: confirmation dialog → SecureStore.deleteItemAsync
  Removing PIN prevents disabling biometrics (lockout guard)
```

---

## 8 · Theme System

### 8.1 Architecture

Theming is driven by the JS palettes exposed through React context at the root layout:

```
src/theme/
  ThemeContext.tsx      ← ThemeProvider: resolves preference + system scheme, exposes palette
  darkColors.ts         ← Dark palette (default)
  lightColors.ts        ← Light palette
  colors.ts             ← Re-exports darkColors as default + exports both palettes
```

### 8.2 ThemeProvider

**File:** `src/theme/ThemeContext.tsx`

The ThemeProvider is a straightforward component that:

- Loads the stored theme preference (`storage.getThemePreference()`: "light" / "dark" / "auto")
- Resolves the effective scheme (`preference === "auto"` → device scheme via `Appearance.getColorScheme()`)
- Selects the matching palette (`darkColors` or `lightColors`) and exposes it via `useTheme().palette` / `useColors()`
- Syncs the native appearance with `Appearance.setColorScheme()` so the system chrome matches

```tsx
import { useTheme, useColors } from "@/theme/ThemeContext";
```

`useColors()` returns the active palette as plain JS values (the same shape as `darkColors` / `lightColors`). There is **no** `VariableContextProvider` in this project — Tailwind colour classes are NOT theme-aware (see §8.4/§8.6). The `--sloth-*` variables still exist in `global.css` as compile-time fallbacks only.

### 8.3 Color Palettes

**Dark (default):** `darkColors.ts` — deep ink backgrounds (#1B1F1A), warm parchment text (#F3EEE1), brass accents (#C87B54).

**Light:** `lightColors.ts` — warm-light surfaces (#F5F0E4), dark ink text (#1B1F1A), adjusted accents (sage #6B8D58) for contrast.

### 8.4 How Runtime Theme Switching Works

Theme switching is driven by the **JS palettes**, not by CSS:

1. **JS palettes are the source of truth** — `ThemeContext.tsx` resolves the active theme from the stored preference (`storage.getThemePreference()`) + the system scheme, and `useColors()` returns the matching palette (`darkColors` / `lightColors`) as plain JS values. Components apply them via inline `style`.

2. **`global.css` is a compile-time fallback only** — `:root` defines light-mode defaults for the `--sloth-*` variables and `@media (prefers-color-scheme: dark)` provides dark overrides. This only matches when the *device* colour scheme happens to align with the app theme (e.g. "auto" on a dark device). It does NOT track a user-picked Light/Dark preference — `Appearance.setColorScheme()` does not reliably flip the media query evaluated by `react-native-css`/NativeWind.

3. **Tailwind colour utilities are NOT theme-aware** — the `--color-*` aliases in `@theme` resolve against the `:root` values, so `bg-surface-bg`, `text-text-primary`, `text-brass`, etc. always render the light-mode value regardless of the runtime theme. Apply theme colours with `useColors()` + inline `style` (§8.6).

### 8.5 StatusBar Syncing

A `ThemedStatusBar` component is rendered in the root layout (`src/app/_layout.tsx`) that reads `resolved` from `useTheme()` and renders `<StatusBar style={resolved === "dark" ? "light" : "dark"} animated />`. This ensures status bar icons are always visible regardless of the active theme. The onboarding layout no longer has its own hardcoded StatusBar — it relies on the global one.

### 8.6 Styling Components — Use `useColors()` + inline `style` for theme colours

**Tailwind colour classes (`bg-surface-bg`, `text-text-primary`, `text-brass`, `border-hairline`, etc.) do NOT follow the runtime dark/light theme.** They resolve against the `:root` (light) CSS variables and always render the light value. The JS palettes via `useColors()` are the single source of truth for the active theme at runtime (see §8.4).

**✅ DO this (preferred):**
```tsx
const colors = useColors();
<View className="flex-1" style={{ backgroundColor: colors.surfaceBg }}>
  <Text style={{ color: colors.textPrimary }}>Hello</Text>
</View>
```

**❌ NOT this — the classes won't switch with the theme:**
```tsx
<View className="flex-1 bg-surface-bg">
  <Text className="text-text-primary">Hello</Text>
</View>
```

`useColors()` is appropriate for **all** colours — static, conditional, dynamic, and theme-neutral (brass, sage, rust, ink, parchment, etc. — no colour belongs in `className`):

```tsx
const colors = useColors();
<Text style={{ color: isIncome ? colors.sage : colors.textPrimary }}>Amount</Text>
<View style={{ backgroundColor: value ? colors.brass : colors.surfaceElevated }} />
<View style={{ borderColor: colors.hairline, borderWidth: 1 }} />
```

**`className` is still fine for non-colour layout** — spacing, radii, font sizes, alignment, border widths (all theme-independent): `px-5`, `rounded-2xl`, `text-[13px]`, `font-manrope-bold`, `items-center`, `flex-1`, `border`.

**Never** mix a Tailwind colour class with an inline `style` for the same property on the same element — pick one mechanism.

**Legitimate non-`style` uses of `useColors()`** (component props, not `style`):

| Use case | Example |
|---|---|
| Native component props | `tintColor={colors.brass}` on RefreshControl, `placeholderTextColor={colors.textSecondary}` on TextInput |
| Icon / SVG component props | `color={colors.brass}` on Lucide/XIcon, `stroke={colors.hairline}` on Circle |
| Dynamic icon/SVG colour with alpha | `colors.brass + "80"` (alpha concatenation) |
| RN-specific style props | `shadowColor: colors.brass` |
| expo-router config objects | `contentStyle: { backgroundColor: colors.surfaceBg }` |
| Module-level/initialiser constants | `export const BADGE_COLORS = [colors.brass, ...]`, `useState<string>(colors.brass)` |
| `createStyles(c: ColorPalette)` factories | Stylesheet-like factory patterns (e.g. onboarding/welcome.tsx) |

### 8.7 Module-Level Constants

Files that define colour arrays at module scope (e.g. `BADGE_COLORS`, `RING_COLORS`) import from the static `colors` export:

```ts
const BADGE_COLORS = [colors.brass, colors.sage, colors.rust];
```

These accent colours (brass, rust, dustyBlue) are identical in both themes, so the static import is safe.

### 8.8 Settings Integration

The Appearance section in Settings uses a segmented control (Light / Dark) that persists to SecureStore via `storage.setThemePreference()`. The actual theme switching is handled by React Native's `Appearance.setColorScheme()` (imported in settings.tsx). Future work: connect this to `ThemeContext` to support theme preference persistence and "auto" mode.

### 8.9 Key Files

| File | Role |
|---|---|
| `src/global.css` | `:root` + `@media (prefers-color-scheme: dark)` CSS variables + `@theme` |
| `src/theme/ThemeContext.tsx` | ThemeProvider — resolves preference + system scheme, exposes palette via `useTheme()`/`useColors()` |
| `src/theme/darkColors.ts` | JS dark palette for inline styles |
| `src/theme/lightColors.ts` | JS light palette for inline styles |
| `src/theme/colors.ts` | Exports both palettes + default `colors` (dark) |
| `src/app/(app)/settings.tsx` | Theme segment control (Light / Dark); calls `Appearance.setColorScheme()` |

### 8.10 The `dark:` Tailwind Variant

Do **not** use the `dark:` variant for theme colours — it maps to
`@media (prefers-color-scheme: dark)`, which does not reliably follow the app's
chosen Light/Dark preference (same limitation as every Tailwind colour utility,
see §8.4/§8.6). A `dark:` class renders based on the *device* colour scheme, not
the in-app theme, so it will disagree with `useColors()` whenever the user's
preference differs from the device scheme.

Apply theme-dependent colours exclusively via `useColors()` + inline `style`
(§8.6). If a one-off device-scheme-dependent override is ever needed, `dark:`
may be used for non-theme surfaces — never mix it with theme colours on the same
element.

## 9 · Build & CI

### 9.1 EAS Profile (`eas.json`)

```json
{
  "cli": {
    "version": ">= 20.5.1",
    "appVersionSource": "remote"
  },
  "build": {
    "base": {
      "pnpm": "12.30.1",
      "resourceClass": "medium",
      "autoIncrement": true
    },
    "development": {
      "extends": "base",
      "env": { "ENVIRONMENT": "development", "APP_VARIANT": "development" },
      "distribution": "internal",
      "developmentClient": true
    },
    "staging": {
      "extends": "base",
      "env": { "ENVIRONMENT": "preview", "APP_VARIANT": "preview" },
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {
      "extends": "base",
      "autoIncrement": true,
      "env": { "ENVIRONMENT": "production", "APP_VARIANT": "production" },
      "android": { "buildType": "apk" }
    }
  },
  "submit": {
    "production": {}
  }
}
```

Key notes:
- `assembleRelease` is **not** explicitly set — EAS picks the default for APK `buildType`.
- Three profiles: `development` (dev client), `staging` (internal APK), `production` (release APK).
- All extend a `base` profile with pnpm 12.30.1 pinned.
- Staging is equivalent to the older `gradleCommand: ":app:assembleRelease"` approach.

### 9.2 GitHub Actions (CI)

Three workflow files exist in `.github/workflows/`:

**Workflow:** `dev-build-android.yml` — Staging APK
```yaml
triggers:
  - pull_request to main
  - workflow_dispatch
  - build job condition also allows push to main, but push is not declared as a trigger

Steps:
  1. Checkout repo (actions/checkout@v7)
  2. Setup pnpm (pnpm/action-setup@v4, version 12.30.1)
  3. Cache pnpm store (actions/cache@v6, keyed by pnpm-lock.yaml)
  4. Install deps (pnpm install --frozen-lockfile)
  5. Build: pnpm dlx eas-cli build --platform android --profile staging --local
     --non-interactive --clear-cache --output=./app-dev.apk
  6. Upload APK artifact (actions/upload-artifact@v7, retention: 1 day)
```
The build job condition allows `push` to `main` and manual dispatch, but `push` is
not a declared workflow trigger; pull requests run the check-skip job without a build.

**Workflow:** `release-build-android.yml` — Release APK on a version-tag push
```yaml
triggers:
  - push of tags matching v*
  - workflow_dispatch (optional version override)

Steps:
  1. Checkout (fetch-depth: 0)
  2. Resolve version from tag or input
  3. Update `app.config.ts` version and Android build number
  4. Setup pnpm 12.30.1, cache the pnpm store by `pnpm-lock.yaml`, and run
     `pnpm install --frozen-lockfile`
  5. Build with `pnpm dlx eas-cli build --platform android --profile production --local`
  6. Upload APK as a release asset and workflow artifact (30-day retention)
```

**Workflow:** `update-changelog.yml` — Changelog generation
```yaml
triggers:
  - release: [published]
  - workflow_run: ["Android Release Build"] (on completion)

Steps:
  1. Resolve reference (tag or HEAD SHA)
  2. Checkout (fetch-depth: 0)
  3. Generate changelog via orhun/git-cliff-action@v3 (prepend to CHANGELOG.md)
  4. Commit and push CHANGELOG.md
  5. Update release body with body_path
```

**Config:** `cliff.toml` at repo root — git-cliff configuration with conventional commit parsing (feat, fix, docs, refactor, test, chore, perf, style, ci, build, ui groups). Tags match `v[0-9]*` pattern. No CHANGELOG.md exists yet — first run will create it.

**Constraints:**
- Run on `ubuntu-latest`.
- No explicit NDK/CMAKE/JAVA/ABI env vars — those come from the Ubuntu runner image.
- EAS manages all Android credentials — no manual keystore handling in workflow files.

### 9.3 Pre-commit Lint Gate (must all pass)

```bash
pnpm lint
```

This runs `prettier --write . && expo lint . --fix` (see `package.json` scripts).
The test suite gate is `pnpm test` (the `test` script runs Jest; see §1).

---

## 10 · Hard Rules (agent must NEVER violate)

| # | Rule |
|---|---|
| 1 | Never add `@op-engineering/op-sqlite` to `app.json` plugins array → "Cannot find package better-sqlite3" error |
| 2 | Never use `<SafeAreaView>` → double-inset with Expo Router's SafeAreaProvider. Use `<View className="pt-safe">` |
| 3 | Never use `expo-vision-camera` (does not exist). Use `expo-camera@~57.0.0` |
| 4 | Never suppress lint with `// eslint-disable` comments. Fix root cause |
| 5 | Never store amounts as floats. Integer cents only |
| 6 | Never create `tailwind.config.js`. Use CSS-first `@theme` in `global.css` only |
| 7 | Never edit `android/` files directly — changes are wiped by `expo prebuild --clean`. Use config plugins |
| 8 | If you encounter the Reanimated immutability ESLint error, use module-scope `makeMutable` instead of `useSharedValue` inside the component body |
| 9 | Always wrap Unicode escape sequences in JSX text nodes inside `{"..."}` JS string expressions |
| 10 | EAS manages all Android credentials — no manual keystore handling in workflow files |
| 11 | Never import from `src/db/` — database code lives under `src/lib/db/` |
| 12 | Never create routes under `(tabs)` — the route group is `(app)` |
| 13 | Font alias names in `global.css` (`--font-*`) MUST match the alias keys in `useAppFonts.ts` exactly |
| 14 | **Use pnpm 12.30.1 only** — run `pnpm install`, `pnpm add`, `pnpm remove`, `pnpm lint`, etc.; never use another package manager. The active lock file is `pnpm-lock.yaml` and the workspace configuration is `pnpm-workspace.yaml` |
| 15 | **Use `useColors()` + inline `style` for ALL colours** (text, labels, backgrounds, borders, icons on components — including theme-neutral tokens like `brass`/`sage`/`rust`/`ink`). Tailwind colour classes (`bg-surface-bg`, `text-text-primary`, `text-brass`, etc.) do NOT follow the runtime dark/light theme — they always render the `:root` (light) value. `className` is fine for non-colour layout only. See §8.6 for the full rule and the (rare) exceptions. |
| 16 | **Never install or add a package directly via a tool command.** If a new package dependency is needed, ask the user to install it themselves (e.g. "please run `pnpm add <package>`"). The sandboxed environment may not have the correct permissions, and tool-driven installs can corrupt the lockfile or modify the project state unexpectedly. |
| 17 | **Never mutate or renumber a shipped migration.** Migrations are immutable once any install has run them — a rewritten entry silently skips (or re-runs) on existing devices, leaving schema drift (e.g. "no such column" / "CHECK constraint failed" on stale installs). Always append a new `version` to `src/lib/db/migrations.ts` (hard rule §5.2). |

---

## 11 · Implementation Plan (Phase-gated)

Each phase requires explicit approval before implementation begins.

### Phase 0 — Foundation ✅ Complete
- [x] Expo SDK 57 project scaffold, pnpm 12.30.1, Expo Router `src/app/`
- [x] NativeWind v5 + Tailwind CSS v4 `global.css` `@theme` tokens, PostCSS, Metro wrapper
- [x] Font registration (10 variants in `useAppFonts.ts`)
- [x] @op-engineering/op-sqlite + SQLCipher (`package.json` config only)
- [x] DB client (`getDb` singleton), key generation, migrations, STRICT schema
- [x] SecureStore key generation (`expo-crypto` via `src/lib/db/key.ts`)
- [x] AGENTS.md + skill files

### Phase 1 — Onboarding & Auth ✅ Complete
- [x] Screen 00: Splash + cold-start routing
- [x] Screens 01–02–03: Unified swipe carousel in `onboarding/welcome.tsx`
- [x] SlothAppIcon SVG component (shared, no drift)
- [x] Screen 03: Biometric setup (`expo-local-authentication`, `src/lib/biometrics.ts`)
- [x] Screen 11 + 15: PIN entry + returning user lock (`lock.tsx`, `Keypad.tsx`, `PinDots.tsx`, `DialFrame.tsx`)
- [x] PIN setup flow: `onboarding/pin-setup.tsx`
- [x] Auth utilities: `src/lib/pin.ts`, `src/lib/biometrics.ts`, `src/lib/storage.ts`

### Phase 2 — Core Finance Screens ✅ Complete
- [x] Screen 04: Dashboard (`dashboard.tsx`, `AccountSwitcher`, `CategoryRingCard`, `TransactionRow`, `EmptyAccountsCard`)
- [x] Screen 05: Add Transaction (`add-transaction.tsx` push; `transaction/create.tsx` legacy redirect)
- [x] Screen 06: Accounts list (`accounts.tsx`)
- [x] Screen 07: Settings (`settings.tsx`, `Toggle.tsx`)
- [x] Repositories: accounts, transactions, categories, settings (under `src/lib/db/repositories/`)
- [x] Hooks: `useAccountsData`, `useTransactionsData`, `useCategoriesData`, `useDashboardData`, `useAddTransactionData`

### Phase 3 — Category & Account Management ✅ Complete
- [x] Screen 08: Categories list (`categories.tsx`, conic ring, EXPENSE/INCOME badge)
- [x] Screen 09: Add Account (`add-account.tsx`, type grid, logo grid)
- [x] Screen 10: Category editor + icon picker (`add-category.tsx`)

### Phase 4 — Utility Screens ✅ Complete
- [x] Screen 12: FAB Action Sheet (`fab-sheet.tsx`)
- [x] Screen 13: Receipt Scan scaffold (`receipt-scan.tsx`, expo-camera, frame overlay)
- [x] Screen 14: CSV/OFX Import scaffold (`import.tsx`, `src/lib/csvParser.ts`)
- [ ] Screen 16: Donate QR Modal 🔲 (`donate.tsx` not yet created)
- [x] Screen 18: About (`about.tsx`)
- [x] Screen 00 Splash component: `SplashScreen.tsx`
- [x] Screen 19: Backup PIN Setup (`pin-setup.tsx`, theme-aware)

### Phase 4B — Account Types & Transaction Flow ✅ Complete
- [x] `loan` account type — liability convention: balance stored negative; sign flips on
      type conversion (`-ABS` on becoming loan, `ABS` on leaving)
- [x] `time-deposit` account type + detail columns (`interest_rate_bps`, `placement_term_months`,
      `interest_payout`, `note`) with shared `TimeDepositFields` form block (rate/term/payout/note)
- [x] Migration v4 merge + v6/v7 recovery migrations (idempotent column add, CHECK rebuilds)
- [x] `loan-payment` category kind + migration v8: payments stored positive reduce the loan
      balance and are excluded from every expense/income aggregate (dashboard, rings, weekly chart)
- [x] Add Transaction rules: time-deposit blocks expense; category picker filtered by account
      type (`src/lib/transactionFlow.ts`); `insertTransaction` guards (TD+expense,
      loan-payment-only-on-loan, no income on loan)

### Phase 5 — OCR & Import Logic 🔲 Next
- [ ] Screen 13: expo-camera capture → on-device OCR (`src/lib/ocr.ts`) → pre-fill Add Transaction form
- [ ] Screen 14: CSV column parser → map to schema → bulk insert
- [ ] OFX/QFX parser (no network)

### Phase 6 — Data Export & Backup 🔲 Pending
- [ ] CSV export (all transactions, filtered by account/date) — `src/lib/export.ts` scaffold exists
- [ ] Encrypted backup (SQLCipher DB copy → share sheet) — `src/lib/backup.ts` scaffold exists
- [ ] Restore from backup

### Phase 7 — Polish & Hardening ✅ Complete
- [x] ErrorBoundary (global React error boundary with Sloth-themed fallback UI)
- [x] Screenshot prevention toggle (`expo-screen-capture` `usePreventScreenCapture` hook)
- [x] PIN management in Settings (setup / change / remove with lockout guard)
- [x] Unused standalone component files deleted (FeatureRow, SlothMark, StepDots, CustomTabBar —
      FeatureRow and StepDots now live inline in `onboarding/welcome.tsx`; ErrorBoundary kept
      at `components/ui/ErrorBoundary.tsx`)
- [x] Onboarding text sizes bumped for readability
- [x] Screen transitions (`slide_from_right` on push screens, instant tab switches)

### Phase 8 — Polish & Hardening (continued) 🔲 Next
- [ ] Lottie animations (screens 01, 02, 03, 13)
- [ ] App foreground/background lock resume
- [ ] PIN change flow from lock screen
- [ ] Accessibility (a11y labels, 44px min touch targets)
- [ ] FlashList virtualisation for transaction lists

### Phase 9 — CI & Distribution ✅ In Progress
- [x] Changelog workflow (`.github/workflows/update-changelog.yml` + `cliff.toml`)
- [ ] ccache for CMake/SQLCipher (withAppBuildGradle config plugin)
- [ ] GH Actions timeout tuning post-ccache
- [ ] GitHub Release APK upload action
- [ ] Play Store Internal Testing (EAS submit)

### Phase 10 — iOS Port 🔲 Deferred
- [ ] After Android is stable
- [ ] Face ID entitlements, Keychain / SecureStore iOS variant
- [ ] expo prebuild for iOS target
- [ ] EAS iOS build profile

---

## 12 · File Structure Reference

```
sloth/
├── AGENTS.md
├── LICENSE                         (GPLv3)
├── README.md
├── CONTRIBUTING.md
├── app.json                        ← Expo config + plugins (expo-camera, build-properties, local-auth, etc.)
├── package.json                    ← dependencies + @op-engineering/op-sqlite sqlcipher config
├── eas.json                        ← 3 profiles (development/staging/production)
├── tsconfig.json                   ← strict, @/* → ./src/*
├── babel.config.js                 ← babel-preset-expo only
├── postcss.config.mjs              ← @tailwindcss/postcss plugin
├── metro.config.js                 ← NativeWind metro wrapper
├── eslint.config.js                ← flat config + Prettier plugin + unused-imports
├── nativewind-env.d.ts             ← generated NativeWind types
├── cliff.toml                      ← git-cliff changelog generator config
├── pnpm-lock.yaml                  ← pnpm 12 lockfile
├── pnpm-workspace.yaml             ← pnpm workspace configuration
│
├── assets/
│   ├── bank/                         ← 16 bundled bank logo PNGs (BDO, BPI, GCash, etc.)
│   └── icons/                        ← icon.png, adaptive-icon-*.png, favicon.png
│
├── .github/
│   ├── FUNDING.yml
│   └── workflows/
│       ├── dev-build-android.yml   ← CI: pnpm install + EAS local staging APK
│       ├── release-build-android.yml ← CI: release build on version-tag push
│       └── update-changelog.yml    ← CI: git-cliff changelog generation
│
└── src/
    ├── global.css                  ← Tailwind CSS v4 @theme tokens + safe-area utilities
    ├── global.d.ts                 ← declare module "*.css"
    │
    ├── app/
    │   ├── _layout.tsx             ← root layout (fonts → SplashScreen → Stack)
    │   ├── index.tsx               ← Screen 00: Splash + boot routing
    │   │
    │   ├── (app)/                  ← Tab group (Slot + custom pill tab bar)
    │   │   ├── _layout.tsx         ← Custom tab bar: dashboard/accounts/+/transactions/settings
    │   │   ├── dashboard.tsx       ← Screen 04
    │   │   ├── accounts.tsx        ← Screen 06
    │   │   ├── transactions.tsx    ← Transaction list
    │   │   ├── settings.tsx        ← Screen 07
    │   │   └── categories.tsx      ← Screen 08
    │   │
    │   ├── onboarding/             ← Onboarding carousel
    │   │   ├── _layout.tsx         ← Stack (welcome + pin-setup)
    │   │   ├── welcome.tsx         ← Screens 01–02–03 unified carousel
    │   │   ├── pin-setup.tsx       ← PIN creation screen
    │   │   ├── privacy.tsx         ← Legacy redirect compat
    │   │   └── biometric.tsx       ← Legacy redirect compat
    │   │
    │   ├── lock.tsx                ← Screens 11 + 15: PIN entry / biometric unlock
    │   ├── pin-setup.tsx           ← Screen 19: backup PIN setup (theme-aware)
    │   ├── add-account.tsx         ← Screen 09 (flat route)
    │   ├── edit-account.tsx        ← Edit account (flat route)
    │   ├── add-category.tsx     ← Screen 10 (flat route)
    │   ├── edit-category.tsx       ← Edit category (flat route)
    │   ├── add-transaction.tsx     ← Screen 05 (push form)
    │   ├── transaction/
    │   │   └── create.tsx          ← Screen 05 (legacy compat → redirects)
    │   ├── fab-sheet.tsx           ← Screen 12
    │   ├── receipt-scan.tsx        ← Screen 13
    │   ├── select-account.tsx      ← Account picker (transparentModal)
    │   ├── select-category.tsx     ← Category picker (transparentModal)
    │   ├── import.tsx              ← Screen 14
    │   └── about.tsx               ← Screen 18
    │
    ├── components/
    │   ├── SlothAppIcon.tsx        ← Shared SVG (Splash, Onboarding, About)
    │   ├── DialFrame.tsx           ← Keypad dial circle wrapper
    │   ├── Keypad.tsx              ← PIN keypad (3×4 circle keypad)
    │   ├── ReceiptScanResult.tsx   ← OCR result card (merchant/amount/date + confirm)
    │   ├── UpdateModal.tsx         ← App-update notice modal
    │   ├── dashboard/
    │   │   ├── AccountSwitcher.tsx
    │   │   ├── CategoryRingCard.tsx
    │   │   ├── EmptyAccountsCard.tsx
    │   │   ├── TransactionRow.tsx
    │   │   └── WeeklyActivityCard.tsx ← Interactive earned/spent donut (last 7 days)
    │   ├── modals/
    │   │   └── DonateQRModal.tsx
    │   ├── navigation/
    │   │   ├── AddTabButton.tsx     ← FAB tab button (+ icon)
    │   │   ├── TabBarButton.tsx    ← Headless tab trigger button
    │   │   └── icons.tsx           ← SVG tab icons (Home, Accounts, Transactions, Settings)
    │   └── ui/
    │       ├── BrassButton.tsx     ← Brass CTA button
    │       ├── ErrorBoundary.tsx   ← React error boundary
    │       ├── FingerprintIcon.tsx ← Lucide fingerprint icon (theme brass)
    │       ├── FormField.tsx       ← Label + child wrapper for form fields
    │       ├── GlowBackdrop.tsx    ← Decorative brass/sage glow blobs (tab screens + lock screen)
    │       ├── PinDots.tsx         ← 6-dot PIN display
    │       ├── Skeleton.tsx        ← Shimmer skeleton primitives (Skeleton / SkeletonCircle / SkeletonList)
    │       ├── TextLink.tsx        ← Styled link text
    │       ├── TimeDepositFields.tsx ← Time-deposit details block (rate/term/payout/note)
    │       └── Toggle.tsx          ← Settings toggle switch
    │
    ├── hooks/
    │   ├── useAccountsData.ts
    │   ├── useTransactionsData.ts
    │   ├── useCategoriesData.ts
    │   ├── useDashboardData.ts
    │   ├── useAddTransactionData.ts
    │   ├── useIdleLock.ts           ← Idle-lock timer (15 min, AppState + interval)
    │   ├── useAmountsVisibility.tsx ← App-wide hide/show-amounts (SecureStore-backed context)
    │   ├── useAppFonts.ts
    │   └── useToast.tsx             ← Themed toast wrapper (sonner-native)
    │
    ├── lib/
    │   ├── db/
    │   │   ├── client.ts           ← getDb() singleton, open/init
    │   │   ├── key.ts              ← DB encryption key (expo-crypto → SecureStore)
    │   │   ├── schema.ts           ← CREATE TABLE statements
    │   │   ├── migrations.ts       ← PRAGMA user_version migrations
    │   │   └── repositories/
    │   │       ├── accounts.ts
    │   │       ├── categories.ts
    │   │       ├── transactions.ts
    │   │       └── settings.ts
    │   ├── backup.ts               ← Encrypted backup scaffold
    │   ├── biometrics.ts           ← expo-local-authentication wrapper
    │   ├── csvParser.ts            ← CSV/OFX parser
    │   ├── export.ts               ← Data export + QR save
    │   ├── format.ts               ← Currency/date formatting
    │   ├── idleLock.ts             ← Pure 15-min idle-timeout logic (isIdleElapsed)
    │   ├── logoResolver.ts          ← Resolves logoKey → bundled require() or filesystem URI
    │   ├── ocr.ts                  ← OCR shim/scaffold
    │   ├── pin.ts                  ← PIN hashing/verification
    │   ├── selectionBus.ts         ← Cross-component selection event bus
    │   ├── sessionLock.ts          ← In-memory session unlock/recovery flags + shouldLockGate predicate for the cold-start lock gate
    │   ├── storage.ts              ← SecureStore/AsyncStorage wrapper
    │   ├── timeDeposit.ts          ← Time-deposit constants, helpers, zod field schemas
    │   ├── transactionFlow.ts      ← Account-type → category-kind rules for Add Transaction
    │
    ├── screens/
    │   └── SplashScreen.tsx        ← Screen 00 visual component
    │
    ├── config/
    │   └── toastTheme.ts           ← Toast colour scheme per theme mode
    │
    ├── theme/
    │   ├── ThemeContext.tsx         ← ThemeProvider + useColors + useTheme hooks
    │   ├── darkColors.ts           ← Dark palette (default)
    │   ├── lightColors.ts          ← Light palette
    │   └── colors.ts               ← Re-exports darkColors as default + both palettes
    │
    ├── types/
    │   ├── index.ts                ← Barrel re-export of all types
    │   ├── account.ts
    │   ├── biometrics.ts
    │   ├── category.ts
    │   ├── components.ts
    │   ├── csv.ts
    │   ├── hooks.ts
    │   ├── logo.ts
    │   ├── ocr.ts
    │   ├── settings.ts
    │   ├── theme.ts
    │   ├── toast.ts
    │   └── transaction.ts
    │
    ├── __tests__/
    │   ├── setup.ts                ← Jest setup (mocks, polyfills)
    │   ├── testUtils.ts            ← Shared test helpers
    │   ├── components/
    │   │   ├── DashboardComponents.test.tsx
    │   │   ├── DonateQRModal.test.tsx
    │   │   ├── ErrorBoundary.test.tsx
    │   │   ├── Keypad.test.tsx
    │   │   ├── NavigationAndIcons.test.tsx
    │   │   ├── ReceiptScanScreen.test.tsx
    │   │   └── UIComponents.test.tsx
    │   ├── repositories/
    │   │   ├── accounts.test.ts
    │   │   ├── categories.test.ts
    │   │   ├── settings.test.ts
    │   │   └── transactions.test.ts
    │   ├── csvParser.test.ts
    │   ├── format.test.ts
    │   ├── idleLock.test.ts
    │   ├── migrations.test.ts
    │   ├── ocr.test.ts
    │   ├── pin.test.ts
    │   ├── selectionBus.test.ts
    │   ├── sessionLock.test.ts
    │   ├── storage.test.ts
    │   └── transactionFlow.test.ts
    │
    └── db/.gitkeep                 ← legacy placeholder (DO NOT USE — all DB code under lib/db/)
```

## 13 · Agent Behaviour Rules

1. **Read this file first** before generating any code or making any decision.
2. **Mockup-first:** every pixel value, colour token, and font size must trace to
   `Sloth app mockup.html`. Do not invent values. (Mockup not committed — refer to
   the design tokens in `src/global.css` `@theme` and `src/theme/colors.ts` as the
   canonical source.)
3. **Approval gate:** present analysis/plan; wait for explicit approval before implementing
   any phase or screen.
4. **Full inline codeblocks:** all implementation code delivered as complete markdown
   codeblocks — no partial diffs, no `...` ellipsis, no `// TODO` stubs in deliverables.
5. **Lint before finalising:** mentally apply `pnpm lint` to every output.
   Fix root causes, never suppress.
6. **No scope creep:** implement exactly what the mockup shows. Do not add features or
   screens not in the approved screen set without explicit instruction.
7. **Conflict resolution order:** AGENTS.md hard rules > mockup design values >
   Expo/RN defaults.
8. **State assumptions explicitly:** if a decision requires an assumption not covered here,
   state it before proceeding and await confirmation.
