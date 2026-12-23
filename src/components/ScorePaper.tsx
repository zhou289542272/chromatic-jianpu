import { useLayoutEffect, useRef, useState } from 'react';
import type { BarlineKind, RenderedNote, RenderedScore, ScoreDoc } from '../music/types';

interface ScorePaperProps {
  doc: ScoreDoc;
  score: RenderedScore;
  selectedId: string | null;
  playStartId: string | null;
  playingId: string | null;
  slurStartId: string | null;
  onSelectNote: (note: RenderedNote) => void;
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
  onClick,
}: {
  note: RenderedNote;
  isSelected: boolean;
  isPlayStart: boolean;
  isPlaying: boolean;
  isSlurStart: boolean;
  insideBeam: boolean;
  onClick: () => void;
}) {
  const upperDots = note.octaveDots > 0 ? note.octaveDots : 0;
  const lowerDots = note.octaveDots < 0 ? Math.abs(note.octaveDots) : 0;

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

      {/* 单音自身的减时线；连梁组内则只留占位，由整组画一整根不断开的横线！ */}
      <span className="sp-under-area" aria-hidden="true">
        {!insideBeam &&
          Array.from({ length: note.underlines }).map((_, i) => (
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

function BarlineGlyph({ kind }: { kind: BarlineKind }) {
  if (kind === '||') {
    return (
      <span className="sp-barline is-double" aria-hidden="true">
        <i className="thin" />
        <i className="thin" />
      </span>
    );
  }
  if (kind === '|]') {
    return (
      <span className="sp-barline is-final" aria-hidden="true">
        <i className="thin" />
        <i className="thick" />
      </span>
    );
  }
  if (kind === '|:') {
    return (
      <span className="sp-barline" aria-hidden="true">
        <i className="thick" />
        <i className="thin" />
        <span className="dots"><b /><b /></span>
      </span>
    );
  }
  if (kind === ':|') {
    return (
      <span className="sp-barline" aria-hidden="true">
        <span className="dots"><b /><b /></span>
        <i className="thin" />
        <i className="thick" />
      </span>
    );
  }
  return (
    <span className="sp-barline" aria-hidden="true">
      <i className="thin" />
    </span>
  );
}

/** 纯白底极简出版级半音阶口琴谱纸 */
export function ScorePaper({
  doc,
  score,
  selectedId,
  playStartId,
  playingId,
  slurStartId,
  onSelectNote,
  onSelectLineEnd,
}: ScorePaperProps) {
  const paperRef = useRef<HTMLDivElement | null>(null);
  const [slurPaths, setSlurPaths] = useState<SlurPath[]>([]);
  const [num = '4', den = '4'] = doc.timeSignature.split('/');

  // 根据音符真实屏幕位置画跨音符/跨小节圆滑弧线
  useLayoutEffect(() => {
    const computeSlurs = () => {
      const container = paperRef.current;
      if (!container) return;
      const cRect = container.getBoundingClientRect();
      const paths: SlurPath[] = [];

      for (const nt of score.allNotes) {
        if (!nt.slurToId) continue;
        const fromEl = container.querySelector(`[data-note-id="${nt.id}"] .sp-digit`) as HTMLElement | null;
        const toEl = container.querySelector(`[data-note-id="${nt.slurToId}"] .sp-digit`) as HTMLElement | null;
        if (!fromEl || !toEl) continue;

        const r1 = fromEl.getBoundingClientRect();
        const r2 = toEl.getBoundingClientRect();
        const x1 = r1.left + r1.width / 2 - cRect.left;
        const y1 = r1.top - cRect.top - 2;
        const x2 = r2.left + r2.width / 2 - cRect.left;
        const y2 = r2.top - cRect.top - 2;
        if (Math.abs(y1 - y2) > 20) continue;

        const mx = (x1 + x2) / 2;
        const peakY = Math.min(y1, y2) - Math.min(24, Math.max(15, (x2 - x1) * 0.24));
        paths.push({
          key: `${nt.id}-${nt.slurToId}`,
          d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${peakY.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        });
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
                  return <BarlineGlyph key={seg.id} kind={seg.barline} />;
                }

                if (seg.kind === 'beam') {
                  const trailingDashes = seg.notes[seg.notes.length - 1]?.dashes ?? 0;
                  const lastNoteId = seg.notes[seg.notes.length - 1]?.id;
                  return (
                    <span key={seg.id} className="sp-single-cluster">
                      <span className={`sp-beam-group level-${seg.beamLevel}`}>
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
                              onClick={() => onSelectNote(nt)}
                            />
                          ))}
                        </span>
                        {/* 整组共用一整根不断开的水平减时线！ */}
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
