// Petit bonhomme qui rame : position des articulations selon la phase du coup (0 = départ).
// Les 6 temps du coup d'aviron :
//   poussée (1/3 du coup) : 1 départ → 2 poussée des jambes → 3 ouverture du buste → 4 tirage des bras
//   retour  (2/3 du coup) : 5 retour des bras → 6 retour du buste et des jambes ensemble
// Repère SVG, pieds et roue à gauche (l'affichage le retourne).

export const DRIVE = 1 / 3;
export const WHEEL = { x: 8, y: 52, r: 11 };

const FOOT = { x: 42, y: 78 };     // cale-pied un peu plus bas que le siège
const LEG = 32;            // cuisse = tibia
const HIP_Y = 72;
const HIP_CATCH = 76;
const HIP_FINISH = 104;
const TORSO = 44;
const HEAD = 54;
const ARM = 17;            // bras = avant-bras (bras tendus : 34)
const HANDLE_Y = 52;       // poignée à hauteur de la roue, chaîne presque horizontale
const LEAN_FORWARD = -20;  // degrés, départ
const LEAN_BACK = 18;      // degrés, fin de poussée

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

// legs, body, arms : 0 = position de départ, 1 = fin de poussée.
function phases(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < DRIVE) {
    const d = p / DRIVE;
    return {
      legs: smooth(d / 0.5),               // 2. poussée des jambes
      body: smooth((d - 0.45) / 0.27),     // 3. ouverture du buste
      arms: smooth((d - 0.72) / 0.28),     // 4. tirage des bras
    };
  }
  const r = (p - DRIVE) / (1 - DRIVE);
  return {
    arms: 1 - smooth(r / 0.22),            // 5. retour des bras
    body: 1 - smooth((r - 0.24) / 0.3),    // 6. retour du buste…
    legs: 1 - smooth((r - 0.3) / 0.7),     //    … et des jambes
  };
}

export function rowerPose(phase) {
  const { legs, body, arms } = phases(phase);
  const hip = { x: lerp(HIP_CATCH, HIP_FINISH, legs), y: HIP_Y };
  const knee = joint(FOOT, hip, LEG, (p1, p2) => p1.y < p2.y);             // genou vers le haut
  const ang = (lerp(LEAN_FORWARD, LEAN_BACK, body) * Math.PI) / 180;
  const shoulder = { x: hip.x + TORSO * Math.sin(ang), y: hip.y - TORSO * Math.cos(ang) };
  const head = { x: hip.x + HEAD * Math.sin(ang), y: hip.y - HEAD * Math.cos(ang) };
  // Bras tendus : la poignée est à 2 × ARM de l'épaule, devant ; bras tirés : sous la poitrine.
  const reach = Math.sqrt(Math.max((2 * ARM) ** 2 - (HANDLE_Y - shoulder.y) ** 2, 0));
  // Poignée ramenée juste devant le buste, à sa hauteur.
  const torsoX = hip.x + ((shoulder.x - hip.x) * (HIP_Y - HANDLE_Y)) / (HIP_Y - shoulder.y);
  const pulled = torsoX - 4;
  const hand = { x: lerp(shoulder.x - reach, pulled, arms), y: HANDLE_Y };
  const elbow = joint(shoulder, hand, ARM, (p1, p2) => p1.x > p2.x);       // coude vers l'arrière
  return { foot: { ...FOOT }, knee, hip, shoulder, head, hand, elbow };
}
