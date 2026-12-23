import type { BarlineKind, RenderedNote, RenderedScore, ScoreDoc, ScoreItem, ScoreLine, ScoreNote } from './types';

let seq = 1;
const nid = (prefix: string) => `${prefix}-${seq++}`;

function n(
  degree: number,
  opts: Partial<Omit<ScoreNote, 'id' | 'kind' | 'degree'>> = {},
): ScoreNote {
  return {
    id: nid('n'),
    kind: degree === 0 ? 'rest' : 'note',
    degree,
    accidental: opts.accidental ?? 0,
    octave: opts.octave ?? 0,
    underlines: opts.underlines ?? 0,
    dots: opts.dots ?? 0,
    dashes: opts.dashes ?? 0,
    slurToId: opts.slurToId,
    explicitEnharmonic: opts.explicitEnharmonic,
  };
}

function b(barline: BarlineKind = '|') {
  return { id: nid('bar'), kind: 'barline' as const, barline };
}

function makeFarewellDoc(): ScoreDoc {
  const lines: ScoreLine[] = [
    {
      id: nid('l'),
      items: [
        n(5), n(3, { underlines: 1 }), n(5, { underlines: 1 }), n(1, { octave: 1, dashes: 1 }), b(),
        n(6), n(1, { octave: 1 }), n(5, { dashes: 1 }), b(),
      ],
    },
    {
      id: nid('l'),
      items: [
        n(5), n(1, { underlines: 1 }), n(2, { underlines: 1 }), n(3),
        n(2, { underlines: 1 }), n(1, { underlines: 1 }), b(),
        n(2, { dashes: 3 }), b(),
      ],
    },
    {
      id: nid('l'),
      items: [
        n(5), n(3, { underlines: 1 }), n(5, { underlines: 1 }),
        n(1, { octave: 1, dots: 1 }), n(7, { underlines: 1 }), b(),
        n(6), n(1, { octave: 1 }), n(5, { dashes: 1 }), b(),
      ],
    },
    {
      id: nid('l'),
      items: [
        n(5), n(2, { underlines: 1 }), n(3, { underlines: 1 }), n(4), n(7, { octave: -1 }), b(),
        n(1, { dashes: 3 }), b('||'),
      ],
    },
  ];

  return {
    id: 'sample-farewell',
    title: '送别',
    subtitle: '原调 1=G，已自动转成 1=C 带 # 谱',
    author: '',
    sourceKey: 'G',
    octaveShift: 0,
    timeSignature: '4/4',
    bpm: 76,
    smartSlideSpell: true,
    lines,
    updatedAt: 1,
  };
}

function makeBirthdayDoc(): ScoreDoc {
  const lines: ScoreLine[] = [
    {
      id: nid('l'),
      items: [
        n(5, { octave: -1, underlines: 1 }), n(5, { octave: -1, underlines: 1 }), b(),
        n(6, { octave: -1 }), n(5, { octave: -1 }), n(1), b(),
        n(7, { octave: -1, dashes: 1 }),
        n(5, { octave: -1, underlines: 1 }), n(5, { octave: -1, underlines: 1 }), b(),
        n(6, { octave: -1 }), n(5, { octave: -1 }), n(2), b(),
      ],
    },
    {
      id: nid('l'),
      items: [
        n(1, { dashes: 1 }),
        n(5, { octave: -1, underlines: 1 }), n(5, { octave: -1, underlines: 1 }), b(),
        n(5), n(3), n(1), b(),
        n(7, { octave: -1 }), n(6, { octave: -1, dashes: 1 }), b(),
        n(4, { underlines: 1 }), n(4, { underlines: 1 }), n(3), n(1), b(),
        n(2), n(1, { dashes: 1 }), b('||'),
      ],
    },
  ];

  return {
    id: 'sample-birthday',
    title: '生日快乐',
    subtitle: '原调 1=F，原谱 4 自动转成 #6',
    author: '',
    sourceKey: 'F',
    octaveShift: 0,
    timeSignature: '3/4',
    bpm: 108,
    smartSlideSpell: true,
    lines,
    updatedAt: 2,
  };
}

export const BUILTIN_SAMPLE_IDS = new Set([
  'sample-farewell',
  'sample-birthday',
]);

export function isBuiltinSample(id: string): boolean {
  return BUILTIN_SAMPLE_IDS.has(id);
}

export function createSampleDocs(): ScoreDoc[] {
  return [makeFarewellDoc(), makeBirthdayDoc()].map((d) => ({
    ...d,
    locked: true,
  }));
}

export function duplicateAsEditableDoc(source: ScoreDoc): ScoreDoc {
  const copy = cloneDoc(source);
  copy.id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  copy.title = source.title.trim() ? `${source.title.trim()}（自改）` : '我的曲谱';
  copy.locked = false;
  copy.updatedAt = Date.now();
  return copy;
}

export function createEmptyDoc(): ScoreDoc {
  return {
    id: `doc-${Date.now()}`,
    title: '我的新曲谱',
    subtitle: '半音阶口琴谱',
    author: '',
    sourceKey: 'G',
    octaveShift: 0,
    timeSignature: '4/4',
    bpm: 76,
    smartSlideSpell: true,
    lines: [{ id: `line-${Date.now()}`, items: [] }],
    updatedAt: Date.now(),
  };
}

export function cloneDoc(doc: ScoreDoc): ScoreDoc {
  return JSON.parse(JSON.stringify(doc)) as ScoreDoc;
}

export function ensureUniqueIds(item: ScoreItem): ScoreItem {
  return { ...item, id: `${item.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
}

export function findNotePosition(
  score: RenderedScore,
  noteId: string,
): RenderedNote | undefined {
  return score.allNotes.find((x) => x.id === noteId);
}
