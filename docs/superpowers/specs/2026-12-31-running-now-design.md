# Running now: what works by itself, on Today

Approved by the owner on 31 December 2026 ("Build both").

**The problem.** The owner works in blocks through the day. When the laptop is on, they want to see at a glance what runs by itself, and carry on with what stopped, without opening each tool.

**What it shows.** A card "Running now" above "Done today":

- each search that runs or waits, with its area, how far it is, and **Stop**
- the last three searches that were stopped or failed in the past two days and have steps left, with **Carry on**
- Docker, only when a search or a repeat waits for it
- the mailbox: how many left today, or why it is paused, with **Pause** or **Resume** for the owner only
- when replies were last read
- the Meeticulous mailbox in the same way, for people who may open Prospector **(my call: "Pause" on one mailbox must not look like a pause of both)**

A search that a shutdown cut off carries on by itself, as before.

**How.** A tool may add `running(user)`. It gives rows, and the button is one of the tool's own routes, so the route still decides who may use it. A tool that is off gives nothing. One that fails says "The app couldn't look".

**Approaches.** Rows from each tool (chosen: the base reads no tool's tables), one list in the base (breaks that rule), or a page of its own (one more place to look).

**Not doing.** Claude's scheduled tasks: they run in the Claude app, and Socket can't see them.
