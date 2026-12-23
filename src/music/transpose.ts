import type {
  KeySignature,
  RenderedBeamGroup,
  RenderedLine,
  RenderedNote,
  RenderedScore,
  RenderedSegment,
  ScoreDoc,
  ScoreNote,
} from './types';

export const KEY_OPTIONS: Array<{ value: KeySignature; label: string }> = [
  { value: 'C', label: '1 = C（不转调）' },
  { value: 'G', label: '1 = G' },
  { value: 'F', label: '1 = F' },
  { value: 'D', label: '1 = D' },
  { value: 'bE', label: '1 = bE' },
  { value: 'bB', label: '1 = bB' },
  { value: 'A', label: '1 = A' },
  { value: 'E', label: '1 = E' },
  { value: 'bA', label: '1 = bA' },
  { value: 'B', label: '1 = B' },
  { value: '#F', label: '1 = #F' },
  { value: 'bG', label: '1 = bG' },
  { value: 'bD', label: '1 = bD' },
  { value: '#C', label: '1 = #C' },
  { value: '#G', label: '1 = #G' },
  { value: '#D', label: '1 = #D' },
  { value: '#A', label: '1 = #A' },
];

const KEY_SEMITONE: Record<KeySignature, number> = {
  C: 0,
  '#C': 1,
  bD: 1,
  D: 2,
  '#D': 3,
  bE: 3,
  E: 4,
  F: 5,
  '#F': 6,
  bG: 6,
  G: 7,
  '#G': 8,
  bA: 8,
  A: 9,
  '#A': 10,
  bB: 10,
  B: 11,
};

export function isValidKeySignature(value: unknown): value is KeySignature {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(KEY_SEMITONE, value);
}

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MIDDLE_C_MIDI = 72; // 无点中音 1 = C5

/** 强制全 # 固定调拼写表 */
const SHARP_TABLE: Array<{ degree: number; showSharp: boolean }> = [
  { degree: 1, showSharp: false },
  { degree: 1, showSharp: true },
  { degree: 2, showSharp: false },
  { degree: 2, showSharp: true },
  { degree: 3, showSharp: false },
  { degree: 4, showSharp: false },
  { degree: 4, showSharp: true },
  { degree: 5, showSharp: false },
  { degree: 5, showSharp: true },
  { degree: 6, showSharp: false },
  { degree: 6, showSharp: true },
  { degree: 7, showSharp: false },
];

function calcBeats(underlines: number, dots: number, dashes: number): number {
  const base = 1 / Math.pow(2, underlines);
  let total = base;
  let add = base / 2;
  for (let i = 0; i < dots; i++) {
    total += add;
    add /= 2;
  }
  return total + dashes;
}

/**
 * 计算某个原始音符的 MIDI 绝对音高
 * （对用户直接录的 #3 / #7 也能准确算出 F / C 的真实音高）
 */
export function noteToMidi(note: ScoreNote, sourceKey: KeySignature, octaveShift: number): number | null {
  if (note.kind === 'rest') return null;
  const keySemi = KEY_SEMITONE[sourceKey];
  const baseRoot =
    sourceKey === 'C'
      ? MIDDLE_C_MIDI
      : keySemi >= 7
        ? MIDDLE_C_MIDI + keySemi - 12
        : MIDDLE_C_MIDI + keySemi;
  const semi = MAJOR_SCALE[note.degree - 1] + note.accidental;
  return baseRoot + (note.octave + octaveShift) * 12 + semi;
}

/**
 * 把任意原调简谱转换为纯白底 1=C 纯 # 固定调简谱：
 * - 当原调为 1=C 时，保留用户直接写下的 #3 / #7 等原样记法，方便原谱对照或微调
 * - 当原调非 1=C 时，全部黑键统一写为 #1 #2 #4 #5 #6
 * - 若开启「顺手推键」，当 4（F）或 1（C）紧挨着带 # 的音时，自动改写为 #3 或 #7，
 *   保持手指按着推键顺吹不用松开（例如 #7̣ #6̣ #7̣ #2 #6̣、#2 #3 这种顺吹记法）
 */
export function convertScore(doc: ScoreDoc): RenderedScore {
  const lines: RenderedLine[] = [];
  const allNotes: RenderedNote[] = [];
  let runningBeat = 0;

  // 第一遍：算出所有音符的基础拼写（纯 #）与 MIDI
  const flatNotes: Array<{
    note: ScoreNote;
    midi: number | null;
    degree: number;
    showSharp: boolean;
    octaveDots: number;
    beats: number;
    lineIndex: number;
    itemIndex: number;
    keepOriginal: boolean;
  }> = [];

  for (let lineIndex = 0; lineIndex < doc.lines.length; lineIndex++) {
    const line = doc.lines[lineIndex];
    for (let itemIndex = 0; itemIndex < line.items.length; itemIndex++) {
      const item = line.items[itemIndex];
      if (item.kind === 'barline') continue;

      const beats = calcBeats(item.underlines, item.dots, item.dashes);
      if (item.kind === 'rest') {
        flatNotes.push({
          note: item,
          midi: null,
          degree: 0,
          showSharp: false,
          octaveDots: 0,
          beats,
          lineIndex,
          itemIndex,
          keepOriginal: true,
        });
        continue;
      }

      const midi = noteToMidi(item, doc.sourceKey, doc.octaveShift)!;
      const keepOriginal =
        doc.sourceKey === 'C' &&
        (item.explicitEnharmonic || (item.accidental === 1 && (item.degree === 3 || item.degree === 7)));

      if (keepOriginal) {
        flatNotes.push({
          note: item,
          midi,
          degree: item.degree,
          showSharp: item.accidental > 0,
          octaveDots: item.octave + doc.octaveShift,
          beats,
          lineIndex,
          itemIndex,
          keepOriginal: true,
        });
      } else {
        const pc = ((midi % 12) + 12) % 12;
        const spelled = SHARP_TABLE[pc];
        flatNotes.push({
          note: item,
          midi,
          degree: spelled.degree,
          showSharp: spelled.showSharp,
          octaveDots: Math.floor((midi - MIDDLE_C_MIDI) / 12),
          beats,
          lineIndex,
          itemIndex,
          keepOriginal: false,
        });
      }
    }
  }

  // 第二遍：顺手推键优化（把紧挨 # 音的 4→#3、1→#7，与原图习惯一致）
  if (doc.smartSlideSpell && doc.sourceKey !== 'C') {
    const sharpFlags = flatNotes.map((f) => f.showSharp);
    for (let i = 0; i < flatNotes.length; i++) {
      const cur = flatNotes[i];
      if (cur.keepOriginal || cur.midi === null || cur.showSharp) continue;

      const prevSharp = i > 0 && flatNotes[i - 1].lineIndex === cur.lineIndex && sharpFlags[i - 1];
      const nextSharp =
        i < flatNotes.length - 1 && flatNotes[i + 1].lineIndex === cur.lineIndex && sharpFlags[i + 1];

      if (!prevSharp && !nextSharp) continue;

      const pc = ((cur.midi % 12) + 12) % 12;
      // F (pc=5) 紧挨 # 音 → #3（E 推键升高半音）
      if (pc === 5 && cur.midi > 60) {
        cur.degree = 3;
        cur.showSharp = true;
        cur.octaveDots = Math.floor((cur.midi - 1 - MIDDLE_C_MIDI) / 12);
      }
      // C (pc=0) 紧挨 # 音 → #7（B 推键升高半音，注意低音点多落一格，例如 C5 = #7̣）
      if (pc === 0 && cur.midi > 60) {
        cur.degree = 7;
        cur.showSharp = true;
        cur.octaveDots = Math.floor((cur.midi - 1 - MIDDLE_C_MIDI) / 12);
      }
    }

    // 同一音高的延音弧线保持首尾拼写一致，避免出现 #3 ⌒ 4 这种同音异名断裂
    const byId = new Map(flatNotes.map((item) => [item.note.id, item]));
    for (const cur of flatNotes) {
      if (!cur.note.slurToId || cur.midi === null) continue;
      const target = byId.get(cur.note.slurToId);
      if (target && target.midi === cur.midi && cur.showSharp !== target.showSharp) {
        target.degree = cur.degree;
        target.showSharp = cur.showSharp;
        target.octaveDots = cur.octaveDots;
      }
    }
  }

  // 第三遍：按行重建 RenderedLine 并把连续半拍/四分之一拍音符按「两两成组」合为真·连梁
  const noteMap = new Map<string, RenderedNote>();
  for (const f of flatNotes) {
    const r: RenderedNote = {
      id: f.note.id,
      kind: f.note.kind,
      midi: f.midi,
      degree: f.degree,
      showSharp: f.showSharp,
      octaveDots: f.octaveDots,
      underlines: f.note.underlines,
      dots: f.note.dots,
      dashes: f.note.dashes,
      beats: f.beats,
      startBeat: runningBeat,
      slurToId: f.note.slurToId,
      lineIndex: f.lineIndex,
      itemIndex: f.itemIndex,
    };
    runningBeat += f.beats;
    noteMap.set(r.id, r);
    allNotes.push(r);
  }

  let beamSeq = 0;
  for (const line of doc.lines) {
    const segments: RenderedSegment[] = [];
    const lineNotes: RenderedNote[] = [];

    // 临时攒同一小节内连续有减时线的音符，按两两成组连梁（复刻原图排版！）
    let run: RenderedNote[] = [];
    const flushRun = () => {
      if (run.length === 0) return;
      let idx = 0;
      while (idx < run.length) {
        const remaining = run.length - idx;
        if (remaining >= 2 && run[idx].dashes === 0 && run[idx].dots === 0) {
          const a = run[idx];
          const b = run[idx + 1];
          beamSeq += 1;
          const group: RenderedBeamGroup = {
            kind: 'beam',
            id: `beam-${beamSeq}`,
            notes: [a, b],
            beamLevel: Math.min(a.underlines, b.underlines),
          };
          segments.push(group);
          idx += 2;
          continue;
        }
        segments.push(run[idx]);
        idx += 1;
      }
      run = [];
    };

    for (const item of line.items) {
      if (item.kind === 'barline') {
        flushRun();
        segments.push({ id: item.id, kind: 'barline', barline: item.barline });
        continue;
      }
      const rNote = noteMap.get(item.id)!;
      lineNotes.push(rNote);
      if (rNote.underlines >= 1 && rNote.dots === 0) {
        run.push(rNote);
        // 若这个半拍音自身后面还带延长线 '-'，组完这拍就断开连梁
        if (rNote.dashes > 0) {
          flushRun();
        }
      } else {
        flushRun();
        segments.push(rNote);
      }
    }
    flushRun();

    lines.push({ id: line.id, segments, notes: lineNotes });
  }

  return { lines, allNotes };
}
