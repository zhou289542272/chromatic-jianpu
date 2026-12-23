import { isBuiltinSample } from './samples';
import { isValidKeySignature } from './transpose';
import type { BarlineKind, KeySignature, ScoreDoc, ScoreItem, ScoreLine, ScoreNote } from './types';

export const TIME_SIG_OPTIONS = ['4/4', '3/4', '2/4', '6/8'] as const;
export const BARLINE_OPTIONS: BarlineKind[] = ['|', '||', '|:', ':|', '|]'];

const BARLINE_SET = new Set<string>(BARLINE_OPTIONS);
const TIME_SIG_SET = new Set<string>(TIME_SIG_OPTIONS);
const EXPORT_FORMAT = 'chromatic-jianpu';
const EXPORT_VERSION = 1;

interface ScoreExportPayload {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  doc: ScoreDoc;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function cleanText(value: unknown, fallback: string, maxLen = 200): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeFileName(rawTitle: string, fallback = '半音阶口琴谱'): string {
  const cleaned = rawTitle.trim().replace(/[\\/:*?"<>|]/g, '_');
  return cleaned || fallback;
}

/**
 * 校验并规范化曲谱文档（供 localStorage 读取和 JSON 导入共用）
 * - 自动过滤非法字段、夹紧数值范围
 * - 导入时强制重建 ID，防止与内置示范谱或现有曲谱冲突，并同步重映射延音/圆滑弧线引用
 */
export function normalizeScoreDoc(
  raw: unknown,
  options: { forceNewId?: boolean } = {},
): ScoreDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  if (!Array.isArray(src.lines)) return null;

  const forceNewId = Boolean(options.forceNewId);
  const rawId = typeof src.id === 'string' && src.id.trim() ? src.id.trim() : '';
  const id =
    forceNewId || !rawId || isBuiltinSample(rawId) ? makeId('doc') : rawId;

  const sourceKey: KeySignature = isValidKeySignature(src.sourceKey) ? src.sourceKey : 'C';
  const timeSignature =
    typeof src.timeSignature === 'string' && TIME_SIG_SET.has(src.timeSignature)
      ? src.timeSignature
      : '4/4';

  const idMap = new Map<string, string>();
  const rawSlurs: Array<{ note: ScoreNote; rawTarget: string }> = [];
  const lines: ScoreLine[] = [];
  const seenItemIds = new Set<string>();

  const allocateItemId = (prefix: string, candidate: unknown): string => {
    const oldId = typeof candidate === 'string' && candidate.trim() ? candidate.trim() : '';
    let nextId = !forceNewId && oldId && !seenItemIds.has(oldId) ? oldId : makeId(prefix);
    while (seenItemIds.has(nextId)) {
      nextId = makeId(prefix);
    }
    seenItemIds.add(nextId);
    if (oldId && !idMap.has(oldId)) {
      idMap.set(oldId, nextId);
    }
    return nextId;
  };

  for (const rawLine of src.lines) {
    if (!rawLine || typeof rawLine !== 'object') continue;
    const lineObj = rawLine as Record<string, unknown>;
    if (!Array.isArray(lineObj.items)) continue;

    const lineId =
      !forceNewId && typeof lineObj.id === 'string' && lineObj.id.trim()
        ? lineObj.id.trim()
        : makeId('l');
    const items: ScoreItem[] = [];

    for (const rawItem of lineObj.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const itemObj = rawItem as Record<string, unknown>;

      if (itemObj.kind === 'barline') {
        const barline: BarlineKind =
          typeof itemObj.barline === 'string' && BARLINE_SET.has(itemObj.barline)
            ? (itemObj.barline as BarlineKind)
            : '|';
        items.push({
          id: allocateItemId('bar', itemObj.id),
          kind: 'barline',
          barline,
        });
        continue;
      }

      if (itemObj.kind !== 'note' && itemObj.kind !== 'rest') continue;
      const isRest = itemObj.kind === 'rest' || itemObj.degree === 0;
      const degree = isRest ? 0 : clampInt(itemObj.degree, 1, 7, 1);

      const note: ScoreNote = {
        id: allocateItemId('n', itemObj.id),
        kind: isRest ? 'rest' : 'note',
        degree,
        accidental: isRest ? 0 : clampInt(itemObj.accidental, -1, 1, 0),
        octave: isRest ? 0 : clampInt(itemObj.octave, -2, 2, 0),
        underlines: clampInt(itemObj.underlines, 0, 2, 0),
        dots: clampInt(itemObj.dots, 0, 1, 0),
        dashes: clampInt(itemObj.dashes, 0, 3, 0),
        explicitEnharmonic: Boolean(itemObj.explicitEnharmonic),
      };

      if (!isRest && typeof itemObj.slurToId === 'string' && itemObj.slurToId.trim()) {
        rawSlurs.push({ note, rawTarget: itemObj.slurToId.trim() });
      }
      items.push(note);
    }

    lines.push({ id: lineId, items });
  }

  if (lines.length === 0) {
    lines.push({ id: makeId('l'), items: [] });
  }

  // 收集按顺序排列的有效音符位置，确保 slurToId 只指向后续真实存在的音符
  const noteOrder = new Map<string, number>();
  let order = 0;
  for (const line of lines) {
    for (const item of line.items) {
      if (item.kind === 'note') {
        noteOrder.set(item.id, order++);
      }
    }
  }

  for (const { note, rawTarget } of rawSlurs) {
    const mappedTarget = idMap.get(rawTarget);
    const fromIdx = noteOrder.get(note.id);
    const toIdx = mappedTarget ? noteOrder.get(mappedTarget) : undefined;
    if (mappedTarget && fromIdx !== undefined && toIdx !== undefined && toIdx > fromIdx) {
      note.slurToId = mappedTarget;
    }
  }

  return {
    id,
    title: cleanText(src.title, '未命名曲谱', 120),
    subtitle: cleanText(src.subtitle, '', 160),
    author: cleanText(src.author, '', 80),
    sourceKey,
    octaveShift: clampInt(src.octaveShift, -2, 2, 0),
    timeSignature,
    bpm: clampInt(src.bpm, 40, 200, 76),
    smartSlideSpell: typeof src.smartSlideSpell === 'boolean' ? src.smartSlideSpell : true,
    locked: Boolean(src.locked),
    lines,
    updatedAt:
      typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt)
        ? src.updatedAt
        : Date.now(),
  };
}

export function serializeScoreToJson(doc: ScoreDoc): string {
  const payload: ScoreExportPayload = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    doc,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportScoreToJsonFile(doc: ScoreDoc): void {
  const json = serializeScoreToJson(doc);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `${sanitizeFileName(doc.title)}.json`;
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseScoreFromJson(
  text: string,
): { ok: true; doc: ScoreDoc } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: '文件不是有效的 JSON 格式' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '曲谱文件内容为空或格式不正确' };
  }

  const envelope = parsed as Record<string, unknown>;
  if (envelope.format !== EXPORT_FORMAT || envelope.version !== EXPORT_VERSION || !envelope.doc) {
    return { ok: false, error: '不是本工具导出的曲谱 JSON 文件（需为 v1 格式）' };
  }

  const doc = normalizeScoreDoc(envelope.doc, { forceNewId: true });
  if (!doc) {
    return { ok: false, error: '曲谱数据不完整，无法导入' };
  }

  return { ok: true, doc };
}
