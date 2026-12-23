import type { RenderedNote } from './types';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 轻量柔和的口琴感试听引擎（零外部音频文件） */
export class SimpleAudioPlayer {
  private ctx: AudioContext | null = null;
  private activeNodes: Set<AudioNode> = new Set();
  private rafId: number | null = null;
  private playing = false;

  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playTone(midi: number, durationSec = 0.42): void {
    const ctx = this.ensureCtx();
    this.scheduleNote(ctx, midi, ctx.currentTime + 0.01, durationSec, 0.2);
  }

  private scheduleNote(
    ctx: AudioContext,
    midi: number,
    startTime: number,
    durationSec: number,
    peak = 0.19,
  ): void {
    const freq = midiToFreq(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const subGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, startTime);
    subGain.gain.setValueAtTime(0.15, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4200, freq * 4.8), startTime);

    const endTime = startTime + Math.max(0.08, durationSec);
    const attack = Math.min(0.03, durationSec * 0.2);
    const release = Math.min(0.09, durationSec * 0.3);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + attack);
    gain.gain.setValueAtTime(peak * 0.88, Math.max(startTime + attack, endTime - release));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc1.connect(filter);
    osc2.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(osc1);
    this.activeNodes.add(osc2);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(endTime + 0.02);
    osc2.stop(endTime + 0.02);

    osc1.onended = () => {
      this.activeNodes.delete(osc1);
      this.activeNodes.delete(osc2);
      osc1.disconnect();
      osc2.disconnect();
      subGain.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  stop(): void {
    this.playing = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // 已停止
      }
    }
    this.activeNodes.clear();
  }

  playAll(
    notes: RenderedNote[],
    bpm: number,
    onActiveNote: (id: string | null) => void,
    onEnd: () => void,
    startFromId?: string | null,
  ): void {
    this.stop();
    const startIdx = startFromId ? notes.findIndex((n) => n.id === startFromId) : 0;
    const targetNotes = startIdx > 0 ? notes.slice(startIdx) : notes;
    if (targetNotes.length === 0) {
      onEnd();
      return;
    }

    const ctx = this.ensureCtx();
    const secPerBeat = 60 / Math.max(30, bpm);
    const origin = ctx.currentTime + 0.06;
    const originBeat = targetNotes[0].startBeat;
    const totalBeats =
      targetNotes[targetNotes.length - 1].startBeat +
      targetNotes[targetNotes.length - 1].beats -
      originBeat;
    this.playing = true;

    for (const note of targetNotes) {
      if (note.kind === 'note' && note.midi !== null) {
        const t = origin + (note.startBeat - originBeat) * secPerBeat;
        this.scheduleNote(ctx, note.midi, t, Math.max(0.08, note.beats * secPerBeat * 0.92));
      }
    }

    let lastId: string | null = null;
    const tick = () => {
      if (!this.playing) return;
      const elapsed = ctx.currentTime - origin;
      if (elapsed >= totalBeats * secPerBeat + 0.05) {
        this.stop();
        onActiveNote(null);
        onEnd();
        return;
      }
      const beat = originBeat + elapsed / secPerBeat;
      let curId: string | null = null;
      for (const n of targetNotes) {
        if (beat >= n.startBeat && beat < n.startBeat + n.beats) {
          curId = n.id;
          break;
        }
      }
      if (curId !== lastId) {
        lastId = curId;
        onActiveNote(curId);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
