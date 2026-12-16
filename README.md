# Snoods with Friends
Turn your people into snoods. A bubble shooter where the pieces are cartoons of your family and friends.

Play it at **https://wills-htp.github.io/snoods-with-friends/** (GitHub Pages), or open `index.html` in a browser: drag to aim, let go to launch, and match 3 or more of the same face to pop them.

## Pods, players and consent

- **Accounts are for grown-ups:** sign in with your email and a one-time code (no passwords). Kids are players on a grown-up's account with just a nickname: no kid emails.
- **Pods are private and invite-only.** Start one, then invite people by their grown-up's email. If they already play, the invite waits in their account; if not, you send them the invite link, which only works for that email. The grown-up picks which of their players join.
- **Snoods of people need their OK.** A person snood has to be of a player in the pod, picked from the list (not a typed name). That player must have said OK to snoods of them, and each snood waits for their account to approve it. Snoods of yourself, or of your own kids, go straight in. Animal and alien snoods go straight in (their designer has no human parts).
- Every snood shows who made it. Whoever it's of can hide it, or turn off their OK, which removes every snood of them someone else made. The host can remove anything or delete the pod.
- **Pets:** the snood maker has dogs (Labs, golden, poodle, dachshund, pug, husky, beagle, Dalmatian, corgi, mutt) and cats (black, white, orange and gray tabby, tuxedo, calico, Siamese, gray) to start from, then any color, ears and markings.
- **Pods stay private:** only members can see a pod, and an invite only works for the email it was sent to. An invite a kid passes to their grown-up waits for the host's OK ("Let them in?") before anyone joins. The host can remove people, and anyone can add other players on their own account (e.g. their kid) with one tap.
- **Reports:** any player can report a snood (mean or gross, it's of me without my OK, something else). It's hidden at once and goes to the host, who puts it back or removes it.
- **Family view:** a grown-up sees every pod their players are in (with the OK-for-snoods switch), every snood their players made and every snood of them, and can remove any of it.
- **Parent check:** when a kid player is playing, deleting the account or removing a kid player asks for the email the account signs in with first. Three wrong tries locks it for 5 minutes. Everything else in the game (pods, snoods, invites) is the kid's to do once the grown-up has given them the code.
- **Age question:** signing in starts with "What year were you born?" Under 13 is asked for a grown-up's email instead: any invite they opened goes to that grown-up, who gets a sign-in code. Giving the kid that code is the grown-up's OK: the kid types it, picks a nickname, and plays as a kid player on the grown-up's account (set up automatically if new), joining the invited pod (after the host's OK). To sign in again on another device, the kid does the same thing and taps their name from the list ("Welcome back! Who's playing?"). The device remembers the answer for a day. The year isn't stored or sent anywhere.
- **Stand-ins:** every pod starts full of animals, aliens or a mix. Each snood replaces one.
- **Make a snood** from a photo (the photo never leaves the phone) or from scratch: a person, an animal or an alien.
- **Lavender Boys:** the admin (set in `pods.sql`) can start a pod with the theme "The Lavender crew": the original crew, Gilles and the roof messages, plus the old Lavender-Snood high scores.
- Scores are saved automatically under the player who's playing, all time and this week.

The privacy statement is `privacy.html`, linked from the menu, sign-in and the snood maker.

### Setting up Supabase (once)

1. **Database:** SQL Editor > New query, paste `pods.sql`, change `YOUR-EMAIL-HERE` to your email, Run.
2. **Sign-in links:** Authentication > URL Configuration. Site URL: `https://wills-htp.github.io/snoods-with-friends/`, and add the same under Redirect URLs.
3. **Sign-in codes:** Authentication > Emails > "Magic Link" template: add a line like `<p>Or type this code: {{ .Token }}</p>` so people can type the code instead of tapping the link.
4. **Email sending:** Supabase's built-in email is for testing (a few emails an hour, and it may only deliver to your own team's addresses). For family and friends, set up custom SMTP (Authentication > Emails > SMTP settings) with a service like Resend and a domain you own.

## Files

| File | What it is |
|---|---|
| `index.html` | The playable game. It's built, so don't edit it by hand. |
| `src/toons.js` | The cartoons: the Lavender crew (`LAVENDER`), the sample snoods (`SAMPLES`) and the drawing code. |
| `src/game.tpl.html` | Game logic, layout and styling. |
| `src/friends.js` | The "Make a snood" screen: makes a cartoon from a photo by measuring it (no AI). |
| `src/pod.js` | Sign-in, players, pods, invites, approvals, the pod's cast and score board. |
| `pods.sql` | The database setup: players, pods, invites, snoods, scores (paste into Supabase once). |
| `privacy.html` | The privacy statement. |
| `src/music.js` | The soundtrack: original mellow minimal techno, synthesized live in the browser. |
| `build.py` | Rebuilds `index.html` from the `src` files. |
| `cast.html` | Preview sheet that shows every built-in cartoon at a large size. |

After editing anything in `src/`, run `python3 build.py`.

## Hand-drawing a built-in snood

Most snoods are made in the game. To hand-tune one of the built-in Lavender crew, edit its line in `LAVENDER` in `src/toons.js`:

```js
{name:'Sam', color:'#ff8a1f', face:'#ff8a1f', accent:'#ffffff', shape:'egg', hair:'curly', hc:'#3a2a1e', glasses:'round', facial:'beard', fc:'#3a2a1e', mouth:'grin', eyes:'happy'},
```

| Option | Values |
|---|---|
| `shape` | pill, octagon, egg, shield, squircle, bell, scallop, oval, thin, chisel, rect, blob |
| `hair` | curly, tightcurl, combover, receding, swept, crop, shag, wisps, tousled, blondtop, short, side, wavy, medwavy, longwavy, long, messy, bowl, buzz, bald, fringe |
| `hat` | cap, flat, knit, beret (with `hatc` for the hat color, `brimc` for a contrasting brim) |
| `glasses` | round, rect, thick, sun |
| `facial` | stubble, mustache, goatee, beard, bigbeard (with `fc` for the color) |
| `mouth` | flat, line, smile, grin, toothy, open, talk, oh, smirk, tongue |
| `eyes` | normal, happy, calm, wide, squint |

`hc` sets the hair color. `face` sets the main face color and `accent` the second color (ears, nose, inner rim). `pattern` can be wood, metal or rainbow. `brow` and `browW` set eyebrow color and thickness, and `nose` sets nose size (1 is normal). Each friend's `color` should be one that isn't already taken.

## Scoring

Pops are 10 each. Drops score much more and grow with how many fall at once; dropped faces of a different color than your shot earn extra. Bouncing your shot off a wall first is a bank shot: +50% for one bounce, double for two, triple for three or more. Clearing a board in fewer shots earns a bonus.

## How a level works

Each level uses a lineup from the pod's snoods (sample snoods only fill gaps). Difficulty ramps slowly:

- Starting rows: 5 on level 1, one more every 2 levels, up to 9 (level 9).
- Faces in play: 4 on levels 1-2, 5 on levels 3-6, then one more every 2 levels, up to 8.
- The roof drops a little after every shot; it gets about 4% faster each level, up to level 12.
- A big drop (6 or more) pushes the roof back up half a row; a mega drop (12 or more), a full row.
- Wildcards and Stones show up from level 2, along with the Zapper (Gilles in the Lavender Boys pod, half as often as a Wildcard): its line of flight tears a jagged path up through 5 to 10 guys, ignoring color, and Skulls (never in the top row) from level 3.

## Traffic page (stats.html)

The game logs visits, games started, levels reached and scores entered to Supabase.
No names are logged, only numbers. `stats.html` shows them after you type the password. To set it up once:
open Supabase > SQL Editor > New query, paste `traffic.sql`, change `MY-PASSWORD-HERE`
to your password, and Run. To change the password later, run just the last two lines again.
Visitors can only add rows; nobody can read them without the password.
