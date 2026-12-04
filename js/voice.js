// Voix française par la synthèse vocale du navigateur. Choix « voix coupée » mémorisé.

const KEY = 'voix';

export function createVoice(storage) {
  const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
  let enabled = true;
  try { enabled = storage.getItem(KEY) !== 'off'; } catch { /* stockage bloqué */ }

  function frenchVoice() {
    const voices = synth?.getVoices() || [];
    return voices.find((v) => v.lang === 'fr-FR') || voices.find((v) => v.lang?.startsWith('fr')) || null;
  }

  return {
    available: !!synth,
    get enabled() { return enabled; },
    setEnabled(on) {
      enabled = on;
      try { storage.setItem(KEY, on ? 'on' : 'off'); } catch { /* sans importance */ }
      if (!on) synth?.cancel();
    },
    speak(text, { urgent = false } = {}) {
      if (!enabled || !synth) return;
      if (urgent) synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      const v = frenchVoice();
      if (v) u.voice = v;
      synth.speak(u);
    },
  };
}
