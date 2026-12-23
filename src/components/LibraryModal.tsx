import { useEffect, useRef, useState } from 'react';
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
  onExportJson: (doc: ScoreDoc) => void;
  onImportJsonText: (text: string) => boolean;
}

export function LibraryModal({
  open,
  items,
  activeId,
  onClose,
  onSelect,
  onCreateNew,
  onDelete,
  onExportJson,
  onImportJsonText,
}: LibraryModalProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (onImportJsonText(text)) {
        onClose();
      }
    } catch {
      onImportJsonText('');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="我的谱子" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>我的谱子</h3>
          <button type="button" className="btn-text" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="modal-actions-row">
          <button type="button" className="btn-solid" onClick={onCreateNew}>
            + 新建空白谱
          </button>
          <button type="button" className="btn-outline" onClick={() => fileInputRef.current?.click()}>
            导入 JSON
          </button>
          <input
            ref={fileInputRef}
            id="import-json-input"
            name="importJson"
            type="file"
            accept=".json,application/json"
            hidden
            onChange={handleFileChange}
          />
        </div>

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
                <button
                  type="button"
                  className="modal-export"
                  title="导出 JSON 备份文件"
                  onClick={() => onExportJson(item)}
                >
                  导出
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
