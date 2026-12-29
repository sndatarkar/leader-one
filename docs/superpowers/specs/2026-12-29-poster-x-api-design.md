# Poster: post to X through its official API

Status: agreed with the owner in chat on 29 December 2026, as a three-month trial with ₹1,000 of credit. Lines marked
**(my call)** were not stated by the owner.

**Why:** Claude posted by driving x.com in Chrome. X's developer rules say browser automation "results in permanent suspension",
so that is paused. The owner still wants approved posts to go out by themselves, and their results to come back.

**Approaches**
1. Leader-One calls X's API itself (chosen). One new file, no new package or service, and the Claude app need not be open.
2. Postiz or SocioPilots beside it. Needs its own servers, and still needs our own X app and credit.
3. Keep Chrome. Puts both accounts at risk.

**Signing in**
- OAuth 2.0 with PKCE, because X no longer allows OAuth 1.0a for new apps and retires it on 31 March 2027.
- The app's Client ID and Secret are in `.env`. Settings has a Connect button for each account. X sends the browser back to
  `http://127.0.0.1:5178/x-callback`. That address can't see the login cookie, so it trusts only a one-time code made when the
  owner pressed Connect, valid for ten minutes.
- An account is accepted only if its name is the one in Settings.
- Access lasts two hours and is renewed by itself. The tokens are in `leads.db`, locked with the Client Secret, so a backup
  alone can't post **(my call)**.

**Posting**
- Only approved posts, at their time, within the daily limit, as before. It starts off. Switching it on sends nothing for times
  that already passed.
- At most one post for each account every 30 minutes, and none that are late after 22:30 **(my call)**.
- A post with a link, or anything X could turn into one, is never sent, because X charges $0.20 for it instead of $0.015. The post says so.
- X allows a reply through the API only when the other account was mentioned, so the first reply stays a job for a person. The
  Posted screen shows it for two days.
- A post is claimed before it is sent. Then:

| X says | What happens |
|---|---|
| It's posted | Its link is saved |
| No: this post | The reason shows on the post. Editing it, or moving it back to draft, lets it go again |
| No: the credit or a limit | Everything waits, the Poster page says why, and it tries again later |
| No: this account, or the same no twice in a row | Only that account waits, and it tries again every 30 minutes |
| Nothing, or a fault on its side | Never sent again. The app looks for it on the profile a few times, then asks a person |

- For two minutes after a post is sent, nobody can move or mark it, or X's answer would be lost.
- **Already scheduled on X** on a post keeps it out of this, for posts someone has already scheduled on X by hand.

**Results:** views, likes, replies and saves are fetched once, two days after posting. Numbers a person typed are never replaced.

**Removed:** the three Claude tools for posting through Chrome, and their instructions.

**Not included:** pictures, LinkedIn, first replies, reposting, and adding up the spending. X's console shows that and has a limit
to set.
