import { Award, CalendarDays, CheckCircle2, Download, FileText, ShieldCheck } from 'lucide-react';
import { PaginatedList } from '@/components/PaginatedList';
import { copy } from '@/lib/copy';
import type { CourseWithRelations } from '@/lib/supabase';
import './CertificatesView.css';

export function Certificates({ t, completedCourses, onPreview }: { t: typeof copy.ES; completedCourses: CourseWithRelations[]; onPreview: (c: { title: string; id: string; date: string }) => void }) {
  return <div className="page employee-certificates-page animate-in">
    <div className="page-heading employee-certificates-heading">
      <div><p className="eyebrow">LOGROS ACADÉMICOS</p><h1>{t.certificates}</h1><p className="muted">Tus certificaciones están disponibles para consultar y compartir.</p></div>
      <div className="employee-certificates-heading-state"><ShieldCheck size={16} />Certificados verificados</div>
    </div>

    <section className="employee-certificate-summary" aria-label="Resumen de certificaciones">
      <div className="employee-certificate-summary-icon"><Award size={27} /></div>
      <div className="employee-certificate-summary-copy">
        <span>Certificaciones obtenidas</span>
        <strong>{completedCourses.length} {completedCourses.length === 1 ? 'certificado' : 'certificados'}</strong>
      </div>
      <div className="employee-certificate-summary-status"><CheckCircle2 size={16} /><span>Ruta completada</span></div>
    </section>

    {completedCourses.length === 0 ? <div className="empty-state"><Award size={30} /><h3>{t.noCourses}</h3></div> :
    <PaginatedList items={completedCourses}>{(pageCourses, firstItemIndex) => <div className="employee-certificate-grid">{pageCourses.map((c, i) => {
      const issuedAt = c.updated_at ? new Date(c.updated_at) : new Date();
      const issueDate = issuedAt.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
      const certificateNumber = c.code
        ? `TRD-${c.code.toUpperCase()}-${String(firstItemIndex + i + 1).padStart(4, '0')}`
        : `TRD-${issuedAt.getFullYear()}-${String(firstItemIndex + i + 1).padStart(5, '0')}`;

      return <article className="employee-certificate-card" key={c.id}>
        <div className="employee-certificate-art">
          <div className="employee-certificate-art-header"><span>TRIADE</span><span className="employee-certificate-verified"><CheckCircle2 size={11} />Verificado</span></div>
          <div className="employee-certificate-seal"><Award size={29} /></div>
          <small>{t.certificate}</small>
          <h2>{c.title}</h2>
          <p>{t.awardedTo}</p>
          <div className="employee-certificate-meta">
            <span className="employee-certificate-number">{certificateNumber}</span>
            <span><CalendarDays size={11} />{issueDate}</span>
          </div>
        </div>
        <div className="employee-certificate-actions">
          <button type="button" className="employee-certificate-view" onClick={() => onPreview({ title: c.title, id: certificateNumber, date: issueDate })}><FileText size={16} />{t.seeCertificate}</button>
          <button type="button" className="employee-certificate-download" onClick={() => onPreview({ title: c.title, id: certificateNumber, date: issueDate })}><Download size={16} />{t.downloadCert}</button>
        </div>
      </article>;
    })}</div>}</PaginatedList>}
  </div>;
}

