# Road to the NFL

A field goal kicker career game. The full spec is in [BRIEF.md](BRIEF.md).

**Status: career mode and free practice.** Create a kicker, then play high school (2 seasons), college (up to 4),
the draft and an NFL career until you retire or no team will sign you.

```bash
npm install
npm run dev        # opens the game in your browser
npm test           # physics tests
npm run probe                  # prints carry/drift numbers, handy while tuning
npm run build:page -- out.html  # the whole game as one HTML page, for hosting
npm run sim:games              # average scores and kicks per game at each level
npm run sim:careers            # plays 8 simulated careers and prints how they went
```

## Graphics

The kick scene is real 3D (three.js): a lit stadium bowl with a crowd, a painted field, 3D players and shadows, a
skycam sweep into each game kick, and replays from the end zone, the sideline or a skycam. Everything is built in code,
with no model or image files. **Classic 2D** is still there (start screen → Graphics), and the game falls back to it on
its own when a browser can't do WebGL.

## Play offline

`npm run build:page -- road-to-the-nfl.html` packs the whole game, fonts included, into one HTML file that needs no
internet. Double-click it to play in Chrome, Safari or Firefox. Careers save in that browser. To move a career between
the hosted page and the offline file, use **Copy save code** on its slot, then **Import a save code** on the other side.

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
  Costs are 1/2/3/5 per level (below 60 / 60-79 / 80-89 / 90+). A weekly drill trains one skill.
- **Career:** camp battles at every new team (lose and you're the backup, or cut in the NFL), recruiting stars and
  offers, the draft or undrafted free agency, contracts, hot seats, cuts and tryouts, aging from your mid-thirties,
  honors, titles and a Hall of Fame verdict.
- **Big moments:** game-winning, game-tying and go-ahead kicks get a celebration: the team mobs you, confetti,
  fireworks and your name on the video board.
- **Records:** school, program, conference, college football (FBS) and NFL record books (real FBS and NFL marks, no
  names), with callouts when you pass one. College kicks count toward all three college books at once.
- **Long kicks:** drives can stall as far out as a 72-yard try. A big leg with overdrive and a tailwind can make one, and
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
- **Saving:** three slots in browser storage, saved after every game and decision. Older saves pick up new features.

## Layout

- `src/kick/physics.ts`: kick physics and results, with no UI code (tested in `tests/`)
- `src/kick/scene3d.ts`: the 3D scene (field, stadium, crowd, lights, posts, player rigs)
- `src/kick/render.ts`, `camera.ts`: the classic 2D scene, the on-screen overlays and meters, and the cameras
- `src/kick/figures.ts`: players, holder and the kicker's approach and swing
- `src/audio/sound.ts`: synthesized stadium sound (no audio files)
- `src/kick/KickScene.tsx`: the five-step kick and input
- `src/screens/Practice.tsx`: free practice setup
- `src/career/`: the career, with no UI code: `gamesim.ts` (drive sim), `career.ts` (seasons, offers, draft, contracts),
  `progression.ts` (skills, costs, coach range), `data.ts` (team names), `save.ts` (three slots)
- `src/screens/career/`: hub, game day, kick series (camps, showcases, tryouts, drills) and the other career screens
