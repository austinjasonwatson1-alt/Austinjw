# Road to the NFL

A field goal kicker career game. The full spec is in [BRIEF.md](BRIEF.md).

**Status: career mode, challenges and free practice.** Create a kicker, then play high school (2 seasons), college (up to 4),
the draft and an NFL career until you retire or no team will sign you.

```bash
npm install
npm run dev        # opens the game in your browser
npm test           # unit tests (physics, career, balance, feed, crowd)
npm run smoke      # drives the real game in a headless browser (desktop, phone, a 3D kick)
npm run probe                  # prints carry/drift numbers, handy while tuning
npm run build:page -- out.html  # the whole game as one HTML page, for hosting
npm run sim:games              # average scores and kicks per game at each level
npm run sim:careers            # plays 8 simulated careers and prints how they went
```

## Running back version

A second game in the same project: `running-back.html` (dev server: `/running-back.html`), code in `src/rb/`. It shares the
field, players, stadiums, sound and team data with the kicker, and keeps its own saves (`rb.career.N`).

- **The carry** (`run.ts`): a seeded simulation of all 22 players, 60 steps a second. You pick a play, snap it, and steer.
  Arrow keys or WASD steer, up bursts, down waits for a block, Space jukes, Z spins, X trucks. On a phone, drag to steer.
- **The game** (`game.ts`): drives, downs and clock. Key carries come to you (or every carry, in settings); the rest are simmed.
- **The career** (`career.ts`): two high school seasons, recruiting, college with the transfer portal, the draft, contracts,
  injuries and wear, awards, record books, aging and the Hall of Fame.
- Numbers to tune are in `tune.ts`.

```
npm run build:page:rb -- out.html           # the one-file page
npm run smoke:rb                            # browser check, desktop and phone (--shots saves pictures)
npx vite-node scripts/rbprobe.ts            # how single runs come out
npx vite-node scripts/rbgames.ts            # whole games
npx vite-node scripts/rbcareers.ts -- 3 0   # whole careers
```

## Celebration camera

After a clutch kick, a record or a make from 50 or more, the camera cuts to the front while teammates run in. On any other
make, press C or the Celebrate button. Space skips it. Settings are in `CONFIG.presentation.celebrationCam`.

## Late career

`src/career/late.ts`, numbers in `CONFIG.career.late`. All of it is NFL only.

- **Injuries**: likelier from age 29. Kick through one (less range and accuracy, may get worse) or rest and let someone else kick.
- **The heir**: from 33 the team may draft your replacement. Teach or compete; once good enough, there is a camp battle.
- **Spring decision**: from 35, come back, announce a farewell season, or retire.
- **Pro Bowl contest**: Pro Bowlers kick from 40 to 65 yards; most yards made wins.

`node scripts/latesmoke.mjs` walks it in a browser; `npx vite-node scripts/lateprobe.ts -- 3 1` plays careers and prints how they end.

## 3D detail

Settings > 3D detail. Auto (`src/kick/detail.ts`) watches the frame time and lowers sharpness, shadows and crowd when it is slow,
and undoes the change when it doesn't help. Battery saver draws half the frames at the lowest detail.

## Graphics

The kick scene is real 3D (three.js): a lit stadium bowl with a crowd, a painted field, 3D players and shadows, a
skycam sweep into each game kick, and replays from the end zone, the sideline or a skycam. Everything is built in code,
with no model or image files.

Venues grow with the career. High school is a small-town field: aluminum bleachers on the sidelines, a press box, a
track, a chain-link fence and a tree line past the end zone. College is a big bowl with a ribbon board in team colors.
The NFL adds an upper deck over a lit suite level, and some games are in domes. Rain and snow fall on screen in 3D
too, and fog closes in on the far stands in bad weather. **Classic 2D** is still there (start screen → Graphics), and the game falls back to it on
its own when a browser can't do WebGL.

## Challenges

**Challenges** on the start screen are short contests. Kick as the practice kicker or as any of your saved careers'
kickers (with that kicker's current ratings).

- **Daily kick:** the same ten kicks for everyone each day, from about 28 out to 64. You score the yards of each make
  plus bonuses for the make and for pure contact, plus a streak bonus that grows with each make in a row (so a clean
  round stands out). Your best round of the day is kept, along with a
  streak of days played. **Copy result** gives a spoiler-free line of 🟩 and 🟥 to share.
- **Distance ladder:** start at 40 yards and move back 3 after every make. One miss ends the run. Your best is kept.
- **Head-to-head:** two players on one device take turns from the same spots, five kicks each, then sudden death from
  further back. Each player can pick their own kicker. Wins are counted per name.

Best scores live in this browser (`rtn.challenges` in local storage). The numbers are in `challenges` in
`src/config.ts`.

## Install as an app

The normal build (`npm run build`, output in `dist/`) is an installable web app: it has an icon and a manifest, and a
service worker keeps every game file so it starts with no connection. It needs to be served from a web address
(https), not opened as a file. The included GitHub Actions workflow (`.github/workflows/pages.yml`, started by hand
from the Actions tab) publishes it to GitHub Pages. That makes the game public, so swap the real team names in
`src/career/data.ts` first. Once it's hosted, open the address and choose **Install app** (Chrome, Edge, Android) or
**Share → Add to Home Screen** (iPhone, iPad). The 3D scene loads in the background after the menu, so the game opens fast.

## Play offline

`npm run build:page -- road-to-the-nfl.html` packs the whole game, fonts included, into one HTML file that needs no
internet. Double-click it to play in Chrome, Safari or Firefox. Careers save in that browser. To move a career between
the hosted page and the offline file, use **Back up or import saves** on the start screen: save everything to a file on one side, choose that file on the other.

## Back up your careers

Careers live in one browser. Clearing its data erases them.

- **Back up or import saves** (start screen) saves every career, badge, challenge best and the legacy wall to one text file, and restores from it. Badges and bests are merged, never lowered.
- **Manage** on a slot saves just that career to a file, or copies it as a code.
- The game reminds you after a title, on reaching the NFL, at retirement, and every three seasons.

## Badges and looks

49 badges count across every career and the challenges (`src/career/badges.ts`). Some unlock cleats, kicking tees and
celebrations (`src/career/cosmetics.ts`). Looks never change a kick. The tee shows on kickoffs and high school field goals.
Weather and situation badges are read from the current season's games.

## Retirement

A finished career opens on a farewell press conference, a film of its best saved kicks, and jersey retirements where they
were earned. Hall of Famers also get induction night: a presenter, the gold jacket, a speech built from the career, and a
bust in the Trophy room. It plays once; the summary has a button to watch it again.

## Controls

| Step | Keys | Mouse |
|---|---|---|
| Aim | ← → (↑ ↓ high or low kick) | move over the posts · touch: drag, then Set aim |
| Set aim, stop power, stop accuracy | Space | click |
| Skip ahead during the flight | Space | click |
| After the kick | Space = again · N = new random spot · Esc = setup | buttons |
| Sound on/off | M | speaker button |
| Replay a kick | R | Replay button |

## Tuning

Every number lives in `src/config.ts`: meter speeds, the overdrive zone, sweet spot size by rating,
wind strength, launch angle, drag, block odds, camera, the kicker's approach timing (`kickerAnim`),
slow motion (`slowMo`), sound levels (`audio`) and team kits. The practice kicker has every rating at 70.

## Career mode

- **Game day:** the game sims drive by drive and stops whenever the coach sends you out. Coach trust (makes raise it,
  misses lower it) sets how far he'll send you out from. Late, close kicks bring pressure (faster, shakier meters and a
  heartbeat), and the other team may call timeout to ice you. Composure softens both.
- **Skills:** made kicks, perfect games, game-winners, career longs, awards and offseason camps earn skill points.
  Costs are 1/2/3/5 per level (below 60 / 60-79 / 80-89 / 90+). A weekly drill trains one skill. The postgame
  **Earned** line splits the points into what your kicks earned and the bonuses (title, records, milestones, awards).
- **Aging:** from your early thirties age sets a ceiling on each skill that points can't buy past: Power first (from
  31), then Accuracy, Consistency and Wind control (from 34). Composure never fades. The Skills tab hatches the part
  of each bar that age has taken. Free-agent teams and injury tryouts discount older kickers, re-sign offers get
  shorter, and a veteran who sits out a whole season retires. Most long careers now end around 40-43.
- **Hall of Fame:** judged on honors (First-team All-Pro counts most, then Second-team, then Pro Bowls), NFL accuracy
  and scoring, rings and a 60-yarder. A long career alone isn't enough.
- **Career:** camp battles at every new team (lose and you're the backup, or cut in the NFL), recruiting stars and
  offers, the draft or undrafted free agency, contracts, hot seats, cuts and tryouts, aging from your mid-thirties,
  honors, titles and a Hall of Fame verdict.
- **Big moments:** game-winning, game-tying and go-ahead kicks get a celebration: the team mobs you, confetti,
  fireworks, brass from the sound system and your name on the video board. Home makes in high school and college get
  a hit from the band, and a big one gets the whole fight song (an original tune). Lining up a big kick, a home
  crowd stomps, claps and chants "Let's go!", with the drumline in high school and college; a road crowd boos.
- **Records:** school, program, conference, college football (FBS) and NFL record books (real FBS and NFL marks, no
  names). A record-breaking make gets a full-screen "NEW SCHOOL RECORD!" call that lists every book it breaks and the
  old mark, a fanfare and a chime per record. Beating your own record counts too. The postgame record book card lists
  each record, milestone and game-winner. College kicks count toward all three college books at once.
- **Trophy room:** a tab with your trophy case (a trophy for every title), honors counted across the career, every
  record you set, a **highlight reel** and the **career timeline**. Game-winners, ties, record makes, title-game makes
  and anything from 50+ are saved to the reel (the best 16 are kept) and play back exactly as they happened, flight,
  call and replay included. The timeline lists the start, first field goal at each level, winning the job, game-winners,
  records, titles, honors, transfers, the draft, cuts and retirement. It is filterable and also shows on the retirement
  screen. Older saves get a timeline rebuilt from their season lines.
- **Championships:** win a title game and a trophy takeover fills the screen (a cup for state, a crystal ball for the
  national title, the silver trophy for the Super Bowl) with confetti, fireworks and a fanfare. Playoff wins get an
  "Advancing" banner and the season review shows titles and honors as gold badges.
- **Long kicks:** a 99-power leg carries about 72 yards (a 40-power leg about 42). Drives can stall as far out as a
  74-yard try. A big leg with overdrive and a tailwind can make one, and
  the coach will let you try if he trusts you, asks you, or it is the last play.
- **Your call:** near the edge of his range the coach asks if you can make it. Back it up and trust soars; miss and it
  craters. Pick a high kick (clears the rush, drifts more) or a low one (cuts the wind, easier to block) with ↑ ↓.
- **Surprises:** bad snaps you have to save with a quick press, swirling stadiums where the flags shift, hurry-up kicks
  with the clock running, and a harder edge rush in big moments.
- **Story:** slumps after costly misses (a clutch make ends one), press conferences after big moments, and the high
  school rival who follows your career to college and the NFL.
- **Broadcast:** booth captions, end-zone replays of big kicks (R), day and night games, domes, snow, chants, and
  road crowds that groan at your makes.
- **Traits:** unlock Big Leg, Ice Water, Wind Whisperer, Cold Blooded, Metronome, The Closer and Automatic.
- **Settings:** difficulty (Easy/Normal/Hard), a kicking tutorial, touch controls, and a legacy wall of past careers.
- **A living league:** every team has a named kicker with his own season. The League tab shows leaderboards and the
  award races (All-State, All-Conference, All-American, the national award, Pro Bowl, All-Pro), which you win by
  finishing at the top, not by hitting a fixed number. College adds a draft board.
- **Kickoffs that matter:** an onside kick when you trail late (stop the power meter in the marked band), and your call
  on a late kickoff with the game close: deep for the touchback, the corner to pin them, or a safe squib.
- **Career report:** Career stats → Copy career report gives your real numbers as text, for tuning.
- **Transfer portal:** in any college offseason before your senior year, enter the portal for offers based on your
  overall and last season. Withdraw and your coach will have signed a new kicker to battle in camp.
- **Schedule tab:** results, league or conference standings, the playoff race and the bracket.
- **Visible progress:** every made field goal shows the skill points it paid, and a bar after each game (and on the
  Home tab) shows how close the next point is. One number, `career.points.earnMult`, sets the overall earn rate.
- **Business (NFL):** your salary lands in the bank after each season. Spend it on a kicking coach (faster skill
  points), a sports psychologist (shorter slumps) or a personal trainer (slower aging). Big seasons bring endorsement
  offers, some with a catch (miss offseason camp, or annoy your coach). When your contract is up you choose between a
  loyal discount, a market deal, a one-year bet on yourself, a contender that pays less or a rebuilding team that pays
  more.
- **Spoken commentary:** the browser reads the booth captions aloud in two voices (uses the voices installed on your
  device; turn it off on the start screen, and the mute button silences it too).
- **Left-footed kickers** swing from the other side with the holder flipped. **Wind control** tightens your wind
  reading from a wide range to an exact number. **Coach trust** at a new team starts higher the better you are.
- **Milestones and chases:** 100 NFL field goals, 1,000 NFL points, your first 60-yarder, a 100-point season and
  more each pay a few skill points. The Home tab's Chasing card shows the milestones and records closest to falling.
- **The climb:** high school and college growth is quick; from about 80 overall, points come slower, so an elite
  kicker peaks around 28-31 instead of maxing out at 24 (`career.points.topTaper`). Coach trust is slower to earn
  near 100 and settles back a little each new season with the same coach.
- **Phones:** a bottom tab bar (Home, Schedule, Skills, Practice, More), 44-pixel tap targets, a kick camera framed
  for a phone held upright with Set aim under your thumb, and tap wording in the tutorial from the first kick.
- **Safety nets:** Undo on the Skills tab until you leave it, and copying or deleting a save sits behind Manage.
- **Accessibility:** start-screen settings for Motion (Reduced turns off camera shake, the slow-motion push-in, the
  skycam sweep, fireworks, confetti and crowd flashes; it follows your system setting by default) and Meter colours
  (Colour-blind uses blue for the sweet spot and orange for danger). The sweet spot always has brackets and the
  overdrive zone is hatched, so neither depends on colour. Screen readers hear the situation, each step and the call;
  toggles, meters and the game ticker are labelled, focus is always visible, and text is at least 12px. Checked with
  axe-core on every screen.
- **On the field:** the line drops into pass sets and punches at the snap, interior rushers get stood up while the
  edges leap, kickoff coverage sprints downfield with a real running stride, the return team drops back to set up, and
  teammates run to mob you. The crowd stands for long and pressure kicks, jumps when it goes their way and sits back
  down when it doesn't (a road crowd is the other way round).
- **Play-by-play:** lead changes, scoring runs, the score at every quarter break, and stat context on your kicks
  ("a new career long", "that's 6 in a row", "he's 14 of 16 this year", "that snaps a run of 9 straight").
- **Big kicks only:** a Home-tab option that sims routine field goals under 45 yards with your ratings and stops only
  for long, pressure, clutch, hurry-up or "can you make it?" kicks.
- **Polish:** screens fade in, and skill points count up after each game.
- **Saving:** three slots in browser storage, saved after every game and decision. Older saves pick up new features.

## Balance check

`npm run balance` plays 12 whole careers with the game sim (auto kicks, all points spent) and prints peak ratings,
retirement age, NFL accuracy, titles, honors, records and Hall of Fame verdicts. Pass your own seeds, count and play
quality with `npx vite-node scripts/balanceprobe.ts -- <firstSeed> <count> <quality>`.
`npm run balance:daily` prints the spread of daily-kick scores over a year for kickers rated 55 to 95.

Since these careers max every skill, they show the ceiling. The latest check, 48 careers:

| | Before | Now |
| --- | --- | --- |
| Retirement age (median) | 45, always (forced) | 42 (37-45) |
| State / national titles per career | 0.1 / 0.0* | 0.2 / 0.4 |
| All-American per career | 0.5 | 0.8 |
| Hall of Fame | 100% first ballot | 23% first ballot, 60% Hall of Famer, 17% finalist |

\* The earlier check took the first college offer; the probe now picks the biggest program, as most players would.

## Difficulty check

`npm run balance:human` plays careers with modeled people (casual, average, sharp) who stop the meters a little off and
misjudge the wind, on each difficulty, and prints how the careers turn out. About a minute on 4 cores. The timing errors
in `scripts/human.ts` are estimates, not measurements of real players.
With 16 careers per cell, Hall of Fame careers came out at:

| Player | Easy | Normal | Hard |
|---|---|---|---|
| Casual | 0% | 0% | 0% |
| Average | 100% | 56% | 0% |
| Sharp | 100% | 100% | 38% |

## Smoke test

`npm run smoke` starts the dev server and plays the game in headless Chromium: the start screen, every career tab on a
desktop and a phone, a full game through to the postgame (kicking by hand), and a 3D practice kick. It fails on page
errors, sideways scrolling on a phone, or (with `axe-core`, a dev dependency) serious accessibility problems. Add
`-- --shots` to save screenshots in `smoke-shots/`. It needs Playwright with Chromium
(`npm i -D playwright && npx playwright install chromium` if it isn't installed).

## Layout

- `src/kick/physics.ts`: kick physics and results, with no UI code (tested in `tests/`)
- `src/kick/scene3d.ts`: the 3D scene (field, stadium, crowd, lights, posts, player rigs)
- `src/kick/scene3dLoader.ts`: loads the 3D scene on demand
- `src/kick/render.ts`, `camera.ts`: the classic 2D scene, the on-screen overlays and the cameras
- `src/kick/meters.ts`: the power and accuracy meters
- `src/kick/cast.ts`: who is on the field each frame (blocking, the rush, kickoff coverage, the mob) and the crowd's mood
- `src/kick/figures.ts`: poses: players, running, blocking, the holder and the kicker's approach and swing
- `src/audio/sound.ts`: synthesized stadium sound (no audio files)
- `src/kick/KickScene.tsx`: the five-step kick and input
- `src/screens/Practice.tsx`: free practice setup
- `src/career/`: the career, with no UI code: `gamesim.ts` (drive sim), `career.ts` (seasons, offers, draft, contracts),
  `progression.ts` (skills, costs, coach range), `data.ts` (team names), `save.ts` (three slots)
- `src/screens/career/`: `CareerApp.tsx` (the shell and tabs) with one file per tab (`Home`, `Schedule`, `League`,
  `Skills`, `Drills`, `Depth`, `Business`, `Stats`), plus game day and kick series (camps, showcases, tryouts, drills)
- `src/ui/CountUp.tsx`: numbers that count up
- `src/styles/`: the stylesheet, split by area and imported in order from `index.css`
- `src/offline.ts`, `public/`: install-as-app (manifest, icons); `vite.config.ts` writes the service worker
- `scripts/smoke.mjs`: the browser smoke test
