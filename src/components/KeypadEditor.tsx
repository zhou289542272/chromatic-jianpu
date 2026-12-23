import { useEffect, useState } from 'react';
import { BARLINE_OPTIONS, TIME_SIG_OPTIONS } from '../music/io';
import { KEY_OPTIONS } from '../music/transpose';
import type { BarlineKind, KeySignature, ScoreBarline, ScoreDoc, ScoreNote } from '../music/types';

interface KeypadEditorProps {
  doc: ScoreDoc;
  isBuiltin: boolean;
  isLocked: boolean;
  canUndo: boolean;
  canRedo: boolean;
  selectedNote: ScoreNote | null;
  selectedBarline: ScoreBarline | null;
  slurStartId: string | null;
  onUpdateDoc: (patch: Partial<ScoreDoc>) => void;
  onAddNote: (degree: number) => void;
  onAddBarline: () => void;
  onChangeBarlineKind: (kind: BarlineKind) => void;
  onNewLine: () => void;
  onDeleteSelected: () => void;
  onModifySelected: (updater: (note: ScoreNote) => ScoreNote) => void;
  onToggleSlur: () => void;
  onToggleLock: () => void;
  onDuplicateToEdit: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onLoadSample: (id: string) => void;
  onClearScore: () => void;
}

const BARLINE_LABELS: Record<BarlineKind, string> = {
  '|': '单线 |',
  '||': '双线 ||',
  '|:': '反复起 |:',
  ':|': '反复止 :|',
  '|]': '终止 |]',
};

/** 零术语傻瓜大按钮录谱键盘：不用背任何符号，点数字就出纯白底 # 固定调简谱 */
export function KeypadEditor({
  doc,
  isBuiltin,
  isLocked,
  canUndo,
  canRedo,
  selectedNote,
  selectedBarline,
  slurStartId,
  onUpdateDoc,
  onAddNote,
  onAddBarline,
  onChangeBarlineKind,
  onNewLine,
  onDeleteSelected,
  onModifySelected,
  onToggleSlur,
  onToggleLock,
  onDuplicateToEdit,
  onUndo,
  onRedo,
  onLoadSample,
  onClearScore,
}: KeypadEditorProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(doc.bpm));
  const hasNote = Boolean(selectedNote && selectedNote.kind === 'note');
  const editable = !isLocked;

  useEffect(() => {
    setBpmDraft(String(doc.bpm));
  }, [doc.bpm]);

  return (
    <aside className="keypad-panel no-print" aria-label="录谱小键盘">
      {/* 曲子基本信息 */}
      <section className="kp-card">
        <div className="kp-samples">
          <span className="kp-hint-label">先看示范：</span>
          <button type="button" className="kp-pill" onClick={() => onLoadSample('sample-farewell')}>
            送别
          </button>
          <button type="button" className="kp-pill" onClick={() => onLoadSample('sample-birthday')}>
            生日快乐
          </button>
        </div>

        <div className="kp-row-2">
          <label className="kp-field" htmlFor="kp-title">
            <span>曲名</span>
            <input
              id="kp-title"
              name="title"
              type="text"
              value={doc.title}
              disabled={isLocked}
              placeholder="例如：送别"
              onChange={(e) => onUpdateDoc({ title: e.target.value })}
            />
          </label>
          <label className="kp-field" htmlFor="kp-author">
            <span>署名（可选）</span>
            <input
              id="kp-author"
              name="author"
              type="text"
              value={doc.author}
              disabled={isLocked}
              placeholder="例如：制谱"
              onChange={(e) => onUpdateDoc({ author: e.target.value })}
            />
          </label>
        </div>

        <label className="kp-field" htmlFor="kp-subtitle">
          <span>副标题（可选）</span>
          <input
            id="kp-subtitle"
            name="subtitle"
            type="text"
            value={doc.subtitle}
            disabled={isLocked}
            placeholder="例如：半音阶口琴谱"
            onChange={(e) => onUpdateDoc({ subtitle: e.target.value })}
          />
        </label>

        <div className="kp-row-3">
          <label className="kp-field" htmlFor="kp-key">
            <span>原谱左上角写的</span>
            <select
              id="kp-key"
              name="sourceKey"
              value={doc.sourceKey}
              disabled={isLocked}
              onChange={(e) => onUpdateDoc({ sourceKey: e.target.value as KeySignature })}
            >
              {KEY_OPTIONS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="kp-field" htmlFor="kp-timesig">
            <span>拍号</span>
            <select
              id="kp-timesig"
              name="timeSignature"
              value={doc.timeSignature}
              disabled={isLocked}
              onChange={(e) => onUpdateDoc({ timeSignature: e.target.value })}
            >
              {TIME_SIG_OPTIONS.map((sig) => (
                <option key={sig} value={sig}>
                  {sig}
                </option>
              ))}
            </select>
          </label>
          <label className="kp-field" htmlFor="kp-bpm">
            <span>速度</span>
            <input
              id="kp-bpm"
              name="bpm"
              type="number"
              min={40}
              max={200}
              value={bpmDraft}
              disabled={isLocked}
              onChange={(e) => {
                const raw = e.target.value;
                setBpmDraft(raw);
                if (raw.trim() === '') return;
                const v = Number(raw);
                if (Number.isFinite(v) && v >= 40 && v <= 200) {
                  onUpdateDoc({ bpm: Math.round(v) });
                }
              }}
              onBlur={() => {
                const v = Number(bpmDraft);
                const clamped = Number.isFinite(v) && bpmDraft.trim() !== ''
                  ? Math.max(40, Math.min(200, Math.round(v)))
                  : doc.bpm;
                setBpmDraft(String(clamped));
                if (clamped !== doc.bpm) onUpdateDoc({ bpm: clamped });
              }}
            />
          </label>
        </div>

        <div className="kp-smart-row">
          {doc.sourceKey !== 'C' && (
            <label className="kp-check" htmlFor="kp-smart-spell">
              <input
                id="kp-smart-spell"
                name="smartSlideSpell"
                type="checkbox"
                checked={doc.smartSlideSpell}
                disabled={isLocked}
                onChange={(e) => onUpdateDoc({ smartSlideSpell: e.target.checked })}
              />
              <span>顺手推键（把挨着 # 的 4/1 自动写成 #3/#7）</span>
            </label>
          )}
          <div className="kp-oct-btns">
            <button
              type="button"
              className="kp-mini-btn"
              disabled={isLocked || doc.octaveShift <= -2}
              onClick={() => onUpdateDoc({ octaveShift: Math.max(-2, doc.octaveShift - 1) })}
            >
              整体降一点
            </button>
            <button
              type="button"
              className="kp-mini-btn"
              disabled={isLocked || doc.octaveShift >= 2}
              onClick={() => onUpdateDoc({ octaveShift: Math.min(2, doc.octaveShift + 1) })}
            >
              整体升一点
            </button>
          </div>
          {doc.octaveShift !== 0 && (
            <div className="kp-oct-status">
              <span>当前整体偏移：{doc.octaveShift > 0 ? `+${doc.octaveShift}` : doc.octaveShift} 个八度</span>
              {editable && (
                <button
                  type="button"
                  className="kp-oct-reset"
                  onClick={() => onUpdateDoc({ octaveShift: 0 })}
                >
                  归零
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 大按钮数字键盘 */}
      <section className="kp-card kp-pad-card">
        {isBuiltin ? (
          <div className="kp-lock-banner">
            <div className="kp-lock-text">示范谱已锁住，随便点也不会误改坏</div>
            <button type="button" className="kp-lock-action" onClick={onDuplicateToEdit}>
              复制一份来改
            </button>
          </div>
        ) : (
          <div className="kp-toolbar">
            <button
              type="button"
              className={`kp-tool-btn ${isLocked ? 'is-locked' : ''}`}
              onClick={() => {
                setConfirmClear(false);
                onToggleLock();
              }}
            >
              {isLocked ? '已锁定 · 点此解锁' : '正在改 · 点此锁住'}
            </button>
            <div className="kp-undo-group">
              <button
                type="button"
                className="kp-tool-btn"
                disabled={!editable || !canUndo}
                onClick={onUndo}
                title="撤销上一步（Ctrl+Z）"
              >
                撤销
              </button>
              <button
                type="button"
                className="kp-tool-btn"
                disabled={!editable || !canRedo}
                onClick={onRedo}
                title="恢复下一步（Ctrl+Y）"
              >
                重做
              </button>
            </div>
          </div>
        )}

        <div className="kp-pad-tip">
          {isLocked
            ? '点任意音符试听并设起点，点顶部「从这听」往后播'
            : slurStartId
              ? '再点右边一个音符，画上圆滑弧线（再点「弧线」取消）'
              : selectedBarline
                ? '已选中小节线：可在下方切换样式，或继续点数字往后接'
                : selectedNote
                  ? '已选中音符：点下面按钮改它，或点数字往后接'
                  : '点数字出音，右边自动转成 1=C 带 # 谱'}
        </div>

        {editable && selectedBarline && (
          <div className="kp-barline-picker" role="group" aria-label="切换小节线样式">
            {BARLINE_OPTIONS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={`kp-mini-btn ${selectedBarline.barline === kind ? 'is-selected' : ''}`}
                aria-pressed={selectedBarline.barline === kind}
                onClick={() => onChangeBarlineKind(kind)}
              >
                {BARLINE_LABELS[kind]}
              </button>
            ))}
          </div>
        )}

        {/* 第 1 组：数字 1~7 + 0 */}
        <div className="kp-grid-4">
          {[1, 2, 3, 4, 5, 6, 7].map((deg) => (
            <button
              key={deg}
              type="button"
              className="kp-key kp-key-num"
              disabled={isLocked}
              onClick={() => onAddNote(deg)}
            >
              {deg}
            </button>
          ))}
          <button
            type="button"
            className="kp-key kp-key-num is-rest"
            disabled={isLocked}
            onClick={() => onAddNote(0)}
            title="停顿一拍（休止符）"
          >
            0
          </button>
        </div>

        {/* 第 2 组：音高修饰 */}
        <div className="kp-grid-4">
          <button
            type="button"
            className={`kp-key ${editable && hasNote && selectedNote?.accidental === 1 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && hasNote && selectedNote?.accidental === 1)}
            disabled={isLocked || !hasNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                accidental: note.accidental === 1 ? 0 : 1,
                explicitEnharmonic: note.accidental !== 1 && (note.degree === 3 || note.degree === 7),
              }))
            }
          >
            升 #
          </button>
          <button
            type="button"
            className={`kp-key ${editable && hasNote && selectedNote?.accidental === -1 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && hasNote && selectedNote?.accidental === -1)}
            disabled={isLocked || !hasNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                accidental: note.accidental === -1 ? 0 : -1,
                explicitEnharmonic: false,
              }))
            }
          >
            降 b
          </button>
          <button
            type="button"
            className={`kp-key ${editable && hasNote && (selectedNote?.octave ?? 0) > 0 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && hasNote && (selectedNote?.octave ?? 0) > 0)}
            disabled={isLocked || !hasNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                octave: Math.min(2, note.octave + 1),
              }))
            }
          >
            高音 ·
          </button>
          <button
            type="button"
            className={`kp-key ${editable && hasNote && (selectedNote?.octave ?? 0) < 0 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && hasNote && (selectedNote?.octave ?? 0) < 0)}
            disabled={isLocked || !hasNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                octave: Math.max(-2, note.octave - 1),
              }))
            }
          >
            低音 ·
          </button>
        </div>

        {/* 第 3 组：拍子与时长（两行三列，按钮宽敞不挤字） */}
        <div className="kp-grid-3">
          <button
            type="button"
            className={`kp-key ${editable && selectedNote?.underlines === 0 && selectedNote.dashes === 0 && selectedNote.dots === 0 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && selectedNote?.underlines === 0 && selectedNote.dashes === 0 && selectedNote.dots === 0)}
            disabled={isLocked || !selectedNote}
            onClick={() =>
              onModifySelected((note) => ({ ...note, underlines: 0, dots: 0, dashes: 0 }))
            }
          >
            一拍
          </button>
          <button
            type="button"
            className={`kp-key ${editable && selectedNote?.underlines === 1 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && selectedNote?.underlines === 1)}
            disabled={isLocked || !selectedNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                underlines: note.underlines === 1 ? 0 : 1,
                dashes: note.underlines === 1 ? note.dashes : 0,
              }))
            }
          >
            半拍 _
          </button>
          <button
            type="button"
            className={`kp-key ${editable && selectedNote?.underlines === 2 ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && selectedNote?.underlines === 2)}
            disabled={isLocked || !selectedNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                underlines: note.underlines === 2 ? 0 : 2,
                dashes: note.underlines === 2 ? note.dashes : 0,
              }))
            }
            title="四分之一拍（双下划线，十六分音符）"
          >
            1/4拍 =
          </button>
          <button
            type="button"
            className="kp-key"
            disabled={isLocked || !selectedNote}
            onClick={() =>
              onModifySelected((note) => ({
                ...note,
                dashes: note.dashes >= 3 ? 0 : note.dashes + 1,
              }))
            }
          >
            延长 -
          </button>
          <button
            type="button"
            className={`kp-key ${editable && selectedNote?.dots ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && selectedNote?.dots)}
            disabled={isLocked || !selectedNote}
            onClick={() =>
              onModifySelected((note) => ({ ...note, dots: note.dots ? 0 : 1 }))
            }
          >
            附点 .
          </button>
          <button
            type="button"
            className={`kp-key ${editable && slurStartId ? 'is-active' : ''}`}
            aria-pressed={Boolean(editable && slurStartId)}
            disabled={isLocked || !hasNote}
            onClick={onToggleSlur}
            title="点一下再点后面的音符，就能连上一条弧线"
          >
            弧线 ⌒
          </button>
        </div>

        {/* 第 4 组：排版 */}
        <div className="kp-grid-3">
          <button type="button" className="kp-key kp-key-sub" disabled={isLocked} onClick={onAddBarline}>
            竖线 |
          </button>
          <button type="button" className="kp-key kp-key-sub" disabled={isLocked} onClick={onNewLine}>
            换行 ↵
          </button>
          <button
            type="button"
            className="kp-key kp-key-del"
            disabled={isLocked}
            onClick={onDeleteSelected}
            title="删除选中项或最后一个音符（Backspace / Delete）"
          >
            删一个
          </button>
        </div>

        {!isLocked && (
          confirmClear ? (
            <div className="kp-confirm-row">
              <span>确定清空整首？</span>
              <div className="kp-confirm-btns">
                <button type="button" className="kp-mini-btn" onClick={() => setConfirmClear(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="kp-mini-btn is-danger"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearScore();
                  }}
                >
                  确定清空
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="kp-clear-btn" onClick={() => setConfirmClear(true)}>
              清空重写一首新的
            </button>
          )
        )}
      </section>
    </aside>
  );
}
