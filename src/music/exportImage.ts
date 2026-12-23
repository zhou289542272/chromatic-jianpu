import { sanitizeFileName } from './io';
import type { BarlineKind, RenderedNote, RenderedScore, ScoreDoc } from './types';

interface NoteCoord {
  x: number;
  y: number;
  lineIndex: number;
  octaveDots: number;
}

/**
 * 纯 Canvas 2D 导出高清白底黑字 PNG 谱图（2× 清晰度，清爽干净！）
 * 零第三方依赖、完全离线秒出图。
 */
export function exportScoreToPng(doc: ScoreDoc, score: RenderedScore): void {
  const scale = 2;
  const width = 980;
  const padX = 56;
  const lineHeight = 84;
  const headerHeight = 166;
  const footerPad = 48;
  const height = Math.max(420, headerHeight + score.lines.length * lineHeight + footerPad);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // 纯白背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#111111';
  ctx.strokeStyle = '#111111';

  // 居中大标题
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(doc.title.trim() || '未命名曲谱', width / 2, 56);

  // 副标题
  if (doc.subtitle.trim()) {
    ctx.font = '400 17px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = '#222222';
    ctx.fillText(doc.subtitle.trim(), width / 2, 104);
  }

  // 右上制谱署名
  if (doc.author.trim()) {
    ctx.textAlign = 'right';
    ctx.font = '400 14px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = '#333333';
    ctx.fillText(doc.author.trim(), width - padX, 74);
  }

  // 左上 1 = C 4/4 与 ♩ = BPM
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'left';
  ctx.font = '500 20px "Cambria", "Times New Roman", "Microsoft YaHei", serif';
  ctx.fillText('1 = C', padX, 82);

  const [num, den] = doc.timeSignature.split('/');
  ctx.textAlign = 'center';
  ctx.font = '500 17px "Cambria", "Times New Roman", serif';
  ctx.fillText(num || '4', padX + 64, 70);
  ctx.fillText(den || '4', padX + 64, 94);
  ctx.beginPath();
  ctx.lineWidth = 1.4;
  ctx.moveTo(padX + 54, 82);
  ctx.lineTo(padX + 74, 82);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '500 18px "Segoe UI Symbol", "Microsoft YaHei", serif';
  ctx.fillText(`♩ = ${doc.bpm}`, padX + 4, 118);

  // 测量每个音符/连梁/小节线的宽度
  const noteCoords = new Map<string, NoteCoord>();

  const measureNoteWidth = (note: RenderedNote, insideBeam: boolean): number => {
    const base = note.showSharp ? 31 : 22;
    const dotExtra = note.dots > 0 ? 10 : 0;
    const dashExtra = note.dashes * 28;
    return base + dotExtra + dashExtra + (insideBeam ? 3 : 8);
  };

  const measureBarlineWidth = (barline: BarlineKind): number => {
    if (barline === '|') return 18;
    if (barline === '||' || barline === '|]') return 22;
    return 28;
  };

  const drawBarline = (kind: BarlineKind, x: number, centerY: number) => {
    ctx.strokeStyle = '#111111';
    ctx.fillStyle = '#111111';
    const top = centerY - 16;
    const bot = centerY + 14;
    const drawThin = (px: number) => {
      ctx.beginPath();
      ctx.lineWidth = 1.3;
      ctx.moveTo(px, top);
      ctx.lineTo(px, bot);
      ctx.stroke();
    };
    const drawThick = (px: number) => {
      ctx.fillRect(px - 1.6, top, 3.2, bot - top);
    };
    const drawDots = (px: number) => {
      ctx.beginPath();
      ctx.arc(px, centerY - 6, 1.8, 0, Math.PI * 2);
      ctx.arc(px, centerY + 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    };
    if (kind === '|') drawThin(x);
    else if (kind === '||') {
      drawThin(x - 2.5);
      drawThin(x + 2.5);
    } else if (kind === '|]') {
      drawThin(x - 3);
      drawThick(x + 2.5);
    } else if (kind === '|:') {
      drawThick(x - 5);
      drawThin(x);
      drawDots(x + 6);
    } else if (kind === ':|') {
      drawDots(x - 6);
      drawThin(x);
      drawThick(x + 5);
    }
  };

  const drawNoteGlyph = (
    note: RenderedNote,
    startX: number,
    centerY: number,
    drawOwnUnderline: boolean,
    extraUnderlineStartLevel: number,
    coordInfo: { lineIndex: number; drawScale: number; offsetX: number },
  ): number => {
    let cursor = startX;
    const accW = note.showSharp ? 10 : 0;
    const digitCenterX = cursor + accW + 8;

    ctx.fillStyle = '#111111';
    if (note.showSharp) {
      ctx.font = '700 13px "Segoe UI Symbol", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('#', cursor + 4, centerY - 8);
    }

    ctx.font = '500 22px "Cambria", "Times New Roman", "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(note.degree), digitCenterX, centerY);

    noteCoords.set(note.id, {
      x: coordInfo.offsetX + digitCenterX * coordInfo.drawScale,
      y: centerY,
      lineIndex: coordInfo.lineIndex,
      octaveDots: note.octaveDots,
    });

    // 高音点
    if (note.octaveDots > 0) {
      for (let d = 0; d < note.octaveDots; d++) {
        ctx.beginPath();
        ctx.arc(digitCenterX, centerY - 16 - d * 6, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 单音自己的下划线，或连梁组内高阶音符（如 1/4拍 与 1/2拍 混组）的短减时线
    let lowDotY = centerY + 18;
    if (drawOwnUnderline && note.underlines > 0) {
      for (let u = 0; u < note.underlines; u++) {
        ctx.beginPath();
        ctx.lineWidth = 1.6;
        ctx.moveTo(cursor + accW - 2, centerY + 13 + u * 4);
        ctx.lineTo(cursor + accW + 17, centerY + 13 + u * 4);
        ctx.stroke();
      }
      lowDotY = centerY + 14 + note.underlines * 4 + 5;
    } else if (!drawOwnUnderline && note.underlines > 0) {
      for (let u = extraUnderlineStartLevel; u < note.underlines; u++) {
        ctx.beginPath();
        ctx.lineWidth = 1.6;
        ctx.moveTo(cursor + accW - 1, centerY + 13 + u * 4);
        ctx.lineTo(cursor + accW + 17, centerY + 13 + u * 4);
        ctx.stroke();
      }
      lowDotY = centerY + 14 + note.underlines * 4 + 5;
    }

    // 低音点
    if (note.octaveDots < 0) {
      const count = Math.abs(note.octaveDots);
      for (let d = 0; d < count; d++) {
        ctx.beginPath();
        ctx.arc(digitCenterX, lowDotY + d * 6, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    cursor += accW + 18;

    // 附点
    if (note.dots > 0) {
      ctx.beginPath();
      ctx.arc(cursor + 2, centerY + 3, 2, 0, Math.PI * 2);
      ctx.fill();
      cursor += 10;
    }

    // 增时线 '-'
    for (let k = 0; k < note.dashes; k++) {
      ctx.beginPath();
      ctx.lineWidth = 1.6;
      ctx.moveTo(cursor + 8, centerY);
      ctx.lineTo(cursor + 21, centerY);
      ctx.stroke();
      cursor += 28;
    }

    return cursor;
  };

  // 逐行绘制（超宽行整体等比缩放，保证字形和连梁严格对齐且绝不裁边）
  const maxContentW = width - padX * 2;
  for (let li = 0; li < score.lines.length; li++) {
    const line = score.lines[li];
    const centerY = headerHeight + li * lineHeight + 28;

    let rawW = 0;
    for (const seg of line.segments) {
      if (seg.kind === 'barline') rawW += measureBarlineWidth(seg.barline);
      else if (seg.kind === 'beam') {
        for (const n of seg.notes) rawW += measureNoteWidth(n, true);
        rawW += 8;
      } else {
        rawW += measureNoteWidth(seg, false);
      }
    }

    const drawScale = rawW > maxContentW ? maxContentW / rawW : 1;
    const finalW = rawW * drawScale;
    const offsetX = padX + (rawW < maxContentW * 0.72 ? 0 : (maxContentW - finalW) / 2);
    const coordInfo = {
      lineIndex: li,
      drawScale,
      offsetX,
    };

    ctx.save();
    ctx.translate(offsetX, centerY);
    ctx.scale(drawScale, drawScale);

    let x = 0;
    for (const seg of line.segments) {
      if (seg.kind === 'barline') {
        const bw = measureBarlineWidth(seg.barline);
        drawBarline(seg.barline, x + bw / 2, 0);
        x += bw;
      } else if (seg.kind === 'beam') {
        const beamStart = x;
        let beamLineStartX = beamStart;
        let beamLineEndX = beamStart;

        for (let ni = 0; ni < seg.notes.length; ni++) {
          const nt = seg.notes[ni];
          const w = measureNoteWidth(nt, true);
          const accW = nt.showSharp ? 10 : 0;
          if (ni === 0) beamLineStartX = x + 1;
          drawNoteGlyph(nt, x, 0, false, seg.beamLevel, {
            ...coordInfo,
            offsetX,
          });
          beamLineEndX = x + accW + 17;
          x += w;
        }

        // 画一整根无缝连着的公共减时线（与 transpose.ts beamLevel 保持一致）
        const beamCount = Math.max(1, seg.beamLevel);
        for (let u = 0; u < beamCount; u++) {
          ctx.beginPath();
          ctx.lineWidth = 1.8;
          ctx.moveTo(beamLineStartX, 13 + u * 4);
          ctx.lineTo(beamLineEndX, 13 + u * 4);
          ctx.stroke();
        }
        x += 8;
      } else {
        drawNoteGlyph(seg, x, 0, true, 0, {
          ...coordInfo,
          offsetX,
        });
        x += measureNoteWidth(seg, false);
      }
    }
    ctx.restore();

    // 修正跨行弧线记录的 y 坐标（局部坐标原点为 centerY）
    for (const nt of line.notes) {
      const c = noteCoords.get(nt.id);
      if (c) c.y = centerY;
    }
  }

  // 绘制圆滑/延音弧线（避让高音点，并支持跨行半弧）
  const topOffset = (octaveDots: number) =>
    octaveDots > 0 ? 16 + octaveDots * 6 + 4 : 16;

  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.4;
  for (const nt of score.allNotes) {
    if (!nt.slurToId) continue;
    const from = noteCoords.get(nt.id);
    const to = noteCoords.get(nt.slurToId);
    if (!from || !to) continue;

    const y1 = from.y - topOffset(from.octaveDots);
    const y2 = to.y - topOffset(to.octaveDots);

    if (from.lineIndex === to.lineIndex) {
      const midX = (from.x + to.x) / 2;
      const arcLift = Math.min(24, Math.max(16, (to.x - from.x) * 0.2));
      const peakY = Math.min(y1, y2) - arcLift;
      ctx.beginPath();
      ctx.moveTo(from.x, y1);
      ctx.quadraticCurveTo(midX, peakY, to.x, y2);
      ctx.stroke();
    } else {
      // 跨行弧线：柔和的右出半弧与左入半弧，不贴边竖折
      const outEndX = Math.min(width - 16, from.x + 28);
      ctx.beginPath();
      ctx.moveTo(from.x, y1);
      ctx.quadraticCurveTo((from.x + outEndX) / 2, y1 - 12, outEndX, y1 - 2);
      ctx.stroke();

      const inStartX = Math.max(16, to.x - 28);
      ctx.beginPath();
      ctx.moveTo(inStartX, y2 - 2);
      ctx.quadraticCurveTo((inStartX + to.x) / 2, y2 - 12, to.x, y2);
      ctx.stroke();
    }
  }

  const link = document.createElement('a');
  link.download = `${sanitizeFileName(doc.title)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
