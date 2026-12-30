// Follows the computer's own sound. Nothing is recorded or kept; only loudness and beats are read.
import { BeatFinder } from './beat.js';

export class Listener {
  constructor() { this.on = false; this.quietFor = 0; this.beats = 0; this.onEnd = null; }

  async start() {
    if (this.on) return;
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1, width: 64, height: 36 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach((t) => t.stop()); throw new Error('no sound track'); }
    this.stream = stream;
    // A fixed rate: headsets in call mode would otherwise drop it so low that the drums blur together.
    this.context = new AudioContext({ sampleRate: 48000 }); await this.context.resume();
    this.analyser = this.context.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0;
    this.context.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(this.analyser);
    this.data = new Float32Array(this.analyser.frequencyBinCount);
    this.finder = new BeatFinder(this.context.sampleRate, this.data.length); this.quietFor = 0; this.on = true;
    stream.getAudioTracks()[0].addEventListener('ended', () => { if (this.stream === stream) { this.stop(); this.onEnd?.(); } });
  }

  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.context?.close(); this.stream = this.context = null; this.on = false; }

  read(dt, out) {
    if (!this.on) { out.live = false; return; }
    this.analyser.getFloatFrequencyData(this.data);
    const r = this.finder.push(this.data, dt);
    this.quietFor = r.loud < 1e-5 ? this.quietFor + dt : 0;
    if (r.beat) { out.beat = r.beat; this.beats++; }
    out.bass = r.bass; out.bands = r.bands; out.live = this.quietFor < 1.5;
  }
}
