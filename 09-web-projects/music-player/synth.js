// Plays the recipes in songs.js with the Web Audio API.
const Synth = (() => {
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const midi = (note) => 440 * 2 ** ((note - 69) / 12);
  const degree = (song, n) => { const s = SCALES[song.scale]; return song.root + s[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7); };
  const stepLength = (song) => 60 / song.bpm / 4;
  const steps = (song) => song.bars * 16;

  let ctx, master, analyser, noise, song = null, step = 0, nextTime = 0, timer = null, bus = null, volume = 0.7, onEnd = () => {};
  const played = []; // [time, step] pairs, so the clock shows what you hear and not what's scheduled

  function wake() { // browsers only allow sound after a tap, so this runs on Play
    if (!ctx) {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone: play even when the silent switch is on
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const squash = ctx.createDynamicsCompressor();
      master = ctx.createGain(); analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      master.gain.value = volume ** 2;
      master.connect(squash).connect(analyser).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return ctx.resume();
  }

  function envelope(at, peak, attack, release) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    gain.connect(bus);
    return gain;
  }
  function tone(at, note, type, peak, attack, release, cutoff = 6000, bend = 0) {
    const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter();
    osc.type = type; osc.frequency.setValueAtTime(midi(note), at);
    if (bend) osc.frequency.exponentialRampToValueAtTime(midi(note) * bend, at + release);
    filter.frequency.value = cutoff;
    osc.connect(filter).connect(envelope(at, peak, attack, release));
    osc.start(at); osc.stop(at + attack + release + 0.05);
  }
  function hiss(at, peak, release, type, frequency) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    src.buffer = noise; filter.type = type; filter.frequency.value = frequency;
    src.connect(filter).connect(envelope(at, peak, 0.001, release));
    src.start(at, Math.random() * 0.5); src.stop(at + release + 0.05);
  }
  const LEADS = {
    organ: (at, n) => { tone(at, n, 'sine', 0.12, 0.01, 0.35); tone(at, n + 12, 'sine', 0.06, 0.01, 0.25); },
    bell: (at, n) => { tone(at, n, 'sine', 0.13, 0.005, 1.4); tone(at, n + 19, 'sine', 0.025, 0.005, 0.6); },
    pluck: (at, n) => tone(at, n, 'sawtooth', 0.08, 0.005, 0.22, 2200),
    steel: (at, n) => { tone(at, n, 'triangle', 0.13, 0.004, 0.4); tone(at, n + 12, 'sine', 0.07, 0.004, 0.25); },
  };

  // The melody is picked by a fixed formula, so a song is the same every time you play it.
  const chance = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  function playStep(s, at) {
    const i = s % 16, bar = Math.floor(s / 16), chord = song.chords[bar % song.chords.length];
    const intro = bar < 4, outro = bar >= song.bars - 2, pause = bar % 16 === 15; // drums drop out for a breath
    const seed = song.bpm + song.root;
    if (!intro && !pause) {
      if (song.kick[i] === 'x') tone(at, 36, 'sine', 0.75, 0.002, 0.22, 900, 0.45);
      if (song.snare[i] === 'x') { hiss(at, 0.24, 0.13, 'bandpass', 1900); tone(at, 55, 'triangle', 0.12, 0.002, 0.09); }
    }
    if (bar >= 2 && !outro && song.hat[i] === 'x') hiss(at, i % 4 === 2 ? 0.075 : 0.045, 0.045, 'highpass', 7500);
    if (song.skank[i] === 'x') {
      const long = song.style === 'Ambient' ? 3.6 : song.style === 'Lo-fi' ? 1.1 : 0.12;
      for (const n of [0, 2, 4]) tone(at, degree(song, chord + n) + 12, long > 1 ? 'triangle' : 'square', long > 1 ? 0.075 : 0.05, long > 1 ? 0.05 : 0.004, long, long > 1 ? 1800 : 2600);
    }
    if (song.bass[i] !== '.' && (bar >= 1 || song.style === 'Ambient')) {
      let n = degree(song, chord + Number(song.bass[i])) - 12;
      while (n > 47) n -= 12;
      tone(at, n, 'triangle', 0.42, 0.01, song.style === 'Ambient' ? 3 : stepLength(song) * 2.6, 520);
    }
    if (bar >= 4 && !outro && bar % 8 < 6 && i % 2 === 0) {
      const phrase = (bar % 4) * 16 + i + (bar % 16 >= 8 ? 100 : 0); // two phrases that take turns
      if (chance(phrase, seed) < (i % 4 === 0 ? 0.55 : 0.3)) {
        const choices = i % 4 === 0 ? [0, 2, 4, 7] : [0, 1, 2, 4, 5];
        LEADS[song.lead](at, degree(song, chord + choices[Math.floor(chance(phrase, seed + 9) * choices.length)]) + 24);
      }
    }
  }

  function schedule() { // queue notes slightly early, because timers are not exact enough for music
    while (nextTime < ctx.currentTime + 0.25) {
      if (step >= steps(song)) {
        if (ctx.currentTime >= nextTime) { stop(); onEnd(); }
        return;
      }
      playStep(step, nextTime);
      played.push([nextTime, step]);
      if (played.length > 64) played.shift();
      nextTime += stepLength(song);
      step++;
    }
  }

  function stop() {
    clearInterval(timer); timer = null;
    if (bus) { // fade what's already queued, so stopping doesn't click
      const old = bus;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => old.disconnect(), 200);
      bus = null;
    }
  }

  async function play(which, fromStep = 0) {
    await wake();
    stop();
    song = which; step = fromStep; played.length = 0;
    bus = ctx.createGain(); bus.connect(master);
    nextTime = ctx.currentTime + 0.06;
    timer = setInterval(schedule, 60);
    schedule();
  }

  function position() { // the step you can hear right now
    if (!ctx || !timer) return null;
    let now = 0;
    for (const [at, s] of played) if (at <= ctx.currentTime) now = s + Math.min(1, (ctx.currentTime - at) / stepLength(song));
      else if (now === 0) { now = s; break; }
    return now;
  }

  return {
    play, stop, position, steps, stepLength,
    seconds: (s) => steps(s) * stepLength(s),
    setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v ** 2, ctx.currentTime, 0.02); },
    levels() { if (!analyser) return []; const data = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(data); return data; },
    set onEnd(f) { onEnd = f; },
  };
})();
