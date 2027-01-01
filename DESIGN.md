# Socket: how it looks and reads

Owner-approved on 29 December 2026, and its frame on 30 December 2026. This file wins if a picture differs from it.

**See it:** open [kit.html](docs/design/socket/kit.html) for every part, [new-look.html](docs/design/socket/new-look.html) for the frame, and [prototype.html](docs/design/socket/prototype.html) for how the parts work together (its frame is the old one).
All are drawings with invented data. Never copy their code into the app without its checks.

## The idea

**Socket is a smiling wall socket. Every tool plugs into it.** Each tool has its own shape, colour and logo, and all of them have the same two eyes: the slots of a socket.

- Spend the fun on the faces. Everything around them is plain and quiet.
- Never go back to one shared colour, or to plain line icons for tools.

## Logos

- Files: [docs/design/socket/logos](docs/design/socket/logos/), one normal and one `-on-dark` for each. They move into the app with the new frame.
- **Awake** (tall eyes): this tool has work for you. **Asleep** (flat eyes): nothing is waiting.
- Socket's own face has five moods: hello, busy, done, needs you, off. The words always say it too.
- A face never stands beside bad news or Never contact. Use a plain icon there.
- Clear space of a quarter of its width. Never under 16 px. Never stretch, tilt, outline or recolour.

**A new tool's logo:** one soft body in its own colour, one part in ink (`#0c2b22`), the same two eyes, on a 48 px grid. The shape shows the job. It must be easy to tell
from the others at 24 px. The owner approves it.

## Colours

| Token | Light | Dark | Use |
|---|---|---|---|
| `--mix` | `#ffffff` | `#0d201a` | What the frame's tints are mixed with |
| `--sheet` / `--pane` | `#ffffff` / `#f6f8f6` | `#152b23` / `#11241d` | Where work happens / quiet areas |
| `--ink` / `--soft` | `#10201a` / `#55655e` | `#eef6f1` / `#a9bdb3` | Main text / second line |
| `--line` / `--edge` | `#e3e9e5` / `#74857c` | `#294339` / `#7f978c` | Dividers / edges of boxes to type in |
| `--pick` | `#e9f1ec` | `#204033` | Chosen row |
| `--act` / `--act-ink` / `--act-hover` | `#0c4a38` / `#ffffff` / `#0a3c2e` | `#8becb4` / `#0c241c` / `#a5f3c6` | The one main button |
| `--late` / `--late-bg` | `#b4261c` / `#fcebe9` | `#ff9d92` / `#412622` | Late, wrong, blocked |
| `--ok` / `--ok-bg` | `#0d7a3d` / `#e6f6ec` | `#7be3a6` / `#173b29` | Done, working |
| `--warn` / `--warn-bg` | `#855400` / `#fdf2d6` | `#ffd074` / `#3a321a` | Look at this |
| `--info-bg` | `#eaf1ed` | `#20382f` | Plain message |

| Tool | Logo `--mailer` | Words, light `--mailer-w` | Words, dark | Filled ground `--mailer-b` | Words on it `--mailer-i` |
|---|---|---|---|---|---|
| Socket | `#7fe5a8` | `#0d7a3d` | `#7fe5a8` | `#7fe5a8` | `#0c2b22` |
| Manager | `#b0457f`, dark `#d778a8` | `#93316a` | `#e79ac2` | `#98366d` | `#ffffff` |
| Leader | `#2f6bff`, dark `#6f9bff` | `#2860d6` | `#8fb2ff` | `#2a5fe6` | `#ffffff` |
| Prospector | `#00b3c4` | `#017785` | `#00b3c4` | `#00b3c4` | `#0c2b22` |
| Poster | `#a071ff`, dark `#b190ff` | `#7a45e6` | `#b190ff` | `#a884ff` | `#0c2b22` |
| Listener | `#7f97b8`, dark `#a3b8d6` | `#566d89` | `#a3b8d6` | `#8ea6c8` | `#0c2b22` |
| Mailer | `#ff8a1f` | `#ad5406` | `#ff8a1f` | `#ff8a1f` | `#0c2b22` |
| Caller | `#12a150`, dark `#2fcb74` | `#117a3d` | `#2fcb74` | `#2fbd6c` | `#0c2b22` |
| Maker | `#ee7be0` | `#b03da0` | `#ee7be0` | `#ee7be0` | `#0c2b22` |
| Quoter | `#ffcf1a` | `#8a6700` | `#ffcf1a` | `#ffcf1a` | `#0c2b22` |
| Reporter | `#9ccf1b` | `#557500` | `#9ccf1b` | `#9ccf1b` | `#0c2b22` |
| Reminder | `#bd6b42`, dark `#d98a62` | `#9e552f` | `#e09a75` | `#a85a33` | `#ffffff` |

`own('mailer')` in `base/ui/parts.mjs` gives a part all four, as `--c`, `--cw`, `--b` and `--bi`. A test measures every pair, so a later change can't make words too weak.

- **Green is only for yes and the one main button.** Socket's own light green is its brand colour, never a button. Red is only for late, wrong or blocked.
- **A tool's colour says who did it, never how it went.** It fills the tool's band, tints the frame and the open row, and is used for the logo, the tool's name and its part of a customer's line.
- Colour is never the only sign. A state always has an icon and a word.
- Normal text has a contrast of at least 4.5 to 1, in light and dark. Colour always comes with words: the open page also has a white pill, bold words and `aria-current`.

## Text

- **Host Grotesk** for English. **Noto Sans Devanagari** for Hindi and Marathi. Both are stored in the app, never loaded from the internet.
- Two weights: 400 to read, 600 for names, headings and buttons.
- Sizes: 32 page title, 24 heading in the details, 19 small heading, 16 reading, 15 lists and buttons, 14 small. **Nothing under 14**, except 13 px for key hints, the group names in the menu and the phone's bar, and 11 px for the numbers on the folded menu.
- Large titles are slightly tighter (-0.03em). Numbers in columns have equal widths. Reading text is at most 66 letters wide.
- Marathi and Hindi text carries `lang="mr"` or `lang="hi"` and a line height of 1.65.
- Sentence case everywhere. No ALL CAPS, no label above a heading, no coloured word inside a heading.

## Space and shape

- Gaps: 4, 8, 12, 16, 24, 32, 48. Corners: 6 keys, 10 buttons and boxes, 16 panels, 20 the band.
- Buttons and boxes are 40 px high, 44 on a phone. Nothing to click is under 24 px.
- No shadows and no gradients, except a shadow under a dialog and the small message.

## The page

```
┌───────────────┬──────────────────────────────┬──────────────────────┐
│ Socket  ⌕  ◧  │ ▓▓ Mailer ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │ (oo) Mailer  ‹ › ⤢ ✕ │
│ Today      15 │ ▓▓ 3 emails wait for you ▓▓▓ │ ──────────────────── │
│ Customers     │ ▓▓ [+ Write email]   (o o) ▓ │ Email to Demo Cafe   │
│ Find          │                              │ Hello, ...           │
│   Leader      │ Late 1                       │                      │
│ Talk          │  ● Demo Cafe      Yesterday ›│ Before this          │
│ ▌ Mailer  + 3 │ Waiting for your approval 2  │                      │
│     To do     │  ● Sample Clinic      Today  │ ──────────────────── │
│     Sent      │  ● Example Gym        Today  │ [Approve] [Skip]     │
│ Settings      │                              │                      │
└───────────────┴──────────────────────────────┴──────────────────────┘
  menu 204        the page                       details 540
```

- **The frame takes the colour of the open tool:** 15% around the page, 9% behind it. Today, Customers and Settings take Socket's own green. Lists, details and boxes stay `--sheet`.
- **The page has a band, then its list.** A row opens the details at the right, 540 px wide. One button makes them the full page. Nothing is open when a page opens.
- **The menu** has 14 px words, 18 px logos and rows of 30 px. The open tool is a white pill with its pages right under it, and a + for its main action. It folds to icons of 58 px. Settings, the person and the brand are always in view; when the rest doesn't fit, it scrolls. On 1366 × 700 that is only so with Mailer open.
- **One number everywhere:** the menu, the band and Today count what is due the same way. A row for 12 emails counts as 12.
- **Today has a tile for each tool with due work,** in its colour, with its face and its number, and "Running now" and "Done today" beside the list, or under it on a narrow page.
- Only Settings keeps its list and one part side by side, under a low band.
- **What stands in the details follows the width of the details,** not of the window: one column at 540 px, two on the full page.
- From 821 to 1100 px the details lie over the list. **Under 820 px** there is a bar at the bottom (Today, Customers, Tools, Search), the pages of a tool are tabs, and the details fill the screen above the bar.
- A tool may add one other view to its list side, if its job needs it. Poster keeps its calendar.

## Parts

One version of each, in `base/ui/`. A tool never makes its own.

| Part | Rule |
|---|---|
| **Band** | The tool's name, one sentence with the real number, one plain line, the main action in white, and the face. "Nothing waits here" only when that is known; else "The list did not load", without a face |
| **Details** | Face, name, time, Previous, Next, Full page and Close stay in view. One `h2`: the customer or the thing. Where a job has one set of buttons at its end, they stay in view too (`.acts.stay`). Closed work is gone at once |
| **Main button** | One in each work area. It says exactly what happens: "Call 90000 10001", not "Submit" |
| **Row** | Face, name, one short line, time. The face stands only where rows of several tools stand together. On a tool's own page a short word or a number stands there, such as "Reply", "2nd", 82 or 3:00. Late rows have red words, not a red box. A customer's row also says how far they are, and its face is the tool that has their next step |
| **Approval** | Exactly what the customer will see, then Approve, Change, Skip, Move to later, in that order |
| **Next steps** | From the base, never written by a tool |
| **History line** | Tool face, what happened, day, and the customer's own words if there are any |
| **Small message** | At the bottom left, on a phone at the top, for 10 seconds, with Undo. It uses the button's word: "Approve" gives "Email approved" |
| **Dialog** | Only before something that can't be undone in 10 seconds, or to type a few details. The safe button is chosen first |
| **Box to type in** | Label above, help below. A mistake is said beside the box, in words. What was typed is kept |
| **Label for a state** | Icon and word |
| **Empty** | Socket's face, what is missing, and a button to start |
| **Waiting** | After 0.4 seconds, say what is happening and how far. The person can leave |
| **Wrong** | What happened, then what to do |

Small icons are plain rounded lines, 2.3 px, one colour. An icon has a word beside it, except Close, Previous, Next, Full page, Search, Fold, More, and the + in the menu. Those say their name as a tip and to a screen reader.

**Movement** shows what changed, and nobody waits for it. It answers a click. What the keyboard opens is there at once, and "Reduce motion" turns all of it off.

| When | What moves | Seconds |
|---|---|---|
| Another page, another tool | The page comes up 6 px, the pill and the lines of the menu slide | 0.14 and 0.2 |
| The details open or close | They slide from the right. What slides out is a still copy, the real ones are gone at once | 0.26 |
| Yes | A tick and the app's own words on the green button, only once the app has said yes | 0.24 |
| After it | The other rows move up, and the next job comes in | 0.2 |
| The small message | It comes up. With Undo it has a line that runs out in 10 seconds | 0.22 |
| A reply comes in | Its row has the tool's colour for a moment, and a message says so. Besides a loading shape, only this moves by itself | 1.6, once |

The small message comes up for the keyboard too: nothing else tells that something was done. Only place and see-through move, and colour for tints. The code is in `base/ui/life.mjs`, and a tool adds no movement of its own.

## Keyboard and screen readers

- Everything works without a mouse, with a visible ring on the current item.
- Ctrl K searches. Esc closes what lies on top, but not while someone types. Enter saves a form. A tool may use the number keys for its results; they do nothing while someone is typing.
- After an action, focus moves to the next job's heading. After closing, it returns to the row. A small message is read out without taking focus.
- Every page has one main heading. Lists, dialogs and switches use real HTML elements, not styled boxes.

## Words

| Write | Not | Why |
|---|---|---|
| Call now | Submit | A button says what it does |
| Approve, then "Email approved" | OK, then "Success!" | One word for one action |
| The email was not sent. Sign in again. | Oops! Something went wrong | What happened, and what to do |
| Customer | Lead, contact, account | One word for one thing |
| Late | Overdue, pending, expired | The same word in every tool |
| 29 December, 4:30 pm | 29/12/26, 16:30 | Nobody has to work it out |
| ₹1,23,456 | INR 123456.00 | How people here write it |
| Team member | GTM Engineer | Everyone understands it |

Short sentences, no jargon, no jokes, no exclamation marks, no blame. Name things the way the person sees them, never the way they are built.

## Before a screen is finished

- [ ] Looked at in light and dark, at 1366 × 700, on a wide window and at 375 px wide
- [ ] Used from start to end with the keyboard only
- [ ] Tried with a very long name, a Marathi name, no phone, no email, nothing in the list, and 500 things in the list
- [ ] Tried with the internet off and with Claude not connected
- [ ] Every button's word matches the message after it
- [ ] Every part comes from `base/ui/`
