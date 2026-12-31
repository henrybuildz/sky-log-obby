# Sky Log Obby

An endless runner in the browser (Vite + TypeScript + Three.js). Custom physics, no external assets.

**Play it: https://henrybuildz.github.io/sky-log-obby/**

## Run

    npm install
    npm run dev          # open the printed URL; the "Network" URL works from a phone on the same Wi-Fi
    npm run build        # static site in dist/
    npm run check-level  # a bot plays all 9 sections and every coin route
    npm run preview      # serve dist/, with offline support

## Play

The log runs on its own and gets faster the further you go (14 to 26, reached at about 3000 m).

| | Desktop | Touch |
|---|---|---|
| Start / skip the countdown | any key | tap |
| Steer | A / D or left / right arrows | swipe or hold and slide |
| Jump | Space, W or up arrow | tap, or touch with a second finger |
| Pause | P or Esc | pause button, top right |
| Choose a flag | 1–5 or click, between runs | tap, between runs |

The game also pauses when the tab is hidden, and on phones when the phone is turned.
On desktop, M mutes, Q switches graphics quality and R (press twice) restarts.

### Flags

Israel (default), Palestine, Prussia, Russia and Ukraine. Choose one on the start screen or the
"Run over" card; the choice is saved and cannot change during a run. A flag changes the platforms,
slab sides, gates and pillars. On the platforms the stripes run along the course, with the flag's top
edge on the left and the pole side nearest the player.

Each flag is one entry in `src/flags.ts`: name, stripes, emblem or triangle, and the colours of the
edge lines, slab base, pillars and gate trim. To add one, add an entry (and a drawing function if it
has an emblem). The list is kept in alphabetical order.

### Touch

- The first finger steers: the log moves as far as the finger slides (`TOUCH.touchSteer` in
  `src/config.ts`), never to where the finger is. It jumps only if it was a tap: lifted within 0.2 s
  without moving more than 12 px. The jump happens as the finger lifts, and still counts if the log
  ran off the edge during the tap. The first 4 px of movement do not steer.
- While a finger is down, any new finger jumps the moment it touches, and does not steer. If the first
  lifts, the second takes over steering.
- The pause card has Resume, Restart, Sound and Quality. Resuming counts down 3-2-1; tapping outside
  the card also resumes, and that finger can steer.
- High quality uses a lower pixel ratio and cheaper ambient occlusion on phones. If a phone stays under
  45 fps for 5 seconds, a "Switch to Low?" button appears.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: `npm ci`, `npm run check-level`,
`npm run build`, then publishes `dist/` to GitHub Pages. It can also be started by hand from the
Actions tab. A failed check stops the publish.

## Install and offline

The built game is a web app that can be added to the Home Screen (iPhone: Share > Add to Home Screen).
Put the contents of `dist/` on any **HTTPS** host. After the first visit it works offline. A new
version is looked for whenever the game comes to the front, and takes over by reloading the start
screen, never during a run.

Over the plain `http://` network address the game plays, but offline use and keeping the screen awake
need HTTPS. `npm run build && npm run preview` tries it on this computer (`http://localhost:4173`).

The icon is drawn by `tools/make-icons.ts`; `npm run icons` rewrites the PNGs in `public/icons/`.

- The course is nine sections (Zigzag, Planks, Sky Stairs, each Easy, Medium and Hard) in random order,
  sometimes mirrored. It gets harder slowly (the same section never comes twice in a row):

  | Section | Easy | Medium | Hard |
  |---|---|---|---|
  | 1–3 | 100% | | |
  | 4–8 | 50% | 50% | |
  | 9 on | 30% | 45% | 25% |
  | after a Hard one | 50% | 50% | |

- A jump still works up to 0.15 s after running off an edge, or pressed up to 0.15 s before landing. Each ends at a checkpoint gate. You run straight through: passing it, even in
  mid-air, banks your coins and makes it your respawn point.
- Gold coins sit on optional side routes. They are banked at the next checkpoint and lost if you fall first.
- You have 3 lives. A fall returns you to the last checkpoint with the same course ahead and counts down
  5 seconds. A new press skips it (not in the first 0.4 s, and not with a finger or key already held).
- The start screen shows how to jump and steer with a looping picture (still if reduced motion is set).
- The display shows coins, lives and your best: the most coins banked in one run. Best and total coins
  are saved in the browser. The icons are drawn in `src/icons.ts`.

## Change things

| What | Where |
|---|---|
| Touch steering | `TOUCH` in `src/config.ts`, `src/input.ts` |
| Wake lock, slow-phone check, install tip, service worker | `src/device.ts`, `vite.config.ts` |
| Flags | `src/flags.ts` |
| Checkpoint light | `src/lightring.ts` |
| Speed ramp, lives, fall countdown, course streaming | `RUN` in `src/config.ts` |
| Jump, gravity, steering, camera, graphics strength | the rest of `src/config.ts` |
| The nine sections and their coin routes | `src/sections.ts` |
| How sections become platforms, random order | `src/course.ts` |
| Rules: checkpoints, lives, coins, falling platforms | `src/game.ts` |
| Look of platforms, gates, coins, pillars | `src/world.ts` |
| Character | `src/player.ts` |

Section designs are written in seconds (how long a platform lasts, how long a gap takes), so they
play the same at any speed. After editing them or the physics, run `npm run check-level`. It fails if
a jump does not fit, a landing lasts under 0.45 s, a section is not 15–20 s long, or the bot cannot
finish a route and collect its coins at speed 14 and 26, normal and mirrored. It also runs every pair of
sections back to back at top speed, and 48 random runs of 30 sections without stopping.

The earlier version with 11 levels is in the sibling folder `israel tung levels backup`.
