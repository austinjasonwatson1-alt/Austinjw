// Spoken commentary: the browser reads the booth captions aloud, in two voices when it has them.
// No sound files. Fails silently where speech isn't available.

import { readSettings } from '../career/story';
import { sound } from './sound';

type Who = 'Play-by-play' | 'Analyst';

let picked: { pbp: SpeechSynthesisVoice | null; analyst: SpeechSynthesisVoice | null } | null = null;

function synth(): SpeechSynthesis | null {
  try {
    return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  } catch {
    return null;
  }
}

function pick(s: SpeechSynthesis) {
  if (picked && (picked.pbp || s.getVoices().length === 0)) return picked;
  const en = s.getVoices().filter((v) => /^en/i.test(v.lang));
  const us = en.filter((v) => /en[-_]US/i.test(v.lang));
  const pool = us.length ? us : en;
  const male = pool.filter((v) => /male|david|mark|daniel|alex|fred|guy|aaron|tom|james/i.test(v.name) && !/female/i.test(v.name));
  const pbp = male[0] ?? pool[0] ?? null;
  const analyst = pool.find((v) => v !== pbp && male.includes(v)) ?? pool.find((v) => v !== pbp) ?? pbp;
  picked = { pbp, analyst };
  return picked;
}

export const voice = {
  available(): boolean {
    return !!synth();
  },
  say(who: Who, text: string) {
    const s = synth();
    if (!s || sound.muted || !readSettings().voice) return;
    try {
      const v = pick(s);
      const u = new SpeechSynthesisUtterance(text.replace(/—/g, ', '));
      const voiceFor = who === 'Analyst' ? v.analyst : v.pbp;
      if (voiceFor) u.voice = voiceFor;
      u.lang = voiceFor?.lang ?? 'en-US';
      // Same voice for both? Separate them by pitch.
      u.pitch = who === 'Analyst' ? (v.analyst === v.pbp ? 0.75 : 0.95) : 1.05;
      u.rate = who === 'Analyst' ? 1.02 : 1.12;
      u.volume = 0.9;
      s.cancel();
      s.speak(u);
    } catch {
      /* no speech here */
    }
  },
  stop() {
    try {
      synth()?.cancel();
    } catch {
      /* nothing to stop */
    }
  },
};
