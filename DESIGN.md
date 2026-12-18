# Design system

GuitarZero should feel like a game you want to come back to: bright, round, and easy to press. The look takes its cue from playful learning apps such as Duolingo, with a palette and shapes of its own.

Everything lives in `src/design`. To see it all, run `npm start` and open `http://localhost:5273/styleguide/`. The page shows every token and component in the light theme, the dark theme, or both side by side, with the contrast of each colour pair.

## Principles

1. **One colour, one meaning.** Orange acts, green confirms, red warns, blue selects, gold rewards, purple is the coach. A colour that means something is never decoration.
2. **Press, don't hover.** What can be pressed stands on a lip, a solid edge of a darker shade, and goes down onto it when pressed. Flat things can't be pressed.
3. **Space before boxes.** Group with space first. Use a card only when things truly belong together.
4. **Few type styles.** One rounded family, Nunito. Weight and size make the hierarchy, in sentence case.
5. **Both themes, always.** Every colour role has a light and a dark value, and a test checks the contrast of both.

## Files

| File | What it holds |
| --- | --- |
| `tokens.css` | The palette and the roles: colour, type, space, shape, motion, layers |
| `base.css` | The page, headings, links, focus ring, and a few text classes |
| `components.css` | The components, as `ui-` classes |
| `motion.css` | How the components move, and the switch for people who ask for less movement |
| `index.css` | Imports the four files above in order |
| `components.tsx` | The same components for React |
| `Select.tsx` | The select: a menu to pick one choice, drawn here instead of by the system |
| `theme.ts` | The theme choice, and colours for canvases |
| `contrast.ts` | WCAG contrast, used by the test and the style guide |

## Themes

The theme follows the system unless the person picks one. `applyTheme('dark')` sets `data-theme` on the root element; `applyTheme(null)` goes back to the system.

Each colour role holds both values: `--color-bg: light-dark(white, navy)`. The browser picks one wherever the token is used, so any part of a page can take the other theme with `color-scheme: dark`. The style guide does this to show the two themes side by side.

Canvases can't read CSS, so `readColor('--color-brand')` returns the colour as drawn now, and `onSchemeChange` says when to read it again. `useScheme()` gives the current theme to React. In the app, `src/ui/paint.ts` turns a token into numbers a canvas can mix.

In GuitarZero the choice is in the profile menu, under the language, and saved with the rest of the progress. A small script in `index.html` applies it before the page draws, so a dark page never flashes white.

## Tokens

There are two layers.

- **The palette** (`--orange-500`, `--slate-900` and so on) is made in OKLCH, so a step has the same lightness in every hue. Step 950 is the tint for dark surfaces. Only `tokens.css` uses the palette. A test fails if a component does.
- **The roles** (`--color-*`) say what a colour is for. Components use only these.

### Song tint

Each song brings its own colour from its file, set as `--song` on its card, its page head and the title on the practice screen. `--song-wash` and `--song-edge` in `tokens.css` say how much of it is mixed in. It is a wash that fades before the text and never carries a meaning, so it needs no contrast pair.

### Colour roles

| Role | For |
| --- | --- |
| `bg`, `bg-subtle` | The page |
| `surface`, `surface-raised`, `surface-hover`, `surface-sunken` | Cards, popovers, hover, fields and wells |
| `track` | The empty part of a bar, a switch that is off, a disabled button |
| `border`, `border-strong` | Lines around cards; edges and lips of controls |
| `text-strong`, `text`, `text-muted`, `text-subtle` | Headings and numbers; body; secondary; placeholders only |
| `on-fill` | Text and icons on a bright fill. It is dark in both themes: white on orange or gold is hard to read |
| `focus`, `selection` | The keyboard focus ring; selected text and the halo of a field |
| `scrim`, `shadow` | Behind a dialog; the shadow of something that floats |
| `veil` | The page seen through a question asked over part of it |
| `on-art`, `art-shadow` | Marks on artwork, light in both themes, with a shadow that keeps them readable |
| `knob`, `shine` | The knob of a switch; the shine on a progress bar |
| `wood`, `nut`, `fret`, `string`, `inlay`, `finger` | The fretboard and chord diagrams |
| `flame`, `flame-shade`, `flame-inner`, `flame-core` | The streak flame; `flame-blue-*` from 30 days; `flame-off`, `flame-off-inner` with no streak |

Each tone (`brand`, `success`, `danger`, `info`, `reward`, `coach`) has five roles:

| Role | For |
| --- | --- |
| `--color-success` | The fill of a button, node, bar or badge |
| `--color-success-lip` | The lip under that fill |
| `--color-success-tint` | A tinted card or callout |
| `--color-success-border` | The edge of a tinted card |
| `--color-success-text` | Text in that tone, on the page or on its tint |

Selection is always `info` blue: a selected chip, option, menu entry or toggle.

### Type

`--type-display`, `--type-title` (h1), `--type-heading` (h2), `--type-subheading` (h3), `--type-body`, `--type-label` (buttons), `--type-caption`, `--type-micro` (badges and eyebrows). Each is a whole `font` value: `font: var(--type-label)`.

### Space, shape and depth

- Space: `--space-1` to `--space-16`, in steps of 4px.
- Radius: `--radius-xs` to `--radius-xl`, and `--radius-pill`. Bigger things get rounder corners.
- `--border` is 2px everywhere.
- Lips: `--lip-sm` (chips, keys), `--lip-md` (buttons, cards), `--lip-lg` (big buttons, path nodes). Draw one with `box-shadow: 0 var(--lip-md) 0 <the lip colour>`, without blur.
- Controls are `--control-sm` (36px), `--control-md` (44px) or `--control-lg` (56px) tall.
- Only things that float get a real shadow: `--shadow-float`, `--shadow-overlay`.

### Motion and layers

`--duration-instant` to `--duration-slow`, and four curves: `--ease-standard`, `--ease-out`, `--ease-spring`, `--ease-bounce`. Transitions go in a motion file, never next to the shape, so one block can turn them off.

`--layer-sticky`, `--layer-tour`, `--layer-sparks`, `--layer-intro`, from lowest to highest.

## Components

Each one is a CSS class, and a React component in `components.tsx`. Variants are data attributes. State comes from ARIA (`aria-pressed`, `aria-checked`, `aria-current`), so it is also read out.

| Class | React | Variants |
| --- | --- | --- |
| `ui-button` | `Button` | `data-variant`: primary, secondary, ghost, success · `data-size`: sm, md, lg · `data-block` |
| `ui-icon-button` | `IconButton` | primary, secondary · square, circle · sm, md, lg · `aria-pressed` |
| `ui-chip` | `Chip` | `aria-pressed` |
| `ui-segmented` | `Segmented` | a radiogroup of buttons, each with an optional hint |
| `ui-option`, `ui-radio` | `Option` | a card to pick in a list |
| `ui-card` | `Card`, `CardButton` | `data-tone` · `data-padding`: none, lg · `data-interactive` |
| `ui-list` | | rows in a card, divided by lines |
| `ui-progress` | `Progress` | `data-tone` · sm, lg |
| `ui-switch` | `Switch` | |
| `ui-field`, `ui-search` | `Field`, `SearchField` | |
| `ui-select`, `ui-listbox` | `Select` | `data-variant`: field, row. See Select below |
| `ui-badge` | `Badge` | `data-tone` |
| `ui-callout` | `Callout` | `data-tone` |
| `ui-kbd` | `Kbd` | |
| `ui-node` | `StepNode` | `data-state`: todo, next, done, locked · lg |
| `ui-stars` | `Stars` | |
| `ui-stat` | `Stat` | `data-tone` |
| `ui-stats` | `Stats` | One row of stats: labels line up, and so do the numbers |
| `ui-flame` | `Flame` | `data-tier`: 0 to 5 · `data-lit` · `data-ignite` · a ring with `goal`. See Streak flame below |
| `ui-popover` | | |
| `ui-nav-item` | | `aria-current="page"` |

Text classes from `base.css`: `ui-display`, `ui-caption`, `ui-eyebrow`, `ui-number`.

## Select

GuitarZero never shows the system's own menu: it looks different on every system and in no way like the app. `Select` draws its own.

- **Two looks.** `field` (the default) is a field in a form, such as the camera and microphone on the Camera & mic page. `row` is an entry of a menu, with an `icon`, such as the language and the theme in the profile menu and on the welcome screen.
- **The list** floats over everything, in the top layer, so no card or menu around it cuts it off. It is a raised surface: `--color-surface-raised`, `--color-border`, `--shadow-float`, `--radius-lg`. It opens below its button, or above it when there is more room there, never past the edges of the window, and scrolls past 320px. It is at least as wide as its button.
- **Entries** are `--control-md` tall, easy to press on a phone. The one under the pointer or the keys takes `--color-surface-hover`. The chosen one is selection blue, `--color-info-text`, with a tick. An entry that can't be picked takes `--color-text-subtle`.
- **Keys.** It follows the select-only combobox of the WAI-ARIA practices. The focus stays on the button; the list names the active entry. Closed: arrows, Enter and Space open it, Home and End open it at either end, a letter opens it at the first entry with that letter. Open: arrows, Home, End, Page up and Page down move; Enter picks; Space picks unless you are typing; letters jump, and the same letter again goes to the next match; Escape closes only the list, not a menu around it; Tab closes it and moves on.
- **Pointer.** A click outside closes it. Pressing an entry keeps the focus on the button.
- **Moves.** The list unfolds from the side of its button, and the arrow turns over. Both stop for people who ask for less movement.
- **Words.** It holds none: `label` (read out), `title` and the labels of the options come from the language files. An option in another language, such as a language's own name, says so with `lang`.

It needs no tokens of its own.

## Mascot

GuitarZero's mascot is also its logo: a pick with two pill eyes, orange with dark eyes in both themes. `Mascot` in `src/ui/Mascot.tsx` draws it with colour roles. Its shape is plain numbers in `src/ui/mascotShape.ts`, shared with the intro and the favicons, so they stay one character.

| Size | Where | How it is drawn |
| --- | --- | --- |
| Under 24px | Favicons and other tiny marks | Bigger eyes |
| 24 to 55px | The logo beside the name: 34px in the sidebar. The coach, on its purple disc: 34px in the chat, 48px over a lap review | Plain eyes |
| 56px and up | The welcome screen, celebrations (112px in the goal moment), the coach while it looks at a lap | A light in each eye |

| Mood | When | Eyes | Moves |
| --- | --- | --- | --- |
| `neutral` | The logo, and waiting | Open, looking at you | Blinks |
| `happy` | Something went well, like a clean lap | Closed, like ^ ^ | Bobs |
| `listening` | The app hears you play, or the coach works on an answer | Looking aside, leaning in | Sways |
| `cheering` | A goal reached: the moment for today's goal | Squeezed shut, like > < | Jumps |
| `encouraging` | After a miss: a lap to try again | Smiling, head tilted | Nods |

- It stands for GuitarZero itself: the logo, the welcome, the intro, and the moments when the app speaks to you. It is not decoration for cards or buttons.
- Keep it orange with dark eyes. Don't recolour it, outline it or set it on orange.
- `idle`, on by default, makes it blink and move as its mood asks. Turn it off where something else moves, or for a second mascot in the same view. `motion.css` stills it for people who ask for less movement.
- `extras` adds sparkles, sound waves or the loop around it, outside its box: for 96px and up, with room around.
- A mood follows something that really happened. It never stands in for a measurement.

### The coach

The coach is the mascot. It shows once in a view, as the one that speaks.

- In the chat on Home it sits beside the coach's latest words, and the older ones line up with them. While the coach answers, it moves down to the line that says so and is `listening`. The card's header holds only the name and the Demo badge. Here `idle` is off: the logo already blinks in the menu.
- Over a lap review it is `listening` while the review loads, then `happy` after a clean lap or `encouraging` after a lap to try again. The mood follows how the lap was rated, by the player or from what the microphone heard, never the coach's numbers: in the demo they are made up.
- The coach's purple is for its badges and callouts, such as Demo, and for the disc behind it (`CoachFace` in `src/ui/CoachFace.tsx`), which tells it apart from the logo. The mascot itself stays orange.

### Empty states

When a page has nothing to show yet, `EmptyState` in `src/ui/EmptyState.tsx` puts the mascot at 64px over soft shapes in the tints of the tones, never orange, with the sentence and what to do next under it. Its mood follows what happened: `listening` when a search or filter found nothing, `neutral` otherwise.

## Streak flame

The streak is a flame, flat and round like the rest of the interface. `Flame` in `components.tsx` draws it. Its tier comes from the days in a row: `flameTier` in `src/state/progress.ts`, with the steps in `FLAME_DAYS`.

| Tier | Days in a row | What it adds |
| --- | --- | --- |
| 0 | None | Unlit: grey, a shade that suits each theme |
| 1 | 1 | Lit: orange, with a gold heart |
| 2 | 3 | Bigger, with a darker side |
| 3 | 7 | Bigger again, with a bright core |
| 4 | 15 | A deeper flame behind it, and three sparkles |
| 5 | 30 | It burns blue, with five sparkles |

| State | When | How it looks |
| --- | --- | --- |
| Lit | Today's goal is met (`lit`) | Bright, and it flickers |
| Waiting | A streak, but today's goal is not met yet | Faded and still |
| Unlit | No streak | Grey: tier 0 |

- With `goal`, a ring around it fills with today's goal. The children, the number of days, sit on its belly: `--color-on-fill` on a lit or waiting flame, `--color-text-strong` on the grey one. A long streak takes smaller type.
- Its colours are the `flame-*` roles. Lit, they are the same in both themes, like a fill. Only the grey has a light and a dark value.
- Each part is a layer with a class, so CSS can colour, size and animate it. `ui-flame-fire` holds all that burns and takes its size from the tier, with `scale`. Inside it are `ui-flame-outer`, `ui-flame-body` with `ui-flame-shade`, `ui-flame-inner` and `ui-flame-core`. `ui-flame-sparkle` lies around it.
- `motion.css` moves it: a gentle flicker while lit, each layer at its own pace; a spring when the tier changes; the ring as it fills. All of it stops for people who ask for less movement, and nothing draws in a loop.
- Without `size`, it takes its size from CSS, as in the legend of the symbols.
- With `ignite`, it lights up once with a burst, as it becomes lit or appears lit: it grows from its belly with a spring and flashes bright, light bursts around it in its own colour, and the number rolls in. It is for the goal moment below, and the menu after it. Elsewhere a flame that is lit simply flickers.

## Goal moment

Meeting the daily goal is a moment of its own. `GoalPanel` in `src/practice` draws it, and `goalMoment` in `src/state/progress.ts` decides when it comes.

- **When.** At the end of the session that met today's goal, before its results: never in the middle of a lap. If that session ended earlier, for example when the loop changed, the moment waits for the end of the practice. It comes once a day. The day is remembered in this browser only, so a reload or a later session does not repeat it. A session that finds the goal already met, for example with sessions from another browser, brings none.
- **What it shows.** The streak flame with its ring, and the mascot cheering beside it, at 112px with its sparkles. Under them, three lines: "Today's goal is done", the days in a row, and what comes next. Its one button goes on to the results. On a phone the flame and the mascot are drawn smaller, with the mascot never under 96px for its sparkles; on a phone held sideways the words go beside them.
- **A new tier is bigger.** At 3, 7, 15 and 30 days in a row the flame is drawn larger, at 232px instead of 176px. The words say what changed, such as "Your fire grows: 7 days in a row", then how many days are left to the next tier. At 30 the fire burns blue, and the words ask to keep it lit.
- **How it moves.** About two seconds in all:
  1. The ring closes from where today's goal stood before the session.
  2. The old number rolls away.
  3. The flame lights up (`ignite`) and starts to flicker, and confetti flies from it.
  4. The mascot changes from `neutral` to `cheering` and jumps.
  5. The words rise in, and a quiet G major chord is picked upwards, with the guitar sound of the app.
- **Less movement.** For people who ask for it, the moment shows at once in its final state: lit, with the new number and the mascot cheering, all still and without confetti. The chord still plays.
- **Afterwards.** The flame in the menu lights up once, the next time it is drawn. Only the moment does this, not a flame that becomes lit for another reason, such as sessions from another browser.

## Rules

- One primary button per view: the next thing to do.
- Bright fills carry `--color-on-fill`, never white.
- Never use colour alone: a mistake also has an icon or a word.
- Components hold no words. Their labels come from the language files, like the rest of the interface.
- A new colour role needs a light and a dark value. If text sits on it, add the pair to the contrast test.

## Tests

`tests/design.test.ts` checks that:

- every colour role is a colour in both themes;
- text stands out from what it sits on, in both themes (WCAG: 7 for headings and body, 4.5 for the rest, 3 for the focus ring);
- no component uses the palette directly;
- every `var()` names a custom property that exists;
- the interface writes no colour by hand: no hex, `rgb()`, `hsl()` or `oklch()` outside `tokens.css`. Song artwork brings its own colours from the song files.
- the favicons draw the mascot's pick, in the brand colours.
