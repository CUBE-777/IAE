import { useEffect, useRef, useState } from 'react';

/** صوت محيطي مولَّد بـ Web Audio (بلا ملفات)، لا يعمل إلا بضغط المستخدم. */
export function useAmbientSound() {
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVol] = useState(0.4);
  const [fx, setFx] = useState(false);

  const stop = () => { audio.current?.ctx.close(); audio.current = null; };
  useEffect(() => stop, []);

  const toggle = () => {
    if (audio.current) { stop(); setPlaying(false); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(volume, ctx.currentTime + 2);
    master.connect(ctx.destination);
    // وسادة هادئة: ثلاث نغمات بتموّج بطيء
    [110, 164.81, 220.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      osc.frequency.value = f;
      gain.gain.value = 0.07;
      lfo.frequency.value = 0.05 + i * 0.03;
      depth.gain.value = 0.04;
      lfo.connect(depth).connect(gain.gain);
      osc.connect(gain).connect(master);
      osc.start();
      lfo.start();
    });
    audio.current = { ctx, master };
    setPlaying(true);
  };

  const setVolume = (v) => {
    setVol(v);
    if (audio.current) audio.current.master.gain.setTargetAtTime(v, audio.current.ctx.currentTime, 0.1);
  };

  const blip = () => {
    if (!fx || !audio.current) return;
    const { ctx, master } = audio.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  };

  return { playing, volume, fx, setFx, toggle, setVolume, blip };
}
