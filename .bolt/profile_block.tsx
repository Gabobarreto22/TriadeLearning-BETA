// ===================== MY PROFILE MODULE =====================
export function EmployeeProfile({ profile, t }: { profile: Profile; t: EmployeeStrings }) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [cedula, setCedula] = useState(profile.cedula ?? '');
  const [telefono, setTelefono] = useState(profile.telefono ?? '');
  const [direccion, setDireccion] = useState(profile.direccion ?? '');
  const [jobHistory, setJobHistory] = useState<(UserJobRoleHistory & { job_role?: JobRole })[]>([]);
  const [courseReqs, setCourseReqs] = useState<(UserCourseRequirement & { course?: Course; job_role?: JobRole })[]>([]);
  const [attempts, setAttempts] = useState<(ExamAttempt & { course?: Course })[]>([]);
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
        : { data: [] as { id: string; title: string }[] };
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
          <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Escala relativa al curso con más intentos ({maxAttempts}).</p>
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
          <PaginatedList items={jobHistory}>{(pageJobHistory) => <div className="timeline">
            {pageJobHistory.map((h) => <div key={h.id} className={`timeline-item ${h.is_current ? 'done' : ''}`}>
              <div className="timeline-content">
                <strong>{h.job_role?.name ?? 'Cargo'}</strong>
                <span>{t.startDate}: {new Date(h.start_date).toLocaleDateString()}</span>
                {h.end_date && <span>{t.endDate}: {new Date(h.end_date).toLocaleDateString()}</span>}
                {h.is_current && <small>{t.currentRole}</small>}
                {h.reason && <small>{t.reason}: {h.reason}</small>}
              </div>
            </div>)}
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
