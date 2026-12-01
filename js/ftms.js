// Décodage de la caractéristique FTMS « Rower Data » (0x2AD1), little-endian.
// Chaque champ n'est présent que si son bit est positionné dans les drapeaux.
// Les champs absents ne figurent pas dans l'objet renvoyé.

export function parseRowerData(view) {
  const out = {};
  if (view.byteLength < 2) return out;
  const flags = view.getUint16(0, true);
  let o = 2;
  const has = (bit) => (flags & (1 << bit)) !== 0;
  const fits = (n) => o + n <= view.byteLength;

  // bit 0 « More Data » : à 0, cadence et nombre de coups sont présents.
  if (!has(0)) {
    if (!fits(3)) return out;
    out.strokeRate = view.getUint8(o) / 2;
    out.strokeCount = view.getUint16(o + 1, true);
    o += 3;
  }
  if (has(1)) { if (!fits(1)) return out; o += 1; }              // cadence moyenne
  if (has(2)) {
    if (!fits(3)) return out;
    out.distance = view.getUint16(o, true) | (view.getUint8(o + 2) << 16);
    o += 3;
  }
  if (has(3)) { if (!fits(2)) return out; out.pace = view.getUint16(o, true); o += 2; }
  if (has(4)) { if (!fits(2)) return out; o += 2; }              // allure moyenne
  if (has(5)) { if (!fits(2)) return out; out.power = view.getInt16(o, true); o += 2; }
  if (has(6)) { if (!fits(2)) return out; o += 2; }              // puissance moyenne
  if (has(7)) { if (!fits(2)) return out; o += 2; }              // résistance
  if (has(8)) {
    if (!fits(5)) return out;
    out.energy = view.getUint16(o, true);                         // total kcal
    o += 5;                                                       // + par heure, par minute
  }
  if (has(9)) { if (!fits(1)) return out; out.heartRate = view.getUint8(o); o += 1; }
  if (has(10)) { if (!fits(1)) return out; o += 1; }             // MET
  if (has(11)) { if (!fits(2)) return out; out.elapsed = view.getUint16(o, true); o += 2; }
  return out;
}
