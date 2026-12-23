import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeypadEditor } from './components/KeypadEditor';
import { LibraryModal } from './components/LibraryModal';
import { ScorePaper } from './components/ScorePaper';
import { SimpleAudioPlayer } from './music/audio';
import { exportScoreToPng } from './music/exportImage';
import { exportScoreToJsonFile, normalizeScoreDoc, parseScoreFromJson } from './music/io';
import {
  cloneDoc,
  createEmptyDoc,
  createSampleDocs,
  duplicateAsEditableDoc,
  isBuiltinSample,
} from './music/samples';
import { convertScore, noteToMidi } from './music/transpose';
import type { BarlineKind, RenderedNote, ScoreDoc, ScoreItem, ScoreNote } from './music/types';

const STORE_KEY = 'chromatic-jianpu.simple.v2';
const ACTIVE_KEY = 'chromatic-jianpu.simple.active.v2';
const MAX_HISTORY = 50;

/**
 * 加载本地曲谱：
 * - 内置示范谱（sample-*）每次加载一律以源码干净原版为准，防止被误触改坏后回不去
 * - 用户自己新建/复制/导入的谱子（非 sample-*）经 normalizeScoreDoc 校验后完整保留
 */
function loadDocs(): ScoreDoc[] {
  const builtins = createSampleDocs();
  let userDocs: ScoreDoc[] = [];
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        userDocs = parsed
          .filter(
            (d) =>
              d &&
              typeof d === 'object' &&
              typeof (d as { id?: unknown }).id === 'string' &&
              !isBuiltinSample((d as { id: string }).id),
          )
          .map((d) => normalizeScoreDoc(d))
          .filter((d): d is ScoreDoc => d !== null);
      }
    }
  } catch {
    // 缓存异常时仅回退到示范谱
  }
  return [...builtins, ...userDocs];
}

function findItemById(doc: ScoreDoc, id: string | null): { lineIndex: number; itemIndex: number; item: ScoreItem } | null {
  if (!id) return null;
  for (let li = 0; li < doc.lines.length; li++) {
    const items = doc.lines[li].items;
    for (let ii = 0; ii < items.length; ii++) {
      if (items[ii].id === id) return { lineIndex: li, itemIndex: ii, item: items[ii] };
    }
  }
  return null;
}

export function App() {
  const [docs, setDocs] = useState<ScoreDoc[]>(loadDocs);
  const [activeId, setActiveId] = useState<string>(() => {
    const saved = localStorage.getItem(ACTIVE_KEY);
    return saved && docs.some((d) => d.id === saved) ? saved : docs[0].id;
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playStartId, setPlayStartId] = useState<string | null>(null);
  const [slurStartId, setSlurStartId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [history, setHistory] = useState<{ past: ScoreDoc[]; future: ScoreDoc[] }>({
    past: [],
    future: [],
  });

  const playerRef = useRef<SimpleAudioPlayer | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeDoc = docs.find((d) => d.id === activeId) ?? docs[0];
  const isBuiltin = isBuiltinSample(activeDoc.id);
  const isLocked = isBuiltin || Boolean(activeDoc.locked);
  const rendered = useMemo(() => convertScore(activeDoc), [activeDoc]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    try {
      // 仅持久化用户自建谱子，避免覆盖内置示范母版
      const userDocs = docs.filter((d) => !isBuiltinSample(d.id));
      localStorage.setItem(STORE_KEY, JSON.stringify(userDocs));
      localStorage.setItem(ACTIVE_KEY, activeId);
    } catch {
      // 忽略存储配额限制
    }
  }, [docs, activeId]);

  useEffect(() => {
    playerRef.current = new SimpleAudioPlayer();
    return () => {
      playerRef.current?.stop();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const stopPlay = useCallback(() => {
    playerRef.current?.stop();
    setIsPlaying(false);
    setPlayingId(null);
  }, []);

  const clearSelectionAndHistory = useCallback(() => {
    setSelectedId(null);
    setPlayStartId(null);
    setSlurStartId(null);
    setHistory({ past: [], future: [] });
  }, []);

  /**
   * 修改当前谱子并自动压入撤销栈（锁定状态下拒绝修改，严防误触）
   */
  const commitDocEdit = useCallback(
    (mutator: (doc: ScoreDoc) => ScoreDoc) => {
      if (isLocked) return;
      if (isPlaying) stopPlay();
      const snapshot = cloneDoc(activeDoc);
      const updated: ScoreDoc = { ...mutator(cloneDoc(activeDoc)), updatedAt: Date.now() };
      setHistory((prev) => ({
        past: [...prev.past.slice(-(MAX_HISTORY - 1)), snapshot],
        future: [],
      }));
      setDocs((prev) => prev.map((d) => (d.id === activeDoc.id ? updated : d)));
    },
    [activeDoc, isLocked, isPlaying, stopPlay],
  );

  const handleUndo = useCallback(() => {
    if (isLocked || history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    const currentSnapshot = cloneDoc(activeDoc);
    stopPlay();
    setDocs((list) => list.map((d) => (d.id === activeDoc.id ? previous : d)));
    setHistory({
      past: history.past.slice(0, -1),
      future: [currentSnapshot, ...history.future.slice(0, MAX_HISTORY - 1)],
    });
    setSelectedId(null);
    setSlurStartId(null);
    showToast('已撤销上一步');
  }, [activeDoc, history, isLocked, showToast, stopPlay]);

  const handleRedo = useCallback(() => {
    if (isLocked || history.future.length === 0) return;
    const next = history.future[0];
    const currentSnapshot = cloneDoc(activeDoc);
    stopPlay();
    setDocs((list) => list.map((d) => (d.id === activeDoc.id ? next : d)));
    setHistory({
      past: [...history.past.slice(-(MAX_HISTORY - 1)), currentSnapshot],
      future: history.future.slice(1),
    });
    setSelectedId(null);
    setSlurStartId(null);
    showToast('已重做');
  }, [activeDoc, history, isLocked, showToast, stopPlay]);

  const selectedEntry = findItemById(activeDoc, selectedId);
  const selectedNote = selectedEntry && selectedEntry.item.kind !== 'barline' ? selectedEntry.item : null;
  const selectedBarline = selectedEntry && selectedEntry.item.kind === 'barline' ? selectedEntry.item : null;

  const insertItem = (newItem: ScoreItem) => {
    if (isLocked) return;
    commitDocEdit((doc) => {
      if (doc.lines.length === 0) doc.lines.push({ id: `l-${Date.now()}`, items: [] });
      const loc = findItemById(doc, selectedId);
      if (loc) {
        doc.lines[loc.lineIndex].items.splice(loc.itemIndex + 1, 0, newItem);
      } else {
        doc.lines[doc.lines.length - 1].items.push(newItem);
      }
      return doc;
    });
    setSelectedId(newItem.id);
  };

  const handleAddNote = (degree: number) => {
    if (isLocked) return;
    const newNote: ScoreNote = {
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: degree === 0 ? 'rest' : 'note',
      degree,
      accidental: 0,
      octave: 0,
      underlines: selectedNote?.underlines ?? 0,
      dots: 0,
      dashes: 0,
    };
    insertItem(newNote);
    if (degree > 0) {
      const midi = noteToMidi(newNote, activeDoc.sourceKey, activeDoc.octaveShift);
      if (midi !== null) playerRef.current?.playTone(midi, 0.35);
    }
  };

  const handleAddBarline = () => {
    if (isLocked) return;
    insertItem({
      id: `bar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'barline',
      barline: '|',
    });
  };

  const handleChangeBarlineKind = (kind: BarlineKind) => {
    if (isLocked || !selectedBarline) return;
    commitDocEdit((doc) => {
      const loc = findItemById(doc, selectedBarline.id);
      if (loc && loc.item.kind === 'barline') {
        loc.item.barline = kind;
      }
      return doc;
    });
  };

  const handleSelectBarline = (barlineId: string) => {
    if (isLocked) return;
    setSlurStartId(null);
    setSelectedId((prev) => (prev === barlineId ? null : barlineId));
  };

  const handleNewLine = () => {
    if (isLocked) return;
    const newLineId = `l-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    commitDocEdit((doc) => {
      const loc = findItemById(doc, selectedId);
      const insertAt = loc ? loc.lineIndex + 1 : doc.lines.length;
      doc.lines.splice(insertAt, 0, { id: newLineId, items: [] });
      return doc;
    });
    setSelectedId(null);
    showToast('已换行，接着点数字就会写在新一行');
  };

  const handleDeleteSelected = useCallback(() => {
    if (isLocked) return;
    let nextSelected: string | null = null;
    commitDocEdit((doc) => {
      let deletedId: string | null = null;
      if (selectedId) {
        const loc = findItemById(doc, selectedId);
        if (loc) {
          const line = doc.lines[loc.lineIndex];
          deletedId = loc.item.id;
          line.items.splice(loc.itemIndex, 1);
          nextSelected = (line.items[loc.itemIndex - 1] ?? line.items[loc.itemIndex])?.id ?? null;
          if (line.items.length === 0 && doc.lines.length > 1) {
            doc.lines.splice(loc.lineIndex, 1);
          }
        }
      } else {
        for (let li = doc.lines.length - 1; li >= 0; li--) {
          if (doc.lines[li].items.length > 0) {
            const removed = doc.lines[li].items.pop();
            deletedId = removed?.id ?? null;
            if (doc.lines[li].items.length === 0 && doc.lines.length > 1) {
              doc.lines.splice(li, 1);
            }
            break;
          }
        }
      }

      // 同步清理指向已删除音符的残留弧线引用
      if (deletedId) {
        for (const line of doc.lines) {
          for (const item of line.items) {
            if (item.kind !== 'barline' && item.slurToId === deletedId) {
              item.slurToId = undefined;
            }
          }
        }
      }
      return doc;
    });
    setSelectedId(nextSelected);
    setSlurStartId(null);
  }, [commitDocEdit, isLocked, selectedId]);

  // 键盘快捷键：Ctrl+Z 撤销 / Ctrl+Y 或 Ctrl+Shift+Z 重做 / Delete 删除选中项 / Space 试听停播
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'),
      );
      if (inField) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && !isLocked && selectedId && !libraryOpen) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (
        e.code === 'Space' &&
        !libraryOpen &&
        !(target && (target.tagName === 'BUTTON' || target.tagName === 'A'))
      ) {
        e.preventDefault();
        if (isPlaying) {
          stopPlay();
        } else if (rendered.allNotes.length > 0) {
          setIsPlaying(true);
          playerRef.current?.playAll(
            rendered.allNotes,
            activeDoc.bpm,
            (id) => setPlayingId(id),
            () => {
              setIsPlaying(false);
              setPlayingId(null);
            },
            null,
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc.bpm, handleDeleteSelected, handleRedo, handleUndo, isLocked, isPlaying, libraryOpen, rendered.allNotes, selectedId, stopPlay]);

  const handleModifySelected = (updater: (note: ScoreNote) => ScoreNote) => {
    if (isLocked || !selectedId) return;
    let soundMidi: number | null = null;
    commitDocEdit((doc) => {
      const loc = findItemById(doc, selectedId);
      if (loc && loc.item.kind !== 'barline') {
        const updated = updater(loc.item);
        doc.lines[loc.lineIndex].items[loc.itemIndex] = updated;
        soundMidi = noteToMidi(updated, doc.sourceKey, doc.octaveShift);
      }
      return doc;
    });
    if (soundMidi !== null) playerRef.current?.playTone(soundMidi, 0.35);
  };

  const handleToggleSlur = () => {
    if (isLocked || !selectedNote) return;
    if (slurStartId === selectedNote.id) {
      setSlurStartId(null);
      showToast('已取消画弧线');
      return;
    }
    if (selectedNote.slurToId) {
      handleModifySelected((note) => ({ ...note, slurToId: undefined }));
      showToast('已去掉这段弧线');
      return;
    }
    setSlurStartId(selectedNote.id);
    showToast('已设弧线起点，再点后面的一个音符连起来');
  };

  const handleSelectNote = (note: RenderedNote) => {
    if (note.midi !== null) playerRef.current?.playTone(note.midi, 0.38);
    // 无论是否锁定，点一下音符都记住作为「从这听」的起点
    setPlayStartId((prev) => (isLocked && prev === note.id ? null : note.id));
    // 锁定状态下仅试听与标播放起点，不进入选中编辑态
    if (isLocked) return;

    if (slurStartId && slurStartId !== note.id) {
      commitDocEdit((doc) => {
        const loc = findItemById(doc, slurStartId);
        if (loc && loc.item.kind !== 'barline') {
          loc.item.slurToId = note.id;
        }
        return doc;
      });
      setSlurStartId(null);
      setSelectedId(note.id);
      showToast('已画上弧线');
      return;
    }

    setSelectedId((prev) => (prev === note.id ? null : note.id));
  };

  const handleSelectLineEnd = (lineIndex: number) => {
    if (isLocked) return;
    const line = activeDoc.lines[lineIndex];
    if (!line || line.items.length === 0) {
      setSelectedId(null);
      return;
    }
    setSelectedId(line.items[line.items.length - 1].id);
  };

  const handleToggleLock = () => {
    if (isBuiltin) return;
    const nextLocked = !activeDoc.locked;
    setDocs((prev) =>
      prev.map((d) => (d.id === activeDoc.id ? { ...d, locked: nextLocked, updatedAt: Date.now() } : d)),
    );
    if (nextLocked) {
      setSelectedId(null);
      setSlurStartId(null);
      showToast('已锁定，随便点都不会误改');
    } else {
      showToast('已解锁，可以继续修改');
    }
  };

  const handleDuplicateToEdit = () => {
    stopPlay();
    clearSelectionAndHistory();
    const copy = duplicateAsEditableDoc(activeDoc);
    setDocs((prev) => [...prev, copy]);
    setActiveId(copy.id);
    showToast(`已复制《${copy.title}》，放心改吧`);
  };

  const startPlay = (fromId?: string | null) => {
    if (rendered.allNotes.length === 0) {
      showToast('先点几个音符再试听');
      return;
    }
    setIsPlaying(true);
    playerRef.current?.playAll(
      rendered.allNotes,
      activeDoc.bpm,
      (id) => setPlayingId(id),
      () => {
        setIsPlaying(false);
        setPlayingId(null);
      },
      fromId,
    );
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    startPlay(null);
  };

  const hasValidPlayStart = Boolean(
    playStartId && rendered.allNotes.some((n) => n.id === playStartId),
  );

  const handleLoadSample = (sampleId: string) => {
    stopPlay();
    clearSelectionAndHistory();
    const freshBuiltin = createSampleDocs().find((s) => s.id === sampleId);
    if (!freshBuiltin) return;
    setDocs((prev) => prev.map((d) => (d.id === sampleId ? freshBuiltin : d)));
    setActiveId(sampleId);
    showToast(`已打开《${freshBuiltin.title}》原版`);
  };

  const handleCreateNew = () => {
    stopPlay();
    clearSelectionAndHistory();
    const fresh = createEmptyDoc();
    fresh.locked = false;
    setDocs((prev) => [...prev, fresh]);
    setActiveId(fresh.id);
    setLibraryOpen(false);
    showToast('已新建空白谱，点数字开始录');
  };

  const handleClearScore = () => {
    if (isLocked) return;
    stopPlay();
    setSelectedId(null);
    setSlurStartId(null);
    commitDocEdit((doc) => ({
      ...doc,
      lines: [{ id: `l-${Date.now()}`, items: [] }],
    }));
    showToast('已清空（点「撤销」随时能找回）');
  };

  const handleDeleteDoc = (id: string) => {
    if (isBuiltinSample(id)) return;
    stopPlay();
    const next = docs.filter((d) => d.id !== id);
    if (next.length === 0) return;
    setDocs(next);
    if (activeId === id) {
      setActiveId(next[0].id);
      clearSelectionAndHistory();
    }
    showToast('已删除');
  };

  const handleSavePng = () => {
    exportScoreToPng(activeDoc, rendered);
    showToast('已保存高清白底谱图');
  };

  const handleExportJson = (doc: ScoreDoc) => {
    exportScoreToJsonFile(doc);
    showToast(`已导出《${doc.title.trim() || '未命名曲谱'}》备份文件`);
  };

  const handleImportJsonText = (text: string): boolean => {
    if (!text) {
      showToast('读取文件失败，请重试');
      return false;
    }
    const result = parseScoreFromJson(text);
    if (!result.ok) {
      showToast(result.error);
      return false;
    }
    stopPlay();
    clearSelectionAndHistory();
    setDocs((prev) => [...prev, result.doc]);
    setActiveId(result.doc.id);
    showToast(`已导入《${result.doc.title.trim() || '未命名曲谱'}》`);
    return true;
  };

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="brand">
          <h1>半音阶口琴转谱</h1>
          <span>右边最终出的就是纯白底 # 固定调谱</span>
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn-outline" onClick={() => setLibraryOpen(true)}>
            我的谱子
          </button>
          {!isPlaying && hasValidPlayStart && (
            <button
              type="button"
              className="btn-outline btn-play-from"
              onClick={() => startPlay(playStartId)}
              title="从刚才点的那个音开始往后听"
            >
              ▶ 从这听
            </button>
          )}
          <button type="button" className={`btn-outline ${isPlaying ? 'is-playing' : ''}`} onClick={handleTogglePlay}>
            {isPlaying ? '■ 停止' : hasValidPlayStart ? '从头听' : '▶ 听一下'}
          </button>
          <button type="button" className="btn-outline" onClick={handleSavePng}>
            保存图片
          </button>
          <button type="button" className="btn-solid" onClick={() => window.print()}>
            打印
          </button>
        </div>
      </header>

      <main className="layout">
        <KeypadEditor
          key={activeDoc.id}
          doc={activeDoc}
          isBuiltin={isBuiltin}
          isLocked={isLocked}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          selectedNote={selectedNote}
          selectedBarline={selectedBarline}
          slurStartId={slurStartId}
          onUpdateDoc={(patch) => commitDocEdit((doc) => ({ ...doc, ...patch }))}
          onAddNote={handleAddNote}
          onAddBarline={handleAddBarline}
          onChangeBarlineKind={handleChangeBarlineKind}
          onNewLine={handleNewLine}
          onDeleteSelected={handleDeleteSelected}
          onModifySelected={handleModifySelected}
          onToggleSlur={handleToggleSlur}
          onToggleLock={handleToggleLock}
          onDuplicateToEdit={handleDuplicateToEdit}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onLoadSample={handleLoadSample}
          onClearScore={handleClearScore}
        />

        <section className="paper-stage">
          <ScorePaper
            doc={activeDoc}
            score={rendered}
            readonly={isLocked}
            selectedId={isLocked ? null : selectedId}
            playStartId={hasValidPlayStart ? playStartId : null}
            playingId={playingId}
            slurStartId={isLocked ? null : slurStartId}
            onSelectNote={handleSelectNote}
            onSelectBarline={handleSelectBarline}
            onSelectLineEnd={handleSelectLineEnd}
          />
        </section>
      </main>

      <LibraryModal
        open={libraryOpen}
        items={docs}
        activeId={activeDoc.id}
        onClose={() => setLibraryOpen(false)}
        onSelect={(id) => {
          stopPlay();
          clearSelectionAndHistory();
          setActiveId(id);
        }}
        onCreateNew={handleCreateNew}
        onDelete={handleDeleteDoc}
        onExportJson={handleExportJson}
        onImportJsonText={handleImportJsonText}
      />

      {toast && <div className="toast no-print">{toast}</div>}
    </div>
  );
}
