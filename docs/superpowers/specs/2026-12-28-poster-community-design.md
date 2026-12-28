# Poster: the founder's posts in the Meeticulous community

Status: agreed with the owner in chat on 28 December 2026. Lines marked **(my call)** were not stated by the owner.

**Why:** the owner wants the tweets Claude writes to appear on his community account without copying them.

**The owner's rule:** posts with facts to check wait for approval. The rest go out without it.

**Approaches**
1. A signed webhook from Leader-One to Meeticulous (chosen, and suggested by the owner). It copies the GitHub webhook that
   already makes Tithi post. Needs one new route there and one key in two places.
2. Claude posting through Chrome, as for X. Needs Chrome open and signed in, and breaks when the page changes.
3. Writing to the Meeticulous database directly. Skips the community's own checks and puts its master key on this PC.

**How it works**
- `POST /api/webhooks/founder-post` with `{key, text}`, signed with HMAC-SHA256 over the exact body. The account is fixed on
  the server, so the key can post as `sndatarkar` and nobody else. It is held to the community's own text rules.
- `key` names the post and becomes its address, so sending it again never makes a second one.
- Founder's posts only, because the brand says "we" **(my call)**.
- One post at each of the founder's times, so a weekly plan of 21 doesn't land at once **(my call)**. A post marked as
  posted on X goes at once.
- Order: approved, then planned for today, then the oldest. An unapproved draft goes only on its planned day, or within two
  days of being written **(my call)**. One with a warning never goes unapproved.
- Claude's rules say, while this is on, that a founder's post without a Confirm line is published unread, and ask for a
  Confirm line on every outside fact.
- Drafts already in the community don't count towards the 15 that stop new rounds **(my call)**.
- If Meeticulous can't take it, the app tries again every 10 minutes and says why in Settings. Refused words show on the post.
- It starts off. The owner switches it on in Settings.

**Not included:** the brand's posts, pictures, and changing or deleting a community post from Poster.

**X is unchanged:** every post still needs approval there.
