// Petit bonhomme qui rame : position des articulations selon la phase du coup (0 = attaque).
// Poussée (1/3 du coup) : jambes, puis buste, puis bras. Retour : bras, buste, puis jambes.
// Repère SVG 200 × 100, pieds à gauche.

export const DRIVE = 1 / 3;

const FOOT = { x: 40, y: 72 };
const LEG = 34;            // cuisse = tibia
const HIP_Y = 72;
const HIP_CATCH = 64;
const HIP_FINISH = 104;
const TORSO = 40;
const HEAD = 50;
const ARM = 22;            // bras = avant-bras
const HANDLE_Y = 60;
const HAND_MIN_X = 40;     // le ventilateur s'arrête à x = 36 : les mains ne vont pas plus loin

const clamp = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

// Articulation entre a et b, deux segments de longueur len ; `pick` choisit la solution.
function joint(a, b, len, pick) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const h = Math.sqrt(Math.max(len * len - (d / 2) ** 2, 0));
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const p1 = { x: mx - (dy / d) * h, y: my + (dx / d) * h };
  const p2 = { x: mx + (dy / d) * h, y: my - (dx / d) * h };
  return pick(p1, p2) ? p1 : p2;
}

// legs, body, arms : 0 = position d'attaque, 1 = fin de poussée.
function phases(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < DRIVE) {
    const d = p / DRIVE;
    return { legs: smooth(d / 0.6), body: smooth((d - 0.3) / 0.5), arms: smooth((d - 0.65) / 0.35) };
  }
  const r = (p - DRIVE) / (1 - DRIVE);
  return { arms: 1 - smooth(r / 0.25), body: 1 - smooth((r - 0.15) / 0.3), legs: 1 - smooth((r - 0.35) / 0.65) };
}

export function rowerPose(phase) {
  const { legs, body, arms } = phases(phase);
  const hip = { x: lerp(HIP_CATCH, HIP_FINISH, legs), y: HIP_Y };
  const knee = joint(FOOT, hip, LEG, (p1, p2) => p1.y < p2.y);           // genou vers le haut
  const ang = ((lerp(-25, 25, body)) * Math.PI) / 180;                    // < 0 : penché vers l'avant
  const shoulder = { x: hip.x + TORSO * Math.sin(ang), y: hip.y - TORSO * Math.cos(ang) };
  const head = { x: hip.x + HEAD * Math.sin(ang), y: hip.y - HEAD * Math.cos(ang) };
  const reach = Math.sqrt(Math.max((2 * ARM - 1) ** 2 - (HANDLE_Y - shoulder.y) ** 2, 0));
  const hand = { x: lerp(Math.max(shoulder.x - reach, HAND_MIN_X), hip.x + 4, arms), y: HANDLE_Y };
  const elbow = joint(shoulder, hand, ARM, (p1, p2) => p1.y > p2.y);      // coude vers le bas
  return { foot: { ...FOOT }, knee, hip, shoulder, head, hand, elbow };
}
