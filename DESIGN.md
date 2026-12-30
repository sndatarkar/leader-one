# Socket: how it looks and reads

Owner-approved on 29 December 2026. This file wins if a picture differs from it.

**See it:** open [kit.html](docs/design/socket/kit.html) for every part, and [prototype.html](docs/design/socket/prototype.html) for how the parts work together.
Both are drawings with invented data. Never copy their code into the app without its checks.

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
| `--board` / `--board-2` | `#0c2b22` / `#164034` | `#081c16` / `#12342a` | Frame and menu / chosen line in it |
| `--on` / `--on-soft` | `#effaf4` / `#a5c3b7` | same | Text on the frame |
| `--sheet` / `--pane` | `#ffffff` / `#f6f8f6` | `#152b23` / `#11241d` | Where work happens / quiet areas |
| `--ink` / `--soft` | `#10201a` / `#5a6a63` | `#eef6f1` / `#a3b8ae` | Main text / second line |
| `--line` / `--edge` | `#e3e9e5` / `#74857c` | `#294339` / `#7f978c` | Dividers / edges of boxes to type in |
| `--pick` | `#e9f1ec` | `#204033` | Chosen row |
| `--act` / `--act-ink` / `--act-hover` | `#0c4a38` / `#ffffff` / `#0a3c2e` | `#8becb4` / `#0c241c` / `#a5f3c6` | The one main button |
| `--late` / `--late-bg` | `#b4261c` / `#fcebe9` | `#ff9d92` / `#412622` | Late, wrong, blocked |
| `--ok` / `--ok-bg` | `#0d7a3d` / `#e6f6ec` | `#7be3a6` / `#173b29` | Done, working |
| `--warn` / `--warn-bg` | `#855400` / `#fdf2d6` | `#ffd074` / `#3a321a` | Look at this |
| `--info-bg` | `#eaf1ed` | `#20382f` | Plain message |

| Tool | Colour | Name on white | On the dark frame |
|---|---|---|---|
| Leader | `#2f6bff` | same | `#6f9bff` |
| Prospector | `#00b3c4` | `#008fa0` | `#00b3c4` |
| Poster | `#a071ff` | `#8a55f5` | `#b190ff` |
| Listener | `#7f97b8` | `#5b7291` | `#a3b8d6` |
| Mailer | `#ff8a1f` | `#db6a00` | `#ff8a1f` |
| Caller | `#12a150` | `#0d8541` | `#2fcb74` |
| Maker | `#ee7be0` | `#c94db9` | `#ee7be0` |
| Quoter | `#ffcf1a` | `#ad8200` | `#ffcf1a` |
| Reporter | `#9ccf1b` | `#6a9200` | `#9ccf1b` |
| Reminder | `#bd6b42` | same | `#d98a62` |

- **Green is only for the one main button.** Red is only for late, wrong or blocked.
- **A tool's colour says who did it, never how it went.** It is used for the logo, the tool's name, a light tint behind its work, and its part of a customer's line.
- Colour is never the only sign. A state always has an icon and a word.
- Normal text has a contrast of at least 4.5 to 1, in light and dark. Tool names in colour are logos and never carry information alone.

## Text

- **Host Grotesk** for English. **Noto Sans Devanagari** for Hindi and Marathi. Both are stored in the app, never loaded from the internet.
- Two weights: 400 to read, 600 for names, headings and buttons.
- Sizes: 36 page title, 28 heading, 19 small heading, 16 reading, 15 lists and buttons, 14 small. **Nothing under 14**, except the 13 px key hints.
- Large titles are slightly tighter (-0.03em). Numbers in columns have equal widths. Reading text is at most 66 letters wide.
- Marathi and Hindi text carries `lang="mr"` or `lang="hi"` and a line height of 1.65.
- Sentence case everywhere. No ALL CAPS, no label above a heading, no coloured word inside a heading.

## Space and shape

- Gaps: 4, 8, 12, 16, 24, 32, 48. Corners: 6 keys, 10 buttons and boxes, 16 panels.
- Buttons and boxes are 40 px high, 44 on a phone. Nothing to click is under 24 px.
- No shadows, except under a dialog and the small message. No gradients.

## The page

```
┌──────────┬──────────────────────┬─────────────────────────────┐
│ Socket   │ Today                │  (o o) Caller               │
│ Search   │ Late 2               │  Call Demo Hair Lounge      │
│ Today 11 │  ● Demo Hair Lounge  │  [Call 90000 10001] [Later] │
│ Customers│ Waiting for you 3    │  What they last said        │
│ Find     │  ● Sample Dental     │  Good to know               │
│  Leader  │ Today 6              │  How did the call go?       │
│ Talk ... │ Later 4  (folded)    │  [Interested 1] [Details 2] │
│ Settings │                      │                             │
└──────────┴──────────────────────┴─────────────────────────────┘
  menu 192   list                   work, in the tool's light tint
```

- **List left, work right.** Every tool, Today and Settings use it. Only Customers and one customer's page are full width.
- Under 820 px wide, the menu is a row at the top and the work opens over the list, with "Back to the list".
- The menu is small, so the work gets the room: 14 px words, 18 px tool logos, 16 px icons. The owner asked for this on 30 December 2026. On a phone it keeps its 44 px buttons.
- The menu and the main button fit on a 1366 × 700 window without scrolling.
- A tool may add one other view to its list side, if its job needs it. Poster keeps its calendar.

## Parts

One version of each, in `base/ui/`. A tool never makes its own.

| Part | Rule |
|---|---|
| **Main button** | One in each work area. It says exactly what happens: "Call 90000 10001", not "Submit" |
| **Row** | Face, name, one short line, time. Late rows have red words, not a red box |
| **Approval** | Exactly what the customer will see, then Approve, Change, Skip, Move to later, in that order |
| **Next steps** | From the base, never written by a tool |
| **History line** | Tool face, what happened, day, and the customer's own words if there are any |
| **Small message** | At the bottom, for 10 seconds, with Undo. It uses the button's word: "Approve" gives "Email approved" |
| **Dialog** | Only before something that can't be undone in 10 seconds, or to type a few details. The safe button is chosen first |
| **Box to type in** | Label above, help below. A mistake is said beside the box, in words. What was typed is kept |
| **Label for a state** | Icon and word |
| **Empty** | Socket's face, what is missing, and a button to start |
| **Waiting** | After 0.4 seconds, say what is happening and how far. The person can leave |
| **Wrong** | What happened, then what to do |

Small icons are plain rounded lines, 2.3 px, one colour. An icon has a word beside it, except Close, Search and More.

**Movement:** only to answer a click, 0.12 to 0.2 seconds. Nothing moves by itself, except a loading shape. "Reduce motion" turns all of it off.

## Keyboard and screen readers

- Everything works without a mouse, with a visible ring on the current item.
- Ctrl K searches. Esc closes. Enter saves a form. A tool may use the number keys for its results; they do nothing while someone is typing.
- After an action, focus moves to the next job's heading. A small message is read out without taking focus.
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
