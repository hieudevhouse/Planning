'use client';

import { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { dayNotesApi, getApiErrorMessage } from '@/lib/api';
import { formatPlanningDate, planningTimeZone } from '@/lib/planning-date';
import type { DayNote } from '@/lib/types';

type Draft = Pick<DayNote, 'title' | 'body'>;
type NotebookPage = { saved: DayNote; draft: Draft; busy?: 'save' | 'reload'; error?: string; conflict?: boolean };

const timeLabel = new Intl.DateTimeFormat('vi-VN', { timeZone: planningTimeZone, hour: '2-digit', minute: '2-digit' });
const isDirty = ({ draft, saved }: NotebookPage) => draft.title !== saved.title || draft.body !== saved.body;
const fromSaved = (saved: DayNote): NotebookPage => ({ saved, draft: { title: saved.title, body: saved.body } });

export default function DailyNotebook({ date }: { date: string }) {
  const [pages, setPages] = useState<Record<string, NotebookPage>>({});
  const [loadFailure, setLoadFailure] = useState<{ date: string; message: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const pending = useRef(new Set<string>());
  const page = pages[date];
  const failure = loadFailure?.date === date ? loadFailure.message : null;
  const dirty = page ? isDirty(page) : false;
  const hasDrafts = Object.values(pages).some(isDirty);

  useEffect(() => {
    const controller = new AbortController();
    void dayNotesApi.get(date, controller.signal).then(note => {
      if (controller.signal.aborted) return;
      setLoadFailure(previous => previous?.date === date ? null : previous);
      setPages(previous => {
        const existing = previous[date];
        if (existing && (existing.busy || isDirty(existing) || existing.saved.version > note.version)) return previous;
        return { ...previous, [date]: fromSaved(note) };
      });
    }, error => {
      if (!controller.signal.aborted) setLoadFailure({ date, message: getApiErrorMessage(error, 'Không thể tải trang ghi chú.') });
    });
    return () => controller.abort();
  }, [date, retry]);

  useEffect(() => {
    if (!hasDrafts) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDrafts]);

  function changePage(change: (current: NotebookPage) => NotebookPage) {
    setPages(previous => ({ ...previous, [date]: change(previous[date]) }));
  }

  function edit(fields: Partial<Draft>) {
    changePage(current => ({ ...current, draft: { ...current.draft, ...fields } }));
  }

  async function save() {
    if (!page || !dirty || page.conflict || pending.current.has(date)) return;
    pending.current.add(date);
    changePage(current => ({ ...current, busy: 'save', error: undefined }));
    try {
      const saved = await dayNotesApi.save(date, { ...page.draft, version: page.saved.version });
      changePage(current => ({ ...current, saved, busy: undefined }));
    } catch (error) {
      changePage(current => ({
        ...current, busy: undefined, conflict: isAxiosError(error) && error.response?.status === 409,
        error: getApiErrorMessage(error, 'Không thể lưu. Nội dung bạn đang viết vẫn còn trên trang.'),
      }));
    } finally {
      pending.current.delete(date);
    }
  }

  async function openSavedPage() {
    if (pending.current.has(date) || !window.confirm('Mở bản đã lưu và bỏ phần chỉnh sửa hiện tại?')) return;
    pending.current.add(date);
    changePage(current => ({ ...current, busy: 'reload', error: undefined }));
    try {
      const note = await dayNotesApi.get(date);
      changePage(() => fromSaved(note));
    } catch (error) {
      changePage(current => ({ ...current, busy: undefined, error: getApiErrorMessage(error, 'Không thể tải bản đã lưu.') }));
    } finally {
      pending.current.delete(date);
    }
  }

  return (
    <section className="day-notebook" id="ghi-chu" tabIndex={-1} aria-labelledby="notebook-title">
      <header className="notebook-heading">
        <span className="notebook-icon" aria-hidden="true"><i className="fa-solid fa-book-open" /></span>
        <div><h2 id="notebook-title">Sổ ghi chú</h2><p>Ghi chú riêng tư theo từng ngày</p></div>
      </header>
      <div className="notebook-paper">
        <p className="notebook-date"><i className="fa-regular fa-calendar" aria-hidden="true" /> <time dateTime={date}>{formatPlanningDate(date)}</time></p>
        {!page ? (
          failure ? <p className="notebook-feedback" role="alert">{failure} <button type="button" className="notebook-retry" onClick={() => { setLoadFailure(null); setRetry(value => value + 1); }}>Thử lại</button></p>
            : <p className="notebook-feedback" role="status">Đang mở trang ghi chú…</p>
        ) : (
          <form className="notebook-form" onSubmit={event => { event.preventDefault(); void save(); }} onKeyDown={event => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
              event.preventDefault();
              void save();
            }
          }}>
            <input aria-label="Tiêu đề ghi chú" className="notebook-title-field" placeholder="Tiêu đề ghi chú" value={page.draft.title}
              onChange={event => edit({ title: event.target.value })} maxLength={140} autoComplete="off" readOnly={page.busy === 'reload'} />
            <textarea aria-label="Nội dung ghi chú" className="notebook-body" placeholder="Viết suy nghĩ, ý tưởng hoặc điều bạn muốn nhớ…" value={page.draft.body}
              onChange={event => edit({ body: event.target.value })} maxLength={20000} autoComplete="off" readOnly={page.busy === 'reload'} />
            <div className="notebook-footer">
              <p className="notebook-status" role="status">
                <i className={'fa-solid ' + (dirty || page.busy ? 'fa-pen' : page.saved.updatedAt ? 'fa-circle-check' : 'fa-lock')} aria-hidden="true" />
                {page.busy === 'save' ? 'Đang lưu…' : page.busy === 'reload' ? 'Đang tải bản đã lưu…' : dirty ? 'Có thay đổi chưa lưu'
                  : page.saved.updatedAt ? 'Đã lưu lúc ' + timeLabel.format(new Date(page.saved.updatedAt)) : 'Trang mới'}
              </p>
              <button className="action notebook-save" type="submit" disabled={!dirty || Boolean(page.busy) || Boolean(page.conflict)}>
                <i className="fa-regular fa-floppy-disk" aria-hidden="true" /> Lưu ghi chú
              </button>
            </div>
            {page.error && <p className="notebook-feedback" role="alert">{page.error}{page.conflict && !page.busy && (
              <> <button type="button" className="notebook-retry" onClick={() => void openSavedPage()}>Mở bản đã lưu</button></>
            )}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
