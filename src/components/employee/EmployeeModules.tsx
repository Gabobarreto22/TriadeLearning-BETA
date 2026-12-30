import { useEffect, useState } from 'react';
import {
  AlertCircle, Award, Bell, BellOff, BookOpen, CalendarDays, Check, Clock3, Download,
  FileText, History, Lock, Mail, Star, TrendingUp, Trophy, Zap, Target, BarChart3, Briefcase,
} from 'lucide-react';
import { supabase, type Profile, type Notification, type Badge, type UserBadge, type Certificate, type RoleCertification, type UserCourseRequirement, type Course, type JobRole, type UserJobRoleHistory, type ExamAttempt } from '@/lib/supabase';
import {
  fetchNotificationsForUser, markNotificationAsRead, markAllNotificationsAsRead,
  fetchUserBadgesForUser, fetchCertificatesForUser, fetchRoleCertificationsForUser,
  fetchUserJobRoleHistory, fetchUserCourseRequirementsForUser, updateProfile,
  fetchAllExamAttemptsForUser,
} from '@/lib/data';
import { getIcon } from '@/lib/icons';
import { useToast } from '@/lib/toast';
import { PaginatedList } from '../PaginatedList';

export type EmployeeStrings = {
  notifications: string;
  noNotifications: string;
  markAllRead: string;
  gamification: string;
  myProfile: string;
  certifications: string;
  roleCertification: string;
  noCertificates: string;
  noRoleCerts: string;
  noBadges: string;
  pointsAccumulated: string;
  badgesEarned: string;
  nextBadges: string;
  personalInfo: string;
  jobHistory: string;
  editProfile: string;
  saveProfile: string;
  fullName: string;
  email: string;
  jobRole: string;
  hireDate: string;
  currentRoleSince: string;
  changePassword: string;
  newPassword: string;
  confirmPassword: string;
  updatePassword: string;
  passwordChanged: string;
  passwordMismatch: string;
  passwordTooShort: string;
  stats: string;
  coursesCompleted: string;
  coursesInProgress: string;
  totalPoints: string;
  certifiedRole: string;
  certifiedOn: string;
  expiresOn: string;
  valid: string;
  expired: string;
  noJobHistory: string;
  startDate: string;
  endDate: string;
  reason: string;
  currentRole: string;
  downloadCert: string;
  verifyCert: string;
  certNumber: string;
  issuedOn: string;
  courseLabel: string;
  viewBadge: string;
  locked: string;
  recentActivity: string;
  viewAll: string;
  unread: string;
  loading: string;
  profileUpdated: string;
  errorUpdating: string;
  allBadges: string;
  earnedBadges: string;
  availableBadges: string;
  badgePoints: string;
  badgeCategory: string;
  earnedOn: string;
  awardedTo: string;
};

type CertWithCourse = Certificate & { user_course_requirement?: UserCourseRequirement & { course?: Course } };
type RoleCertWithRole = RoleCertification & { job_role?: JobRole };
type BadgeWithBadge = UserBadge & { badge?: Badge };

const badgeAssetMap: Record<string, string> = {
  'Primer Curso': '/badges/first_course.svg',
  'Aprendiz Constante': '/badges/constant_learner.svg',
  'Experto': '/badges/expert.svg',
  'Especialista en BES': '/badges/specialist_bes.svg',
  'Especialista en PCP': '/badges/specialist_pcp.svg',
  'Especialista en Gas Lift': '/badges/gas_lift.svg',
  'Guardián de Seguridad': '/badges/guardian_safety.svg',
  'Maestro del Levantamiento': '/badges/mastery_levantamiento.svg',
  'Diagnosticador Experto': '/badges/diagnostic_expert.svg',
  'Inspector Certificado': '/badges/inspector_certified.svg',
  'Optimizador de Producción': '/badges/production_optimizer.svg',
  'Logro': '/badges/achievement.svg',
  'Certificación': '/badges/certification.svg',
  'Seguridad': '/badges/safety.svg',
  'Analítica': '/badges/analytics.svg',
  'Liderazgo': '/badges/leadership.svg',
  'Enfoque': '/badges/focus.svg',
  'Trabajo en equipo': '/badges/teamwork.svg',
  'Productividad': '/badges/productivity.svg',
  'Rendimiento': '/badges/achievement.svg',
};

function renderBadgeIcon(iconName?: string | null, label?: string) {
  const rawValue = (iconName ?? label ?? '').trim();
  const assetMatch = Object.entries(badgeAssetMap).find(([name]) => name.toLowerCase() === rawValue.toLowerCase());
  const asset = assetMatch?.[1] ?? (rawValue.startsWith('/') ? rawValue : null);

  if (asset) {
    return <img src={asset} alt={label || 'Badge icon'} style={{ width: 24, height: 24, objectFit: 'contain' }} />;
  }

  if (!rawValue) return <Award size={24} />;

  if (/^https?:\/\//i.test(rawValue)) {
    return <img src={rawValue} alt={label || 'Badge icon'} style={{ width: 24, height: 24, objectFit: 'contain' }} />;
  }

  const Icon = getIcon(rawValue);
  return <Icon size={24} />;
}

// ===================== NOTIFICATIONS MODULE =====================
export function EmployeeNotifications({ userId, t }: { userId: string; t: EmployeeStrings }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      const data = await fetchNotificationsForUser(userId);
      setNotifications(data);
      setLoading(false);
    })();
  }, [userId]);

  const handleMarkRead = async (id: string) => {
    await markNotificationAsRead(id);
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsAsRead(userId);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    toast('Notificaciones marcadas como leídas', 'success');
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const iconForType = (type: Notification['type']) => {
    switch (type) {
      case 'warning': return <BellOff size={18} />;
      case 'success': return <Check size={18} />;
      case 'error': return <BellOff size={18} />;
      case 'reminder': return <Clock3 size={18} />;
      default: return <Bell size={18} />;
    }
  };

  if (loading) return <div className="page animate-in"><p className="muted">{t.loading}</p></div>;

  return <div className="page animate-in">
    <div className="page-heading">
      <div>
        <p className="eyebrow">BANDEJA DE ENTRADA</p>
        <h1>{t.notifications}</h1>
        <p className="muted">{unreadCount} {t.unread}</p>
      </div>
      {unreadCount > 0 && <button className="outline-button" onClick={handleMarkAllRead}><Check size={16} />{t.markAllRead}</button>}
    </div>
    {notifications.length === 0 ? (
      <div className="empty-state"><Bell size={30} /><h3>{t.noNotifications}</h3></div>
    ) : (
      <div className="section-card">
        <div className="notif-list">
          <PaginatedList items={notifications}>{(pageNotifications) => pageNotifications.map((n) => (
            <div key={n.id} className={`notif-row ${n.is_read ? 'read' : 'unread'}`}>
              <div className={`notif-icon ${n.type}`}>{iconForType(n.type)}</div>
              <div className="notif-content" onClick={() => !n.is_read && handleMarkRead(n.id)}>
                <div className="notif-header">
                  <strong>{n.title}</strong>
                  {!n.is_read && <span className="notif-dot" />}
                </div>
                <p>{n.message}</p>
                <small>{new Date(n.sent_at).toLocaleDateString()} · {new Date(n.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
              </div>
            </div>
          ))}</PaginatedList>
        </div>
      </div>
    )}
  </div>;
}

// ===================== GAMIFICATION MODULE =====================
export function EmployeeGamification({ userId, t, completedCount, inProgressCount }: { userId: string; t: EmployeeStrings; completedCount: number; inProgressCount: number }) {
  const [userBadges, setUserBadges] = useState<BadgeWithBadge[]>([]);
  const [allBadges, setAllBadges] = useState<Badge[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [earned, all] = await Promise.all([
        fetchUserBadgesForUser(userId),
        supabase.from('badges').select('*').order('points', { ascending: true }),
      ]);
      setUserBadges(earned);
      setAllBadges((all.data ?? []) as Badge[]);
      setLoading(false);
    })();
  }, [userId]);

  const totalPoints = userBadges.reduce((sum, ub) => sum + (ub.badge?.points ?? 0), 0);
  const earnedBadgeIds = new Set(userBadges.map((ub) => ub.badge_id));
  const lockedBadges = allBadges.filter((b) => !earnedBadgeIds.has(b.id));

  if (loading) return <div className="page animate-in"><p className="muted">{t.loading}</p></div>;

  return <div className="page animate-in">
    <div className="page-heading">
      <div>
        <p className="eyebrow">LOGROS Y PUNTOS</p>
        <h1>{t.gamification}</h1>
        <p className="muted">{t.badgesEarned}: {userBadges.length} · {t.pointsAccumulated}: {totalPoints}</p>
      </div>
    </div>

    <section className="stats-grid">
      <div className="stat-card"><div className="stat-icon g1"><Trophy size={18} /></div><div><strong>{userBadges.length}</strong><span>{t.badgesEarned}</span></div><span className="stat-trend">↗</span></div>
      <div className="stat-card"><div className="stat-icon g2"><Zap size={18} /></div><div><strong>{totalPoints}</strong><span>{t.totalPoints}</span></div><span className="stat-trend">↗</span></div>
      <div className="stat-card"><div className="stat-icon g3"><BookOpen size={18} /></div><div><strong>{completedCount}</strong><span>{t.coursesCompleted}</span></div><span className="stat-trend">↗</span></div>
      <div className="stat-card"><div className="stat-icon g4"><TrendingUp size={18} /></div><div><strong>{inProgressCount}</strong><span>{t.coursesInProgress}</span></div><span className="stat-trend">↗</span></div>
    </section>

    <div className="content-grid">
      <section className="section-card">
        <div className="section-title"><div><h2>{t.earnedBadges}</h2><p className="muted">{userBadges.length} {t.badgesEarned.toLowerCase()}</p></div></div>
        {userBadges.length === 0 ? (
          <div className="empty-state"><Trophy size={28} /><h3>{t.noBadges}</h3></div>
        ) : (
          <PaginatedList items={userBadges}>{(pageUserBadges) => <div className="badges-grid">
            {pageUserBadges.map((ub) => (
              <div key={ub.id} className="badge-card earned">
                <div className="badge-icon">{renderBadgeIcon(ub.badge?.icon_url, ub.badge?.name)}</div>
                <strong>{ub.badge?.name}</strong>
                <span className="badge-points">{ub.badge?.points} pts</span>
                <small className="muted">{t.earnedOn}: {new Date(ub.earned_at).toLocaleDateString()}</small>
              </div>
            ))}
          </div>}</PaginatedList>
        )}
      </section>

      <section className="section-card">
        <div className="section-title"><div><h2>{t.nextBadges}</h2><p className="muted">{lockedBadges.length} {t.availableBadges.toLowerCase()}</p></div></div>
        {lockedBadges.length === 0 ? (
          <div className="empty-state"><Trophy size={28} /><h3>¡Has desbloqueado todas las insignias!</h3></div>
        ) : (
          <PaginatedList items={lockedBadges}>{(pageLockedBadges) => <div className="badges-grid">
            {pageLockedBadges.map((b) => (
              <div key={b.id} className="badge-card locked">
                <div className="badge-icon">{renderBadgeIcon(b.icon_url, b.name)}</div>
                <strong>{b.name}</strong>
                <span className="badge-points">{b.points} pts</span>
                <div className="badge-locked-overlay"><Lock size={20} /></div>
              </div>
            ))}
          </div>}</PaginatedList>
        )}
      </section>
    </div>
  </div>;
}

// ===================== CERTIFICATIONS MODULE =====================
export function EmployeeCertifications({ userId, t }: { userId: string; t: EmployeeStrings }) {
  const [certificates, setCertificates] = useState<CertWithCourse[]>([]);
  const [roleCerts, setRoleCerts] = useState<RoleCertWithRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [certs, rc] = await Promise.all([
        fetchCertificatesForUser(userId),
        fetchRoleCertificationsForUser(userId),
      ]);
      setCertificates(certs);
      setRoleCerts(rc);
      setLoading(false);
    })();
  }, [userId]);

  if (loading) return <div className="page animate-in"><p className="muted">{t.loading}</p></div>;

  return <div className="page animate-in">
    <div className="page-heading">
      <div>
        <p className="eyebrow">HISTORIAL DE CERTIFICACIONES</p>
        <h1>{t.certifications}</h1>
        <p className="muted">{certificates.length} certificados de curso · {roleCerts.length} de cargo</p>
      </div>
    </div>

    <section className="stats-grid">
      <div className="stat-card"><div className="stat-icon g1"><Award size={18} /></div><div><strong>{certificates.length}</strong><span>Certificados</span></div></div>
      <div className="stat-card"><div className="stat-icon g3"><ShieldCheckPlaceholder /></div><div><strong>{roleCerts.length}</strong><span>Certificaciones de cargo</span></div></div>
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>Certificados de cursos</h2><p className="muted">{certificates.length} en total</p></div></div>
      {certificates.length === 0 ? (
        <div className="empty-state"><Award size={28} /><h3>{t.noCertificates}</h3></div>
      ) : (
        <PaginatedList items={certificates}>{(pageCerts) => <div className="admin-list-stack">{pageCerts.map((c) => (
          <div key={c.id} className="admin-course-row">
            <div className="course-icon gray-1"><Award size={20} /></div>
            <div><strong>{c.user_course_requirement?.course?.title ?? '—'}</strong><small>{t.certNumber}: {c.certificate_number} · {t.issuedOn}: {c.issue_date ? new Date(c.issue_date).toLocaleDateString() : '—'}</small></div>
            <span className="status-badge active">{t.valid}</span>
          </div>
        ))}</div>}</PaginatedList>
      )}
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>{t.roleCertification}</h2><p className="muted">{roleCerts.length} en total</p></div></div>
      {roleCerts.length === 0 ? (
        <div className="empty-state"><Award size={28} /><h3>{t.noRoleCerts}</h3></div>
      ) : (
        <PaginatedList items={roleCerts}>{(pageRoleCerts) => <div className="admin-list-stack">{pageRoleCerts.map((rc) => (
          <div key={rc.id} className="admin-course-row">
            <div className="course-icon gray-2"><Award size={20} /></div>
            <div><strong>{rc.job_role?.name ?? '—'}</strong><small>{t.certifiedOn}: {rc.certified_at ? new Date(rc.certified_at).toLocaleDateString() : '—'}</small></div>
            <span className={`status-badge ${rc.is_valid ? 'active' : 'inactive'}`}>{rc.is_valid ? t.valid : t.expired}</span>
          </div>
        ))}</div>}</PaginatedList>
      )}
    </section>
  </div>;
}

function ShieldCheckPlaceholder() {
  return <Award size={18} />;
}

// ===================== MY PROFILE MODULE =====================
export function EmployeeProfile({ profile, t }: { profile: Profile; t: EmployeeStrings }) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [cedula, setCedula] = useState(profile.cedula ?? '');
  const [telefono, setTelefono] = useState(profile.telefono ?? '');
  const [direccion, setDireccion] = useState(profile.direccion ?? '');
  const [jobHistory, setJobHistory] = useState<(UserJobRoleHistory & { job_role?: JobRole })[]>([]);
  const [courseReqs, setCourseReqs] = useState<(UserCourseRequirement & { course?: Course; job_role?: JobRole })[]>([]);
  type CourseRef = { id: string; title: string };
  const [attempts, setAttempts] = useState<(ExamAttempt & { course?: CourseRef })[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      const [history, reqs, allAttempts] = await Promise.all([
        fetchUserJobRoleHistory(profile.id),
        fetchUserCourseRequirementsForUser(profile.id),
        fetchAllExamAttemptsForUser(profile.id),
      ]);
      const reqById = new Map(reqs.map((r) => [r.id, r]));
      const courseIds = Array.from(new Set(allAttempts
        .map((a) => reqById.get(a.user_course_requirement_id)?.course_id)
        .filter((v): v is string => Boolean(v))));
      const coursesRes = courseIds.length > 0
        ? await supabase.from('courses').select('id, title').in('id', courseIds)
        : { data: [] as { id: string; title: string }[] | null };
      const courseById = new Map(((coursesRes.data ?? []) as { id: string; title: string }[]).map((c) => [c.id, c]));
      setAttempts(allAttempts.map((a) => ({ ...a, course: courseById.get(reqById.get(a.user_course_requirement_id)?.course_id ?? '') })));
      setCourseReqs(reqs);
      setJobHistory(history);
      setLoading(false);
    })();
  }, [profile.id]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const { error } = await updateProfile(profile.id, { full_name: fullName, cedula, telefono, direccion });
    if (error) {
      setMessage({ type: 'error', text: t.errorUpdating });
    } else {
      setMessage({ type: 'success', text: t.profileUpdated });
      toast(t.profileUpdated, 'success');
    }
    setSaving(false);
  };

  const completedReqs = courseReqs.filter((r) => r.status === 'completed');
  const inProgressReqs = courseReqs.filter((r) => r.status === 'in_progress');
  const passedAttempts = attempts.filter((a) => a.passed);
  const failedAttempts = attempts.filter((a) => !a.passed);
  const passRate = attempts.length > 0 ? Math.round((passedAttempts.length / attempts.length) * 100) : 0;
  const avgScore = attempts.length > 0 ? Math.round(attempts.reduce((acc, a) => acc + a.score, 0) / attempts.length) : 0;
  const avgTimeMinutes = attempts.length > 0
    ? Math.round(attempts.reduce((acc, a) => acc + (a.time_spent_seconds || 0), 0) / attempts.length / 60)
    : 0;
  const completedWithDate = completedReqs.filter((r) => r.completed_at);
  const avgDaysToComplete = completedWithDate.length > 0
    ? Math.round(completedWithDate.reduce((acc, r) => {
        const days = (new Date(r.completed_at!).getTime() - new Date(r.assigned_at).getTime()) / 86400000;
        return acc + Math.max(0, days);
      }, 0) / completedWithDate.length)
    : 0;

  const courseRows = courseReqs
    .map((req) => {
      const reqAttempts = attempts.filter((a) => a.user_course_requirement_id === req.id);
      return {
        id: req.id,
        title: req.course?.title ?? 'Curso sin nombre',
        attempts: reqAttempts.length,
        passed: reqAttempts.filter((a) => a.passed).length,
        failed: reqAttempts.filter((a) => !a.passed).length,
      };
    })
    .filter((row) => row.attempts > 0)
    .sort((a, b) => b.attempts - a.attempts);
  const maxAttempts = Math.max(1, ...courseRows.map((r) => r.attempts));

  if (loading) return <div className="page animate-in"><p className="muted">{t.loading}</p></div>;

  return <div className="page animate-in">
    <div className="page-heading">
      <div>
        <p className="eyebrow">CUENTA PERSONAL</p>
        <h1>{t.myProfile}</h1>
        <p className="muted">{profile.full_name}</p>
      </div>
    </div>

    <section className="section-card profile-hero">
      <div className="profile-hero-main">
        {profile.avatar_url
          ? <img src={profile.avatar_url} alt={profile.full_name} className="profile-hero-avatar" />
          : <div className="profile-hero-avatar profile-hero-avatar-fallback">{profile.full_name.slice(0, 2).toUpperCase()}</div>}
        <div>
          <h2>{profile.full_name}</h2>
          <p className="muted">{profile.job_role ?? '—'} · {profile.email}</p>
          <div className="profile-hero-tags">
            <span className="meta-tag">Ingreso: {profile.hire_date ? new Date(profile.hire_date).toLocaleDateString() : '—'}</span>
            <span className="meta-tag">En el cargo desde: {profile.current_role_since ? new Date(profile.current_role_since).toLocaleDateString() : '—'}</span>
          </div>
        </div>
      </div>
      <small className="muted">La foto y la contraseña solo puede actualizarlas el administrador.</small>
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>{t.stats}</h2><p className="muted">Resumen de tu desempeño en la plataforma</p></div></div>
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        <div className="stat-card"><div className="stat-icon g1"><BookOpen size={18} /></div><div><strong>{completedReqs.length}</strong><span>{t.coursesCompleted}</span></div></div>
        <div className="stat-card"><div className="stat-icon g2"><TrendingUp size={18} /></div><div><strong>{inProgressReqs.length}</strong><span>{t.coursesInProgress}</span></div></div>
        <div className="stat-card"><div className="stat-icon g4"><Target size={18} /></div><div><strong>{passRate}%</strong><span>Tasa de aprobación</span></div></div>
        <div className="stat-card"><div className="stat-icon g3"><BarChart3 size={18} /></div><div><strong>{avgScore}%</strong><span>Puntaje promedio</span></div></div>
        <div className="stat-card"><div className="stat-icon g2"><Check size={18} /></div><div><strong>{passedAttempts.length}</strong><span>Exámenes aprobados</span></div></div>
        <div className="stat-card"><div className="stat-icon g3"><AlertCircle size={18} /></div><div><strong>{failedAttempts.length}</strong><span>Exámenes reprobados</span></div></div>
        <div className="stat-card"><div className="stat-icon g1"><Clock3 size={18} /></div><div><strong>{avgTimeMinutes} min</strong><span>Tiempo promedio por examen</span></div></div>
        <div className="stat-card"><div className="stat-icon g4"><CalendarDays size={18} /></div><div><strong>{avgDaysToComplete} días</strong><span>Tiempo promedio por curso</span></div></div>
      </div>
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>Cursos realizados</h2><p className="muted">Intentos por curso: aprobados vs. reprobados</p></div></div>
      {courseRows.length === 0 ? (
        <div className="empty-state"><BookOpen size={28} /><h3>Sin cursos realizados todavía</h3></div>
      ) : (
        <div className="course-attempt-chart">
          {courseRows.map((row) => (
            <div key={row.id} className="course-attempt-row">
              <div className="course-attempt-label">
                <strong>{row.title}</strong>
                <small className="muted">{row.attempts} intento{row.attempts === 1 ? '' : 's'}</small>
              </div>
              <div className="course-attempt-bars">
                <div className="course-attempt-track">
                  <div className="course-attempt-fill passed" style={{ width: `${(row.passed / maxAttempts) * 100}%` }} title={`${row.passed} aprobado${row.passed === 1 ? '' : 's'}`} />
                  <div className="course-attempt-fill failed" style={{ width: `${(row.failed / maxAttempts) * 100}%` }} title={`${row.failed} reprobado${row.failed === 1 ? '' : 's'}`} />
                </div>
                <div className="course-attempt-nums">
                  <span className="attempt-pill passed">{row.passed} aprobado{row.passed === 1 ? '' : 's'}</span>
                  <span className="attempt-pill failed">{row.failed} reprobado{row.failed === 1 ? '' : 's'}</span>
                </div>
              </div>
            </div>
          ))}
          <div className="course-attempt-legend">
            <span><i className="legend-dot passed" /> Examen aprobado</span>
            <span><i className="legend-dot failed" /> Examen reprobado</span>
          </div>
        </div>
      )}
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>{t.jobHistory}</h2><p className="muted">{jobHistory.length} registros</p></div></div>
      {jobHistory.length === 0 ? (
        <div className="empty-state"><History size={28} /><h3>{t.noJobHistory}</h3></div>
      ) : (
        <>
          <div className="job-history-summary">
            <div><strong>{jobHistory.length}</strong><span>Cargos registrados</span></div>
            <div><strong>{jobHistory.filter((h) => h.is_current).length}</strong><span>Cargo actual</span></div>
            <div><strong>{profile.job_role ?? '—'}</strong><span>Cargo vigente</span></div>
          </div>
          <PaginatedList items={jobHistory}>{(pageJobHistory) => <div className="job-history-list">
            {pageJobHistory.map((h) => {
              const durationMonths = h.end_date
                ? Math.max(1, Math.round((new Date(h.end_date).getTime() - new Date(h.start_date).getTime()) / (86400000 * 30.4)))
                : Math.max(1, Math.round((Date.now() - new Date(h.start_date).getTime()) / (86400000 * 30.4)));
              return (
                <div key={h.id} className={`job-history-card ${h.is_current ? 'current' : ''}`}>
                  <div className="job-history-icon">{h.is_current ? <Briefcase size={20} /> : <History size={20} />}</div>
                  <div className="job-history-info">
                    <strong>{h.job_role?.name ?? 'Cargo'}</strong>
                    <small>
                      {new Date(h.start_date).toLocaleDateString('es', { month: 'long', year: 'numeric' })}
                      {' — '}
                      {h.end_date ? new Date(h.end_date).toLocaleDateString('es', { month: 'long', year: 'numeric' }) : 'Actualidad'}
                      {' · '}
                      {durationMonths} {durationMonths === 1 ? 'mes' : 'meses'}
                    </small>
                    {h.reason && <span className="job-history-reason">{h.reason}</span>}
                  </div>
                  {h.is_current && <span className="status-badge active">{t.currentRole}</span>}
                </div>
              );
            })}
          </div>}</PaginatedList>
        </>
      )}
    </section>

    <section className="section-card" style={{ marginTop: 20 }}>
      <div className="section-title"><div><h2>{t.personalInfo}</h2><p className="muted">Solo puedes editar estos campos</p></div></div>
      <div className="profile-form">
        <label className="form-label">{t.fullName}<input className="form-input" value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
        <label className="form-label">Cédula<input className="form-input" value={cedula} onChange={(e) => setCedula(e.target.value)} /></label>
        <label className="form-label">Teléfono<input className="form-input" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></label>
        <label className="form-label">Dirección<input className="form-input" value={direccion} onChange={(e) => setDireccion(e.target.value)} /></label>
        <div className="form-readonly">
          <div><span>{t.email}</span><strong>{profile.email}</strong></div>
          <div><span>{t.jobRole}</span><strong>{profile.job_role}</strong></div>
          <div><span>{t.hireDate}</span><strong>{profile.hire_date ? new Date(profile.hire_date).toLocaleDateString() : '—'}</strong></div>
          <div><span>{t.currentRoleSince}</span><strong>{profile.current_role_since ? new Date(profile.current_role_since).toLocaleDateString() : '—'}</strong></div>
        </div>
        {message && <div className={`form-msg ${message.type}`}>{message.text}</div>}
        <button className="primary-button" onClick={handleSave} disabled={saving}>{t.saveProfile}</button>
      </div>
    </section>
  </div>;
}

// ===================== COURSE FEEDBACK MODAL =====================
export function CourseFeedbackModal({ courseTitle, onSave, onClose, t }: {
  courseTitle: string;
  onSave: (rating: number, text: string, wouldRecommend: boolean | null, difficulty: string | null) => Promise<{ error: string | null }>;
  onClose: () => void;
  t: EmployeeStrings;
}) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [wouldRecommend, setWouldRecommend] = useState<boolean | null>(null);
  const [difficulty, setDifficulty] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (rating === 0) return;
    setSaving(true);
    setError(null);
    const result = await onSave(rating, feedback, wouldRecommend, difficulty);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSubmitted(true);
  };

  if (submitted) {
    return <div className="modal-backdrop" onClick={onClose}>
      <div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon" style={{ color: '#059669' }}><Check size={40} /></div>
        <h2>¡Gracias por tu feedback!</h2>
        <p>Tu calificación ha sido registrada.</p>
        <button className="primary-button" onClick={onClose}>Cerrar</button>
      </div>
    </div>;
  }

  return <div className="modal-backdrop" onClick={onClose}>
    <div className="feedback-modal" onClick={(e) => e.stopPropagation()}>
      <button className="modal-close" onClick={onClose}>✕</button>
      <div className="feedback-modal-header">
        <Star size={28} />
        <h2>Calificar curso</h2>
        <p className="muted">{courseTitle}</p>
      </div>
      <div className="feedback-stars">
        {[1, 2, 3, 4, 5].map((s) => (
          <button key={s} className="feedback-star-btn" onMouseEnter={() => setHoverRating(s)} onMouseLeave={() => setHoverRating(0)} onClick={() => setRating(s)}>
            <Star size={32} fill={(hoverRating || rating) >= s ? 'currentColor' : 'none'} className={(hoverRating || rating) >= s ? 'filled' : ''} />
          </button>
        ))}
      </div>
      <div className="feedback-form-group">
        <label>¿Recomendarías este curso?</label>
        <div className="feedback-bool-buttons">
          <button className={wouldRecommend === true ? 'active' : ''} onClick={() => setWouldRecommend(true)}>Sí</button>
          <button className={wouldRecommend === false ? 'active' : ''} onClick={() => setWouldRecommend(false)}>No</button>
        </div>
      </div>
      <div className="feedback-form-group">
        <label>Nivel de dificultad</label>
        <select className="form-input" value={difficulty ?? ''} onChange={(e) => setDifficulty(e.target.value || null)}>
          <option value="">Seleccionar...</option>
          <option value="very_easy">Muy fácil</option>
          <option value="easy">Fácil</option>
          <option value="medium">Medio</option>
          <option value="hard">Difícil</option>
          <option value="very_hard">Muy difícil</option>
        </select>
      </div>
      <div className="feedback-form-group">
        <label>Comentarios (opcional)</label>
        <textarea className="form-input feedback-textarea" value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Cuéntanos tu experiencia..." rows={4} />
      </div>
      {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
      <button className="primary-button" onClick={handleSubmit} disabled={rating === 0 || saving}>{saving ? 'Guardando...' : 'Enviar calificación'}</button>
    </div>
  </div>;
}
