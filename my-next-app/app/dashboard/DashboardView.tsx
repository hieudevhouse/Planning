'use client';

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import PageHeading from '@/components/layout/PageHeading';
import Modal from '@/components/ui/Modal';
import api, { appGroupsRead, getApiErrorMessage } from '@/lib/api';
import type { AppGroup, QuickLink } from '@/lib/types';
import { formatNumber } from '@/lib/numbers';

function linkId(link: QuickLink) {
  return link._id ?? link.id ?? '';
}

function webUrl(value: string) {
  try {
    const normalized = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : 'https://' + value;
    const url = new URL(normalized);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url;
  } catch {
    return null;
  }
  return null;
}

function SortableLink({ link, onDelete }: { link: QuickLink; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: linkId(link) });
  const url = webUrl(link.url);
  return (
    <li className="link-row" ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? .45 : 1 }}>
      <button className="action icon quiet drag-handle" type="button" {...attributes} {...listeners} aria-label={'Di chuyển ' + link.name}>⠿</button>
      {url ? (
        <a className="link-description" href={url.href} target="_blank" rel="noopener noreferrer">
          <strong>{link.name}</strong>
          <small>{url.hostname}</small>
        </a>
      ) : <span className="link-description">{link.name}</span>}
      <button className="action icon quiet danger" aria-label={'Xóa ' + link.name} onClick={onDelete}>×</button>
    </li>
  );
}

function SortableGroup({ group, onDelete, onAddLink, onDeleteLink }: {
  group: AppGroup;
  onDelete: () => void;
  onAddLink: () => void;
  onDeleteLink: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: group._id });
  return (
    <section className="panel link-group" ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? .45 : 1 }}>
      <header className="link-group-header">
        <button className="action icon quiet drag-handle" type="button" {...attributes} {...listeners} aria-label={'Di chuyển nhóm ' + group.categoryName}>⠿</button>
        <div><h2>{group.categoryName}</h2><small className="muted">{formatNumber(group.apps.length)} liên kết</small></div>
        <button className="action icon quiet danger" onClick={onDelete} aria-label={'Xóa nhóm ' + group.categoryName}>×</button>
      </header>
      <SortableContext items={group.apps.map(linkId)} strategy={verticalListSortingStrategy}>
        <ul className="record-list">
          {group.apps.map(link => <SortableLink key={linkId(link)} link={link} onDelete={() => onDeleteLink(linkId(link))} />)}
        </ul>
      </SortableContext>
      {!group.apps.length && <p className="empty">Nhóm chưa có ứng dụng.</p>}
      <button className="action full quiet" onClick={onAddLink}><i className="fa-solid fa-plus" aria-hidden="true" /> Thêm ứng dụng</button>
    </section>
  );
}

export default function DashboardView() {
  const dndId = useId();
  const [groups, setGroups] = useState<AppGroup[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ mode: 'group' } | { mode: 'link'; groupId: string } | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const refreshId = useRef(0);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const fetchGroups = useCallback(async () => {
    const id = ++refreshId.current;
    const data = await appGroupsRead.get();
    if (id === refreshId.current) setGroups(data);
  }, []);
  useEffect(() => {
    fetchGroups()
      .catch(error => setError(getApiErrorMessage(error, 'Không thể tải nhóm ứng dụng.')))
      .finally(() => setLoading(false));
  }, [fetchGroups]);

  function openModal(nextModal: NonNullable<typeof modal>) {
    setName('');
    setUrl('');
    setModalError('');
    setModal(nextModal);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || !name.trim()) return;
    const validatedUrl = modal.mode === 'link' ? webUrl(url.trim()) : null;
    if (modal.mode === 'link' && !validatedUrl) return setModalError('Nhập đường dẫn HTTP hoặc HTTPS hợp lệ.');
    setSaving(true);
    setModalError('');
    try {
      if (modal.mode === 'group') await api.post('/dashboard/group', { categoryName: name.trim() });
      if (modal.mode === 'link' && validatedUrl) await api.post('/dashboard/' + modal.groupId + '/app', { name: name.trim(), url: validatedUrl.href });
      await fetchGroups();
      setModal(null);
    } catch (error) {
      setModalError(getApiErrorMessage(error, 'Không thể lưu thay đổi.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(group: AppGroup, appId?: string) {
    if (!confirm(appId ? 'Xóa ứng dụng này?' : 'Xóa nhóm này?')) return;
    try {
      await api.delete(appId ? '/dashboard/' + group._id + '/app/' + appId : '/dashboard/group/' + group._id);
      refreshId.current += 1;
      if (appId) {
        setGroups(current => current.map(item => item._id === group._id ? { ...item, apps: item.apps.filter(link => linkId(link) !== appId) } : item));
      } else {
        setGroups(current => current.filter(item => item._id !== group._id));
      }
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể xóa.'));
    }
  }

  async function finishDrag({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const sourceGroup = groups.findIndex(group => group._id === active.id);
    const targetGroup = groups.findIndex(group => group._id === over.id || group.apps.some(link => linkId(link) === over.id));
    if (targetGroup === -1) return;

    if (sourceGroup !== -1) {
      setGroups(current => arrayMove(current, sourceGroup, targetGroup));
      return;
    }

    const from = groups.find(group => group.apps.some(link => linkId(link) === active.id));
    if (!from) return;
    const to = groups[targetGroup];
    if (from._id === to._id) {
      const previousIndex = from.apps.findIndex(link => linkId(link) === active.id);
      const nextIndex = from.apps.findIndex(link => linkId(link) === over.id);
      if (nextIndex !== -1) setGroups(current => current.map(group => group._id === from._id ? { ...group, apps: arrayMove(group.apps, previousIndex, nextIndex) } : group));
    } else {
      try {
        await api.post('/dashboard/move-app', { fromGroupId: from._id, toGroupId: to._id, appId: active.id });
        await fetchGroups();
      } catch (error) {
        setError(getApiErrorMessage(error, 'Không thể di chuyển ứng dụng.'));
      }
    }
  }

  const draggedItem = groups.find(group => group._id === activeId)?.categoryName
    ?? groups.flatMap(group => group.apps).find(link => linkId(link) === activeId)?.name;

  return (
    <>
      <PageHeading title="Ứng dụng" description="Sắp xếp các liên kết thường dùng trong kho riêng của bạn." actions={
        <button className="action primary" onClick={() => openModal({ mode: 'group' })}><i className="fa-solid fa-plus" aria-hidden="true" /> Thêm nhóm</button>
      } />
      {error && <p className="status" role="alert">{error}</p>}
      {loading && <p className="empty" role="status">Đang tải ứng dụng…</p>}
      {!loading && !groups.length && !error && <p className="panel empty">Chưa có nhóm ứng dụng.</p>}
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragStart={({ active }) => setActiveId(String(active.id))}
        onDragEnd={finishDrag} onDragCancel={() => setActiveId(null)}>
        <SortableContext items={groups.map(group => group._id)} strategy={rectSortingStrategy}>
          <div className="link-groups">
            {groups.map(group => (
              <SortableGroup key={group._id} group={group} onDelete={() => remove(group)}
                onAddLink={() => openModal({ mode: 'link', groupId: group._id })} onDeleteLink={id => remove(group, id)} />
            ))}
          </div>
        </SortableContext>
        <DragOverlay>{draggedItem && <div className="panel accent">{draggedItem}</div>}</DragOverlay>
      </DndContext>
      {modal && (
        <Modal title={modal.mode === 'group' ? 'Thêm nhóm' : 'Thêm ứng dụng'} onClose={() => setModal(null)}>
          <form className="form-grid" onSubmit={save}>
            {modalError && <p className="status" role="alert">{modalError}</p>}
            <label className="field">{modal.mode === 'group' ? 'Tên nhóm' : 'Tên ứng dụng'}
              <input className="control" required value={name} onChange={event => setName(event.target.value)} />
            </label>
            {modal.mode === 'link' && (
              <label className="field">Đường dẫn
                <input className="control" inputMode="url" required value={url} onChange={event => setUrl(event.target.value)} />
              </label>
            )}
            <button className="action primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu'}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
