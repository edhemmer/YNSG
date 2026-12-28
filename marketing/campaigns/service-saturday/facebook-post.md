# Service Saturday: Facebook & Instagram post

Post from the Your Neighborhood Service Guy page. Pair it with a real job photo of Ed helping
(raking leaves, assembling furniture or hanging shelves), not stock art. Plain words, no emoji.
Dates follow `site/data/service-saturday.js`. If the entry period is extended, update the dates here too.

---

## Main post (Facebook)

**Win 4 free hours of spring prep help for the house or yard (a $280 value).**

Know a neighbor who could use a hand? Nominate them: a parent, a veteran down the street, a busy single parent. Or enter for your own home. It's free.

- Up to 4 hours of help on Saturday, March 20
- Yard and garden-bed cleanup, a garage tidy-up, furniture assembly, shelves and more
- Enter by Sunday, March 14. We draw the winner on March 16.

Enter at **YourNeighborhoodServiceGuy.com/service-saturday**

Feel free to pass this along to someone who'd love the help.

We're Here to Help.

*No purchase necessary. Prize is one visit of up to 4 hours of labor. No cash value; non-transferable. Materials and disposal not included. Approximate value $280. Illinois residents 18+, in our DeKalb–St. Charles service area. Enter Nov 17, 2026–Mar 14, 2027; drawing on or about Mar 16, 2027 once at least 35 eligible entries are in. Official Rules at YourNeighborhoodServiceGuy.com/service-saturday-rules. This promotion is not sponsored, endorsed or administered by, or associated with, Facebook, Instagram or Meta.*

---

## Short version (Instagram caption)

Win 4 free hours of spring prep help for the house or yard, a $280 value.

Nominate a neighbor, or enter for yourself. Enter by March 14. The work happens Saturday, March 20.

Enter at the link in our bio: YourNeighborhoodServiceGuy.com/service-saturday

We're Here to Help.

No purchase necessary. No cash value; non-transferable. IL residents 18+ in our service area. Not sponsored by or associated with Instagram or Meta. Rules on our site.

#ServiceSaturday #DeKalbIL #SycamoreIL #StCharlesIL #GenevaIL #ElburnIL #NeighborsHelpingNeighbors

---

## Reminder post (around March 10)

A few days left to enter **Service Saturday**. Nominate someone who could use 4 free hours of help around the house or yard. Entries close **Sunday, March 14**.

YourNeighborhoodServiceGuy.com/service-saturday

---

## Facebook rules to follow (so the post isn't flagged)

- OK: "Feel free to share" or "pass this along." Sharing can be encouraged, but it can never count as an entry.
- Don't say "like, share or tag a friend to enter," and don't give extra entries for sharing or tagging.
- The only way to enter is the website form, which also captures the name, address and email for the marketing list.
- Keep the "not sponsored by Facebook/Meta" line on every post.
- Announce the winner only with their permission (first name and town only).

---

## Images to post (ready-made)

In `marketing/ads/service-saturday/`:
- **Facebook / Nextdoor feed:** `ynsg-service-saturday-en-square-1080x1080.jpg` (or the taller `-portrait-1080x1350.jpg`, which takes more room in the feed)
- **Instagram / Facebook Story:** `ynsg-service-saturday-en-story-1080x1920.jpg`
- **Link preview:** automatic. When you paste the Service Saturday link, Facebook, Nextdoor and texts show `ynsg-service-saturday-en-share-1200x630.jpg` (the same image as `site/assets/service-saturday-share.jpg`).

The ad images read their dates from `site/data/service-saturday.js`. After changing dates there, re-run
`marketing/tools/ad-generator/make-ads.cjs` (see `marketing/ads/README.md`).
