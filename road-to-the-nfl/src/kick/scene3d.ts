// The 3D kick scene (three.js). World units are feet: x across the field, y downfield from the
// ball, z up, the same coordinates the physics and the 2D renderer use.
//
// Everything is built in code (no model or image files): the field is a painted texture, the
// stadium is a bowl of sloped stands with an instanced crowd, and players are jointed rigs driven
// by the same poses as the 2D figures.

import { Governor, TIERS, type Detail } from './detail';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CONFIG, type LevelKey } from '../config';
import { Rng } from '../sim/rng';
import type { Camera } from './camera';
import type { Kit, Pose } from './figures';
import { goalPlaneY, kickSpotX, windVectorFtS, type Vec3 } from './physics';
import { crowdMood, usesTee, type SceneFigure, type SceneView } from './render';

const V = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// Small caches

const lambert = new Map<string, THREE.MeshLambertMaterial>();
function mat(color: string): THREE.MeshLambertMaterial {
  let m = lambert.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color) });
    lambert.set(color, m);
  }
  return m;
}

/** Cloth colors in 3D: very dark kits are lifted a little so players stand out from the field and stands. */
const lifted = new Map<string, string>();
function cloth(color: string): THREE.MeshLambertMaterial {
  let c = lifted.get(color);
  if (!c) {
    const k = new THREE.Color(color);
    const hsl = k.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const floor = hsl.s > 0.25 ? 0.27 : 0.19;
    if (hsl.l < floor) k.setHSL(hsl.h, hsl.s, floor, THREE.SRGBColorSpace);
    c = `#${k.getHexString()}`;
    lifted.set(color, c);
  }
  return mat(c);
}

const numberTex = new Map<string, THREE.MeshLambertMaterial>();
function numberMat(num: string, name: string | undefined, color: string): THREE.MeshLambertMaterial {
  const key = `${num}|${name ?? ''}|${color}`;
  let m = numberTex.get(key);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (name) {
      g.font = '600 20px Oswald, Impact, sans-serif';
      g.fillText(name.toUpperCase(), 64, 18, 120);
    }
    g.font = `700 ${name ? 84 : 96}px Oswald, Impact, sans-serif`;
    g.fillText(num, 64, name ? 78 : 68, 120);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false });
    numberTex.set(key, m);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Player rig

const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 14, 10);
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
const ROUND_BOX = new RoundedBoxGeometry(1, 1, 1, 3, 0.22);
const TAPER = new THREE.CylinderGeometry(0.76, 1.06, 1, 10); // limbs narrow toward the far joint
const SKIN = '#6b4632';

function limb(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, d.divideScalar(len));
  mesh.scale.set(radius, len, radius);
}

class Rig {
  readonly group = new THREE.Group();
  private part: Record<string, THREE.Mesh> = {};
  private close: THREE.Mesh[] = []; // small parts only worth drawing on a close-up
  private basis = new THREE.Matrix4();

  constructor() {
    const add = (name: string, geo: THREE.BufferGeometry, shadow = true) => {
      const m = new THREE.Mesh(geo, mat('#888888'));
      m.castShadow = shadow;
      this.part[name] = m;
      this.group.add(m);
      return m;
    };
    for (const s of ['L', 'R']) {
      add(`thigh${s}`, TAPER);
      add(`shin${s}`, TAPER);
      add(`foot${s}`, ROUND_BOX, false);
      add(`upper${s}`, TAPER);
      add(`fore${s}`, TAPER, false);
      add(`hand${s}`, UNIT_SPHERE, false);
    }
    const torso = add('torso', ROUND_BOX);
    add('pads', ROUND_BOX);
    add('helmet', UNIT_SPHERE);
    add('stripe', UNIT_BOX, false);
    add('mask', UNIT_BOX, false);
    for (const n of ['kneeL', 'kneeR', 'elbowL', 'elbowR', 'face']) this.close.push(add(n, UNIT_SPHERE, false));
    for (const n of ['neck', 'cuffL', 'cuffR', 'bandL', 'bandR']) this.close.push(add(n, UNIT_CYL, false));
    for (const n of ['belt', 'bar1', 'bar2', 'bar3', 'bar4']) this.close.push(add(n, n === 'belt' ? ROUND_BOX : UNIT_BOX, false));
    // Numbers ride on the torso, back and front.
    const back = new THREE.Mesh(UNIT_PLANE, mat('#ffffff'));
    back.position.set(0, -0.02, 0.52);
    back.scale.set(0.82, 0.8, 1);
    const front = new THREE.Mesh(UNIT_PLANE, mat('#ffffff'));
    front.position.set(0, -0.02, -0.52);
    front.rotation.y = Math.PI;
    front.scale.set(0.7, 0.62, 1);
    torso.add(back, front);
    this.part.numBack = back;
    this.part.numFront = front;
  }

  update(fig: SceneFigure, close: boolean) {
    for (const m of this.close) m.visible = close;
    const p: Pose = fig.pose;
    const k: Kit = fig.kit;
    const b = fig.bulk;
    const P = this.part;
    const lSh = V(p.lSh), rSh = V(p.rSh), lHip = V(p.lHip), rHip = V(p.rHip);
    const shMid = lSh.clone().add(rSh).multiplyScalar(0.5);
    const hipMid = lHip.clone().add(rHip).multiplyScalar(0.5);

    // Legs
    for (const [s, hip, knee, foot] of [['L', lHip, V(p.lKnee), V(p.lFoot)], ['R', rHip, V(p.rKnee), V(p.rFoot)]] as const) {
      P[`thigh${s}`].material = cloth(k.pants);
      limb(P[`thigh${s}`], hip, knee, 0.33 * b);
      P[`shin${s}`].material = cloth(k.socks);
      limb(P[`shin${s}`], knee, foot.clone().setZ(foot.z + 0.2), 0.24 * b);
      if (close) {
        P[`knee${s}`].material = cloth(k.pants);
        P[`knee${s}`].position.copy(knee);
        P[`knee${s}`].scale.setScalar(0.3 * b);
        // A stripe around the sock
        const ankle = foot.clone().setZ(foot.z + 0.2);
        P[`band${s}`].material = mat(k.trim);
        limb(P[`band${s}`], knee.clone().lerp(ankle, 0.42), knee.clone().lerp(ankle, 0.52), 0.25 * b);
      }
      const f = P[`foot${s}`];
      f.material = mat(k.cleats ?? '#0c0c0e');
      f.position.copy(foot).setZ(foot.z + 0.15);
      f.scale.set(0.36, 0.85, 0.3);
    }

    // Torso frame: X across the shoulders, Y up the spine, Z out of the back.
    const x = rSh.clone().sub(lSh);
    const width = x.length();
    x.normalize();
    const up = shMid.clone().sub(hipMid);
    const height = up.length();
    up.normalize();
    const z = x.clone().cross(up).normalize();
    const yFix = z.clone().cross(x).normalize();
    this.basis.makeBasis(x, yFix, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(this.basis);

    P.torso.material = cloth(k.jersey);
    P.torso.position.copy(hipMid).addScaledVector(yFix, height * 0.5);
    P.torso.quaternion.copy(q);
    P.torso.scale.set(width * 0.86, height * 1.04, 0.95 * b);
    P.pads.material = cloth(k.jersey);
    P.pads.position.copy(shMid).addScaledVector(yFix, -0.22);
    P.pads.quaternion.copy(q);
    P.pads.scale.set(width * 1.12 + 0.42, 0.62, 1.16 * b);

    P.numBack.material = numberMat(fig.number, fig.name, k.trim);
    P.numFront.material = numberMat(fig.number, undefined, k.trim);

    // Arms
    for (const [s, sh, hand, bent] of [['L', lSh, V(p.lHand), p.lElbow], ['R', rSh, V(p.rHand), p.rElbow]] as const) {
      const elbow = bent ? V(bent) : sh.clone().add(hand).multiplyScalar(0.5).addScaledVector(z, 0.25);
      P[`upper${s}`].material = cloth(k.jersey);
      limb(P[`upper${s}`], sh, elbow, 0.24 * b);
      P[`fore${s}`].material = mat(SKIN);
      limb(P[`fore${s}`], elbow, hand, 0.17 * b);
      if (close) {
        P[`elbow${s}`].material = mat(SKIN);
        P[`elbow${s}`].position.copy(elbow);
        P[`elbow${s}`].scale.setScalar(0.2 * b);
        // Sleeve cuff in the trim color
        P[`cuff${s}`].material = mat(k.trim);
        limb(P[`cuff${s}`], sh.clone().lerp(elbow, 0.62), sh.clone().lerp(elbow, 0.76), 0.25 * b);
      }
      P[`hand${s}`].material = mat('#e8e6df');
      P[`hand${s}`].position.copy(hand);
      P[`hand${s}`].scale.setScalar(0.2);
    }

    // Helmet, centre stripe and facemask
    const head = V(p.head);
    P.helmet.material = cloth(k.helmet);
    P.helmet.position.copy(head);
    P.helmet.scale.set(0.5, 0.56, 0.52);
    P.helmet.quaternion.copy(q);
    P.stripe.material = mat(k.trim);
    P.stripe.position.copy(head).addScaledVector(yFix, 0.12);
    P.stripe.quaternion.copy(q);
    P.stripe.scale.set(0.11, 0.84, 1.07);
    P.mask.material = mat('#b9bcc4');
    P.mask.position.copy(head).addScaledVector(z, -0.4).addScaledVector(yFix, -0.14);
    P.mask.quaternion.copy(q);
    P.mask.scale.set(0.56, 0.3, 0.36);
    P.mask.visible = !close;
    if (close) {
      P.neck.material = mat(SKIN);
      limb(P.neck, shMid.clone().addScaledVector(yFix, -0.1), head.clone().addScaledVector(yFix, -0.2), 0.24);
      P.face.material = mat(SKIN);
      P.face.position.copy(head).addScaledVector(z, -0.16).addScaledVector(yFix, -0.12);
      P.face.quaternion.copy(q);
      P.face.scale.set(0.37, 0.36, 0.42);
      P.belt.material = mat(k.trim);
      P.belt.position.copy(hipMid).addScaledVector(yFix, 0.02);
      P.belt.quaternion.copy(q);
      P.belt.scale.set(width * 0.84, 0.17, 0.98 * b);
      // Facemask: three bars across and one down
      for (const [n, dy, w, h] of [['bar1', -0.06, 0.74, 0.05], ['bar2', -0.22, 0.7, 0.05], ['bar3', -0.38, 0.54, 0.05], ['bar4', -0.22, 0.05, 0.36]] as const) {
        P[n].material = mat('#c9ccd4');
        P[n].position.copy(head).addScaledVector(z, -0.62).addScaledVector(yFix, dy);
        P[n].quaternion.copy(q);
        P[n].scale.set(w, h, 0.06);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// The painted field

const FIELD_W = 240; // feet across, with aprons
const FIELD_L = 440; // feet long: both end zones plus 40 ft past each end line
const FIELD_TOP = 70; // field-y of the texture's far edge (the far goal line is field-y 0)

function paintField(level: LevelKey, accent: string, endzone: string, snow: boolean, maxSize: number): THREE.CanvasTexture {
  const W = Math.min(2048, maxSize);
  const H = Math.min(4096, maxSize);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const X = (x: number) => ((x + FIELD_W / 2) / FIELD_W) * W;
  const Yp = (fy: number) => ((FIELD_TOP - fy) / FIELD_L) * H;
  const rect = (x0: number, x1: number, fy0: number, fy1: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(X(x0), Yp(Math.max(fy0, fy1)), X(x1) - X(x0), Math.abs(Yp(fy0) - Yp(fy1)));
  };
  const hline = (x0: number, x1: number, fy: number, thickFt: number) => {
    const t = Math.max(2.5, (thickFt / FIELD_L) * H);
    g.fillRect(X(x0), Yp(fy) - t / 2, X(x1) - X(x0), t);
  };
  rect(-120, 120, -370, 70, '#1c3a1f');
  rect(-86, 86, -336, 36, '#2b6a2f');
  for (let i = 0; i < 20; i++) rect(-80, 80, -15 * (i + 1), -15 * i, i % 2 === 0 ? '#2f7a33' : '#296b2d');
  for (const [a, b] of [[0, 30], [-330, -300]]) {
    rect(-80, 80, a, b, '#2a6d2e');
    g.globalAlpha = 0.55;
    rect(-80, 80, a, b, accent);
    g.globalAlpha = 1;
  }
  if (snow) {
    g.globalAlpha = 0.66;
    rect(-86, 86, -336, 36, '#e8eef4');
    g.globalAlpha = 1;
  }
  const white = '#f4f7f4';
  g.fillStyle = white;
  // Border, end lines, goal lines, yard lines
  rect(80, 86, -336, 36, white);
  rect(-86, -80, -336, 36, white);
  rect(-86, 86, 30, 36, white);
  rect(-86, 86, -336, -330, white);
  g.fillStyle = white;
  hline(-80, 80, 0, 0.67);
  hline(-80, 80, -300, 0.67);
  for (let fy = -15; fy > -300; fy -= 15) hline(-80, 80, fy, 0.34);
  // Hash marks every yard
  const hx = CONFIG.levels[level].hashWidthFt / 2;
  for (let fy = -3; fy > -300; fy -= 3) {
    if (fy % 15 === 0) continue;
    for (const s of [-1, 1]) {
      hline(s > 0 ? hx : -hx - 2, s > 0 ? hx + 2 : -hx, fy, 0.34);
      hline(s > 0 ? 77 : -79, s > 0 ? 79 : -77, fy, 0.34);
    }
  }
  // Yard numbers face the nearer sideline
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const numPx = (6.5 / FIELD_L) * H;
  for (let k = 10; k <= 90; k += 10) {
    const label = String(k <= 50 ? k : 100 - k);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(X(s * 44), Yp(-3 * k));
      g.rotate((s < 0 ? 1 : -1) * (Math.PI / 2));
      g.scale((W / FIELD_W) / (H / FIELD_L), 1);
      g.font = `700 ${numPx}px Oswald, Impact, sans-serif`;
      g.fillStyle = white;
      g.fillText(label.split('').join(' '), 0, 0);
      g.restore();
    }
  }
  // End zone lettering (far end reads from the kicker's side; near end from the other)
  const ezPx = (17 / FIELD_L) * H;
  for (const [fy, rot] of [[15, 0], [-315, Math.PI]] as const) {
    g.save();
    g.translate(X(0), Yp(fy));
    g.rotate(rot);
    g.font = `700 ${ezPx}px Oswald, Impact, sans-serif`;
    g.lineWidth = ezPx * 0.07;
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.fillStyle = white;
    const maxW = X(70) - X(-70);
    g.strokeText(endzone, 0, 0, maxW);
    g.fillText(endzone, 0, 0, maxW);
    g.restore();
  }
  // Midfield mark
  g.save();
  g.translate(X(0), Yp(-150));
  g.beginPath();
  g.ellipse(0, 0, (13 / FIELD_W) * W, (13 / FIELD_L) * H, 0, 0, Math.PI * 2);
  g.globalAlpha = 0.8;
  g.fillStyle = accent;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 4;
  g.strokeStyle = white;
  g.stroke();
  g.font = `700 ${(15 / FIELD_L) * H}px Oswald, Impact, sans-serif`;
  g.fillStyle = white;
  g.fillText(endzone.charAt(0), 0, (1 / FIELD_L) * H);
  g.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Scene

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,235,1)');
  gr.addColorStop(0.15, 'rgba(255,245,220,0.55)');
  gr.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function skyTexture(kind: 'night' | 'day' | 'dome'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  if (kind === 'day') {
    gr.addColorStop(0, '#2f6bc2');
    gr.addColorStop(0.55, '#86b0e3');
    gr.addColorStop(1, '#cfe0f2');
  } else if (kind === 'dome') {
    gr.addColorStop(0, '#0b0d12');
    gr.addColorStop(1, '#20252f');
  } else {
    gr.addColorStop(0, '#03050d');
    gr.addColorStop(0.5, '#0a1330');
    gr.addColorStop(1, '#1a2750');
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let instance: Scene3D | null | undefined;

export class Scene3D {
  /** One shared scene for the whole app. Null when the browser cannot do WebGL. */
  static get(): Scene3D | null {
    if (instance === undefined) {
      try {
        instance = new Scene3D();
      } catch {
        instance = null;
      }
    }
    return instance;
  }

  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(40, 1, 1, 5000);
  private world = new THREE.Group(); // field coordinates: origin on the far goal line
  private worldKey = '';
  private hemi = new THREE.HemisphereLight(0xffffff, 0x223322, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private rim = new THREE.DirectionalLight(0xdfe8ff, 1.1); // edge light from the far side, no shadows
  private rigs = new Map<string, Rig>();
  private ball: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private tee = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.16), mat('#17181c'));
  private los: THREE.Mesh;
  private firstDown: THREE.Mesh;
  private flags: THREE.Mesh[] = [];
  private flagTops: THREE.Vector3[] = [];
  private flashes: THREE.Points | null = null;
  private fanSpots: THREE.Vector3[] = [];
  private crowd: THREE.InstancedMesh | null = null;
  private fanSeed: number[] = [];
  private crowdKey = '';
  private board: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; text: string } | null = null;
  private rng = new Rng(5);
  private governor = new Governor();
  private detail: Detail = 'auto';
  private applied = -1;
  private lastFrame = 0;

  private constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'scene-gl';
    this.cam.up.set(0, 0, 1);
    this.scene.add(this.world, this.hemi, this.sun, this.sun.target, this.rim, this.rim.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -75;
    sc.right = 75;
    sc.top = 75;
    sc.bottom = -75;
    sc.near = 10;
    sc.far = 900;
    this.sun.shadow.bias = -0.0015;

    // Ball: a prolate spheroid with stripes
    const bc = document.createElement('canvas');
    bc.width = 64;
    bc.height = 64;
    const g = bc.getContext('2d')!;
    g.fillStyle = '#7a3d1c';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#f1efe8';
    g.fillRect(0, 9, 64, 5);
    g.fillRect(0, 50, 64, 5);
    g.fillRect(29, 22, 6, 20);
    const bt = new THREE.CanvasTexture(bc);
    bt.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshLambertMaterial({ map: bt }));
    this.ball.scale.set(0.34, 0.58, 0.34);
    this.ball.castShadow = true;
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.los = new THREE.Mesh(new THREE.PlaneGeometry(160, 0.8), new THREE.MeshBasicMaterial({ color: 0x3c8cff, transparent: true, opacity: 0.85, depthWrite: false }));
    this.firstDown = new THREE.Mesh(new THREE.PlaneGeometry(160, 0.8), new THREE.MeshBasicMaterial({ color: 0xffd640, transparent: true, opacity: 0.9, depthWrite: false }));
    this.firstDown.visible = false;
    this.scene.add(this.ball, this.ballShadow, this.los, this.firstDown, this.tee);
  }

  setDetail(d: Detail) {
    this.detail = d;
  }

  private get tierNo() {
    return this.detail === 'high' ? 0 : this.detail === 'saver' ? TIERS.length - 1 : this.governor.tier;
  }

  /** Sharpest pixel ratio worth using for the overlay on top of the scene. */
  get overlayDpr() {
    return Math.max(1.5, TIERS[this.tierNo].dpr);
  }

  private applyTier() {
    const now = performance.now();
    if (this.detail === 'auto' && this.lastFrame) this.governor.frame(now - this.lastFrame);
    this.lastFrame = now;
    if (this.applied === this.tierNo) return;
    this.applied = this.tierNo;
    this.canvas.dataset.tier = String(this.applied);
    const size = TIERS[this.applied].shadow;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.thinCrowd();
  }

  private thinCrowd() {
    if (this.crowd) this.crowd.count = Math.floor(this.fanSpots.length * TIERS[this.tierNo].crowd);
    this.crowdKey = '';
  }

  attach(parent: HTMLElement) {
    if (this.canvas.parentElement !== parent) parent.insertBefore(this.canvas, parent.firstChild);
  }

  // -------------------------------------------------------------------------
  // Static world: rebuilt only when the venue changes

  private buildWorld(v: SceneView) {
    const level = v.setup.level;
    const wx = v.venue.dome ? 'clear' : v.setup.weather ?? 'clear';
    const key = `${level}|${v.endzone}|${v.accent}|${v.venue.time}|${v.venue.dome}|${v.venue.snowField}|${wx}`;
    if (key === this.worldKey) return;
    this.worldKey = key;
    this.world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && m.geometry !== UNIT_BOX && m.geometry !== UNIT_CYL && m.geometry !== UNIT_SPHERE && m.geometry !== UNIT_PLANE && m.geometry !== ROUND_BOX && m.geometry !== TAPER) m.geometry.dispose();
      const mm = m.material as THREE.Material & { map?: THREE.Texture };
      if (mm && mm.map && mm.userData.own) {
        mm.map.dispose();
        mm.dispose();
      }
    });
    this.world.clear();
    this.flags = [];
    this.flagTops = [];
    this.fanSpots = [];
    this.board = null;

    const st = CONFIG.stadium[level];
    const H = st.height;
    const D = st.depth;
    const day = v.venue.time === 'day' && !v.venue.dome;
    const dome = v.venue.dome;
    const W = this.world;
    const own = <T extends THREE.Material>(m: T): T => {
      m.userData.own = true;
      return m;
    };

    // Sky and light
    if (this.scene.background instanceof THREE.Texture) this.scene.background.dispose();
    this.scene.background = skyTexture(dome ? 'dome' : day ? 'day' : 'night');
    // Fog thickens in rain and snow so the far stands fade into the weather.
    const thick = wx === 'snow' ? [140, 900] : wx === 'rain' ? [220, 1300] : [600, 3200];
    const fogColor = wx === 'snow' ? (day ? 0xd8dee8 : 0x2a3346) : wx === 'rain' ? (day ? 0x8e9aab : 0x101827) : day ? 0xb9cfe8 : 0x0a1330;
    this.scene.fog = dome ? null : new THREE.Fog(fogColor, thick[0], thick[1]);
    if (day) {
      this.hemi.color.set(0xdfeaff);
      this.hemi.groundColor.set(0x4a6a3a);
      this.hemi.intensity = 2.0;
      this.sun.color.set(0xfff3dd);
      this.sun.intensity = 3.2;
    } else if (dome) {
      this.hemi.color.set(0xf2f4ff);
      this.hemi.groundColor.set(0x3a4a3a);
      this.hemi.intensity = 2.4;
      this.sun.color.set(0xffffff);
      this.sun.intensity = 1.6;
    } else {
      this.hemi.color.set(0xbccdff);
      this.hemi.groundColor.set(0x1c2c1c);
      this.hemi.intensity = 1.8;
      this.sun.color.set(0xfff1d8);
      this.sun.intensity = 2.6;
    }

    // Ground and field
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(day ? '#3a4a36' : '#11181a'));
    ground.position.set(0, -150, -0.08);
    W.add(ground);
    const tex = paintField(level, v.accent, v.endzone, v.venue.snowField, this.renderer.capabilities.maxTextureSize);
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const field = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W, FIELD_L), own(new THREE.MeshLambertMaterial({ map: tex })));
    field.position.set(0, FIELD_TOP - FIELD_L / 2, 0);
    field.receiveShadow = true;
    W.add(field);

    // Stands: a bowl of four sloped slabs with a back wall, and a crowd on top
    const standMat = mat(day ? '#566078' : '#141a2b');
    const wallMat = mat(day ? '#3d4658' : '#0a0e18');
    const fans: { pos: THREE.Vector3 }[] = [];
    const r = new Rng(4242);
    const slab = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, density: number) => {
      // a,b = inner edge (low), d,c = outer edge (high)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z], 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, standMat);
      (m.material as THREE.Material).side = THREE.DoubleSide;
      W.add(m);
      // back wall down to the ground
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute([d.x, d.y, d.z, c.x, c.y, c.z, c.x, c.y, 0, d.x, d.y, d.z, c.x, c.y, 0, d.x, d.y, 0], 3));
      wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, wallMat);
      (wm.material as THREE.Material).side = THREE.DoubleSide;
      W.add(wm);
      const area = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(d.x - a.x, d.y - a.y, d.z - a.z);
      const n = Math.round((area / 17) * density);
      for (let i = 0; i < n; i++) {
        const u = r.next();
        const t = r.next();
        const lo = new THREE.Vector3(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
        const hi = new THREE.Vector3(d.x + (c.x - d.x) * u, d.y + (c.y - d.y) * u, d.z + (c.z - d.z) * u);
        fans.push({ pos: lo.lerp(hi, t).add(new THREE.Vector3(0, 0, 1.6)) });
      }
    };
    const sideD = D * st.sides;
    const sideH = Math.max(8, H * st.sides);
    const xIn = 128;
    const yFar = 78;
    const yNear = -378;
    let rim = H; // top of the stands, where the light banks sit
    if (level === 'hs') {
      // Small-town Friday night: aluminum bleachers on the sidelines only, a press box, a track,
      // a chain-link fence and trees past the end zone.
      const alu = mat(day ? '#b9c0cc' : '#4a5160');
      const track = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W + 70, FIELD_L + 60), mat(day ? '#9a4a3a' : '#3a1f1c'));
      track.position.set(0, FIELD_TOP - FIELD_L / 2, -0.04);
      W.add(track);
      const bleacher = (side: number, y0: number, y1: number, depth: number, height: number, density: number) => {
        const x0 = side * 150;
        const x1 = side * (150 + depth);
        slab({ x: x0, y: side > 0 ? y1 : y0, z: 2 }, { x: x0, y: side > 0 ? y0 : y1, z: 2 }, { x: x1, y: side > 0 ? y0 : y1, z: height }, { x: x1, y: side > 0 ? y1 : y0, z: height }, density);
        // Bench rows catch the light
        for (let i = 1; i <= 6; i++) {
          const row = new THREE.Mesh(UNIT_BOX, alu);
          row.scale.set(1.2, y1 - y0, 0.5);
          row.position.set(x0 + ((x1 - x0) * i) / 7, (y0 + y1) / 2, 2 + ((height - 2) * i) / 7 + 0.3);
          W.add(row);
        }
        const rail = new THREE.Mesh(UNIT_BOX, alu);
        rail.scale.set(0.5, y1 - y0, 4);
        rail.position.set(x1, (y0 + y1) / 2, height + 2);
        W.add(rail);
      };
      bleacher(-1, -280, -20, 44, 20, 0.55); // home side
      bleacher(1, -240, -60, 30, 13, 0.35); // visitors
      // Press box on top of the home bleachers
      const press = new THREE.Mesh(UNIT_BOX, mat(day ? '#e8e2d4' : '#2c2a26'));
      press.scale.set(16, 70, 12);
      press.position.set(-188, -150, 26);
      W.add(press);
      const glass = new THREE.Mesh(UNIT_BOX, own(new THREE.MeshBasicMaterial({ color: day ? 0x3a5068 : 0xffe9a8 })));
      glass.scale.set(0.4, 62, 4.5);
      glass.position.set(-179.9, -150, 27.5);
      const trim = new THREE.Mesh(UNIT_BOX, mat(v.accent));
      trim.scale.set(17, 71, 1.6);
      trim.position.set(-188, -150, 32.6);
      W.add(glass, trim);
      // Fence behind each end zone
      const fenceMat = own(new THREE.MeshBasicMaterial({ color: day ? 0x6b7380 : 0x30343d, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
      for (const fy of [yFar - 4, yNear + 6]) {
        const fence = new THREE.Mesh(new THREE.PlaneGeometry(300, 7), fenceMat);
        fence.rotation.x = Math.PI / 2;
        fence.position.set(0, fy, 3.5);
        W.add(fence);
        for (let x = -150; x <= 150; x += 25) {
          const p = new THREE.Mesh(UNIT_BOX, mat('#5a606b'));
          p.scale.set(0.5, 0.5, 7.5);
          p.position.set(x, fy, 3.75);
          W.add(p);
        }
      }
      // A tree line past the far end
      const leaf = mat(day ? '#2f4a2a' : '#0b130e');
      for (let i = 0; i < 46; i++) {
        const tree = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), leaf);
        const th = 40 + r.next() * 40;
        tree.scale.set(10 + r.next() * 8, th, 10 + r.next() * 8);
        tree.rotation.x = Math.PI / 2;
        tree.position.set(-420 + (i / 45) * 840 + r.next() * 12, yFar + 170 + r.next() * 140, th / 2);
        W.add(tree);
      }
      rim = 30;
    } else {
      slab({ x: -xIn, y: yFar, z: 3 }, { x: xIn, y: yFar, z: 3 }, { x: xIn, y: yFar + D, z: H }, { x: -xIn, y: yFar + D, z: H }, st.crowd);
      slab({ x: xIn, y: yNear, z: 3 }, { x: -xIn, y: yNear, z: 3 }, { x: -xIn, y: yNear - D, z: H }, { x: xIn, y: yNear - D, z: H }, st.crowd);
      for (const s of [-1, 1]) {
        slab({ x: s * xIn, y: s > 0 ? yFar + D : yNear - D, z: 3 }, { x: s * xIn, y: s > 0 ? yNear - D : yFar + D, z: 3 }, { x: s * (xIn + sideD), y: s > 0 ? yNear - D : yFar + D, z: sideH }, { x: s * (xIn + sideD), y: s > 0 ? yFar + D : yNear - D, z: sideH }, st.crowd);
      }
      // A ribbon board in team colors along the front of the stands
      const ribbon = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(v.accent).multiplyScalar(day ? 0.85 : 1.1) }));
      const rb = new THREE.Mesh(UNIT_BOX, ribbon);
      rb.scale.set(xIn * 2, 0.6, 3);
      rb.position.set(0, yFar - 0.4, 3);
      W.add(rb);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(UNIT_BOX, ribbon);
        side.scale.set(0.6, yFar - yNear, 3);
        side.position.set(sx * (xIn - 0.4), (yFar + yNear) / 2, 3);
        W.add(side);
      }
      if (level === 'nfl') {
        // Upper deck over a lit suite level, all the way around three sides
        const gap = 12;
        const UD = 120;
        const UH = 78;
        const z0 = H + gap + 6;
        slab({ x: -xIn - sideD, y: yFar + D + 6, z: z0 }, { x: xIn + sideD, y: yFar + D + 6, z: z0 }, { x: xIn + sideD, y: yFar + D + UD, z: z0 + UH }, { x: -xIn - sideD, y: yFar + D + UD, z: z0 + UH }, 0.85);
        for (const sx of [-1, 1]) {
          const xa = sx * (xIn + sideD + 6);
          const xb = sx * (xIn + sideD + UD);
          slab({ x: xa, y: sx > 0 ? yFar + D : yNear - D, z: z0 }, { x: xa, y: sx > 0 ? yNear - D : yFar + D, z: z0 }, { x: xb, y: sx > 0 ? yNear - D : yFar + D, z: z0 + UH }, { x: xb, y: sx > 0 ? yFar + D : yNear - D, z: z0 + UH }, 0.85);
        }
        const suiteMat = own(new THREE.MeshBasicMaterial({ color: day ? 0x2b3a4f : 0xffd98a }));
        const fascia = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(v.accent) }));
        const band = (x: number, y: number, sx: number, sy: number) => {
          const suite = new THREE.Mesh(UNIT_BOX, suiteMat);
          suite.scale.set(sx, sy, gap - 2);
          suite.position.set(x, y, H + gap / 2 + 1);
          const f = new THREE.Mesh(UNIT_BOX, fascia);
          f.scale.set(sx, sy, 3.5);
          f.position.set(x, y, z0 - 1);
          W.add(suite, f);
        };
        band(0, yFar + D + 4, (xIn + sideD) * 2, 2);
        for (const sx of [-1, 1]) band(sx * (xIn + sideD + 4), (yFar + yNear) / 2, 2, yFar - yNear + 2 * D);
        rim = z0 + UH;
      }
    }
    // Crowd
    const palette = ['#9aa0b0', '#2f3954', v.accent, '#6b7389', '#454f6a', '#c9ccd6', v.accent, '#7d6a5a'].map((c) => new THREE.Color(c));
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1.0, 2.3), own(new THREE.MeshLambertMaterial()), fans.length);
    const m4 = new THREE.Matrix4();
    // Shuffled, so drawing only the first part of the list thins the crowd evenly.
    for (let i = fans.length - 1; i > 0; i--) {
      const j = r.int(0, i);
      [fans[i], fans[j]] = [fans[j], fans[i]];
    }
    fans.forEach((f, i) => {
      m4.setPosition(f.pos);
      crowd.setMatrixAt(i, m4);
      crowd.setColorAt(i, palette[r.int(0, palette.length - 1)]);
    });
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    W.add(crowd);
    this.crowd = crowd;
    this.crowdKey = '';
    this.fanSpots = fans.map((f) => f.pos);
    this.fanSeed = fans.map(() => r.next());
    this.thinCrowd();
    // Camera flashes in the crowd
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(80 * 3), 3));
    this.flashes = new THREE.Points(fg, own(new THREE.PointsMaterial({ color: 0xffffff, size: 4, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false })));
    this.flashes.frustumCulled = false;
    W.add(this.flashes);

    // Light towers (poles on their own at a high school; on the rim at bigger venues)
    const glow = glowTexture();
    const towers: Vec3[] =
      st.lights <= 2
        ? [
            { x: -215, y: -40, z: 85 },
            { x: 200, y: -40, z: 85 },
            { x: -215, y: -260, z: 85 },
            { x: 200, y: -260, z: 85 },
          ]
        : [
            { x: -(xIn + sideD * 0.7), y: yFar + D, z: rim + 45 },
            { x: xIn + sideD * 0.7, y: yFar + D, z: rim + 45 },
            { x: -(xIn + sideD * 0.7), y: yNear - D, z: rim + 45 },
            { x: xIn + sideD * 0.7, y: yNear - D, z: rim + 45 },
          ];
    for (const t of towers) {
      const pole = new THREE.Mesh(UNIT_BOX, mat('#2a2f3a'));
      pole.scale.set(3, 3, t.z);
      pole.position.set(t.x, t.y, t.z / 2);
      W.add(pole);
      const bank = new THREE.Mesh(UNIT_BOX, own(new THREE.MeshBasicMaterial({ color: day ? 0xd9dde6 : 0xfffdf3 })));
      bank.scale.set(36, 4, 13);
      bank.position.set(t.x, t.y, t.z + 4);
      bank.rotation.set(0, 0, Math.atan2(-150 - t.y, -t.x) - Math.PI / 2);
      W.add(bank);
      if (!day && !dome) {
        const sp = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 })));
        sp.scale.set(150, 150, 1);
        sp.position.set(t.x, t.y, t.z + 4);
        W.add(sp);
      }
    }
    if (dome) {
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), own(new THREE.MeshBasicMaterial({ color: 0x1b2029, side: THREE.DoubleSide })));
      roof.position.set(0, -150, rim + 40);
      W.add(roof);
      for (let i = -3; i <= 3; i++) {
        const strip = new THREE.Mesh(UNIT_BOX, own(new THREE.MeshBasicMaterial({ color: 0xfffaf0 })));
        strip.scale.set(4, 520, 1);
        strip.position.set(i * 70, -150, rim + 38);
        W.add(strip);
      }
    }

    // Goalposts at the back of the far end zone
    const half = CONFIG.levels[level].uprightWidthFt / 2;
    const upH = CONFIG.levels[level].uprightHeightFt;
    const yellow = own(new THREE.MeshLambertMaterial({ color: 0xf7d93c, emissive: 0x9a8214 }));
    const post = (a: Vec3, b: Vec3, rad: number, material: THREE.Material) => {
      const m = new THREE.Mesh(UNIT_CYL, material);
      limb(m, V(a), V(b), rad);
      m.castShadow = true;
      W.add(m);
    };
    post({ x: 0, y: 36, z: 0 }, { x: 0, y: 36, z: 6 }, 0.9, mat(v.accent));
    post({ x: 0, y: 36, z: 6 }, { x: 0, y: 36, z: 9 }, 0.4, yellow);
    post({ x: 0, y: 36, z: 9 }, { x: 0, y: 30, z: 10 }, 0.4, yellow);
    post({ x: -half, y: 30, z: 10 }, { x: half, y: 30, z: 10 }, 0.34, yellow);
    for (const s of [-1, 1]) {
      post({ x: s * half, y: 30, z: 10 }, { x: s * half, y: 30, z: 10 + upH }, 0.3, yellow);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), own(new THREE.MeshBasicMaterial({ color: 0xff5a1f, side: THREE.DoubleSide })));
      flag.geometry.translate(2.1, 0, 0);
      W.add(flag);
      this.flags.push(flag);
      this.flagTops.push(new THREE.Vector3(s * half, 30, 10 + upH - 0.5));
    }

    // Video board
    const hs = st.lights <= 2;
    const bw = hs ? 40 : H > 100 ? 96 : 72;
    const bh = hs ? 14 : H > 100 ? 26 : 20;
    // Keep the board clear of the uprights: off to one side at a high school, high in the stands elsewhere.
    const bx = hs ? -78 : 0;
    const by = hs ? 70 : yFar + D * 0.62;
    const bz = hs ? 16 : 3 + (H - 3) * 0.62 + 3;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round((1024 * bh) / bw);
    const btex = new THREE.CanvasTexture(canvas);
    btex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), own(new THREE.MeshBasicMaterial({ map: btex })));
    screen.rotation.x = Math.PI / 2;
    screen.position.set(bx, by, bz + bh / 2);
    const frameBox = new THREE.Mesh(UNIT_BOX, mat('#05070d'));
    frameBox.scale.set(bw + 3, 2, bh + 3);
    frameBox.position.set(bx, by + 1.2, bz + bh / 2);
    W.add(frameBox, screen);
    if (hs) {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(UNIT_BOX, mat('#2a2f3a'));
        leg.scale.set(1.2, 1.2, bz);
        leg.position.set(bx + s * bw * 0.35, by + 1.2, bz / 2);
        W.add(leg);
      }
    }
    this.board = { mesh: screen, canvas, tex: btex, text: '' };
  }

  private paintBoard(v: SceneView) {
    const b = this.board;
    if (!b) return;
    const on = Math.floor(v.time * 4) % 2 === 0;
    const text = v.boardFlash ? `F|${v.boardFlash}|${on}` : `${v.board[0]}|${v.board[1]}`;
    if (text === b.text) return;
    b.text = text;
    const g = b.canvas.getContext('2d')!;
    const { width: w, height: h } = b.canvas;
    g.fillStyle = '#05070d';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = v.accent;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (v.boardFlash) {
      g.fillStyle = on ? v.accent : '#ffffff';
      g.font = `700 ${h * 0.56}px Oswald, Impact, sans-serif`;
      g.fillText(v.boardFlash, w / 2, h * 0.53, w - 60);
    } else {
      g.fillStyle = '#ffffff';
      g.font = `700 ${h * 0.4}px Oswald, Impact, sans-serif`;
      g.fillText(v.board[0], w / 2, h * 0.29, w - 60);
      g.fillStyle = v.accent;
      g.font = `700 ${h * 0.36}px Oswald, Impact, sans-serif`;
      g.fillText(v.board[1], w / 2, h * 0.72, w - 60);
    }
    b.tex.needsUpdate = true;
  }

  // -------------------------------------------------------------------------

  render(v: SceneView, cam: Camera, w: number, h: number, figs: SceneFigure[]) {
    this.applyTier();
    const dpr = Math.min(window.devicePixelRatio || 1, TIERS[this.tierNo].dpr);
    if (this.renderer.getPixelRatio() !== dpr) this.renderer.setPixelRatio(dpr);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);

    this.buildWorld(v);
    const planeY = goalPlaneY(v.setup.distanceYd);
    const goalLine = planeY - CONFIG.field.endZoneDepthFt;
    this.world.position.set(0, goalLine, 0);
    this.paintBoard(v);

    // Camera: match the gameplay camera exactly so aiming and overlays line up.
    this.cam.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
    this.cam.lookAt(cam.target.x, cam.target.y, cam.target.z);
    this.cam.fov = (2 * Math.atan(h / (2 * cam.f)) * 180) / Math.PI;
    this.cam.aspect = w / h;
    this.cam.setViewOffset(w, h, w / 2 - cam.cx, h / 2 - cam.cy, w, h);
    this.cam.updateProjectionMatrix();

    // Key light with shadows around the action
    const x0 = v.run ? v.run.focus.x : kickSpotX(v.setup.level, v.setup.hash);
    const focusY = v.run ? v.run.focus.y + 14 : v.kickoff ? 30 : 12;
    this.sun.target.position.set(x0, focusY, 0);
    // Keep the key light behind the camera: it swings around for the celebration shot.
    this.sun.position.set(x0 - 150, focusY + (v.front ? 190 : -190), v.front ? 210 : 300);
    this.rim.position.set(x0 + 120, focusY + (v.front ? -200 : 200), 130);
    this.rim.target.position.copy(this.sun.target.position);

    // Line of scrimmage (field goals) or the ten-yard line (onside kicks)
    const lm = this.los.material as THREE.MeshBasicMaterial;
    this.los.visible = !v.kickoff || v.kickoff.onside;
    this.los.position.set(0, v.run ? 0 : v.kickoff ? 30 : CONFIG.field.snapDepthYd * 3, 0.04);
    this.firstDown.visible = !!v.run && v.run.firstDownY !== null;
    if (v.run?.firstDownY) this.firstDown.position.set(0, v.run.firstDownY, 0.05);
    lm.color.set(v.kickoff ? 0xffdf6b : 0x3c8cff);

    // Players
    const used = new Set<string>();
    for (const f of figs) {
      let rig = this.rigs.get(f.id);
      if (!rig) {
        rig = new Rig();
        this.rigs.set(f.id, rig);
        this.scene.add(rig.group);
      }
      rig.group.visible = true;
      rig.update(f, !!v.front || !!f.close);
      used.add(f.id);
    }
    for (const [id, rig] of this.rigs) if (!used.has(id)) rig.group.visible = false;

    // Ball
    const b = this.ball;
    // The tee stays where the ball was kicked from.
    this.tee.visible = usesTee(v);
    if (this.tee.visible) {
      this.tee.material = mat(v.look?.tee ?? '#17181c');
      this.tee.position.set(kickSpotX(v.setup.level, v.setup.hash), 0, 0.08);
    }
    if (v.run) {
      b.position.set(v.ball.x, v.ball.y, v.ball.z);
      b.rotation.set(v.ballSpin, 0, v.run.ballYaw);
    } else if (v.ballHeld) {
      b.position.set(v.ball.x, v.ball.y, usesTee(v) ? 0.72 : 0.58);
      const wob = v.snapT !== null ? Math.sin(v.snapT * 38) * 0.9 * Math.max(0, 1 - v.snapT) : 0;
      b.rotation.set(Math.PI / 2 - 0.15, 0, wob);
    } else {
      b.position.set(v.ball.x, v.ball.y, Math.max(0.34, v.ball.z));
      b.rotation.set(Math.PI / 2 + v.ballSpin, 0, 0);
    }
    this.ballShadow.position.set(v.ball.x, v.ball.y, 0.05);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = v.ballHeld || (v.run && !v.run.ballLoose) ? 0 : Math.max(0.08, 0.4 - v.ball.z / 120);

    // Flags blow with the wind (and wander in a swirling stadium)
    const mph = v.setup.windMph;
    this.flags.forEach((flag, i) => {
      const swirl = v.setup.swirl ? Math.sin(v.time * 0.55 + i) * 55 + Math.sin(v.time * 1.7) * 20 : 0;
      const wv = windVectorFtS(mph, v.setup.windToDeg + swirl);
      const strength = Math.min(1, mph / 18);
      const yaw = Math.atan2(wv.y, wv.x) + Math.sin(v.time * (5 + strength * 9) + i) * 0.25 * (0.3 + strength);
      flag.position.copy(this.flagTops[i]);
      flag.rotation.set(Math.PI / 2, 0, 0);
      flag.rotateY(yaw);
      flag.rotateZ(-(1 - strength) * 1.35);
    });

    // Crowd: on their feet for big kicks, jumping when it goes their way, sitting back down when not.
    if (this.crowd && this.fanSpots.length) {
      const mood = crowdMood(v);
      const key = `${mood.stand.toFixed(2)}|${mood.bounce > 0 ? Math.floor(v.time * TIERS[this.tierNo].crowdFps) : 0}`;
      if (key !== this.crowdKey) {
        this.crowdKey = key;
        const m4 = new THREE.Matrix4();
        const sc = new THREE.Matrix4();
        for (let i = 0; i < this.crowd.count; i++) {
          const seed = this.fanSeed[i];
          const up = seed < mood.stand;
          const p = this.fanSpots[i];
          const hop = up ? Math.abs(Math.sin(v.time * 8 + seed * 40)) * 1.3 * mood.bounce : 0;
          sc.makeScale(1, 1, up ? 1.45 : 1);
          m4.makeTranslation(p.x, p.y, p.z + (up ? 0.55 : 0) + hop).multiply(sc);
          this.crowd.setMatrixAt(i, m4);
        }
        this.crowd.instanceMatrix.needsUpdate = true;
      }
    }

    // Camera flashes: more in big moments
    if (this.flashes && this.fanSpots.length) {
      const rate = 2 + v.pressure * 14 + (v.celebrateT !== null ? 60 : 0) + (v.phase === 'flight' ? 8 : 0);
      const n = v.reduced ? 0 : Math.min(80, Math.floor(rate));
      const pos = this.flashes.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        const s = this.fanSpots[Math.floor(this.rng.next() * this.fanSpots.length)];
        pos.setXYZ(i, s.x, s.y, s.z + 2);
      }
      pos.needsUpdate = true;
      this.flashes.geometry.setDrawRange(0, n);
    }

    this.renderer.render(this.scene, this.cam);
  }
}
