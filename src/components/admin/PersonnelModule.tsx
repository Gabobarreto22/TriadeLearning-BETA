import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Briefcase, Building2, History, Plus, Power, Settings, ShieldCheck, Trash2, Users, X, AlertCircle, BookOpen } from 'lucide-react';
import { supabase, type Profile, type JobRole, type Department, type CourseWithRelations, type UserJobRoleHistory } from '@/lib/supabase';
import { uploadToImageKit } from '@/lib/imagekit';
import {
  createDepartment, updateDepartment, deleteDepartment,
  createJobRole, updateJobRole, deleteJobRole,
  updateProfile, setUserStatus,
  fetchUserJobRoleHistory, changeUserRole,
  fetchUserCourseRequirementsForUser, fetchCertificatesForUser, fetchRoleCertificationsForUser, fetchUserBadgesForUser,
} from '@/lib/data';
import { useToast } from '@/lib/toast';
import type { AdminStrings } from './types';
import { PaginatedList } from '../PaginatedList';
import { ReportDropdown } from './ReportDropdown';
import { SelectionModal } from './SelectionModal';
import { SearchBar, filterByText } from './SearchBar';
import { FilterSelect } from './FilterSelect';
import { exportPersonnelReport } from '@/lib/pdfReport';

function useLiveFieldValidation() {
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});

  return {
    touch: (field: string) => setTouchedFields((current) => ({ ...current, [field]: true })),
    reset: () => setTouchedFields({}),
    error: (field: string, value: string, message: string | null) =>
      touchedFields[field] || value.length > 0 ? message : null,
  };
}

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

function UserPhotoField({ value, uploading, onChange, onClear, onTouch, error }: {
  value: string | null;
  uploading: boolean;
  onChange: (file: File) => Promise<void>;
  onClear: () => void;
  onTouch: () => void;
  error?: string;
}) {
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const handleInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await onChange(file);
  };

  return (
    <div className="field-group field-group-full">
      <label>Foto del usuario</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {value ? <img src={value} alt="Foto del usuario" style={{ width: 58, height: 58, borderRadius: '50%', objectFit: 'cover', border: '1px solid #d1d5db' }} /> : <div style={{ width: 58, height: 58, borderRadius: '50%', background: '#eef2ff', display: 'grid', placeItems: 'center', color: '#4338ca', fontWeight: 700 }}>U</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="outline-button" onClick={() => { onTouch(); localInputRef.current?.click(); }} disabled={uploading}>{uploading ? 'Subiendo...' : 'Archivo local'}</button>
          <button type="button" className="outline-button" onClick={() => { onTouch(); cameraInputRef.current?.click(); }} disabled={uploading}>Tomar foto</button>
          {value && <button type="button" className="outline-button" onClick={onClear}>Quitar</button>}
        </div>
      </div>
      <input ref={localInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleInput} />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleInput} />
      {error && <small className="auth-field-error">{error}</small>}
    </div>
  );
}

type PersonnelTab = 'employees' | 'admins' | 'departments' | 'roles' | 'history' | 'requirements';

export function PersonnelModule({ t, team, jobRoles, departments, courses, onRefresh }: {
  t: AdminStrings;
  team: Profile[];
  jobRoles: JobRole[];
  departments: Department[];
  courses: CourseWithRelations[];
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState<PersonnelTab>('employees');
  const [reportPicker, setReportPicker] = useState<'history' | 'requirements' | null>(null);

  const tabs: { key: PersonnelTab; label: string; icon: typeof Users }[] = [
    { key: 'employees', label: t.personnelTabs.employees, icon: Users },
    { key: 'admins', label: t.personnelTabs.admins, icon: Settings },
    { key: 'departments', label: t.personnelTabs.departments, icon: Building2 },
    { key: 'roles', label: t.personnelTabs.roles, icon: ShieldCheck },
    { key: 'history', label: t.personnelTabs.history, icon: History },
    { key: 'requirements', label: t.personnelTabs.requirements, icon: BookOpen },
  ];

  const personnelReportOpts = [
    { value: 'employees', label: t.reportEmployees },
    { value: 'admins', label: t.reportAdmins },
    { value: 'departments', label: t.reportDepartments },
    { value: 'roles', label: t.reportRoles },
    { value: 'history', label: t.reportHistory },
    { value: 'requirements', label: t.reportRequirements },
  ];

  const [search, setSearch] = useState('');
  const normalizedSearch = search.trim().toLowerCase();
  const getDeptName = (roleId: string | null) => {
    const role = jobRoles.find((r) => r.id === roleId);
    if (!role?.department_id) return '';
    return departments.find((d) => d.id === role.department_id)?.name ?? '';
  };
  const getRoleName = (roleId: string | null) => {
    if (!roleId) return '';
    const role = jobRoles.find((r) => r.id === roleId);
    return role?.name ?? '';
  };
  const employeesList = filterByText(team.filter((m) => m.role === 'employee'), normalizedSearch, (m) => [m.full_name, m.email, m.cedula]);
  const adminsList = filterByText(team.filter((m) => m.role === 'admin'), normalizedSearch, (m) => [m.full_name, m.email]);
  const departmentsList = filterByText(departments, normalizedSearch, (d) => [d.name, d.code, d.description]);
  const rolesList = filterByText(jobRoles, normalizedSearch, (r) => [r.name, r.description, getDeptName(r.department_id)]);

  const buildReportBase = () => ({
    employees: team.filter((m) => m.role === 'employee').map((e) => ({
      full_name: e.full_name,
      email: e.email,
      cedula: e.cedula,
      telefono: e.telefono,
      is_active: e.is_active,
      jobRoleName: getRoleName(e.job_role_id),
      deptName: getDeptName(e.job_role_id),
    })),
    admins: team.filter((m) => m.role === 'admin').map((a) => ({
      full_name: a.full_name,
      email: a.email,
      cedula: a.cedula,
      telefono: a.telefono,
      is_active: a.is_active,
    })),
    departments: departments.map((d) => ({
      name: d.name,
      code: d.code,
      description: d.description,
      is_active: d.is_active,
    })),
    jobRoles: jobRoles.map((r) => ({
      name: r.name,
      description: r.description,
      deptName: departments.find((d) => d.id === r.department_id)?.name ?? '',
      courseCount: courses.reduce((acc, c) => acc + c.assignments.filter((a) => a.job_role_id === r.id).length, 0),
      is_active: r.is_active,
    })),
  });

  const exportHistoryReport = async (workerId: string) => {
    const worker = team.find((u) => u.id === workerId && u.role === 'employee');
    if (!worker) return;
    const data = await fetchUserJobRoleHistory(worker.id);
    const history = data.map((h) => ({
      userName: worker.full_name,
      roleName: jobRoles.find((r) => r.id === h.job_role_id)?.name ?? '—',
      startDate: h.start_date,
      endDate: h.end_date,
      reason: h.reason,
    }));
    exportPersonnelReport({ ...buildReportBase(), scope: 'history', history });
  };

  const exportRequirementsReport = (roleId: string) => {
    const selectedRoles = roleId ? jobRoles.filter((r) => r.id === roleId) : jobRoles;
    const requirements = selectedRoles.map((role) => ({
      roleName: role.name,
      courses: courses
        .filter((c) => c.assignments.some((a) => a.job_role_id === role.id))
        .map((c) => {
          const a = c.assignments.find((asg) => asg.job_role_id === role.id);
          return { title: c.title, mandatory: a?.is_mandatory ?? false, priority: a?.priority ?? 'medium', deadlineDays: a?.completion_deadline_days ?? null };
        }),
    }));
    const base = buildReportBase();
    const roles = roleId ? base.jobRoles.filter((r) => selectedRoles.some((sr) => sr.name === r.name)) : base.jobRoles;
    exportPersonnelReport({ ...base, jobRoles: roles, scope: 'requirements', requirements });
  };

  const handlePersonnelReport = async (scope: string) => {
    if (scope === 'history') { setReportPicker('history'); return; }
    if (scope === 'requirements') { setReportPicker('requirements'); return; }
    exportPersonnelReport({
      ...buildReportBase(),
      scope: scope as 'all' | 'employees' | 'admins' | 'departments' | 'roles',
    });
  };

  return (
    <div className="page animate-in">
      <div className="page-heading">
        <div>
          <p className="eyebrow">GESTIÓN DE PERSONAL</p>
          <h1>{t.personnel}</h1>
          <p className="muted">{team.length} {t.users} · {jobRoles.length} {t.jobRole.toLowerCase()}s · {departments.length} {t.department.toLowerCase()}s</p>
        </div>
        <ReportDropdown label={t.reportPersonnel} options={personnelReportOpts} onSelect={handlePersonnelReport} />
      </div>
      {reportPicker === 'history' && (
        <SelectionModal
          eyebrow={t.reportPersonnel}
          title="Seleccionar trabajador"
          options={team.filter((m) => m.role === 'employee').map((m) => ({ value: m.id, label: m.full_name, hint: getRoleName(m.job_role_id ?? '') }))}
          selectedValue=""
          searchPlaceholder="Buscar trabajador"
          onSelect={(value) => { setReportPicker(null); exportHistoryReport(value); }}
          onClose={() => setReportPicker(null)}
        />
      )}
      {reportPicker === 'requirements' && (
        <SelectionModal
          eyebrow={t.reportPersonnel}
          title="Seleccionar cargo"
          options={[{ value: '', label: 'Todos los cargos' }, ...jobRoles.map((r) => ({ value: r.id, label: r.name, hint: getDeptName(r.department_id) }))].filter((o) => o.value !== '' || jobRoles.length > 0)}
          selectedValue=""
          searchPlaceholder="Buscar cargo"
          onSelect={(value) => { setReportPicker(null); exportRequirementsReport(value); }}
          onClose={() => setReportPicker(null)}
        />
      )}
      <div className="admin-tabs">
        {tabs.map((tabItem) => {
          const Icon = tabItem.icon;
          return (
            <button key={tabItem.key} className={tab === tabItem.key ? 'admin-tab active' : 'admin-tab'} onClick={() => setTab(tabItem.key)}>
              <Icon size={16} /> {tabItem.label}
            </button>
          );
        })}
      </div>
      <div className="admin-tab-content">
        {tab !== 'history' && tab !== 'requirements' && <SearchBar value={search} onChange={setSearch} placeholder={`${t.search}...`} style={{ marginBottom: 16 }} />}
        {tab === 'employees' && <EmployeesTab t={t} team={employeesList} totalCount={team.filter((m) => m.role === 'employee').length} jobRoles={jobRoles} departments={departments} onRefresh={onRefresh} />}
        {tab === 'admins' && <AdminsTab t={t} team={adminsList} totalCount={team.filter((m) => m.role === 'admin').length} onRefresh={onRefresh} />}
        {tab === 'departments' && <DepartmentsTab t={t} departments={departmentsList} totalCount={departments.length} onRefresh={onRefresh} />}
        {tab === 'roles' && <RolesTab t={t} jobRoles={rolesList} totalCount={jobRoles.length} departments={departments} courses={courses} onRefresh={onRefresh} />}
        {tab === 'history' && <HistoryTab t={t} team={team} jobRoles={jobRoles} departments={departments} />}
        {tab === 'requirements' && <RequirementsTab t={t} jobRoles={jobRoles} departments={departments} courses={courses} />}
      </div>
    </div>
  );
}

// ===================== EMPLOYEES TAB =====================
function EmployeesTab({ t, team, totalCount, jobRoles, departments, onRefresh }: {
  t: AdminStrings;
  team: Profile[];
  totalCount: number;
  jobRoles: JobRole[];
  departments: Department[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [jobRolePickerOpen, setJobRolePickerOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [cedula, setCedula] = useState('');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [jobRoleId, setJobRoleId] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disableConfirm, setDisableConfirm] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [changeRoleUser, setChangeRoleUser] = useState<Profile | null>(null);
  const [changeRolePickerOpen, setChangeRolePickerOpen] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState<Profile | null>(null);
  const [employeeSummary, setEmployeeSummary] = useState<{
    courseReqs: Awaited<ReturnType<typeof fetchUserCourseRequirementsForUser>>;
    certificates: Awaited<ReturnType<typeof fetchCertificatesForUser>>;
    roleCerts: Awaited<ReturnType<typeof fetchRoleCertificationsForUser>>;
    badges: Awaited<ReturnType<typeof fetchUserBadgesForUser>>;
    history: Awaited<ReturnType<typeof fetchUserJobRoleHistory>>;
  } | null>(null);
  const [loadingEmployeeSummary, setLoadingEmployeeSummary] = useState(false);
  const { toast } = useToast();
  const validation = useLiveFieldValidation();
  const selectedEmployeeId = selectedEmployee?.id;
  const visibleTeam = statusFilter === 'all' ? team : team.filter((m) => (statusFilter === 'active' ? m.is_active : !m.is_active));

  const handleToggleStatus = async (m: Profile) => {
    const { error: err } = await setUserStatus(m.id, !m.is_active);
    if (err) { toast(err, 'error'); return; }
    toast(m.is_active ? t.userDisabled : t.userEnabled, 'success');
    onRefresh();
  };
  const emailError = validation.error('email', email, !email.trim() ? 'El correo es obligatorio.' : !editingUser && !isValidEmail(email) ? 'Ingresa un correo válido.' : null);
  const nameError = validation.error('name', name, name.trim() ? null : 'El nombre es obligatorio.');
  const cedulaError = validation.error('cedula', cedula, cedula.trim() ? null : 'La cédula es obligatoria.');
  const telefonoError = validation.error('telefono', telefono, telefono.trim() ? null : 'El teléfono es obligatorio.');
  const direccionError = validation.error('direccion', direccion, direccion.trim() ? null : 'La dirección es obligatoria.');
  const jobRoleError = validation.error('jobRole', jobRoleId, jobRoleId ? null : 'Selecciona un cargo.');
  const photoError = !editingUser && validation.error('avatar', avatarUrl ?? '', avatarUrl ? null : 'La foto del usuario es obligatoria.');
  const roleChangeError = validation.error('changeRole', newRoleId, newRoleId ? null : 'Selecciona un cargo.');

  const canSave = Boolean(
    name.trim() && (editingUser ? email.trim() : isValidEmail(email)) && cedula.trim() && telefono.trim() && direccion.trim() && jobRoleId &&
    (editingUser || avatarUrl) && !photoUploading,
  );

  useEffect(() => {
    if (!selectedEmployeeId) {
      setEmployeeSummary(null);
      return;
    }
    let active = true;
    setLoadingEmployeeSummary(true);
    Promise.all([
      fetchUserCourseRequirementsForUser(selectedEmployeeId),
      fetchCertificatesForUser(selectedEmployeeId),
      fetchRoleCertificationsForUser(selectedEmployeeId),
      fetchUserBadgesForUser(selectedEmployeeId),
      fetchUserJobRoleHistory(selectedEmployeeId),
    ]).then(([courseReqs, certificates, roleCerts, badges, history]) => {
      if (!active) return;
      setEmployeeSummary({ courseReqs, certificates, roleCerts, badges, history });
    }).finally(() => {
      if (active) setLoadingEmployeeSummary(false);
    });

    return () => { active = false; };
  }, [selectedEmployeeId]);

  const resetForm = () => { setName(''); setEmail(''); setCedula(''); setTelefono(''); setDireccion(''); setAvatarUrl(null); setJobRoleId(''); setError(null); setEditingUser(null); validation.reset(); setShowForm(false); };

  const getJobRoleName = (id: string | null) => {
    const role = jobRoles.find((r) => r.id === id);
    if (!role) return '';
    const dept = departments.find((d) => d.id === role.department_id)?.name;
    return dept ? `${role.name} · ${dept}` : role.name;
  };
  const getDeptName = (roleId: string | null) => {
    const role = jobRoles.find((r) => r.id === roleId);
    if (!role?.department_id) return '';
    return departments.find((d) => d.id === role.department_id)?.name ?? '';
  };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim() || !email.trim() || !jobRoleId || !cedula.trim() || !telefono.trim() || !direccion.trim()) {
      setError(`${t.name} / ${t.email} / ${t.jobRole} / Cédula / Teléfono / Dirección`);
      return;
    }

    if (!editingUser) {
      if (!avatarUrl) { setError('La foto del usuario es obligatoria'); return; }
    }

    setSaving(true);
    if (editingUser) {
      const { error: err } = await updateProfile(editingUser.id, {
        full_name: name,
        cedula,
        telefono,
        direccion,
        avatar_url: avatarUrl ?? editingUser.avatar_url ?? null,
        job_role_id: jobRoleId,
      });
      if (err) { setError(err); setSaving(false); return; }
    } else {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}` },
        body: JSON.stringify({
          email,
          full_name: name,
          cedula,
          telefono,
          direccion,
          avatar_url: avatarUrl,
          job_role_id: jobRoleId,
          role: 'employee',
        }),
      });
      const result = await response.json();
      if (!response.ok || result.error) { setError(result.error ?? 'Error'); setSaving(false); return; }
    }
    setSaving(false);
    resetForm();
    toast(editingUser ? 'Usuario actualizado' : 'Usuario creado', 'success');
    onRefresh();
  };

  const startEdit = (p: Profile) => {
    setEditingUser(p);
    setName(p.full_name);
    setEmail(p.email ?? '');
    setCedula(p.cedula ?? '');
    setTelefono(p.telefono ?? '');
    setDireccion(p.direccion ?? '');
    setAvatarUrl(p.avatar_url ?? null);
    setJobRoleId(p.job_role_id ?? '');
    setShowForm(true);
  };

  const handleChangeRole = async () => {
    if (!changeRoleUser || !newRoleId) return;
    const { error: err } = await changeUserRole(changeRoleUser.id, newRoleId, changeReason, changeRoleUser.id);
    if (err) { toast(err, 'error'); return; }
    toast('Cargo cambiado correctamente', 'success');
    setChangeRoleUser(null);
    setChangeReason('');
    setNewRoleId('');
    validation.reset();
    onRefresh();
  };

  return (
    <div className="section-card">
      <div className="personnel-toolbar" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) 220px auto', alignItems: 'end', gap: 16, marginBottom: 18 }}>
        <div className="personnel-toolbar-title"><h2>{t.personnelTabs.employees}</h2><p className="muted">{team.length} de {totalCount} {t.teamMembers.toLowerCase()}</p></div>
        <div className="personnel-toolbar-filter">
          <FilterSelect label={t.statusFilter} value={statusFilter} onChange={(value) => setStatusFilter(value as 'all' | 'active' | 'inactive')} placeholder="" options={[{ value: 'all', label: t.allStatusesFilter }, { value: 'active', label: t.active }, { value: 'inactive', label: t.inactive }]} />
        </div>
        <button className="primary-button personnel-toolbar-action" style={{ alignSelf: 'end', whiteSpace: 'nowrap' }} onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16} />{t.newUser}</button>
      </div>
      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingUser ? t.editUser : t.newUser}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group"><label>{t.personName}</label><input className={`auth-input${nameError ? ' invalid' : ''}`} value={name} onChange={(e) => { setName(e.target.value); validation.touch('name'); }} onBlur={() => validation.touch('name')} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'employee-name-error' : undefined} />{nameError && <small className="auth-field-error" id="employee-name-error">{nameError}</small>}</div>
            <div className="field-group"><label>{t.personEmail}</label><input className={`auth-input${emailError ? ' invalid' : ''}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); validation.touch('email'); }} onBlur={() => validation.touch('email')} disabled={!!editingUser} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'employee-email-error' : undefined} />{emailError && <small className="auth-field-error" id="employee-email-error">{emailError}</small>}</div>
            <div className="field-group"><label>Cédula</label><input className={`auth-input${cedulaError ? ' invalid' : ''}`} value={cedula} onChange={(e) => { setCedula(e.target.value); validation.touch('cedula'); }} onBlur={() => validation.touch('cedula')} aria-invalid={Boolean(cedulaError)} aria-describedby={cedulaError ? 'employee-cedula-error' : undefined} />{cedulaError && <small className="auth-field-error" id="employee-cedula-error">{cedulaError}</small>}</div>
            <div className="field-group"><label>Teléfono</label><input className={`auth-input${telefonoError ? ' invalid' : ''}`} value={telefono} onChange={(e) => { setTelefono(e.target.value); validation.touch('telefono'); }} onBlur={() => validation.touch('telefono')} aria-invalid={Boolean(telefonoError)} aria-describedby={telefonoError ? 'employee-telefono-error' : undefined} />{telefonoError && <small className="auth-field-error" id="employee-telefono-error">{telefonoError}</small>}</div>
            <div className="field-group field-group-full"><label>Dirección</label><input className={`auth-input${direccionError ? ' invalid' : ''}`} value={direccion} onChange={(e) => { setDireccion(e.target.value); validation.touch('direccion'); }} onBlur={() => validation.touch('direccion')} aria-invalid={Boolean(direccionError)} aria-describedby={direccionError ? 'employee-direccion-error' : undefined} />{direccionError && <small className="auth-field-error" id="employee-direccion-error">{direccionError}</small>}</div>
            <div className="field-group field-group-full"><label>{t.jobRole}</label>
              <button type="button" className={`selection-trigger${jobRoleError ? ' invalid' : ''}`} onClick={() => { validation.touch('jobRole'); setJobRolePickerOpen(true); }} aria-invalid={Boolean(jobRoleError)} aria-describedby={jobRoleError ? 'employee-role-error' : undefined}>
                <span>{getJobRoleName(jobRoleId) || t.selectRole}</span>
                <Briefcase size={16} />
              </button>
              {jobRoleError && <small className="auth-field-error" id="employee-role-error">{jobRoleError}</small>}
            </div>
            <UserPhotoField value={avatarUrl} uploading={photoUploading} onTouch={() => validation.touch('avatar')} error={photoError || undefined} onClear={() => setAvatarUrl(null)} onChange={async (file) => {
              try {
                setPhotoUploading(true);
                const result = await uploadToImageKit(file, 'profiles');
                setAvatarUrl(result.url);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo subir la foto');
              } finally {
                setPhotoUploading(false);
              }
            }} />
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSubmit} disabled={saving || !canSave}>{saving ? t.loading : t.saveUser}</button>
          </div>
        </div>
      </div></div>, document.body)}
      {jobRolePickerOpen && (
        <SelectionModal
          eyebrow={t.personnelTabs.employees}
          title="Seleccionar cargo"
          options={jobRoles.map((role) => ({
            value: role.id,
            label: role.name,
            hint: departments.find((department) => department.id === role.department_id)?.name,
          }))}
          selectedValue={jobRoleId}
          searchPlaceholder="Buscar cargo"
          onSelect={(value) => { setJobRoleId(value); validation.touch('jobRole'); setJobRolePickerOpen(false); }}
          onClose={() => setJobRolePickerOpen(false)}
        />
      )}

      {changeRoleUser && createPortal(<div className="modal-backdrop" onClick={() => setChangeRoleUser(null)}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setChangeRoleUser(null)}><X size={19} /></button>
        <div className="modal-body">
          <h2>{t.changeRole}</h2>
          <p className="muted">{changeRoleUser.full_name} → {getJobRoleName(changeRoleUser.job_role_id ?? '')}</p>
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group field-group-full"><label>{t.jobRole}</label>
              <button type="button" className={`selection-trigger${roleChangeError ? ' invalid' : ''}`} onClick={() => { validation.touch('changeRole'); setChangeRolePickerOpen(true); }} aria-invalid={Boolean(roleChangeError)} aria-describedby={roleChangeError ? 'change-role-error' : undefined}>
                <span>{getJobRoleName(newRoleId) || t.selectRole}</span>
                <Briefcase size={16} />
              </button>
              {roleChangeError && <small className="auth-field-error" id="change-role-error">{roleChangeError}</small>}
            </div>
            <div className="field-group field-group-full"><label>{t.changeRoleReason}</label>
              <input className="auth-input" value={changeReason} onChange={(e) => setChangeReason(e.target.value)} placeholder={t.reason} />
            </div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={() => setChangeRoleUser(null)}>{t.cancel}</button>
            <button className="primary-button" onClick={handleChangeRole} disabled={!newRoleId}>{t.save}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {changeRolePickerOpen && (
        <SelectionModal
          eyebrow={t.changeRole}
          title="Seleccionar cargo"
          options={jobRoles.map((role) => ({
            value: role.id,
            label: role.name,
            hint: departments.find((department) => department.id === role.department_id)?.name,
          }))}
          selectedValue={newRoleId}
          searchPlaceholder="Buscar cargo"
          onSelect={(value) => { setNewRoleId(value); validation.touch('changeRole'); setChangeRolePickerOpen(false); }}
          onClose={() => setChangeRolePickerOpen(false)}
        />
      )}

      {disableConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDisableConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Power size={40} /></div>
        <h2>{t.deleteUserConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDisableConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); const { error: statusError } = await setUserStatus(disableConfirm.id, false); setDeleting(false); if (statusError) { toast(statusError, 'error'); return; } setDisableConfirm(null); toast(t.userDisabled, 'success'); onRefresh(); }}>{deleting ? t.loading : t.disableUser}</button></div>
      </div></div>, document.body)}

      {selectedEmployee && createPortal(<div className="modal-backdrop" onClick={() => setSelectedEmployee(null)}><div className="course-modal" style={{ maxWidth: 980, width: '90vw', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setSelectedEmployee(null)}><X size={19} /></button>
        <div className="modal-body">
          <h2>{selectedEmployee.full_name}</h2>
          {loadingEmployeeSummary ? <p className="muted">Cargando resumen...</p> : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
                {selectedEmployee.avatar_url ? <img src={selectedEmployee.avatar_url} alt={selectedEmployee.full_name} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '1px solid #d1d5db' }} /> : <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#eef2ff', display: 'grid', placeItems: 'center', color: '#4338ca', fontWeight: 700 }}>{selectedEmployee.full_name.slice(0, 2).toUpperCase()}</div>}
                <div>
                  <strong style={{ display: 'block', fontSize: 20 }}>{selectedEmployee.full_name}</strong>
                  <small className="muted">{getJobRoleName(selectedEmployee.job_role_id) || 'Sin cargo'} · {selectedEmployee.role === 'admin' ? 'Administrador' : 'Empleado'}</small>
                </div>
              </div>

              <div className="modal-form-grid" style={{ marginTop: 10 }}>
                <div className="field-group"><label>Correo</label><input className="auth-input" value={selectedEmployee.email ?? ''} readOnly /></div>
                <div className="field-group"><label>Cédula</label><input className="auth-input" value={selectedEmployee.cedula ?? ''} readOnly /></div>
                <div className="field-group"><label>Teléfono</label><input className="auth-input" value={selectedEmployee.telefono ?? ''} readOnly /></div>
                <div className="field-group"><label>Dirección</label><input className="auth-input" value={selectedEmployee.direccion ?? ''} readOnly /></div>
                <div className="field-group"><label>Estado</label><input className="auth-input" value={selectedEmployee.is_active ? 'Activo' : 'Inactivo'} readOnly /></div>
                <div className="field-group"><label>Cargo actual</label><input className="auth-input" value={getJobRoleName(selectedEmployee.job_role_id)} readOnly /></div>
              </div>

              <div style={{ display: 'grid', gap: 18, marginTop: 20 }}>
                <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Cursos</h3>
                  {employeeSummary?.courseReqs && employeeSummary.courseReqs.length > 0 ? (
                    <PaginatedList items={employeeSummary.courseReqs}>{(pageCourseReqs) => <div style={{ display: 'grid', gap: 8 }}>
                      {pageCourseReqs.map((req) => (
                        <div key={req.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                          <div>
                            <strong>{req.course?.title ?? 'Curso'}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>{req.job_role?.name ?? 'Cargo'}</div>
                          </div>
                          <span className={`status-badge ${req.status === 'completed' ? 'active' : 'inactive'}`}>{req.status}</span>
                        </div>
                      ))}
                    </div>}</PaginatedList>
                  ) : <p className="muted">Sin cursos asignados.</p>}
                </div>

                <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Certificaciones</h3>
                  {employeeSummary?.certificates && employeeSummary.certificates.length > 0 ? (
                    <PaginatedList items={employeeSummary.certificates}>{(pageCertificates) => <div style={{ display: 'grid', gap: 8 }}>
                      {pageCertificates.map((cert) => (
                        <div key={cert.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                          <div>
                            <strong>{cert.user_course_requirement?.course?.title ?? 'Certificado'}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>{cert.certificate_number || 'Sin número'}</div>
                          </div>
                          <small>{cert.issue_date ? new Date(cert.issue_date).toLocaleDateString() : '—'}</small>
                        </div>
                      ))}
                    </div>}</PaginatedList>
                  ) : <p className="muted">Sin certificaciones.</p>}
                </div>

                <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Certificaciones de cargo</h3>
                  {employeeSummary?.roleCerts && employeeSummary.roleCerts.length > 0 ? (
                    <PaginatedList items={employeeSummary.roleCerts}>{(pageRoleCerts) => <div style={{ display: 'grid', gap: 8 }}>
                      {pageRoleCerts.map((rc) => (
                        <div key={rc.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                          <div>
                            <strong>{rc.job_role?.name ?? 'Cargo'}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>{rc.is_valid ? 'Vigente' : 'Expirada'}</div>
                          </div>
                          <small>{rc.certified_at ? new Date(rc.certified_at).toLocaleDateString() : '—'}</small>
                        </div>
                      ))}
                    </div>}</PaginatedList>
                  ) : <p className="muted">Sin certificaciones de cargo.</p>}
                </div>

                <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Historial de cargos</h3>
                  {employeeSummary?.history && employeeSummary.history.length > 0 ? (
                    <PaginatedList items={employeeSummary.history}>{(pageHistory) => <div style={{ display: 'grid', gap: 8 }}>
                      {pageHistory.map((h) => (
                        <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                          <div>
                            <strong>{h.job_role?.name ?? 'Cargo'}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>{h.reason || 'Sin razón'}</div>
                          </div>
                          <small>{h.start_date ? new Date(h.start_date).toLocaleDateString() : '—'}</small>
                        </div>
                      ))}
                    </div>}</PaginatedList>
                  ) : <p className="muted">Sin historial de cargos.</p>}
                </div>
              </div>
            </>
          )}
        </div>
      </div></div>, document.body)}

      {visibleTeam.length === 0 ? <div className="empty-state"><Users size={30} /><h3>{t.noTeam}</h3></div> :
      <PaginatedList items={visibleTeam}>{(pageTeam) => <div className="team-table">
        {pageTeam.map((m) => (
          <div key={m.id} className="admin-team-row" onClick={() => setSelectedEmployee(m)} style={{ cursor: 'pointer' }}>
            <div className="avatar avatar-small">{m.full_name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{m.full_name}</strong>
              <small>{getJobRoleName(m.job_role_id)}{getDeptName(m.job_role_id) ? ` · ${getDeptName(m.job_role_id)}` : ''}</small>
            </div>
            <span className={`status-badge ${m.is_active ? 'active' : 'inactive'}`}>{m.is_active ? t.active : t.inactive}</span>
            <div className="admin-course-actions" onClick={(e) => e.stopPropagation()}>
              <button className="icon-button action-button action-view" onClick={() => setSelectedEmployee(m)} title="Ver resumen"><Users size={16} /></button>
              <button className="icon-button action-button action-edit" onClick={() => startEdit(m)} title={t.editUser}><Settings size={16} /></button>
              <button className="icon-button action-button action-role" onClick={() => setChangeRoleUser(m)} title={t.changeRole}><Briefcase size={16} /></button>
              <button className={`icon-button action-button ${m.is_active ? 'action-disable' : 'action-enable'}`} onClick={() => (m.is_active ? setDisableConfirm(m) : handleToggleStatus(m))} title={m.is_active ? t.disableUser : t.enableUser}><Power size={16} /></button>
            </div>
          </div>
      ))}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== ADMINS TAB =====================
function AdminsTab({ t, team, totalCount, onRefresh }: {
  t: AdminStrings;
  team: Profile[];
  totalCount: number;
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [cedula, setCedula] = useState('');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disableConfirm, setDisableConfirm] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const visibleTeam = statusFilter === 'all' ? team : team.filter((m) => (statusFilter === 'active' ? m.is_active : !m.is_active));

  const handleToggleStatus = async (m: Profile) => {
    const { error: err } = await setUserStatus(m.id, !m.is_active);
    if (err) { toast(err, 'error'); return; }
    toast(m.is_active ? t.userDisabled : t.userEnabled, 'success');
    onRefresh();
  };
  const { toast } = useToast();
  const validation = useLiveFieldValidation();
  const nameError = validation.error('name', name, name.trim() ? null : 'El nombre es obligatorio.');
  const emailError = validation.error('email', email, !email.trim() ? 'El correo es obligatorio.' : !editingUser && !isValidEmail(email) ? 'Ingresa un correo válido.' : null);
  const passwordError = !editingUser && validation.error('password', password, password ? null : 'La contraseña es obligatoria.');
  const passwordConfirmationError = !editingUser && validation.error('passwordConfirmation', passwordConfirmation, !passwordConfirmation ? 'Confirma la contraseña.' : password !== passwordConfirmation ? 'Las contraseñas no coinciden.' : null);
  const cedulaError = validation.error('cedula', cedula, cedula.trim() ? null : 'La cédula es obligatoria.');
  const telefonoError = validation.error('telefono', telefono, telefono.trim() ? null : 'El teléfono es obligatorio.');
  const direccionError = validation.error('direccion', direccion, direccion.trim() ? null : 'La dirección es obligatoria.');
  const photoError = !editingUser && validation.error('avatar', avatarUrl ?? '', avatarUrl ? null : 'La foto del usuario es obligatoria.');

  const canSave = Boolean(
    name.trim() && (editingUser ? email.trim() : isValidEmail(email)) && cedula.trim() && telefono.trim() && direccion.trim() &&
    (editingUser || (password && passwordConfirmation && password === passwordConfirmation && avatarUrl)) &&
    !photoUploading,
  );

  const resetForm = () => { setName(''); setEmail(''); setPassword(''); setPasswordConfirmation(''); setCedula(''); setTelefono(''); setDireccion(''); setAvatarUrl(null); setError(null); setEditingUser(null); validation.reset(); setShowForm(false); };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim() || !email.trim() || !cedula.trim() || !telefono.trim() || !direccion.trim()) { setError(`${t.name} / ${t.email} / Cédula / Teléfono / Dirección`); return; }
    setSaving(true);
    if (editingUser) {
      const { error: err } = await updateProfile(editingUser.id, { full_name: name, cedula, telefono, direccion, avatar_url: avatarUrl ?? editingUser.avatar_url ?? null });
      if (err) { setError(err); setSaving(false); return; }
    } else {
      if (!password || !passwordConfirmation) { setError(t.personPassword + ' / Confirmación de contraseña'); setSaving(false); return; }
      if (password !== passwordConfirmation) { setError('Las contraseñas no coinciden'); setSaving(false); return; }
      if (!avatarUrl) { setError('La foto del usuario es obligatoria'); setSaving(false); return; }
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}` },
        body: JSON.stringify({
          email,
          password,
          password_confirmation: passwordConfirmation,
          full_name: name,
          cedula,
          telefono,
          direccion,
          avatar_url: avatarUrl,
          role: 'admin',
        }),
      });
      const result = await response.json();
      if (!response.ok || result.error) { setError(result.error ?? 'Error'); setSaving(false); return; }
    }
    setSaving(false);
    resetForm();
    toast(editingUser ? 'Administrador actualizado' : 'Administrador creado', 'success');
    onRefresh();
  };

  const startEdit = (p: Profile) => {
    setEditingUser(p);
    setName(p.full_name);
    setEmail(p.email ?? '');
    setPassword('');
    setPasswordConfirmation('');
    setCedula(p.cedula ?? '');
    setTelefono(p.telefono ?? '');
    setDireccion(p.direccion ?? '');
    setAvatarUrl(p.avatar_url ?? null);
    validation.reset();
    setShowForm(true);
  };

  return (
    <div className="section-card">
      <div className="personnel-toolbar" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) 220px auto', alignItems: 'end', gap: 16, marginBottom: 18 }}>
        <div className="personnel-toolbar-title"><h2>{t.personnelTabs.admins}</h2><p className="muted">{team.length} de {totalCount} {t.adminsLower}</p></div>
        <div className="personnel-toolbar-filter">
          <FilterSelect label={t.statusFilter} value={statusFilter} onChange={(value) => setStatusFilter(value as 'all' | 'active' | 'inactive')} placeholder="" options={[{ value: 'all', label: t.allStatusesFilter }, { value: 'active', label: t.active }, { value: 'inactive', label: t.inactive }]} />
        </div>
        <button className="primary-button personnel-toolbar-action" style={{ alignSelf: 'end', whiteSpace: 'nowrap' }} onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16} />{t.newAdmin}</button>
      </div>
      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingUser ? t.editAdmin : t.newAdmin}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group"><label>{t.personName}</label><input className={`auth-input${nameError ? ' invalid' : ''}`} value={name} onChange={(e) => { setName(e.target.value); validation.touch('name'); }} onBlur={() => validation.touch('name')} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'admin-name-error' : undefined} />{nameError && <small className="auth-field-error" id="admin-name-error">{nameError}</small>}</div>
            <div className="field-group"><label>{t.personEmail}</label><input className={`auth-input${emailError ? ' invalid' : ''}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); validation.touch('email'); }} onBlur={() => validation.touch('email')} disabled={!!editingUser} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'admin-email-error' : undefined} />{emailError && <small className="auth-field-error" id="admin-email-error">{emailError}</small>}</div>
            {!editingUser && <div className="field-group"><label>{t.personPassword}</label><input className={`auth-input${passwordError ? ' invalid' : ''}`} type="password" value={password} onChange={(e) => { setPassword(e.target.value); validation.touch('password'); }} onBlur={() => validation.touch('password')} aria-invalid={Boolean(passwordError)} aria-describedby={passwordError ? 'admin-password-error' : undefined} />{passwordError && <small className="auth-field-error" id="admin-password-error">{passwordError}</small>}</div>}
            {!editingUser && <div className="field-group"><label>Confirmar contraseña</label><input className={`auth-input${passwordConfirmationError ? ' invalid' : ''}`} type="password" value={passwordConfirmation} onChange={(e) => { setPasswordConfirmation(e.target.value); validation.touch('passwordConfirmation'); }} onBlur={() => validation.touch('passwordConfirmation')} aria-invalid={Boolean(passwordConfirmationError)} aria-describedby={passwordConfirmationError ? 'admin-password-confirmation-error' : undefined} />{passwordConfirmationError && <small className="auth-field-error" id="admin-password-confirmation-error">{passwordConfirmationError}</small>}</div>}
            <div className="field-group"><label>Cédula</label><input className={`auth-input${cedulaError ? ' invalid' : ''}`} value={cedula} onChange={(e) => { setCedula(e.target.value); validation.touch('cedula'); }} onBlur={() => validation.touch('cedula')} aria-invalid={Boolean(cedulaError)} aria-describedby={cedulaError ? 'admin-cedula-error' : undefined} />{cedulaError && <small className="auth-field-error" id="admin-cedula-error">{cedulaError}</small>}</div>
            <div className="field-group"><label>Teléfono</label><input className={`auth-input${telefonoError ? ' invalid' : ''}`} value={telefono} onChange={(e) => { setTelefono(e.target.value); validation.touch('telefono'); }} onBlur={() => validation.touch('telefono')} aria-invalid={Boolean(telefonoError)} aria-describedby={telefonoError ? 'admin-telefono-error' : undefined} />{telefonoError && <small className="auth-field-error" id="admin-telefono-error">{telefonoError}</small>}</div>
            <div className="field-group field-group-full"><label>Dirección</label><input className={`auth-input${direccionError ? ' invalid' : ''}`} value={direccion} onChange={(e) => { setDireccion(e.target.value); validation.touch('direccion'); }} onBlur={() => validation.touch('direccion')} aria-invalid={Boolean(direccionError)} aria-describedby={direccionError ? 'admin-direccion-error' : undefined} />{direccionError && <small className="auth-field-error" id="admin-direccion-error">{direccionError}</small>}</div>
            <UserPhotoField value={avatarUrl} uploading={photoUploading} onTouch={() => validation.touch('avatar')} error={photoError || undefined} onClear={() => setAvatarUrl(null)} onChange={async (file) => {
              try {
                setPhotoUploading(true);
                const result = await uploadToImageKit(file, 'profiles');
                setAvatarUrl(result.url);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo subir la foto');
              } finally {
                setPhotoUploading(false);
              }
            }} />
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSubmit} disabled={saving || !canSave}>{saving ? t.loading : t.saveAdmin}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {disableConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDisableConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Power size={40} /></div>
        <h2>{t.deleteAdminConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDisableConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); const { error: statusError } = await setUserStatus(disableConfirm.id, false); setDeleting(false); if (statusError) { toast(statusError, 'error'); return; } setDisableConfirm(null); toast(t.userDisabled, 'success'); onRefresh(); }}>{deleting ? t.loading : t.disableUser}</button></div>
      </div></div>, document.body)}

      {visibleTeam.length === 0 ? <div className="empty-state"><Settings size={30} /><h3>{t.noAdmins}</h3></div> :
      <PaginatedList items={visibleTeam}>{(pageTeam) => <div className="team-table">
        {pageTeam.map((m) => (
          <div key={m.id} className="admin-team-row">
            <div className="avatar avatar-small">{m.full_name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{m.full_name}</strong>
              <small>{m.email}</small>
            </div>
            <span className="team-role-badge admin">{t.admin}</span>
            <span className={`status-badge ${m.is_active ? 'active' : 'inactive'}`}>{m.is_active ? t.active : t.inactive}</span>
            <div className="admin-course-actions">
              <button className="icon-button action-button action-edit" onClick={() => startEdit(m)} title={t.editAdmin}><Settings size={16} /></button>
              <button className={`icon-button action-button ${m.is_active ? 'action-disable' : 'action-enable'}`} onClick={() => (m.is_active ? setDisableConfirm(m) : handleToggleStatus(m))} title={m.is_active ? t.disableUser : t.enableUser}><Power size={16} /></button>
            </div>
          </div>
      ))}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== DEPARTMENTS TAB =====================
function DepartmentsTab({ t, departments, totalCount, onRefresh }: {
  t: AdminStrings;
  departments: Department[];
  totalCount: number;
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const validation = useLiveFieldValidation();
  const nameError = validation.error('name', name, name.trim() ? null : 'El nombre es obligatorio.');
  const codeError = validation.error('code', code, code.trim() ? null : 'El código es obligatorio.');

  const canSave = Boolean(name.trim() && code.trim());

  const resetForm = () => { setName(''); setCode(''); setDescription(''); setEditingId(null); setError(null); validation.reset(); setShowForm(false); };

  const handleSubmit = async () => {
    if (!name.trim() || !code.trim()) { setError(t.name + ' / ' + t.code); return; }
    setSaving(true);
    if (editingId) {
      const { error: err } = await updateDepartment(editingId, { name, code, description });
      if (err) { setError(err); setSaving(false); return; }
    } else {
      const { error: err } = await createDepartment(name, code, description);
      if (err) { setError(err); setSaving(false); return; }
    }
    setSaving(false); resetForm(); toast(editingId ? 'Departamento actualizado' : 'Departamento creado', 'success'); onRefresh();
  };

  return (
    <div className="section-card">
      <div className="section-title">
        <div><h2>{t.personnelTabs.departments}</h2><p className="muted">{departments.length} de {totalCount} {t.department.toLowerCase()}s</p></div>
        <button className="primary-button" onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16} />{t.newDepartment}</button>
      </div>
      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingId ? t.editDepartment : t.newDepartment}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group"><label>{t.deptName}</label><input className={`auth-input${nameError ? ' invalid' : ''}`} value={name} onChange={(e) => { setName(e.target.value); validation.touch('name'); }} onBlur={() => validation.touch('name')} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'department-name-error' : undefined} />{nameError && <small className="auth-field-error" id="department-name-error">{nameError}</small>}</div>
            <div className="field-group"><label>{t.deptCode}</label><input className={`auth-input${codeError ? ' invalid' : ''}`} value={code} onChange={(e) => { setCode(e.target.value); validation.touch('code'); }} onBlur={() => validation.touch('code')} aria-invalid={Boolean(codeError)} aria-describedby={codeError ? 'department-code-error' : undefined} />{codeError && <small className="auth-field-error" id="department-code-error">{codeError}</small>}</div>
            <div className="field-group field-group-full"><label>{t.deptDescription}</label><input className="auth-input" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSubmit} disabled={saving || !canSave}>{saving ? t.loading : t.saveDepartment}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteDeptConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await deleteDepartment(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Departamento eliminado', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}

      {departments.length === 0 ? <div className="empty-state"><Building2 size={30} /><h3>{t.noData}</h3></div> :
      <PaginatedList items={departments}>{(pageDepartments) => <div className="team-table">{pageDepartments.map((d) => (
        <div key={d.id} className="admin-team-row">
          <div className="avatar avatar-small"><Building2 size={16} /></div>
          <div><strong>{d.name}</strong><small>{d.code}{d.description ? ` · ${d.description}` : ''}</small></div>
          <span className={`status-badge ${d.is_active ? 'active' : 'inactive'}`}>{d.is_active ? t.active : t.inactive}</span>
          <div className="admin-course-actions">
            <button className="icon-button action-button action-edit" onClick={() => { setEditingId(d.id); setName(d.name); setCode(d.code); setDescription(d.description); setShowForm(true); }} title={t.editDepartment}><Settings size={16} /></button>
            <button className="icon-button action-button action-delete" onClick={() => setDeleteConfirm(d.id)} title={t.deleteDeptConfirm}><Trash2 size={16} /></button>
          </div>
        </div>
      ))}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== ROLES TAB =====================
function RolesTab({ t, jobRoles, totalCount, departments, courses, onRefresh }: {
  t: AdminStrings;
  jobRoles: JobRole[];
  totalCount: number;
  departments: Department[];
  courses: CourseWithRelations[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [departmentPickerOpen, setDepartmentPickerOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [deptId, setDeptId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const validation = useLiveFieldValidation();
  const nameError = validation.error('name', name, name.trim() ? null : 'El nombre del cargo es obligatorio.');

  const canSave = Boolean(name.trim());

  const resetForm = () => { setName(''); setDescription(''); setDeptId(''); setEditingId(null); setError(null); validation.reset(); setShowForm(false); };

  const handleSubmit = async () => {
    if (!name.trim()) { setError(t.roleName); return; }
    setSaving(true);
    if (editingId) {
      const { error: err } = await updateJobRole(editingId, name, description, deptId || null);
      if (err) { setError(err); setSaving(false); return; }
    } else {
      const { error: err } = await createJobRole(name, description, deptId || null);
      if (err) { setError(err); setSaving(false); return; }
    }
    setSaving(false); resetForm(); toast(editingId ? 'Cargo actualizado' : 'Cargo creado', 'success'); onRefresh();
  };

  const getDeptName = (id: string | null) => departments.find((d) => d.id === id)?.name ?? '';
  const getCourseCount = (roleId: string) => courses.reduce((acc, c) => acc + c.assignments.filter((a) => a.job_role_id === roleId).length, 0);

  return (
    <div className="section-card">
      <div className="section-title">
        <div><h2>{t.personnelTabs.roles}</h2><p className="muted">{jobRoles.length} de {totalCount} {t.totalRolesLower}</p></div>
        <button className="primary-button" onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16} />{t.newRole}</button>
      </div>
      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingId ? t.editRole : t.newRole}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group"><label>{t.roleName}</label><input className={`auth-input${nameError ? ' invalid' : ''}`} value={name} onChange={(e) => { setName(e.target.value); validation.touch('name'); }} onBlur={() => validation.touch('name')} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'job-role-name-error' : undefined} />{nameError && <small className="auth-field-error" id="job-role-name-error">{nameError}</small>}</div>
            <div className="field-group"><label>{t.department}</label>
              <button type="button" className="selection-trigger" onClick={() => setDepartmentPickerOpen(true)}>
                <span>{departments.find((department) => department.id === deptId)?.name ?? t.selectDepartment}</span>
                <Building2 size={16} />
              </button>
            </div>
            <div className="field-group field-group-full"><label>{t.roleDescription}</label><textarea className="auth-input" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} /></div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSubmit} disabled={saving || !canSave}>{saving ? t.loading : t.saveRole}</button>
          </div>
        </div>
      </div></div>, document.body)}
      {departmentPickerOpen && (
        <SelectionModal
          eyebrow={t.personnelTabs.roles}
          title="Seleccionar departamento"
          options={[{ value: '', label: 'Sin departamento' }, ...departments.map((department) => ({ value: department.id, label: department.name }))]}
          selectedValue={deptId}
          searchPlaceholder="Buscar departamento"
          onSelect={(value) => { setDeptId(value); setDepartmentPickerOpen(false); }}
          onClose={() => setDepartmentPickerOpen(false)}
        />
      )}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteRoleConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await deleteJobRole(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Cargo eliminado', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}

      {jobRoles.length === 0 ? <div className="empty-state"><ShieldCheck size={30} /><h3>{t.noRoles}</h3></div> :
      <PaginatedList items={jobRoles}>{(pageJobRoles) => <div className="team-table">{pageJobRoles.map((r) => (
        <div key={r.id} className="admin-team-row">
          <div className="avatar avatar-small"><ShieldCheck size={16} /></div>
          <div><strong>{r.name}{getDeptName(r.department_id) ? ` · ${getDeptName(r.department_id)}` : ''}</strong><small>{r.description || '—'}</small></div>
          <span className="team-role-badge">{getCourseCount(r.id)} {t.assignedCourses.toLowerCase()}</span>
          <span className={`status-badge ${r.is_active ? 'active' : 'inactive'}`}>{r.is_active ? t.active : t.inactive}</span>
          <div className="admin-course-actions">
            <button className="icon-button action-button action-edit" onClick={() => { setEditingId(r.id); setName(r.name); setDescription(r.description); setDeptId(r.department_id ?? ''); setShowForm(true); }} title={t.editRole}><Settings size={16} /></button>
            <button className="icon-button action-button action-delete" onClick={() => setDeleteConfirm(r.id)} title={t.deleteRoleConfirm}><Trash2 size={16} /></button>
          </div>
        </div>
      ))}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== HISTORY TAB =====================
function HistoryTab({ t, team, jobRoles, departments }: {
  t: AdminStrings;
  team: Profile[];
  jobRoles: JobRole[];
  departments: Department[];
}) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [userPickerOpen, setUserPickerOpen] = useState(false);
  const [history, setHistory] = useState<(UserJobRoleHistory & { job_role?: JobRole })[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedUserId) { setHistory([]); return; }
    setLoading(true);
    fetchUserJobRoleHistory(selectedUserId).then((data) => { setHistory(data); setLoading(false); });
  }, [selectedUserId]);

  const getRoleName = (id: string | null) => {
    if (!id) return '';
    const role = jobRoles.find((r) => r.id === id);
    if (!role) return '';
    const dept = departments.find((d) => d.id === role.department_id)?.name;
    return dept ? `${role.name} · ${dept}` : role.name;
  };

  return (
    <div className="section-card">
      <div className="section-title"><div><h2>{t.history}</h2><p className="muted">{t.personnelTabs.history}</p></div></div>
      <div className="editor-grid" style={{ marginBottom: 16 }}>
        <div className="field-group field-group-full">
          <label>{t.user}</label>
          <button type="button" className="selection-trigger" onClick={() => setUserPickerOpen(true)}>
            <span>{team.find((m) => m.id === selectedUserId)?.full_name ?? 'Seleccionar trabajador'}</span>
            <Users size={16} />
          </button>
        </div>
      </div>
      {userPickerOpen && (
        <SelectionModal
          eyebrow={t.history}
          title="Seleccionar trabajador"
          options={team.filter((m) => m.role === 'employee').map((m) => ({ value: m.id, label: m.full_name, hint: getRoleName(m.job_role_id) }))}
          selectedValue={selectedUserId}
          searchPlaceholder="Buscar trabajador"
          onSelect={(value) => { setSelectedUserId(value); setUserPickerOpen(false); }}
          onClose={() => setUserPickerOpen(false)}
        />
      )}
      {loading ? <p className="muted">{t.loading}</p> :
       !selectedUserId ? <div className="empty-state"><History size={30} /><h3>{t.noHistory}</h3></div> :
       history.length === 0 ? <div className="empty-state"><History size={30} /><h3>{t.noHistory}</h3></div> :
       <>
        <div className="job-history-summary">
          <div><strong>{history.length}</strong><span>Cargos registrados</span></div>
          <div><strong>{history.filter((h) => h.is_current).length}</strong><span>Cargo actual</span></div>
          <div><strong>{getRoleName(history.find((h) => h.is_current)?.job_role_id ?? null) || '—'}</strong><span>Cargo vigente</span></div>
        </div>
        <PaginatedList items={history}>{(pageHistory) => <div className="job-history-list">
          {pageHistory.map((h) => {
            const durationMonths = h.end_date
              ? Math.max(1, Math.round((new Date(h.end_date).getTime() - new Date(h.start_date).getTime()) / (86400000 * 30.4)))
              : Math.max(1, Math.round((Date.now() - new Date(h.start_date).getTime()) / (86400000 * 30.4)));
            return (
              <div key={h.id} className={`job-history-card ${h.is_current ? 'current' : ''}`}>
                <div className="job-history-icon">{h.is_current ? <Briefcase size={20} /> : <History size={20} />}</div>
                <div className="job-history-info">
                  <strong>{getRoleName(h.job_role_id) || 'Cargo'}</strong>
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
       </>}
    </div>
  );
}

// ===================== REQUIREMENTS TAB =====================
function RequirementsTab({ t, jobRoles, departments, courses }: {
  t: AdminStrings;
  jobRoles: JobRole[];
  departments: Department[];
  courses: CourseWithRelations[];
}) {
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const selectedRole = jobRoles.find((r) => r.id === selectedRoleId) ?? null;
  const roleCourses = selectedRole
    ? courses.filter((c) => c.assignments.some((a) => a.job_role_id === selectedRole.id))
    : [];

  return (
    <div className="section-card">
      <div className="section-title"><div><h2>{t.personnelTabs.requirements}</h2><p className="muted">{t.assignedCourses}</p></div></div>
      <div className="editor-grid" style={{ marginBottom: 16 }}>
        <div className="field-group field-group-full">
          <label>{t.jobRole}</label>
          <button type="button" className="selection-trigger" onClick={() => setRolePickerOpen(true)}>
            <span>{selectedRole ? (departments.find((d) => d.id === selectedRole.department_id)?.name ? `${selectedRole.name} · ${departments.find((d) => d.id === selectedRole.department_id)?.name}` : selectedRole.name) : t.selectRole}</span>
            <BookOpen size={16} />
          </button>
        </div>
      </div>
      {rolePickerOpen && (
        <SelectionModal
          eyebrow={t.personnelTabs.requirements}
          title="Seleccionar cargo"
          options={jobRoles.map((r) => {
            const dept = departments.find((d) => d.id === r.department_id)?.name;
            return { value: r.id, label: r.name, hint: dept };
          })}
          selectedValue={selectedRoleId}
          searchPlaceholder="Buscar cargo"
          onSelect={(value) => { setSelectedRoleId(value); setRolePickerOpen(false); }}
          onClose={() => setRolePickerOpen(false)}
        />
      )}
      {!selectedRole ? <div className="empty-state"><BookOpen size={30} /><h3>{t.noRoles}</h3></div> :
       roleCourses.length === 0 ? <div className="empty-state"><BookOpen size={30} /><h3>{t.noCourses}</h3></div> :
      <PaginatedList items={roleCourses}>{(pageCourses) => <div className="docs-mock-table">
        <div className="docs-mock-table-header">
          <span>{t.courseCol}</span><span>{t.mandatory}</span><span>{t.priority}</span><span>{t.deadlineDays}</span>
        </div>
        {pageCourses.map((c) => {
          const assignment = c.assignments.find((a) => a.job_role_id === selectedRole.id);
          return (
            <div key={c.id} className="docs-mock-table-row">
              <span>{c.title}</span>
              <span className={`docs-mock-badge ${assignment?.is_mandatory ? '' : 'no'}`}>{assignment?.is_mandatory ? 'Sí' : 'No'}</span>
              <span className={`docs-mock-priority ${assignment?.priority ?? 'medium'}`}>{t[assignment?.priority ?? 'medium']}</span>
              <span>{assignment?.completion_deadline_days ?? '—'}</span>
            </div>
          );
        })}
      </div>}</PaginatedList>}
    </div>
  );
}
