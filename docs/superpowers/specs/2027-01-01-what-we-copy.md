# What we copy from OpenClaw and Hermes Agent, and what we don't

Status: **approved by the owner on 1 January 2027.** The owner asked on 1 January 2027 to copy what works there. Read the same day: both projects' own pages, Anthropic's and Andon Labs' reports on agents that run a business, and the abstracts of two papers on agents that teach themselves.
Lines marked **(my call)** were chosen by Claude. What only a blog says is marked as such.

## The three things worth knowing

1. **Nobody has shown agents that earn money alone.** In December 2026, 15 real businesses run by three top models for about 77 hours with $1,000 each all lost money ([Andon Labs](https://andonlabs.com/evals/mmm-bench)). It was a short test with cold outreach forbidden, so it says little about our emails. It does say that a person has to stay in charge of what is sold and to whom.
2. **Fixed steps helped more than a clever boss.** In Anthropic's shop the biggest gain came from forcing the agent through a procedure. Its "CEO" agent said yes to soft requests about eight times as often as no, and the authors think profit came perhaps in spite of it ([Project Vend 2](https://www.anthropic.com/research/project-vend-2)). Our Manager can only propose, and code carries out. **That part of our design stays exactly as it is.**
3. **Agents that teach themselves also teach themselves bad habits.** In one study all 21 combinations wrote unsafe skills, and 15 carried the harm into a new session. Checking a skill when it is written and again when it is used cut that from 21.3% to 4.0% ([paper](https://arxiv.org/abs/2608.12851)). So our rule "nothing is learned without a yes" stays, and a check at use is added.

## What each of them is

| | [OpenClaw](https://github.com/openclaw/openclaw) | [Hermes Agent](https://github.com/nousresearch/hermes-agent) | Socket's agents |
|---|---|---|---|
| Idea | A personal assistant in your chat apps | A personal assistant that learns | A team that does one company's sales work |
| Knows the customer, the quote, the history | No, only files and chats | No | **Yes. That is our advantage** |
| Who checks the work | You, for commands | A model rates the risk, or you | Code, a second agent, and you |
| Reach | The whole computer unless you lock it | The whole computer unless you lock it | Only its own actions |
| Licence | MIT | MIT | Ours |

Both are made for one trusted person with a computer, and say so. Neither is a sales system. **We copy ideas, not code (my call):** they need other languages, other databases and more rights than we want to give.

## What we copy

| | Theirs | In Socket | Goes into |
|---|---|---|---|
| **1. Ask instead of guess** | Hermes' tasks can be "blocked: needs input". The same reason twice goes to a person | Every agent gets one more action, `ask_person { ref, question }`. The thing waits, the question stands in the briefing, and the answer starts the agent again. Two questions about one thing, and a person does it | Lane F, all agents |
| **2. Approve from the phone** | Both: a button in a chat app. OpenClaw's approval is tied to exactly what was shown, runs out after 30 minutes and is checked again before it is carried out | See "Socket in your pocket" below | New lane R |
| **3. A short notebook** | Hermes keeps two small files, 2,200 and 1,375 letters. Full means: tidy up first | One page for each brand, "How we work", and one for each agent, at most 2,000 letters each. What the owner always wants stands there once. An agent may propose a line, and only a person adds it. Full means that a line has to go | Lane F (place), N (proposals) |
| **4. Look before spending** | Hermes checks sign-in and target first, and a broken job costs no model call | Before a run: the program, the last sign-in, a list that isn't empty, the mailbox that the work is for. A known fault starts nothing | Lane A has most of it, F the rest |
| **5. Work without a model** | Hermes' scripts speak only when there is something | Already so: Leader, Reminder, all counting. A rule for the future: **first ask if code can do it** | All lanes |
| **6. Kinds of failure** | Plan's limit doesn't count as a fault, a wrong sign-in stops at once, two faults stop the task | The same. Already in the engine | Lane A |
| **7. Tidy up what was learned** | Hermes' curator puts unused skills away after weeks, never deletes, and can show what it would do first | A rule that wasn't used for 60 days, or that no longer helps, is proposed for putting away. It can come back | Lane N |
| **8. Check a rule when it is used** | The paper above | A rule goes into a run only if its words are the ones that were approved, and the draft still goes through every check | Lane N |
| **9. Standing orders** | OpenClaw: what it may do, when, and when to ask, in one place | The agent's page says these three in plain words: does by itself, asks first, never | Lane J |
| **10. Playbooks** | Skills: a folder with one clear instruction, loaded when needed | Later: "Win gyms": which areas, which opening, which sample look, which price items. Written from our own results. The first ones in spring | Later |

## What we don't copy

| Theirs | Why not |
|---|---|
| A market of skills by strangers | OpenClaw's own pages say to treat them as untrusted code. Blogs report hundreds of bad ones |
| Agents that write their own skills, switched on from the start | See point 3 above |
| A model that decides what is risky | Our limits are code and the database |
| Waking every 30 minutes "to see" | OpenClaw has made this an ordinary job that is off at first. We wake on real work |
| "Dreaming", tidying memory at night by itself | OpenClaw removed it |
| Agents that start more agents | More cost, and nobody sees who decided |
| A customer talking to an agent in WhatsApp | Not now. A wrong promise reaches a customer at once. Look again in autumn |

## Socket in your pocket

**The problem.** You are with a customer, and a reply, a quote or a question waits until you are back at the PC.

**A Telegram bot of your own.** Socket asks Telegram for news by itself ([long polling](https://core.telegram.org/bots/api)), so nothing on the PC is opened to the internet. It needs no new package and I found no price for it.

| You get | You can press |
|---|---|
| The briefing in short: "3 quotes, 2 questions, 1 proposal" | Start |
| A question from an agent | Answer in your own words |
| A proposal with its proof | Yes, No, Later |
| "12 emails leave by themselves in 30 minutes" | Show, **Stop all** |
| Something is broken | What to do |

- **First version: no customer's words, phone number, email address or price (my call).** A bot's messages pass through Telegram's servers and aren't locked from end to end. So emails and quotes are still approved at the PC. A business name is shown only if the owner allows it.
- Only the owner's own chat, connected once with a code from Settings that is good for 10 minutes. Everyone else gets no answer.
- A button belongs to exactly what was shown. If it has changed or is older than 30 minutes, it says so and does nothing. Each press counts once.
- **Giving freedom, changing prices and "never contact" aren't possible from the phone.** Stop and Pause always are.
- It works only while the PC is on, like everything else.
- WhatsApp would be nicer, but its official way needs a business account and costs money for some messages. Email is there already, without buttons.

Built as `base/phone.mjs` with a small page in Settings. The key goes into `.env`. Base change 11 is kept for it.

## What changes in the building plan

- Lane F also builds `ask_person`, the notebook's table and the checks before a run.
- **New lane R, "Socket in your pocket",** in wave 4, after J and K. Opus, because it is access.
- Lane N also puts unused rules away and checks a rule at use.
- PRODUCT.md, "Not doing": a phone app stays out. A bot for the owner comes in.

## What I couldn't check

Hermes' pages on costs and on using a Claude plan, and both projects' results with real companies. Blogs report 150 to 300 dollars a month for busy OpenClaw users who pay for each use. I found no independent test that shows how much learning helps a sales team. Our own comparison in lane N will be worth more than theirs.
