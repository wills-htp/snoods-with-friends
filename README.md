# Snoods with Friends
Turn your people into snoods. A bubble shooter where the pieces are cartoons of your family and friends.

Play it at **https://wills-htp.github.io/snoods-with-friends/** (GitHub Pages), or open `index.html` in a browser: drag to aim, let go to launch, and match 3 or more of the same face to pop them.

## Pods

A **pod** is a group: a family, a friend crew, the office. Each pod has its own snoods and its own score board (all time and this week).

- **Start a pod:** tap *Start a pod*, give it a name. You get a link like `.../#pod=k7f3xq9mab`.
- **Invite:** tap *Invite people* and send the link to the group chat. Anyone with the link is in. No accounts, no passwords. Anyone in the pod can pass the link on.
- **Make a snood:** pick a photo, tap both eyes and the chin, and the game builds a cartoon from it. You can make yourself or anyone in the pod. **The photo never leaves the phone**: only the cartoon recipe is saved to the pod.
- **More than one pod:** the phone remembers every pod it has opened; switch from the pod button at the top of the menu.
- **Removing snoods:** you can remove snoods made on your phone; whoever started the pod can remove any.
- If a pod has fewer than 8 snoods, sample snoods (Mochi, Pickle, Zest...) fill in, in colors the pod's own snoods don't use.
- **Lavender Boys** is a pod with the whole original crew built in, plus Gilles and the crew's roof messages. Other pods get the Zapper instead of Gilles.

### Setting up the database (once)

Pods live in Supabase (the same project as the old Lavender-Snood scores, keys in `src/config.js`).
Open Supabase > SQL Editor > New query, paste `pods.sql`, and Run. It creates the pod tables, makes the Lavender Boys pod,
copies the old Lavender-Snood high scores into it, and shows the Lavender Boys invite link at the end.
The tables can't be read directly: everything goes through functions that need the pod's code, so nobody can list or browse pods.

## Files

| File | What it is |
|---|---|
| `index.html` | The playable game. It's built, so don't edit it by hand. |
| `src/toons.js` | The cartoons: the Lavender crew (`LAVENDER`), the sample snoods (`SAMPLES`) and the drawing code. |
| `src/game.tpl.html` | Game logic, layout and styling. |
| `src/friends.js` | The "Make a snood" screen: makes a cartoon from a photo by measuring it (no AI). |
| `src/pod.js` | Pods: invite links, switching pods, the pod's cast and score board. |
| `pods.sql` | The database setup for pods (paste into Supabase once). |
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
`stats.html` shows them after you type the password. To set it up once:
open Supabase > SQL Editor > New query, paste `traffic.sql`, change `MY-PASSWORD-HERE`
to your password, and Run. To change the password later, run just the last two lines again.
Visitors can only add rows; nobody can read them without the password.
