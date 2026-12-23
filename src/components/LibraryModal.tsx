import { useState } from 'react';
import { isBuiltinSample } from '../music/samples';
import type { ScoreDoc } from '../music/types';

interface LibraryModalProps {
  open: boolean;
  items: ScoreDoc[];
  activeId: string;
  onClose: () => void;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onDelete: (id: string) => void;
}

export function LibraryModal({
  open,
  items,
  activeId,
  onClose,
  onSelect,
  onCreateNew,
  onDelete,
}: LibraryModalProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="我的谱子" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>我的谱子</h3>
          <button type="button" className="btn-text" onClick={onClose}>
            关闭
          </button>
        </div>

        <button type="button" className="btn-solid modal-new-btn" onClick={onCreateNew}>
          + 新建一首空白谱
        </button>

        <div className="modal-list">
          {items.map((item) => {
            const builtin = isBuiltinSample(item.id);
            const waitingDelete = confirmId === item.id;
            return (
              <div key={item.id} className={`modal-item ${item.id === activeId ? 'is-active' : ''}`}>
                <button
                  type="button"
                  className="modal-item-main"
                  onClick={() => {
                    setConfirmId(null);
                    onSelect(item.id);
                    onClose();
                  }}
                >
                  <span className="modal-item-title">
                    {item.title.trim() || '未命名曲谱'}
                    {builtin && <em className="modal-badge">示范</em>}
                  </span>
                  <span className="modal-item-sub">
                    {item.sourceKey === 'C' ? '1=C' : `原调 1=${item.sourceKey} → 1=C`} · {item.timeSignature}
                  </span>
                </button>
                {!builtin && (
                  <button
                    type="button"
                    className={`modal-del ${waitingDelete ? 'is-confirm' : ''}`}
                    onClick={() => {
                      if (waitingDelete) {
                        setConfirmId(null);
                        onDelete(item.id);
                      } else {
                        setConfirmId(item.id);
                      }
                    }}
                  >
                    {waitingDelete ? '确定删？' : '删除'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
