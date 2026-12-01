'use client';

import { useEffect, useState } from 'react';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import { statisticsApi } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';
import type { Certificate } from '@/lib/types';

const awards = {
  gold: { title: 'Bằng khen Vàng', icon: 'fa-medal' },
  diamond: { title: 'Bằng khen Kim cương', icon: 'fa-gem' },
};

function shortDate(date: string) {
  return date.split('-').reverse().join('/');
}

function awardPeriod(certificate: Certificate) {
  if (certificate.kind === 'gold') return shortDate(certificate.startDate) + ' – ' + shortDate(certificate.endDate);
  const [year, month] = certificate.period.split('-');
  return 'Tháng ' + Number(month) + '/' + year;
}

function CertificateCard({ certificate, recipient }: { certificate: Certificate; recipient: string }) {
  const { kind, tasks, checkIns, goldWeeks } = certificate;
  const award = awards[kind];
  return (
    <article className={'certificate certificate-' + kind}>
      <div className="certificate-content">
        <p className="certificate-period">{awardPeriod(certificate)}</p>
        <span className="certificate-seal" aria-hidden="true"><i className={'fa-solid ' + award.icon} /></span>
        <h3>{award.title}</h3>
        <p className="certificate-recipient">{recipient}</p>
        <p className="certificate-merit">
          {kind === 'gold' ? 'Hoàn thành toàn bộ công việc đã lên lịch và điểm danh đủ 7 ngày.'
            : 'Tích lũy đủ 3 bằng Vàng trong cùng một tháng.'}
        </p>
        <dl className="certificate-totals">
          <div><dt>Việc hoàn thành</dt><dd>{formatNumber(tasks)}</dd></div>
          <div><dt>Ngày điểm danh</dt><dd>{formatNumber(checkIns)}</dd></div>
          {kind === 'diamond' && <div><dt>Bằng Vàng</dt><dd>{formatNumber(goldWeeks)}</dd></div>}
        </dl>
        <p className="certificate-date">Ghi nhận ngày <time dateTime={certificate.earnedOn}>{shortDate(certificate.earnedOn)}</time></p>
      </div>
    </article>
  );
}

export default function Achievements({ recipient }: { recipient: string }) {
  const today = usePlanningDate();
  const [result, setResult] = useState<{ certificates: Certificate[] } | { error: true } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void statisticsApi.getCertificates(controller.signal).then(certificates => {
      if (!controller.signal.aborted) setResult({ certificates });
    }, () => {
      if (!controller.signal.aborted) setResult({ error: true });
    });
    return () => controller.abort();
  }, [today, retry]);

  const certificates = result && 'certificates' in result ? result.certificates : [];
  const diamond = certificates.find(item => item.kind === 'diamond');
  const gold = certificates.find(item => item.kind === 'gold');
  const featured = [diamond, gold].filter((item): item is Certificate => Boolean(item));
  const archive = certificates.filter(item => !featured.includes(item));

  return (
    <section className="panel achievements" aria-labelledby="achievements-title">
      <div className="section-heading achievements-heading">
        <div><h2 id="achievements-title">Thành tích</h2><p>Những tuần giữ trọn kế hoạch và chuỗi điểm danh.</p></div>
        {certificates.length > 0 && <span className="tag">{formatNumber(certificates.length)} bằng khen</span>}
      </div>
      {!result ? <p className="muted" role="status">Đang tải bằng khen…</p> : 'error' in result ? (
        <p className="status" role="alert">Chưa tải được bằng khen. <button type="button" className="text-link" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Thử lại</button></p>
      ) : featured.length > 0 ? (
        <div className="certificate-grid">
          {featured.map(certificate => <CertificateCard key={certificate.kind + certificate.period} certificate={certificate} recipient={recipient} />)}
        </div>
      ) : (
        <div className="award-empty">
          <i className="fa-solid fa-award" aria-hidden="true" />
          <div><h3>Chưa có bằng khen</h3><p>Hoàn thành kế hoạch tuần và điểm danh mỗi ngày để nhận bằng Vàng đầu tiên.</p></div>
        </div>
      )}
      {archive.length > 0 && (
        <details className="award-archive">
          <summary>Xem bằng khen trước đây ({formatNumber(archive.length)})</summary>
          <div className="certificate-grid">
            {archive.map(certificate => <CertificateCard key={certificate.kind + certificate.period} certificate={certificate} recipient={recipient} />)}
          </div>
        </details>
      )}
      <div className="achievement-rules">
        <p><strong><i className="fa-solid fa-medal" aria-hidden="true" /> Hạng Vàng</strong> Tuần từ thứ Hai đến Chủ nhật có ít nhất một việc, hoàn thành toàn bộ việc và điểm danh 7/7 ngày.</p>
        <p><strong><i className="fa-solid fa-gem" aria-hidden="true" /> Hạng Kim cương</strong> Nhận 3 bằng Vàng trong tháng, tính theo ngày Chủ nhật của mỗi tuần.</p>
      </div>
    </section>
  );
}
