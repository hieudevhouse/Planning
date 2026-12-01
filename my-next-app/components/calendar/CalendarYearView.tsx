'use client';

import { useEffect, useState } from 'react';
import { getApiErrorMessage, taskApi } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';

type YearData = Awaited<ReturnType<typeof taskApi.getYear>>;

export default function CalendarYearView({ year, onMonthClick }: { year: number; onMonthClick: (month: number) => void }) {
  const [view, setView] = useState<{ year: number; months?: YearData; error?: string } | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    taskApi.getYear(year, signal).then(months => {
      if (!signal.aborted) setView({ year, months });
    }).catch(error => {
      if (!signal.aborted) setView({ year, error: getApiErrorMessage(error, 'Không thể tải kế hoạch năm.') });
    });
    return () => controller.abort();
  }, [year, reload]);

  if (view?.year !== year) return <p className="panel empty" role="status">Đang tải kế hoạch năm…</p>;
  if (!view.months) return <p className="status" role="alert">{view.error} <button className="text-link" onClick={() => {
    setView(null);
    setReload(value => value + 1);
  }}>Thử lại</button></p>;

  const total = view.months.reduce((sum, month) => sum + month.total, 0);
  const completed = view.months.reduce((sum, month) => sum + month.completed, 0);

  return (
    <section className="panel year-overview" aria-labelledby="year-overview-title">
      <div className="section-heading">
        <h2 id="year-overview-title">Kế hoạch năm {year}</h2>
        <span className="tag">{formatNumber(completed)}/{formatNumber(total)} việc hoàn thành</span>
      </div>
      <div className="year-months">
        {view.months.map(({ month, total, completed }) => (
          <button className="year-month" type="button" key={month} onClick={() => onMonthClick(month)}>
            <strong>Tháng {month}</strong>
            <span>{total ? `${formatNumber(total)} công việc` : 'Chưa có kế hoạch'}</span>
            <span className="year-month-progress" aria-hidden="true"><span style={{ width: (total ? completed / total * 100 : 0) + '%' }} /></span>
            <small>{formatNumber(completed)} hoàn thành</small>
          </button>
        ))}
      </div>
    </section>
  );
}
