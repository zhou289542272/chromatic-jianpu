import { describe, expect, it } from 'vitest';
import { buildPlayEvents } from '../src/music/audio';
import { normalizeScoreDoc, parseScoreFromJson, serializeScoreToJson } from '../src/music/io';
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

  it('混合连梁（1/4拍 + 1/2拍）公共梁层数取最小值，且保留各自下划线层级', () => {
    const doc: ScoreDoc = {
      id: 't-mix-beam',
      title: '混合连梁',
      subtitle: '',
      author: '',
      sourceKey: 'C',
      octaveShift: 0,
      timeSignature: '4/4',
      bpm: 90,
      smartSlideSpell: false,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'a', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 2, dots: 0, dashes: 0 },
            { id: 'b', kind: 'note', degree: 2, accidental: 0, octave: 0, underlines: 1, dots: 0, dashes: 0 },
          ],
        },
      ],
      updatedAt: 1,
    };
    const rendered = convertScore(doc);
    const seg = rendered.lines[0].segments[0];
    expect(seg.kind).toBe('beam');
    if (seg.kind === 'beam') {
      expect(seg.beamLevel).toBe(1);
      expect(seg.notes.map((n) => n.underlines)).toEqual([2, 1]);
    }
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

  it('试听事件生成：同音延音链合并发声，异音圆滑保持分音衔接，支持从指定音符起播', () => {
    const doc: ScoreDoc = {
      id: 't-audio',
      title: '延音试听',
      subtitle: '',
      author: '',
      sourceKey: 'C',
      octaveShift: 0,
      timeSignature: '4/4',
      bpm: 60,
      smartSlideSpell: false,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'n1', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0, slurToId: 'n2' },
            { id: 'n2', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 1, slurToId: 'n3' },
            { id: 'n3', kind: 'note', degree: 1, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0 },
            { id: 'n4', kind: 'rest', degree: 0, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0 },
            { id: 'n5', kind: 'note', degree: 2, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0, slurToId: 'n6' },
            { id: 'n6', kind: 'note', degree: 3, accidental: 0, octave: 0, underlines: 0, dots: 0, dashes: 0 },
          ],
        },
      ],
      updatedAt: 1,
    };

    const rendered = convertScore(doc);
    const full = buildPlayEvents(rendered.allNotes, 60);
    expect(full.events).toHaveLength(3);
    // n1(1拍) + n2(2拍) + n3(1拍) 合并为 4 秒 × 0.92
    expect(full.events[0].noteIds).toEqual(['n1', 'n2', 'n3']);
    expect(full.events[0].durationSec).toBeCloseTo(4 * 0.92, 5);
    // n5 -> n6 异音圆滑保持两个独立发声，且 n5 采用 0.98 连奏占比
    expect(full.events[1].noteIds).toEqual(['n5']);
    expect(full.events[1].startSec).toBeCloseTo(5, 5);
    expect(full.events[1].durationSec).toBeCloseTo(0.98, 5);
    expect(full.events[2].noteIds).toEqual(['n6']);

    const sliced = buildPlayEvents(rendered.allNotes, 60, 'n5');
    expect(sliced.events).toHaveLength(2);
    expect(sliced.events[0].startSec).toBeCloseTo(0, 5);
  });

  it('JSON 导出导入与校验：重映射弧线 ID、防撞内置示范 ID、拦截非法输入并夹紧异常范围', () => {
    const sample = createSampleDocs()[0];
    // 给副本挂一条合法弧线测试重映射
    const withSlur: ScoreDoc = JSON.parse(JSON.stringify(sample));
    const n0 = withSlur.lines[0].items[0];
    const n1 = withSlur.lines[0].items[1];
    if (n0.kind === 'note' && n1.kind === 'note') {
      n0.slurToId = n1.id;
    }

    const json = serializeScoreToJson(withSlur);
    const imported = parseScoreFromJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.doc.id).not.toBe('sample-farewell');
      const a = imported.doc.lines[0].items[0];
      const b = imported.doc.lines[0].items[1];
      expect(a.id).not.toBe(n0.id);
      if (a.kind === 'note' && b.kind === 'note') {
        expect(a.slurToId).toBe(b.id);
      }
    }

    expect(parseScoreFromJson('not json').ok).toBe(false);
    expect(parseScoreFromJson(JSON.stringify({ hello: 'world' })).ok).toBe(false);

    const sanitized = normalizeScoreDoc({
      id: 'sample-birthday',
      title: '边界测试',
      sourceKey: 'INVALID',
      timeSignature: '9/9',
      bpm: 999,
      octaveShift: 9,
      lines: [
        {
          id: 'l1',
          items: [
            { id: 'x', kind: 'note', degree: 9, accidental: 5, octave: -5, underlines: 7, dots: 3, dashes: 9, slurToId: 'ghost' },
            { id: 'y', kind: 'barline', barline: 'BAD' },
          ],
        },
      ],
    });
    expect(sanitized).not.toBeNull();
    expect(sanitized!.id).not.toBe('sample-birthday');
    expect(sanitized!.sourceKey).toBe('C');
    expect(sanitized!.timeSignature).toBe('4/4');
    expect(sanitized!.bpm).toBe(200);
    expect(sanitized!.octaveShift).toBe(2);
    expect(sanitized!.lines[0].items[0]).toMatchObject({
      degree: 7,
      accidental: 1,
      octave: -2,
      underlines: 2,
      dots: 1,
      dashes: 3,
    });
    expect((sanitized!.lines[0].items[0] as { slurToId?: string }).slurToId).toBeUndefined();
    expect(sanitized!.lines[0].items[1]).toMatchObject({ kind: 'barline', barline: '|' });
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
