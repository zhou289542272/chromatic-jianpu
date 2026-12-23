import { useLayoutEffect, useRef, useState } from 'react';
import type { BarlineKind, RenderedNote, RenderedScore, ScoreDoc } from '../music/types';

interface ScorePaperProps {
  doc: ScoreDoc;
  score: RenderedScore;
  readonly?: boolean;
  selectedId: string | null;
  playStartId: string | null;
  playingId: string | null;
  slurStartId: string | null;
  onSelectNote: (note: RenderedNote) => void;
  onSelectBarline: (barlineId: string) => void;
  onSelectLineEnd: (lineIndex: number) => void;
}

interface SlurPath {
  key: string;
  d: string;
}

function NoteGlyph({
  note,
  isSelected,
  isPlayStart,
  isPlaying,
  isSlurStart,
  insideBeam,
  beamLevel,
  onClick,
}: {
  note: RenderedNote;
  isSelected: boolean;
  isPlayStart: boolean;
  isPlaying: boolean;
  isSlurStart: boolean;
  insideBeam: boolean;
  beamLevel: number;
  onClick: () => void;
}) {
  const upperDots = note.octaveDots > 0 ? note.octaveDots : 0;
  const lowerDots = note.octaveDots < 0 ? Math.abs(note.octaveDots) : 0;
  const extraUnderlines = insideBeam ? Math.max(0, note.underlines - beamLevel) : note.underlines;

  return (
    <button
      type="button"
      data-note-id={note.id}
      className={[
        'sp-note',
        insideBeam ? 'in-beam' : '',
        isSelected ? 'is-selected' : '',
        isPlayStart ? 'is-play-start' : '',
        isPlaying ? 'is-playing' : '',
        isSlurStart ? 'is-slur-start' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={note.kind === 'rest' ? '休止符（点此设为试听起点）' : '点此试听并设为播放起点'}
    >
      {isPlayStart && <span className="sp-start-marker no-print" aria-hidden="true" />}
      <span className="sp-upper-dots" aria-hidden="true">
        {Array.from({ length: upperDots }).map((_, i) => (
          <i key={i} />
        ))}
      </span>

      <span className="sp-core">
        {note.showSharp && <span className="sp-sharp">#</span>}
        <span className="sp-digit">{note.degree}</span>
        {note.dots > 0 && <span className="sp-aug-dot" aria-hidden="true" />}
      </span>

      {/* 单音画完整减时线；连梁组内保留公共横线占位，若自身层数更高（如 1/4拍 混 1/2拍）补短减时线 */}
      <span className="sp-under-area" aria-hidden="true">
        {Array.from({ length: extraUnderlines }).map((_, i) => (
          <i key={i} className="sp-uline" />
        ))}
      </span>

      <span className="sp-lower-dots" aria-hidden="true">
        {Array.from({ length: lowerDots }).map((_, i) => (
          <i key={i} />
        ))}
      </span>
    </button>
  );
}

function BarlineGlyph({
  id,
  kind,
  isSelected,
  readonly,
  onClick,
}: {
  id: string;
  kind: BarlineKind;
  isSelected: boolean;
  readonly: boolean;
  onClick: () => void;
}) {
  const cls = `sp-barline ${kind === '||' ? 'is-double' : kind === '|]' ? 'is-final' : ''} ${isSelected ? 'is-selected' : ''} ${readonly ? 'is-readonly' : ''}`.trim();
  const inner =
    kind === '||' ? (
      <>
        <i className="thin" />
        <i className="thin" />
      </>
    ) : kind === '|]' ? (
      <>
        <i className="thin" />
        <i className="thick" />
      </>
    ) : kind === '|:' ? (
      <>
        <i className="thick" />
        <i className="thin" />
        <span className="dots"><b /><b /></span>
      </>
    ) : kind === ':|' ? (
      <>
        <span className="dots"><b /><b /></span>
        <i className="thin" />
        <i className="thick" />
      </>
    ) : (
      <i className="thin" />
    );

  if (readonly) {
    return (
      <span data-barline-id={id} className={cls} aria-hidden="true">
        {inner}
      </span>
    );
  }

  return (
    <button
      type="button"
      data-barline-id={id}
      className={cls}
      aria-label="小节线"
      title="点此选中小节线，可切换样式或在此后插音"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {inner}
    </button>
  );
}

/** 纯白底极简出版级半音阶口琴谱纸 */
export function ScorePaper({
  doc,
  score,
  readonly = false,
  selectedId,
  playStartId,
  playingId,
  slurStartId,
  onSelectNote,
  onSelectBarline,
  onSelectLineEnd,
}: ScorePaperProps) {
  const paperRef = useRef<HTMLDivElement | null>(null);
  const [slurPaths, setSlurPaths] = useState<SlurPath[]>([]);
  const [num = '4', den = '4'] = doc.timeSignature.split('/');

  // 根据音符真实屏幕位置画跨音符/跨小节/跨行圆滑弧线，并自动避让高音点
  useLayoutEffect(() => {
    const computeSlurs = () => {
      const container = paperRef.current;
      if (!container) return;
      const cRect = container.getBoundingClientRect();
      const paths: SlurPath[] = [];

      const getAnchor = (noteId: string) => {
        const noteEl = container.querySelector(`[data-note-id="${noteId}"]`) as HTMLElement | null;
        if (!noteEl) return null;
        const digitEl = noteEl.querySelector('.sp-digit') as HTMLElement | null;
        if (!digitEl) return null;
        const dRect = digitEl.getBoundingClientRect();
        const dots = noteEl.querySelectorAll('.sp-upper-dots i');
        let topY = dRect.top - cRect.top - 2;
        if (dots.length > 0) {
          const topDotRect = dots[0].getBoundingClientRect();
          topY = topDotRect.top - cRect.top - 4;
        }
        return {
          x: dRect.left + dRect.width / 2 - cRect.left,
          y: topY,
        };
      };

      for (const nt of score.allNotes) {
        if (!nt.slurToId) continue;
        const target = score.allNotes.find((x) => x.id === nt.slurToId);
        if (!target) continue;
        const from = getAnchor(nt.id);
        const to = getAnchor(target.id);
        if (!from || !to) continue;

        if (nt.lineIndex === target.lineIndex && Math.abs(from.y - to.y) <= 28) {
          const mx = (from.x + to.x) / 2;
          const peakY = Math.min(from.y, to.y) - Math.min(24, Math.max(15, (to.x - from.x) * 0.24));
          paths.push({
            key: `${nt.id}-${nt.slurToId}`,
            d: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${mx.toFixed(1)} ${peakY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
          });
        } else {
          // 跨行/换行折返弧线：拆成柔和的右出半弧与左入半弧，不贴边竖折
          const outX = Math.min(cRect.width - 16, from.x + 28);
          paths.push({
            key: `${nt.id}-${nt.slurToId}-out`,
            d: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${((from.x + outX) / 2).toFixed(1)} ${(from.y - 12).toFixed(1)} ${outX.toFixed(1)} ${(from.y - 2).toFixed(1)}`,
          });
          const inX = Math.max(16, to.x - 28);
          paths.push({
            key: `${nt.id}-${nt.slurToId}-in`,
            d: `M ${inX.toFixed(1)} ${(to.y - 2).toFixed(1)} Q ${((inX + to.x) / 2).toFixed(1)} ${(to.y - 12).toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
          });
        }
      }
      setSlurPaths(paths);
    };

    computeSlurs();
    const ro = new ResizeObserver(computeSlurs);
    if (paperRef.current) ro.observe(paperRef.current);
    window.addEventListener('resize', computeSlurs);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeSlurs);
    };
  }, [score, doc.title, doc.subtitle, doc.timeSignature]);

  return (
    <article ref={paperRef} className="score-paper" aria-label="C调半音阶口琴谱">
      {/* 跨音符/跨小节圆滑弧线层 */}
      {slurPaths.length > 0 && (
        <svg className="sp-slur-layer" aria-hidden="true">
          {slurPaths.map((p) => (
            <path key={p.key} d={p.d} fill="none" stroke="#111111" strokeWidth="1.4" strokeLinecap="round" />
          ))}
        </svg>
      )}

      {/* 出版级三栏头部 */}
      <header className="sp-header">
        <div className="sp-header-left">
          <div className="sp-key-line">
            <span className="sp-key-text">1 = C</span>
            <span className="sp-timesig" aria-label={`${num}/${den}拍`}>
              <span>{num}</span>
              <i />
              <span>{den}</span>
            </span>
          </div>
          <div className="sp-tempo-line">♩ = {doc.bpm}</div>
        </div>

        <div className="sp-header-center">
          <h2 className="sp-title">{doc.title.trim() || '未命名曲谱'}</h2>
          {doc.subtitle.trim() && <p className="sp-subtitle">{doc.subtitle.trim()}</p>}
        </div>

        <div className="sp-header-right">
          {doc.author.trim() && <span className="sp-author">{doc.author.trim()}</span>}
        </div>
      </header>

      {/* 正文行 */}
      <div className="sp-body">
        {score.lines.every((l) => l.segments.length === 0) ? (
          <div className="sp-empty">
            <p className="sp-empty-title">点左边的数字键盘，这里会立刻长出谱子</p>
            <p className="sp-empty-sub">也可以先看顶部示例《送别》或《生日快乐》</p>
          </div>
        ) : (
          score.lines.map((line, li) => (
            <div
              key={line.id}
              className="sp-line"
              onClick={() => onSelectLineEnd(li)}
            >
              {line.segments.map((seg) => {
                if (seg.kind === 'barline') {
                  return (
                    <BarlineGlyph
                      key={seg.id}
                      id={seg.id}
                      kind={seg.barline}
                      isSelected={selectedId === seg.id}
                      readonly={readonly}
                      onClick={() => onSelectBarline(seg.id)}
                    />
                  );
                }

                if (seg.kind === 'beam') {
                  const trailingDashes = seg.notes[seg.notes.length - 1]?.dashes ?? 0;
                  const lastNoteId = seg.notes[seg.notes.length - 1]?.id;
                  const maxLevel = Math.max(seg.beamLevel, ...seg.notes.map((n) => n.underlines));
                  return (
                    <span key={seg.id} className="sp-single-cluster">
                      <span className={`sp-beam-group level-${seg.beamLevel} max-${maxLevel}`}>
                        <span className="sp-beam-notes">
                          {seg.notes.map((nt) => (
                            <NoteGlyph
                              key={nt.id}
                              note={nt}
                              isSelected={selectedId === nt.id}
                              isPlayStart={playStartId === nt.id}
                              isPlaying={playingId === nt.id}
                              isSlurStart={slurStartId === nt.id}
                              insideBeam
                              beamLevel={seg.beamLevel}
                              onClick={() => onSelectNote(nt)}
                            />
                          ))}
                        </span>
                        {/* 整组共用一整根不断开的公共水平减时线 */}
                        <span className={`sp-beam-bars level-${seg.beamLevel}`} aria-hidden="true">
                          {Array.from({ length: seg.beamLevel }).map((_, i) => (
                            <i key={i} />
                          ))}
                        </span>
                      </span>
                      {Array.from({ length: trailingDashes }).map((_, dIdx) => (
                        <span
                          key={dIdx}
                          className={`sp-dash ${playingId === lastNoteId ? 'is-playing' : ''}`}
                          aria-hidden="true"
                        >
                          <i />
                        </span>
                      ))}
                    </span>
                  );
                }

                return (
                  <span key={seg.id} className="sp-single-cluster">
                    <NoteGlyph
                      note={seg}
                      isSelected={selectedId === seg.id}
                      isPlayStart={playStartId === seg.id}
                      isPlaying={playingId === seg.id}
                      isSlurStart={slurStartId === seg.id}
                      insideBeam={false}
                      beamLevel={0}
                      onClick={() => onSelectNote(seg)}
                    />
                    {Array.from({ length: seg.dashes }).map((_, dIdx) => (
                      <span
                        key={dIdx}
                        className={`sp-dash ${playingId === seg.id ? 'is-playing' : ''}`}
                        aria-hidden="true"
                      >
                        <i />
                      </span>
                    ))}
                  </span>
                );
              })}
            </div>
          ))
        )}
      </div>
    </article>
  );
}
