// Profils des rameurs, gardés sur le téléphone (localStorage['profils']).
// Toutes les fonctions renvoient un nouvel objet ; seules load/save touchent au stockage.

const KEY = 'profils';
const MAX_NAME = 30;
const empty = () => ({ activeId: null, list: [] });

export function loadProfiles(storage) {
  try {
    const d = JSON.parse(storage.getItem(KEY));
    return d && Array.isArray(d.list) ? d : empty();
  } catch {
    return empty();
  }
}

export function saveProfiles(storage, data) {
  try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* stockage plein ou bloqué */ }
}

export function findProfile(data, id) {
  return data.list.find((p) => p.id === id) ?? null;
}

export function activeProfile(data) {
  return findProfile(data, data.activeId);
}

export function createProfile(data, name, now) {
  const clean = String(name ?? '').trim().slice(0, MAX_NAME);
  if (!clean) throw new Error('Prénom manquant');
  if (data.list.some((p) => p.name.toLowerCase() === clean.toLowerCase())) throw new Error('Ce prénom existe déjà');
  let n = now;
  while (findProfile(data, `p${n}`)) n++;
  const profile = { id: `p${n}`, name: clean, createdAt: now, ftp: null, test: null, history: [] };
  return { data: { activeId: profile.id, list: [...data.list, profile] }, profile };
}

export function setActive(data, id) {
  return findProfile(data, id) ? { ...data, activeId: id } : data;
}

export function deleteProfile(data, id) {
  if (!findProfile(data, id)) return data;
  const list = data.list.filter((p) => p.id !== id);
  const activeId = data.activeId === id ? (list[0]?.id ?? null) : data.activeId;
  return { activeId, list };
}

function update(data, id, fn) {
  if (!findProfile(data, id)) return data;
  return { ...data, list: data.list.map((p) => (p.id === id ? fn(p) : p)) };
}

export function recordTest(data, id, result, date) {
  return update(data, id, (p) => ({
    ...p,
    ftp: result.ftp,
    test: { date, ...result },
    history: [...p.history, { date, from: p.ftp, to: result.ftp, reason: 'test' }],
  }));
}

export function recordAdjust(data, id, to, date) {
  return update(data, id, (p) => ({
    ...p,
    ftp: to,
    history: [...p.history, { date, from: p.ftp, to, reason: 'ajustement' }],
  }));
}
