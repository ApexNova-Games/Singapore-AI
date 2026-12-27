/**
 * Instant procedural song & soundtrack synthesizer using Web Audio API.
 * Produces real playable & downloadable .wav audio tracks offline (no paid API key required).
 */

export type SynthGenre = 'synthwave' | 'cinematic' | 'lofi' | 'edm' | 'ambient';

export interface SongSpec {
  title: string;
  genre: SynthGenre;
  bpm: number;
  durationSec: number;
  keyRootHz: number;
  mood: string;
}

const CHORD_PROGRESSIONS: Record<SynthGenre, number[][]> = {
  synthwave: [
    [0, 3, 7, 10], // i7
    [8, 12, 15, 19], // bVI
    [3, 7, 10, 14], // bIII
    [10, 14, 17, 21], // bVII
  ],
  cinematic: [
    [0, 3, 7, 12],
    [8, 12, 15, 20],
    [5, 8, 12, 15],
    [7, 11, 14, 19],
  ],
  lofi: [
    [0, 4, 7, 11],
    [9, 12, 16, 19],
    [5, 9, 12, 16],
    [7, 11, 14, 17],
  ],
  edm: [
    [0, 3, 7],
    [8, 12, 15],
    [3, 7, 10],
    [10, 14, 17],
  ],
  ambient: [
    [0, 7, 12, 14],
    [5, 12, 16, 19],
    [9, 16, 19, 24],
    [7, 14, 19, 23],
  ],
};

function semiToHz(rootHz: number, semi: number): number {
  return rootHz * Math.pow(2, semi / 12);
}

export function inferSongSpecFromPrompt(prompt: string, overrideGenre?: SynthGenre, durationSec = 20): SongSpec {
  const p = prompt.toLowerCase();
  let genre: SynthGenre = overrideGenre || 'synthwave';
  if (!overrideGenre) {
    if (/lofi|lo-fi|chill|study|relax|cafe|rain/.test(p)) genre = 'lofi';
    else if (/cinematic|epic|orchestra|movie|trailer|dramatic/.test(p)) genre = 'cinematic';
    else if (/edm|dance|club|party|fast|house|drop|energetic/.test(p)) genre = 'edm';
    else if (/ambient|calm|sleep|meditat|space|dream/.test(p)) genre = 'ambient';
    else genre = 'synthwave';
  }
  const bpmMap: Record<SynthGenre, number> = {
    synthwave: 112,
    cinematic: 88,
    lofi: 78,
    edm: 128,
    ambient: 68,
  };
  const rootMap: Record<SynthGenre, number> = {
    synthwave: 110, // A2
    cinematic: 130.81, // C3
    lofi: 146.83, // D3
    edm: 123.47, // B2
    ambient: 164.81, // E3
  };
  return {
    title: prompt.trim().slice(0, 40) || 'Singapore AI Track',
    genre,
    bpm: bpmMap[genre],
    durationSec: Math.min(45, Math.max(8, durationSec)),
    keyRootHz: rootMap[genre],
    mood: genre.charAt(0).toUpperCase() + genre.slice(1),
  };
}

function writeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const samples = buffer.length;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numChannels }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < samples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderProceduralSongWav(spec: SongSpec): Promise<{ blob: Blob; url: string; peaks: number[] }> {
  const sampleRate = 44100;
  const totalSamples = Math.floor(spec.durationSec * sampleRate);
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.72;
  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 4;
  master.connect(compressor);
  compressor.connect(offline.destination);

  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * 4;
  const chords = CHORD_PROGRESSIONS[spec.genre];
  const totalBars = Math.ceil(spec.durationSec / barSec);

  // Noise buffer for hi-hats & snares
  const noiseBuf = offline.createBuffer(1, sampleRate * 0.4, sampleRate);
  const nData = noiseBuf.getChannelData(0);
  for (let i = 0; i < nData.length; i++) nData[i] = Math.random() * 2 - 1;

  for (let bar = 0; bar < totalBars; bar++) {
    const tBar = bar * barSec;
    const chord = chords[bar % chords.length];

    // 1. Lush Stereo Pad Chord
    chord.forEach((semi, idx) => {
      const osc = offline.createOscillator();
      const filter = offline.createBiquadFilter();
      const gain = offline.createGain();
      osc.type = spec.genre === 'ambient' || spec.genre === 'lofi' ? 'sine' : 'sawtooth';
      osc.frequency.value = semiToHz(spec.keyRootHz * 2, semi);
      osc.detune.value = (idx % 2 === 0 ? -1 : 1) * 6;
      filter.type = 'lowpass';
      filter.frequency.value = spec.genre === 'lofi' ? 900 : spec.genre === 'ambient' ? 1200 : 1850;
      const gAmt = spec.genre === 'ambient' ? 0.08 : 0.055;
      gain.gain.setValueAtTime(0.0001, tBar);
      gain.gain.linearRampToValueAtTime(gAmt, tBar + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, Math.min(spec.durationSec, tBar + barSec));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(tBar);
      osc.stop(Math.min(spec.durationSec, tBar + barSec + 0.05));
    });

    // 2. Driving Bassline
    if (spec.genre !== 'ambient') {
      const steps = spec.genre === 'lofi' ? 2 : 8;
      const stepSec = barSec / steps;
      for (let s = 0; s < steps; s++) {
        const ts = tBar + s * stepSec;
        if (ts >= spec.durationSec) break;
        const osc = offline.createOscillator();
        const filt = offline.createBiquadFilter();
        const g = offline.createGain();
        osc.type = spec.genre === 'lofi' ? 'triangle' : 'sawtooth';
        osc.frequency.value = semiToHz(spec.keyRootHz, chord[0] + (s % 4 === 3 && spec.genre === 'edm' ? 12 : 0));
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(spec.genre === 'edm' ? 520 : 420, ts);
        filt.frequency.exponentialRampToValueAtTime(140, ts + stepSec * 0.8);
        g.gain.setValueAtTime(0.24, ts);
        g.gain.exponentialRampToValueAtTime(0.0001, ts + stepSec * 0.92);
        osc.connect(filt);
        filt.connect(g);
        g.connect(master);
        osc.start(ts);
        osc.stop(ts + stepSec);
      }
    }

    // 3. Arpeggiator & Melody Lead
    const arpSteps = spec.genre === 'ambient' ? 4 : 8;
    const arpSec = barSec / arpSteps;
    for (let s = 0; s < arpSteps; s++) {
      const ts = tBar + s * arpSec;
      if (ts >= spec.durationSec) break;
      const noteSemi = chord[(s + bar) % chord.length] + (s % 3 === 0 ? 12 : 0);
      const osc = offline.createOscillator();
      const g = offline.createGain();
      osc.type = spec.genre === 'cinematic' ? 'triangle' : spec.genre === 'ambient' ? 'sine' : 'square';
      osc.frequency.value = semiToHz(spec.keyRootHz * 2, noteSemi);
      const peak = spec.genre === 'ambient' ? 0.045 : 0.065;
      g.gain.setValueAtTime(peak, ts);
      g.gain.exponentialRampToValueAtTime(0.0001, ts + arpSec * (spec.genre === 'ambient' ? 1.4 : 0.82));
      osc.connect(g);
      g.connect(master);
      osc.start(ts);
      osc.stop(ts + arpSec * 1.45);
    }

    // 4. Drums (Kick, Snare, Hi-Hat)
    if (spec.genre !== 'ambient') {
      for (let b = 0; b < 4; b++) {
        const tb = tBar + b * beatSec;
        if (tb >= spec.durationSec) break;

        // Kick
        if (spec.genre === 'edm' || spec.genre === 'synthwave' || b === 0 || b === 2) {
          const kOsc = offline.createOscillator();
          const kG = offline.createGain();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(145, tb);
          kOsc.frequency.exponentialRampToValueAtTime(42, tb + 0.14);
          kG.gain.setValueAtTime(0.45, tb);
          kG.gain.exponentialRampToValueAtTime(0.0001, tb + 0.24);
          kOsc.connect(kG);
          kG.connect(master);
          kOsc.start(tb);
          kOsc.stop(tb + 0.25);
        }

        // Snare on beats 1 and 3
        if (b === 1 || b === 3) {
          const sn = offline.createBufferSource();
          sn.buffer = noiseBuf;
          const snF = offline.createBiquadFilter();
          snF.type = 'bandpass';
          snF.frequency.value = 1800;
          const snG = offline.createGain();
          snG.gain.setValueAtTime(spec.genre === 'lofi' ? 0.12 : 0.2, tb);
          snG.gain.exponentialRampToValueAtTime(0.0001, tb + 0.16);
          sn.connect(snF);
          snF.connect(snG);
          snG.connect(master);
          sn.start(tb);
          sn.stop(tb + 0.18);
        }

        // Hi-Hat on off-beats
        const th = tb + beatSec / 2;
        if (th < spec.durationSec) {
          const hh = offline.createBufferSource();
          hh.buffer = noiseBuf;
          const hhF = offline.createBiquadFilter();
          hhF.type = 'highpass';
          hhF.frequency.value = 7200;
          const hhG = offline.createGain();
          hhG.gain.setValueAtTime(0.075, th);
          hhG.gain.exponentialRampToValueAtTime(0.0001, th + 0.06);
          hh.connect(hhF);
          hhF.connect(hhG);
          hhG.connect(master);
          hh.start(th);
          hh.stop(th + 0.07);
        }
      }
    }
  }

  const rendered = await offline.startRendering();
  const blob = writeWavFromAudioBuffer(rendered);
  const url = URL.createObjectURL(blob);

  // Compute waveform peaks for crisp visual display
  const raw = rendered.getChannelData(0);
  const bars = 64;
  const blockSize = Math.floor(raw.length / bars);
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    let max = 0;
    for (let j = 0; j < blockSize; j += 12) {
      const val = Math.abs(raw[i * blockSize + j] || 0);
      if (val > max) max = val;
    }
    peaks.push(Math.min(1, max));
  }

  return { blob, url, peaks };
}
