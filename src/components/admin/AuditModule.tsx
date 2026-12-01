import { useEffect, useState } from 'react';
import { Clock3, History, User } from 'lucide-react';
import { fetchAuditLogs } from '@/lib/data';
import type { AdminStrings, AdminData } from './types';
import { PaginatedList } from '../PaginatedList';
import { SearchBar, filterByText } from './SearchBar';

const auditFieldLabels: Record<string, string> = {
  course_id: 'Curso',
  prerequisite_course_id: 'Curso prerrequisito',
  user_id: 'Usuario',
  job_role_id: 'Cargo',
  role_id: 'Cargo',
  department_id: 'Departamento',
  module_id: 'Módulo',
  user_course_requirement_id: 'Asignación de curso',
  badge_id: 'Insignia',
  created_by: 'Creado por',
  updated_by: 'Actualizado por',
  assigned_by: 'Asignado por',
};

function auditFieldLabel(key: string) {
  return auditFieldLabels[key] ?? key.replace(/_id$/, '').replace(/_/g, ' ').replace(/^\w/, (letter: string) => letter.toUpperCase());
}

export function AuditModule({ t, data }: { t: AdminStrings; data: AdminData }) {
  const [auditLogs, setAuditLogs] = useState(data.auditLogs);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    fetchAuditLogs().then((logs) => {
      if (active) setAuditLogs(logs);
    });
    return () => { active = false; };
  }, []);

  const auditEntityNames = new Map<string, string>();
  data.courses.forEach((course) => {
    auditEntityNames.set(course.id.toLowerCase(), course.title);
    course.modules.forEach((module) => auditEntityNames.set(module.id.toLowerCase(), module.title));
  });
  data.team.forEach((user) => auditEntityNames.set(user.id.toLowerCase(), user.full_name));
  data.jobRoles.forEach((role) => auditEntityNames.set(role.id.toLowerCase(), role.name));
  data.departments.forEach((department) => auditEntityNames.set(department.id.toLowerCase(), department.name));
  data.badges.forEach((badge) => auditEntityNames.set(badge.id.toLowerCase(), badge.name));
  data.userCourseReqs.forEach((requirement) => {
    const user = data.team.find((person) => person.id === requirement.user_id)?.full_name;
    const course = data.courses.find((item) => item.id === requirement.course_id)?.title;
    auditEntityNames.set(requirement.id.toLowerCase(), [user, course].filter(Boolean).join(' · ') || 'Asignación de curso');
  });

  const formatAuditValue = (value: unknown): string => {
    if (typeof value === 'string') {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
        return auditEntityNames.get(value.toLowerCase()) ?? 'Registro relacionado';
      }
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => formatAuditValue(item)).join(', ');
    if (value && typeof value === 'object') return 'Detalle actualizado';
    return String(value ?? '—');
  };

  return (
    <div className="page animate-in">
      <div className="page-heading"><div><p className="eyebrow">AUDITORÍA</p><h1>{t.audit}</h1><p className="muted">{t.auditDesc}</p></div></div>
      <div className="section-card">
        {auditLogs.length > 0 && <SearchBar value={search} onChange={setSearch} placeholder={`${t.search} ${t.audit.toLowerCase()}...`} />}
        {auditLogs.length === 0 ? <div className="empty-state"><History size={30} /><h3>{t.noAudit}</h3></div> :
         <PaginatedList items={filterByText(auditLogs, search, (log) => [log.action, log.entity_type, log.user?.full_name, log.ip_address])}>{(pageAuditLogs) => <div className="admin-list-stack">{pageAuditLogs.map((log) => {
           const date = new Date(log.created_at);
           const dateStr = date.toLocaleDateString();
           const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
           const actionTone = log.action.toLowerCase() === 'delete' ? 'red' : log.action.toLowerCase() === 'insert' ? 'green' : 'blue';
           const loggedValues = log.new_values ?? log.old_values;
           return (
             <article key={log.id} className={`docs-mock-row audit-doc-row audit-action-${actionTone}`}>
               <div className={`docs-mock-course-icon audit-doc-icon ${actionTone}`}>
                 <User size={16} />
               </div>
               <div className="audit-doc-content">
                 <div className="audit-doc-heading">
                   <strong>{log.action}</strong>
                   <span className="audit-entity">{log.entity_type}</span>
                 </div>
                 <div className="audit-doc-actor"><User size={12} />{log.user?.full_name ?? 'Sistema'}</div>
                 {log.ip_address && <span className="audit-ip">IP: {log.ip_address}</span>}
                 {loggedValues && Object.keys(loggedValues).length > 0 && (
                   <div className="audit-changes">
                     {Object.entries(loggedValues).filter(([key]) => key !== 'id').slice(0, 3).map(([key, value]) => (
                       <span key={key} className="audit-change-tag"><strong>{auditFieldLabel(key)}</strong>{formatAuditValue(value).slice(0, 60)}</span>
                     ))}
                   </div>
                 )}
               </div>
               <div className="audit-doc-time"><Clock3 size={12} /><span>{dateStr}</span><span>{timeStr}</span></div>
             </article>
           );
         })}</div>}</PaginatedList>}
      </div>
    </div>
  );
}
