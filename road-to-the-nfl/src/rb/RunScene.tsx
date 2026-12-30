// The playable carry: pick the play, read the front, take the handoff and run.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import type { CelebrationId } from '../career/cosmetics';
import { readSettings } from '../career/story';
import type { LevelKey, Weather } from '../config';
import { Camera, blendCameras } from '../kick/camera';
import { celebratePose, frame, kickerPose, runPose, type Kit } from '../kick/figures';
import { drawOverlay, drawScene, type SceneFigure, type SceneView, type Venue } from '../kick/render';
import type { Scene3D } from '../kick/scene3d';
import { preload3D, scene3DNow } from '../kick/scene3dLoader';
import { Rng } from '../sim/rng';
import { agentPose, carryPose, fallPose, jukePose, truckPose } from './poses';
import { autoInput, NO_INPUT, playById, RunPlay, type Input, type PlayId, type RbSkills, type RunResult, type RunSetup } from './run';
import { RB, type Difficulty } from './tune';

export interface CarrySpot {
  level: LevelKey;
  yardsToGoal: number;
  toGo: number;
  down: number;
  startX: number;
  skills: RbSkills;
  line: number;
  def: number;
  passLook?: boolean;
  seed: number;
}

interface Props {
  spot: CarrySpot;
  plays: PlayId[];
  difficulty: Difficulty;
  accent: string;
  name: string;
  number: string;
  teamKit: Kit;
  oppKit: Kit;
  home?: boolean;
  venue?: Venue;
  weather?: Weather;
  endzone?: string;
  board?: [string, string];
  bug?: ReactNode;
  tag?: string | null;
  look?: { cleats: string; celebration: CelebrationId };
  tutorial?: boolean;
  /** A score here wins or ties it. */
  big?: boolean;
  continueLabel?: string;
  onResult: (r: RunResult, play: PlayId) => void;
  onNext: () => void;
}

type Phase = 'call' | 'set' | 'run' | 'over';
interface Pop {
  id: number;
  text: string;
}

const now = () => performance.now() / 1000;
const ord = (n: number) => ['', '1st', '2nd', '3rd', '4th'][n];
const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function RunScene(props: Props) {
  const { spot, accent } = props;
  const settings = useMemo(readSettings, []);
  const reduced = settings.motion === 'reduced';
  const [phase, setPhaseUi] = useState<Phase>('call');
  const [play, setPlay] = useState<PlayId>(props.plays[0]);
  const [side, setSide] = useState<1 | -1>(spot.seed % 2 ? 1 : -1);
  const [flipped, setFlipped] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [touch, setTouch] = useState(isTouch);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstRef = useRef<HTMLDivElement>(null);
  const yardsRef = useRef<HTMLSpanElement>(null);
  const sceneRef = useRef<Scene3D | null>(null);
  const cb = useRef(props);
  cb.current = props;
  const rt = useRef({
    phase: 'call' as Phase,
    run: null as RunPlay | null,
    keys: { l: false, r: false, u: false, d: false },
    drag: null as { id: number; x: number; y: number; dx: number; dy: number } | null,
    pressed: null as Input['move'],
    acc: 0,
    overAt: 0,
    evSeen: 0,
    steps: 0,
    cam: { x: spot.startX, y: -21 },
    lane: spot.startX,
    laneT: 0,
    auto: null as { steer: number; next: number; hands: Rng } | null,
    popN: 0,
    shakeUntil: 0,
    td: null as { x: number; y: number }[] | null,
    ballSide: 1 as 1 | -1,
  });

  const setup = (p: PlayId, s: 1 | -1): RunSetup => ({ ...spot, play: p, side: s, difficulty: props.difficulty });
  const setPhase = (p: Phase) => {
    rt.current.phase = p;
    setPhaseUi(p);
  };

  const choose = (p: PlayId) => {
    sound.start();
    setPlay(p);
    rt.current.run = new RunPlay(setup(p, side));
    rt.current.ballSide = side;
    setPhase('set');
  };
  const flip = () => {
    if (rt.current.phase !== 'set' || flipped) return;
    const s = (side * -1) as 1 | -1;
    setSide(s);
    setFlipped(true);
    rt.current.run = new RunPlay(setup(play, s));
    rt.current.ballSide = s;
  };
  const snap = () => {
    if (rt.current.phase !== 'set') return;
    sound.start();
    sound.crowd(0.5, 0.4);
    rt.current.pressed = null;
    setPhase('run');
  };
  const next = () => {
    if (rt.current.phase === 'over' && now() - rt.current.overAt > 0.5) cb.current.onNext();
  };

  // Behind the play menu, show the front they will face.
  if (!rt.current.run) rt.current.run = new RunPlay(setup(props.plays[0], side));

  useEffect(() => {
    if (settings.graphics === 'classic') return;
    let off = false;
    const use = (g: Scene3D | null | undefined) => {
      if (off || !g || !wrapRef.current) return;
      sceneRef.current = g;
      g.attach(wrapRef.current);
    };
    const have = scene3DNow();
    if (have !== undefined) use(have);
    else void preload3D().then(() => use(scene3DNow())).catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => {
    const K: Record<string, keyof typeof rt.current.keys> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
    const M: Record<string, Input['move']> = { Space: 'juke', KeyJ: 'juke', KeyZ: 'spin', KeyK: 'spin', KeyX: 'truck', KeyL: 'truck', ShiftLeft: 'truck', ShiftRight: 'truck' };
    const down = (e: KeyboardEvent) => {
      const s = rt.current;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (K[e.code]) {
        if (s.phase !== 'call') e.preventDefault();
        s.keys[K[e.code]] = true;
      }
      if (s.phase === 'call') {
        const n = Number(e.key) - 1;
        if (cb.current.plays[n]) choose(cb.current.plays[n]);
        return;
      }
      // A focused button handles its own Space and Enter.
      const onButton = (e.target as HTMLElement)?.tagName === 'BUTTON';
      if (s.phase === 'set') {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !onButton) {
          e.preventDefault();
          snap();
        } else if (e.code === 'KeyF') flip();
      } else if (s.phase === 'run') {
        if (M[e.code] && !e.repeat) {
          e.preventDefault();
          s.pressed = M[e.code];
        }
      } else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !onButton) {
        e.preventDefault();
        next();
      }
      if (e.code === 'KeyM') sound.toggleMute();
    };
    const up = (e: KeyboardEvent) => {
      if (K[e.code]) rt.current.keys[K[e.code]] = false;
    };
    const blur = () => (rt.current.keys = { l: false, r: false, u: false, d: false });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [side, flipped, play]);

  useEffect(() => {
    let raf = 0;
    let last = now();
    const start = last;
    const ctx = canvasRef.current!.getContext('2d')!;
    const pop = (text: string) => {
      const id = ++rt.current.popN;
      setPops((p) => [...p.slice(-2), { id, text }]);
      window.setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1100);
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = now();
      const dt = Math.min(0.05, t - last);
      last = t;
      const s = rt.current;
      const p = s.run!;
      const P = cb.current;
      if (s.phase === 'run') {
        const k = s.keys;
        const d = s.drag;
        const input: Input = d
          ? { steer: Math.max(-1, Math.min(1, d.dx / 46)), burst: d.dy < -14, hold: d.dy > 40, move: null }
          : { steer: (k.r ? 1 : 0) - (k.l ? 1 : 0), burst: k.u, hold: k.d, move: null };
        const dev = import.meta.env.DEV ? (window as unknown as { __rbAuto?: number }).__rbAuto : undefined;
        s.acc += dt * RB.run.pace * p.timeScale();
        while (s.acc >= RB.run.dt && !p.result) {
          s.acc -= RB.run.dt;
          if (dev !== undefined) {
            s.auto ??= { steer: 0, next: 0, hands: new Rng(p.s.seed) };
            p.step(autoInput(p, dev, s.auto));
          } else {
            p.step({ ...input, move: s.pressed });
            if (p.move || p.cool > 0.15) s.pressed = null;
          }
        }
        for (; s.evSeen < p.events.length; s.evSeen++) {
          const e = p.events[s.evSeen];
          if (e.kind === 'fooled') pop('Left him standing');
          if (e.kind === 'broken') {
            pop('Broken tackle');
            sound.thud(0.8);
            s.shakeUntil = t + 0.16;
          }
          if (e.kind === 'flattened') {
            pop('Trucked');
            sound.thud(1);
            sound.roar(0.4);
            s.shakeUntil = t + 0.25;
          }
        }
        if (Math.floor(p.stride * 2) !== s.steps) {
          s.steps = Math.floor(p.stride * 2);
          sound.step();
        }
        if (p.y > 45 && p.carrying) sound.crowd(0.9, 0.5);
        if (p.result) {
          s.overAt = t;
          const r = p.result;
          if (r.end === 'td') {
            s.td = p.agents.map((a) => ({ x: a.x, y: a.y }));
            if (P.home ?? true) sound.roar(1.5);
            else sound.groan();
            sound.fanfare('win');
          } else {
            sound.thud(1);
            sound.whistle();
            if (r.yards >= 10 && (P.home ?? true)) sound.roar(0.7);
            s.shakeUntil = t + 0.2;
          }
          sound.crowd(0.35, 2);
          P.onResult(r, p.s.play);
          setResult(r);
          setPhase('over');
        }
      }

      // --- picture
      const wrap = wrapRef.current!;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      const canvas = canvasRef.current!;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const time = t - start;
      const over = s.phase === 'over' ? t - s.overAt : null;
      const { figs, ball, yaw, loose } = cast(p, P, time, s.phase, over, s.ballSide, s.td);
      const tall = h > w;
      // The camera rides behind him, a touch loose so cuts read.
      const ease = Math.min(1, dt * 7);
      s.cam.x += (p.x - s.cam.x) * ease;
      s.cam.y += (p.y - s.cam.y) * Math.min(1, dt * 12);
      const back = tall ? 25 : 20;
      const f = tall ? Math.min(w * 1.12, h * 0.62) : Math.min(h * 1.02, w * 0.66);
      const shake = !reduced && t < s.shakeUntil ? Math.sin(t * 90) * 0.25 : 0;
      let cam = new Camera({ x: s.cam.x * 0.98 + shake, y: s.cam.y - back, z: 9.4 }, { x: s.cam.x, y: s.cam.y + 15, z: 2.6 }, f, w / 2, h * (tall ? 0.44 : 0.5));
      if (p.result?.end === 'td' && over !== null && over > 0.5) {
        // Around front for the celebration, posts and crowd behind him.
        const k = reduced ? 1 : Math.min(1, (over - 0.5) / 3.5);
        const a = 0.5 - 0.75 * k;
        const dist = (tall ? 16 : 14.5) - 2 * k;
        const c = new Camera({ x: p.x + Math.sin(a) * dist, y: p.y - Math.cos(a) * dist, z: 4.2 }, { x: p.x, y: p.y, z: 4.4 }, Math.min(h * 1.1, w * 1.7), w / 2, h * 0.46);
        cam = c;
      } else if (over !== null && !reduced) {
        cam = blendCameras(cam, new Camera({ x: s.cam.x + 8, y: s.cam.y - 14, z: 10.5 }, { x: p.x, y: p.y + 2, z: 1.8 }, f, w / 2, h * 0.5), Math.min(1, over / 1.4));
      }
      // Nobody else gets to stand on the lens.
      const seen = figs.filter((f) => f.id === 'me' || Math.hypot(f.pose.head.x - cam.pos.x, f.pose.head.y - cam.pos.y) > 7.5);
      const view = sceneView(P, p, time, s.phase, over, reduced, seen, ball, yaw, loose, s.cam);
      const gl = sceneRef.current;
      if (gl) {
        gl.render(view, cam, w, h, seen);
        drawOverlay(ctx, cam, w, h, view);
      } else drawScene(ctx, cam, w, h, view);
      // The lane his eyes find: sharper with Vision.
      if ((s.phase === 'set' || s.phase === 'run') && p.y < 2) {
        if (t > s.laneT) {
          s.laneT = t + 0.12;
          s.lane += (p.bestLane((99 - p.s.skills.vision) / 14) - s.lane) * 0.4;
        }
        const x = s.phase === 'set' ? p.holeX : s.lane;
        drawLane(ctx, cam, x, s.phase === 'set' ? 1 : 3, accent, time);
      }
      if (burstRef.current) burstRef.current.style.transform = `scaleX(${p.burstLeft / p.burstMax})`;
      if (yardsRef.current) yardsRef.current.textContent = p.carrying || p.result ? `${Math.round(p.result ? p.result.yards : p.y / 3)} yd` : '';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Drag anywhere to steer; up to burst, down to wait.
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') setTouch(true);
    if (rt.current.phase === 'set' && e.pointerType !== 'mouse') return snap();
    if (rt.current.phase !== 'run') return;
    rt.current.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = rt.current.drag;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    // Let the anchor trail the thumb so a change of direction answers at once.
    if (Math.abs(d.dx) > 60) d.x = e.clientX - Math.sign(d.dx) * 60;
  };
  const onUp = (e: React.PointerEvent) => {
    if (rt.current.drag?.id === e.pointerId) rt.current.drag = null;
  };
  const press = (m: Input['move']) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    rt.current.pressed = m;
  };

  const goal = spot.toGo >= spot.yardsToGoal;
  const def = playById(play);
  return (
    <div className={`scene run-scene ${touch ? 'touch' : ''}`} ref={wrapRef} style={{ '--accent': accent } as CSSProperties}>
      <canvas
        className="scene-canvas"
        ref={canvasRef}
        role="img"
        aria-label="The field, from behind the running back"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <div className="run-top">
        {props.bug}
        <div className="run-down">
          <b>
            {ord(spot.down)} & {goal ? 'goal' : spot.toGo}
          </b>
          <span>{spot.yardsToGoal === 50 ? 'Midfield' : spot.yardsToGoal > 50 ? `Own ${100 - spot.yardsToGoal}` : `Their ${spot.yardsToGoal}`}</span>
          {props.tag && <em>{props.tag}</em>}
        </div>
      </div>

      {phase === 'call' && (
        <div className="run-call" role="group" aria-label="Pick a play">
          <div className="eyebrow">Your call</div>
          <div className={`run-plays ${props.plays.length > 3 ? 'many' : ''}`}>
            {props.plays.map((id, i) => {
              const d = playById(id);
              return (
                <button key={id} autoFocus={i === 0} onClick={() => choose(id)}>
                  <b>
                    <kbd>{i + 1}</kbd>
                    {d.name} {side > 0 ? 'right' : 'left'}
                  </b>
                  <span>{d.note}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'set' && (
        <div className="run-set">
          <div className="run-set-play">
            {def.name} {side > 0 ? 'right' : 'left'}
          </div>
          <div className="btn-row">
            <button className="primary" onClick={snap}>
              Snap it
            </button>
            <button className="ghost" onClick={flip} disabled={flipped}>
              {flipped ? 'Flipped' : `Flip it ${side > 0 ? 'left' : 'right'}`}
            </button>
          </div>
          <p className="run-help">
            {touch ? (
              'Drag to steer. Push up to burst, pull down to wait for a block.'
            ) : (
              <>
                <kbd>←</kbd>
                <kbd>→</kbd> steer · <kbd>↑</kbd> burst · <kbd>↓</kbd> wait · <kbd>Space</kbd> juke · <kbd>Z</kbd> spin · <kbd>X</kbd> truck
              </>
            )}
          </p>
          {props.tutorial && <p className="run-tip">The arrow is where the play is drawn up. After the snap it follows the best lane you can see. Read it, plant, and go.</p>}
        </div>
      )}

      {phase === 'run' && (
        <>
          <div className="run-meter" aria-hidden="true">
            <span>Burst</span>
            <div>
              <div ref={burstRef} />
            </div>
          </div>
          {touch && (
            <div className="run-pads">
              <button onPointerDown={press('spin')}>Spin</button>
              <button onPointerDown={press('truck')}>Truck</button>
              <button className="big" onPointerDown={press('juke')}>
                Juke
              </button>
            </div>
          )}
        </>
      )}
      {(phase === 'run' || phase === 'over') && <span className="run-yards" ref={yardsRef} aria-hidden="true" />}
      <div className="run-pops" aria-live="polite">
        {pops.map((p) => (
          <div key={p.id}>{p.text}</div>
        ))}
      </div>

      {phase === 'over' && result && (
        <div className={`run-over ${result.end === 'td' ? 'td' : result.fumble ? 'bad' : ''}`}>
          <div className="run-big">{headline(result, spot, !!props.big)}</div>
          <div className="run-sub">{detail(result, spot)}</div>
          <button className="primary" onClick={next}>
            {props.continueLabel ?? 'Continue'}
          </button>
        </div>
      )}
    </div>
  );
}

export function headline(r: RunResult, spot: { toGo: number; yardsToGoal: number }, big: boolean): string {
  if (r.fumble) return 'Fumble!';
  if (r.end === 'td') return big ? 'Touchdown! That could be the game!' : 'Touchdown!';
  if (r.end === 'safety') return 'Safety';
  if (r.yards >= 20) return `Gone for ${r.yards}!`;
  if (r.yards >= spot.toGo) return 'First down';
  if (r.yards < 0) return `Loss of ${-r.yards}`;
  if (r.yards === 0) return 'No gain';
  return `Gain of ${r.yards}`;
}

function detail(r: RunResult, spot: { toGo: number; yardsToGoal: number }): string {
  const bits = [`${r.yards} yard${Math.abs(r.yards) === 1 ? '' : 's'}`];
  if (r.broken) bits.push(`${r.broken} broken tackle${r.broken > 1 ? 's' : ''}`);
  if (r.fooled) bits.push(`${r.fooled} missed`);
  if (r.end === 'oob') bits.push('out of bounds');
  if (r.end === 'tackle' && !r.fumble && r.yards < spot.toGo) bits.push(`${spot.toGo - r.yards} to go`);
  return bits.join(' · ');
}

// ---------------------------------------------------------------------------
// Who is where this frame

function cast(p: RunPlay, P: Props, time: number, phase: Phase, over: number | null, side: 1 | -1, td: { x: number; y: number }[] | null) {
  const figs: SceneFigure[] = [];
  const live = phase === 'run' || phase === 'over';
  const scored = p.result?.end === 'td';
  const party = scored && over !== null && over > 0.5 ? over - 0.5 : null;
  for (const a of p.agents) {
    const kit = a.off ? P.teamKit : P.oppKit;
    const tackler = p.result && p.tacklers.includes(a.id) && !scored;
    let pose;
    if (party !== null && td) {
      const from = td[a.id];
      if (a.off) {
        // Teammates pile in around him, behind and to the sides of the camera's shot.
        const n = p.agents.filter((b) => b.off).indexOf(a);
        const sgn = n % 2 ? 1 : -1;
        const row = Math.floor(n / 2);
        const k = Math.max(0, Math.min(1, (party - 0.4 - row * 0.12) / 1.3));
        const e = k * k * (3 - 2 * k);
        const ang = sgn * (0.35 + row * 0.26);
        const rad = 6 + (row % 2) * 2.3;
        const sx = p.x + sgn * (17 + row * 3);
        const x = sx + (p.x + Math.sin(ang) * rad - sx) * e;
        const y = p.y + 2 + (Math.cos(ang) * rad - 2) * e;
        const face = { x: p.x - x, y: p.y - y || 0.01 };
        pose = k < 0.85 ? runPose(frame({ x, y, z: 0 }, face), a.bulk, party * 2.6 + n * 0.3, 1) : celebratePose(frame({ x, y, z: 0 }, face), a.bulk, time, n, 1);
      } else {
        const y = Math.min(from.y, p.y - 26 - (a.id % 5) * 3);
        pose = runPose(frame({ x: from.x, y, z: 0 }, { x: 0, y: -1 }), a.bulk, time * 0.7 + a.id, 0.2);
      }
    } else if (tackler) pose = fallPose({ x: a.x + (p.x - a.x) * 0.5, y: a.y + (p.y - a.y) * 0.5 }, { x: p.x - a.x, y: p.y - a.y || 0.01 }, Math.min(1, (over ?? 0) / 0.45), a.bulk);
    else pose = agentPose(a, a.mate >= 0 ? p.agents[a.mate] : null, time, p.x, p.y, live);
    figs.push({ id: `a${a.id}`, pose, kit, facing: a.off && !live ? 'away' : a.vy < -1 || (!a.off && !live) ? 'toward' : 'away', number: a.num, bulk: a.bulk });
  }
  // The back himself
  const sp = Math.hypot(p.vx, p.vy);
  const face = { x: p.vx * 0.8, y: Math.max(6, p.vy) };
  let me = carryPose({ x: p.x, y: p.y }, live ? face : { x: 0, y: 1 }, p.stride, Math.min(1, sp / 24), side, p.carrying);
  let loose = false;
  if (!live) me.pose = agentReady(p, time);
  if (p.move?.kind === 'juke') me = jukePose(p, { x: 0, y: 1 }, p.move.t / RB.run.jukeS, p.move.dir, side);
  if (p.move?.kind === 'spin') {
    const a = (p.move.t / RB.run.spinS) * Math.PI * 2 * p.move.dir;
    me = carryPose(p, { x: Math.sin(a), y: Math.cos(a) }, p.stride, 0.7, side, true);
  }
  if (p.move?.kind === 'truck') me = truckPose(p, face, p.stride, side);
  if (party !== null) {
    const fr = frame({ x: p.x, y: p.y + 1.4, z: 0 }, { x: 0, y: -1 });
    me.pose = kickerPose(fr, time, 6, { made: true }, party, P.look?.celebration ?? 'pump');
    me.ball = { x: p.x + 2.6, y: p.y - 1.2, z: 0.34 };
    loose = true;
  } else if (p.result && !scored && over !== null) {
    me.pose = fallPose(p, face, over / 0.5, 0.96);
    const k = Math.min(1, over / 0.5);
    if (p.result.fumble) {
      me.ball = { x: p.x + side * (1 + over * 5 * Math.max(0.2, 1 - over / 2)), y: p.y + 2 + Math.min(2, over * 3), z: Math.max(0.34, 2.6 - over * 4 + Math.abs(Math.sin(over * 6)) * Math.max(0, 1.2 - over)) };
      loose = true;
    } else me.ball = { x: p.x + side * 0.8, y: p.y + 1.4 * k, z: 3.4 + (0.5 - 3.4) * k };
  }
  if (!p.carrying) {
    const qb = p.agents.find((a) => a.role === 'QB')!;
    me.ball = live ? { x: qb.x, y: qb.y - 0.6, z: 3.3 } : { x: p.s.startX, y: -0.4, z: 0.34 };
    me.yaw = 0;
  }
  figs.push({ id: 'me', pose: me.pose, kit: { ...P.teamKit, cleats: P.look?.cleats }, facing: party !== null ? 'toward' : 'away', number: P.number, name: P.name.split(' ').slice(-1)[0], bulk: 0.96, close: true });
  if (party !== null) for (const f of figs) f.close = true;
  return { figs, ball: me.ball, yaw: me.yaw, loose };
}

/** Two-point stance, hands on thighs. */
function agentReady(p: RunPlay, time: number) {
  return runPose(frame({ x: p.x, y: p.y, z: 0 }, { x: 0, y: 1 }), 0.96, 0.25 + Math.sin(time * 2) * 0.004, 0.3);
}

function sceneView(P: Props, p: RunPlay, time: number, phase: Phase, over: number | null, reduced: boolean, figs: SceneFigure[], ball: { x: number; y: number; z: number }, yaw: number, loose: boolean, focus: { x: number; y: number }): SceneView {
  const s = P.spot;
  const td = p.result?.end === 'td';
  const home = P.home ?? true;
  const open = p.carrying && p.y > 30;
  const mood = td ? (home ? { stand: 1, bounce: reduced ? 0 : 1 } : { stand: 0.2, bounce: 0 }) : { stand: open ? 0.95 : phase === 'run' ? 0.7 : 0.45, bounce: open && home && !reduced ? 0.5 : 0 };
  const goal = s.toGo >= s.yardsToGoal;
  return {
    setup: { level: s.level, distanceYd: s.yardsToGoal + 10, hash: 'M', windMph: 4, windToDeg: 60, weather: P.weather ?? 'clear' },
    kicker: { power: 50, accuracy: 50, composure: 50, windControl: 50, consistency: 50 },
    accent: P.accent,
    time,
    phase: 'result',
    aimX: 0,
    ball,
    ballSpin: 0,
    ballHeld: false,
    tracer: [],
    sinceContact: null,
    sinceLock: null,
    sinceDecide: null,
    made: null,
    slowBlend: 0,
    teamKit: P.teamKit,
    oppKit: P.oppKit,
    kickerNumber: P.number,
    home,
    reduced,
    kickerName: P.name,
    pressure: 0.3,
    celebrateT: td && over !== null ? over : null,
    board: P.board ?? ['ROAD TO THE NFL', 'RUNNING BACK'],
    boardFlash: td ? 'TOUCHDOWN!' : null,
    endzone: P.endzone ?? '',
    venue: P.venue ?? { time: 'night', dome: false, snowField: false },
    snapT: null,
    replay: false,
    run: { figs, focus, firstDownY: goal ? null : s.toGo * 3, ballYaw: yaw, ballLoose: loose, mood },
    kickoff: null,
    powerBand: null,
    lookBoost: 0,
    shake: 0,
    power: 0,
    powerLocked: null,
    accuracy: 0,
    accuracyLocked: null,
  };
}

/** A chevron on the turf at the lane. */
function drawLane(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, color: string, time: number) {
  const slide = (time * 1.6) % 1;
  for (let i = 0; i < 3; i++) {
    const oy = y - 5 + (i + slide) * 3.2;
    const pts = [
      [-1.9, 0], [0, 1.9], [1.9, 0], [1.9, 1], [0, 2.9], [-1.9, 1],
    ].map(([dx, dy]) => ({ x: x + dx, y: oy + dy, z: 0.08 }));
    const poly = cam.polygon(pts);
    if (poly.length < 3) continue;
    ctx.globalAlpha = 0.85 * Math.sin(Math.PI * Math.min(1, (i + slide) / 3));
    ctx.fillStyle = color;
    ctx.beginPath();
    poly.forEach((q, n) => (n ? ctx.lineTo(q.sx, q.sy) : ctx.moveTo(q.sx, q.sy)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export { NO_INPUT };
