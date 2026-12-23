import { describe, expect, it } from 'vitest';
import { createSampleDocs } from '../src/music/samples';
import { convertScore } from '../src/music/transpose';
import type { ScoreDoc } from '../src/music/types';

function collectBarBeats(doc: ScoreDoc): number[] {
  const barBeats: number[] = [];
  let acc = 0;
  for (const line of doc.lines) {
    for (const item of line.items) {
      if (item.kind === 'barline') {
        barBeats.push(acc);
        acc = 0;
      } else {
        const base = 1 / Math.pow(2, item.underlines);
        acc += base + (item.dots ? base / 2 : 0) + item.dashes;
      }
    }
  }
  return barBeats;
}

describe('极简半音阶口琴转谱引擎', () => {
  it('1=C 原谱保留显式 #7 和 #3，连续半拍两两成连梁组，并保留弧线连接', () => {
    const doc: ScoreDoc = {
      id: 't-enh',
      title: '测试',
      subtitle: '',
      author: '',
      sourceKey: 'C',
      octaveShift: 0,
      timeSignature: '4/4',
      bpm: 72,
      smartSlideSpell: true,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'n1', kind: 'note', degree: 7, accidental: 1, octave: -1, underlines: 1, dots: 0, dashes: 0, explicitEnharmonic: true },
            { id: 'n2', kind: 'note', degree: 6, accidental: 1, octave: -1, underlines: 1, dots: 0, dashes: 0 },
            { id: 'n3', kind: 'note', degree: 2, accidental: 1, octave: 0, underlines: 1, dots: 0, dashes: 0 },
            { id: 'n4', kind: 'note', degree: 3, accidental: 1, octave: 0, underlines: 1, dots: 0, dashes: 0, explicitEnharmonic: true, slurToId: 'n5' },
            { id: 'bar1', kind: 'barline', barline: '|' },
            { id: 'n5', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 3 },
          ],
        },
      ],
      updatedAt: 1,
    };

    const rendered = convertScore(doc);
    const line1 = rendered.lines[0];
    expect(line1.notes[0]).toMatchObject({ degree: 7, showSharp: true, octaveDots: -1 });
    expect(line1.notes[3]).toMatchObject({ degree: 3, showSharp: true, octaveDots: 0, slurToId: 'n5' });
    expect(line1.segments.filter((s) => s.kind === 'beam')).toHaveLength(2);
  });

  it('非 C 调转成 1=C 纯 # 谱：开启顺手推键时，紧挨 # 的 4→#3、1→#7（八度点精确）', () => {
    const doc: ScoreDoc = {
      id: 't1',
      title: '测试',
      subtitle: '',
      author: '',
      sourceKey: 'bE',
      octaveShift: 0,
      timeSignature: '4/4',
      bpm: 72,
      smartSlideSpell: true,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'n1', kind: 'note', degree: 5, accidental: 0, octave: -1, underlines: 1, dots: 0, dashes: 0 },
            { id: 'n2', kind: 'note', degree: 6, accidental: 0, octave: -1, underlines: 1, dots: 0, dashes: 0 },
            { id: 'n3', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 1, dots: 0, dashes: 0 },
            { id: 'n4', kind: 'note', degree: 2, accidental: 0, octave: 0, underlines: 1, dots: 0, dashes: 0 },
          ],
        },
      ],
      updatedAt: 1,
    };

    const rendered = convertScore(doc);
    expect(rendered.allNotes[0]).toMatchObject({ degree: 6, showSharp: true, octaveDots: -1 });
    expect(rendered.allNotes[1]).toMatchObject({ degree: 7, showSharp: true, octaveDots: -1 });
    expect(rendered.allNotes[2]).toMatchObject({ degree: 2, showSharp: true, octaveDots: 0 });
    expect(rendered.allNotes[3]).toMatchObject({ degree: 3, showSharp: true, octaveDots: 0 });
  });

  it('同音延音弧线首尾拼写保持一致（避免出现 #3 ⌒ 4 断裂）', () => {
    const doc: ScoreDoc = {
      id: 't-slur',
      title: '延音测试',
      subtitle: '',
      author: '',
      sourceKey: '#F',
      octaveShift: -1,
      timeSignature: '4/4',
      bpm: 82,
      smartSlideSpell: true,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'a', kind: 'note', degree: 6, accidental: 0, octave: 0, underlines: 2, dots: 0, dashes: 0 },
            { id: 'b', kind: 'note', degree: 7, accidental: 0, octave: 0, underlines: 2, dots: 0, dashes: 0, slurToId: 'c' },
            { id: 'c', kind: 'note', degree: 7, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0 },
          ],
        },
      ],
      updatedAt: 1,
    };
    const rendered = convertScore(doc);
    expect(rendered.allNotes[1]).toMatchObject({ degree: 3, showSharp: true });
    expect(rendered.allNotes[2]).toMatchObject({ degree: 3, showSharp: true });
  });

  it('仅保留两首公版示范谱：《送别》与《生日快乐》，拍数与转换均正确', () => {
    const samples = createSampleDocs();
    expect(samples.map((d) => d.id)).toEqual(['sample-farewell', 'sample-birthday']);

    const farewell = samples[0];
    const fwRendered = convertScore(farewell);
    expect(fwRendered.allNotes.some((nt) => nt.degree === 4 && nt.showSharp)).toBe(true);
    const fwBeats = collectBarBeats(farewell);
    expect(fwBeats).toHaveLength(8);
    fwBeats.forEach((b) => expect(b).toBeCloseTo(4, 5));

    const birthday = samples[1];
    const bdRendered = convertScore(birthday);
    expect(bdRendered.allNotes.some((nt) => nt.degree === 6 && nt.showSharp)).toBe(true);
    const bdBeats = collectBarBeats(birthday);
    expect(bdBeats).toHaveLength(9);
    expect(bdBeats[0]).toBeCloseTo(1, 5);
    bdBeats.slice(1).forEach((b) => expect(b).toBeCloseTo(3, 5));
  });
});
