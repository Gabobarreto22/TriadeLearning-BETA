import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowLeft, Award, BookOpen, FileText, Image as ImageIcon, Plus, Settings, Trash2, Users, Video, X, Download, Check, Upload, Loader2, Pencil, Presentation, Clock, Eye, Clock3 } from 'lucide-react';
import { supabase, type CourseWithRelations, type CourseAssignment, type CoursePrerequisite, type Profile, type JobRole, type Department, type Module, type ExamQuestion, type ModuleType } from '@/lib/supabase';
import { deleteCourse, createModule, updateModule, deleteModule, createExamQuestion, updateExamQuestion, deleteExamQuestion, assignCourseToRole, removeAssignment, addPrerequisite, removePrerequisite } from '@/lib/data';
import { getIcon, availableIcons, availableAccents } from '@/lib/icons';
import { useToast } from '@/lib/toast';
import { uploadToImageKit, deleteFromImageKit, detectResourceType, type ResourceType } from '@/lib/imagekit';
import type { AdminStrings } from './types';
import { PaginatedList } from '../PaginatedList';
import { ReportDropdown } from './ReportDropdown';
import { SearchBar, filterByText } from './SearchBar';
import { exportCoursesReport } from '@/lib/pdfReport';
import { SelectionModal } from './SelectionModal';
import { CoursePlayer } from '@/components/employee/CoursePlayer';
import { usePreferences } from '@/lib/preferences';

type CourseTab = 'info' | 'modules' | 'exams' | 'assignments' | 'prerequisites';

function CourseSectionHeader({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="course-section-header">
      <div className="course-section-heading-copy"><h2>{title}</h2><p>{description}</p></div>
      {action && <div className="course-section-header-action">{action}</div>}
    </div>
  );
}

function useLiveValidation() {
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  return {
    touch: (field: string) => setTouched((current) => ({ ...current, [field]: true })),
    reset: () => setTouched({}),
    error: (field: string, invalid: boolean, message: string) => touched[field] && invalid ? message : null,
  };
}

function isValidWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function CoursesModule({ t, courses, jobRoles, departments, profile, onRefresh, onLeaveGuardChange }: {
  t: AdminStrings;
  courses: CourseWithRelations[];
  jobRoles: JobRole[];
  departments: Department[];
  profile: Profile;
  onRefresh: () => void;
  onLeaveGuardChange: (guard: (() => boolean) | null) => void;
}) {
  const [editingCourse, setEditingCourse] = useState<CourseWithRelations | null>(null);
  const [search, setSearch] = useState('');
  const [courseReportOpen, setCourseReportOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  const coursesReportOpts = [
    { value: 'single', label: t.reportSingleCourse },
  ];

  const handleCourseReport = (scope: string) => {
    const mapped = courses.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      category: c.category,
      duration: c.duration,
      estimated_hours: c.estimated_hours,
      moduleName: (c.modules ?? [])[0]?.title ?? '—',
      moduleType: (c.modules ?? [])[0]?.type ?? '—',
      moduleDuration: (c.modules ?? [])[0]?.duration ?? null,
      modules: (c.modules ?? []).map((module) => ({
        title: module.title,
        type: module.type,
        duration: module.duration,
        duration_minutes: module.duration_minutes,
        body: module.body,
        image_url: module.image_url,
        video_url: module.video_url,
        is_required: module.is_required,
        is_free_preview: module.is_free_preview,
        resource_type: module.resource_type,
        resource_url: module.resource_url,
        resources: (c.resources ?? []).filter((resource) => resource.module_id === module.id).map((resource) => ({
          title: resource.title,
          description: resource.description,
          file_type: resource.file_type,
          file_url: resource.file_url,
          is_downloadable: resource.is_downloadable,
        })),
      })),
      assignments: (c.assignments ?? []).map((a) => ({
        roleName: jobRoles.find((r) => r.id === a.job_role_id)?.name ?? '—',
        mandatory: a.is_mandatory,
        priority: a.priority,
        deadlineDays: a.completion_deadline_days,
      })),
      prerequisites: (c.prerequisites ?? []).map((p) =>
        allCoursesRef.find((co) => co.id === p.prerequisite_course_id)?.title ?? '—'
      ),
    }));
    if (scope === 'single') {
      setCourseReportOpen(true);
      return;
    }
    exportCoursesReport({ courses: mapped });
  };

  const allCoursesRef = courses;
  const createCourseReport = (courseId: string) => {
    const selectedCourse = courses.find((course) => course.id === courseId);
    if (!selectedCourse) return;
    const selected = courses.filter((course) => course.id === selectedCourse.id).map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      category: c.category,
      duration: c.duration,
      estimated_hours: c.estimated_hours,
      moduleName: (c.modules ?? [])[0]?.title ?? '—',
      moduleType: (c.modules ?? [])[0]?.type ?? '—',
      moduleDuration: (c.modules ?? [])[0]?.duration ?? null,
      modules: (c.modules ?? []).map((module) => ({
        title: module.title,
        type: module.type,
        duration: module.duration,
        duration_minutes: module.duration_minutes,
        body: module.body,
        image_url: module.image_url,
        video_url: module.video_url,
        is_required: module.is_required,
        is_free_preview: module.is_free_preview,
        resource_type: module.resource_type,
        resource_url: module.resource_url,
        resources: (c.resources ?? []).filter((resource) => resource.module_id === module.id).map((resource) => ({
          title: resource.title,
          description: resource.description,
          file_type: resource.file_type,
          file_url: resource.file_url,
          is_downloadable: resource.is_downloadable,
        })),
      })),
      assignments: (c.assignments ?? []).map((a) => ({
        roleName: jobRoles.find((r) => r.id === a.job_role_id)?.name ?? '—',
        mandatory: a.is_mandatory,
        priority: a.priority,
        deadlineDays: a.completion_deadline_days,
      })),
      prerequisites: (c.prerequisites ?? []).map((p) => allCoursesRef.find((co) => co.id === p.prerequisite_course_id)?.title ?? '—'),
    }));
    setCourseReportOpen(false);
    exportCoursesReport({ courses: selected, singleCourseId: selectedCourse.id });
  };

  useEffect(() => {
    if (!editingCourse?.id) return;
    const latest = courses.find((course) => course.id === editingCourse.id);
    if (latest) setEditingCourse(latest);
  }, [courses, editingCourse?.id]);

  if (editingCourse) {
    return <CourseEditor t={t} course={editingCourse} jobRoles={jobRoles} departments={departments} allCourses={courses} profile={profile} onBack={() => setEditingCourse(null)} onSaved={(savedId) => { if (savedId) setEditingCourse({ id: savedId } as CourseWithRelations); onRefresh(); }} onLeaveGuardChange={onLeaveGuardChange} />;
  }

  return (
    <div className="page animate-in">
      <div className="page-heading">
        <div><p className="eyebrow">GESTIÓN DE CURSOS</p><h1>{t.courses}</h1><p className="muted">{courses.length} {t.totalCourses.toLowerCase()}</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ReportDropdown label={t.reportCourses} options={coursesReportOpts} onSelect={handleCourseReport} />
          <button className="primary-button courses-new-button" onClick={() => setEditingCourse({} as CourseWithRelations)}><Plus size={18} />{t.newCourse}</button>
        </div>
      </div>
      <div className="section-card course-management-list">
        {courses.length > 0 && <SearchBar value={search} onChange={setSearch} placeholder={`${t.search} ${t.courses.toLowerCase()}...`} />}
        {courses.length === 0 ? <div className="empty-state"><BookOpen size={30} /><h3>{t.noCourses}</h3>
          <button className="primary-button" onClick={() => setEditingCourse({} as CourseWithRelations)} style={{ marginTop: 16 }}><Plus size={18} />{t.newCourse}</button></div> :
          <PaginatedList items={filterByText(courses, search, (c) => [c.title, c.category])}>{(pageCourses) => <div className="course-management-rows">{pageCourses.map((c) => {
            const Icon = getIcon(c.icon_name);
            return (
              <article key={c.id} className="course-management-row">
                <div className={`course-management-icon course-icon ${c.accent}`}><Icon size={20} /></div>
                <div className="course-management-copy">
                  <strong>{c.title}</strong>
                  <div className="course-management-meta">
                    {c.category && <span className="course-category-label">{c.category}</span>}
                    <span><BookOpen size={13} />{c.modules.length} {t.modulesLabel}</span>
                    <span><Users size={13} />{c.assignments.length} {t.assignedRole}s</span>
                  </div>
                </div>
                <div className="course-management-actions">
                  <button className="icon-button course-management-action action-edit" onClick={() => setEditingCourse(c)} title="Configurar curso" aria-label={`Configurar ${c.title}`}><Settings size={16} /></button>
                  <button className="icon-button course-management-action action-delete" onClick={() => setDeleteConfirm(c.id)} title={t.delete} aria-label={`${t.delete}: ${c.title}`}><Trash2 size={16} /></button>
                </div>
              </article>
            );
          })}</div>}</PaginatedList>}
      </div>
      {courseReportOpen && createPortal(<div className="modal-backdrop" onClick={() => setCourseReportOpen(false)}><div className="course-modal course-report-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setCourseReportOpen(false)}><X size={19} /></button>
        <div className="modal-body">
          <p className="eyebrow">{t.reportCourses}</p>
          <h2>{t.reportSingleCourse}</h2>
          <p className="muted">Selecciona el curso que quieres incluir en el reporte.</p>
          <div className="course-report-options">
            {courses.length === 0 ? <p className="muted">{t.noCourses}</p> : courses.map((course) => (
              <button key={course.id} className="course-report-option" onClick={() => createCourseReport(course.id)}>
                <span className={`course-icon ${course.accent}`}><BookOpen size={18} /></span>
                <span><strong>{course.title}</strong><small>{course.category || 'Curso'} · {course.modules.length} {t.modulesLabel}</small></span>
                <ArrowLeft size={16} className="course-report-arrow" />
              </button>
            ))}
          </div>
          <div className="form-actions-row"><button className="outline-button" onClick={() => setCourseReportOpen(false)}>{t.cancel}</button></div>
        </div>
      </div></div>, document.body)}
      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await deleteCourse(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Curso eliminado', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}
    </div>
  );
}

// ===================== COURSE EDITOR =====================
function CourseEditor({ t, course, jobRoles, departments, allCourses, profile, onBack, onSaved, onLeaveGuardChange }: {
  t: AdminStrings;
  course: CourseWithRelations;
  jobRoles: JobRole[];
  departments: Department[];
  allCourses: CourseWithRelations[];
  profile: Profile;
  onBack: () => void;
  onSaved: (savedId?: string) => void;
  onLeaveGuardChange: (guard: (() => boolean) | null) => void;
}) {
  const isNew = !course.id;
  const [tab, setTab] = useState<CourseTab>('info');
  const [title, setTitle] = useState(course.title ?? '');
  const [description, setDescription] = useState(course.description ?? '');
  const [category, setCategory] = useState(course.category ?? '');
  const [duration, setDuration] = useState(course.duration ?? '');
  const [imageUrl, setImageUrl] = useState(course.image_url ?? '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageInputMode, setImageInputMode] = useState<'upload' | 'url'>(course.image_url ? 'url' : 'upload');
  const [iconName, setIconName] = useState(course.icon_name ?? '');
  const [accent, setAccent] = useState(course.accent ?? '');
  const [estimatedHours, setEstimatedHours] = useState(String(course.estimated_hours ?? 0));
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleTouched, setTitleTouched] = useState(false);
  const [courseId, setCourseId] = useState(course.id ?? '');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [accentPickerOpen, setAccentPickerOpen] = useState(false);
  const courseImageRef = useRef<HTMLInputElement>(null);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({
    title: course.title ?? '', description: course.description ?? '', category: course.category ?? '', duration: course.duration ?? '',
    imageUrl: course.image_url ?? '', hasImageFile: false, iconName: course.icon_name ?? '', accent: course.accent ?? '', estimatedHours: String(course.estimated_hours ?? 0),
  }));
  const currentSnapshot = JSON.stringify({ title, description, category, duration, imageUrl, hasImageFile: Boolean(imageFile), iconName, accent, estimatedHours });
  const infoDirty = currentSnapshot !== savedSnapshot;
  const { toast } = useToast();
  const validation = useLiveValidation();
  const titleError = titleTouched && !title.trim() ? 'El título del curso es obligatorio.' : null;
  const imageUrlError = validation.error('imageUrl', imageInputMode === 'url' && Boolean(imageUrl.trim()) && !isValidWebUrl(imageUrl.trim()), 'Ingresa un enlace válido que comience con http:// o https://.');

  const resolvedIconName = iconName || 'BookOpen';
  const resolvedAccent = accent || 'gray-1';

  const canLeaveEditor = useCallback(() => {
    if (infoDirty) {
      setTab('info');
      toast('Guarda los cambios del curso antes de salir', 'error');
      return false;
    }
    const modules = course.modules ?? [];
    if (!courseId || modules.length === 0) return true;
    const modulesWithoutExam = modules.filter((module) => !(course.exam_questions ?? []).some((question) => question.module_id === module.id));
    const hasFinalExamQuestions = (course.exam_questions ?? []).some((question) => question.module_id === null);
    if (modulesWithoutExam.length === 0 && hasFinalExamQuestions) return true;
    setTab('exams');
    const pending = [
      ...modulesWithoutExam.map((module) => `Examen de aprobación: ${module.title}`),
      ...(!hasFinalExamQuestions ? ['Examen final del curso'] : []),
    ];
    toast(`Completa los exámenes pendientes antes de salir de la configuración: ${pending.join(', ')}`, 'error');
    return false;
  }, [infoDirty, courseId, course.modules, course.exam_questions, toast]);

  useEffect(() => {
    onLeaveGuardChange(canLeaveEditor);
    return () => onLeaveGuardChange(null);
  }, [canLeaveEditor, onLeaveGuardChange]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setImageUrl('');
    setImageInputMode('upload');
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setImageUrl('');
    setImageInputMode('upload');
    if (courseImageRef.current) courseImageRef.current.value = '';
  };

  const tabs: { key: CourseTab; label: string; icon: typeof BookOpen }[] = [
    { key: 'info', label: t.tabs.info, icon: Settings },
    { key: 'modules', label: t.tabs.modules, icon: BookOpen },
    { key: 'exams', label: t.tabs.exams, icon: FileText },
    { key: 'assignments', label: t.tabs.assignments, icon: Users },
    { key: 'prerequisites', label: t.tabs.prerequisites, icon: Check },
  ];

  const handleSaveInfo = async () => {
    setTitleTouched(true);
    validation.touch('imageUrl');
    if (!title.trim() || (imageInputMode === 'url' && imageUrl.trim() && !isValidWebUrl(imageUrl.trim()))) return;
    setSaving(true); setError(null);
    let finalImageUrl = imageInputMode === 'url' ? imageUrl.trim() : imageUrl;
    if (imageInputMode === 'upload' && imageFile) {
      setUploadingImage(true);
      try {
        const result = await uploadToImageKit(imageFile, `courses/${courseId || 'temp'}/cover`);
        finalImageUrl = result.url;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al subir imagen');
        setUploadingImage(false);
        setSaving(false);
        return;
      }
      setUploadingImage(false);
    }
    const courseData = { title, description, category, duration, image_url: finalImageUrl, accent: resolvedAccent, icon_name: resolvedIconName, estimated_hours: parseInt(estimatedHours) || 0 };
    let savedId = courseId;
    if (courseId) {
      const { error: uErr } = await supabase.from('courses').update(courseData).eq('id', courseId);
      if (uErr) { setError(uErr.message); setSaving(false); return; }
    } else {
      const { data, error: cErr } = await supabase.from('courses').insert({ ...courseData, created_by: profile.id }).select().single();
      if (cErr || !data) { setError(cErr?.message ?? 'Error'); setSaving(false); return; }
      savedId = data.id;
      setCourseId(data.id);
    }
    setImageUrl(finalImageUrl); setImageFile(null); setImagePreview(null); setImageInputMode('url');
    setSavedSnapshot(JSON.stringify({ title, description, category, duration, imageUrl: finalImageUrl, hasImageFile: false, iconName: resolvedIconName, accent: resolvedAccent, estimatedHours }));
    setSaving(false);
    toast(courseId ? 'Curso actualizado' : 'Curso creado', 'success');
    onSaved(savedId);
  };

  return (
    <div className="page animate-in">
      <div className="page-heading">
        <div><p className="eyebrow">{isNew ? t.newCourse : t.editCourse}</p><h1>{t.courseEditor}</h1></div>
        <button className="outline-button" onClick={() => { if (canLeaveEditor()) onBack(); }}><ArrowLeft size={18} />{t.backToAdmin}</button>
      </div>
      {error && <div className="auth-error" style={{ marginBottom: 16 }}><AlertCircle size={16} />{error}</div>}
      <div className="admin-tabs">
        {tabs.map((tabItem) => {
          const Icon = tabItem.icon;
          return <button key={tabItem.key} className={tab === tabItem.key ? 'admin-tab active' : 'admin-tab'} onClick={() => setTab(tabItem.key)} disabled={!courseId && tabItem.key !== 'info'}><Icon size={16} /> {tabItem.label}</button>;
        })}
      </div>
      <div className="admin-tab-content">
        {tab === 'info' && (
          <div className="editor-section">
            <div className="editor-grid">
              <div className="editor-input-block"><label>{t.courseTitle}</label><input className={`auth-input${titleError ? ' invalid' : ''}`} value={title} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); }} onBlur={() => setTitleTouched(true)} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? 'course-title-error' : undefined} />{titleError && <small className="auth-field-error" id="course-title-error">{titleError}</small>}</div>
              <div className="editor-input-block"><label>{t.courseCategory}</label><input className="auth-input" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
              <div className="editor-input-block editor-input-block-full"><label>{t.courseDescription}</label><textarea className="auth-input" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
              <div className="editor-input-block"><label>{t.courseDuration}</label><input className="auth-input" value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
              <div className="editor-input-block"><label>Horas estimadas</label><input className="auth-input" type="number" value={estimatedHours} onChange={(e) => setEstimatedHours(e.target.value)} /></div>
              <div className="editor-input-block editor-input-block-full">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                  <label style={{ marginBottom: 0 }}>{t.courseImage}</label>
                  <div style={{ display: 'inline-flex', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 999, padding: 3 }}>
                    <button type="button" className={imageInputMode === 'upload' ? 'primary-button' : 'outline-button'} style={{ padding: '6px 10px', fontSize: 12, borderRadius: 999, minWidth: 110 }} onClick={() => setImageInputMode('upload')}>
                      Archivo
                    </button>
                    <button type="button" className={imageInputMode === 'url' ? 'primary-button' : 'outline-button'} style={{ padding: '6px 10px', fontSize: 12, borderRadius: 999, minWidth: 110 }} onClick={() => { setImageInputMode('url'); setImageFile(null); setImagePreview(null); if (courseImageRef.current) courseImageRef.current.value = ''; }}>
                      Enlace
                    </button>
                  </div>
                </div>

                {imageInputMode === 'upload' ? (
                  (imagePreview || imageUrl) ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <img src={imagePreview ?? imageUrl} alt="preview" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border)' }} />
                      <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--muted)' }}>{imageFile?.name ?? imageUrl.split('/').pop()}</span>
                      <button type="button" className="icon-button" onClick={handleRemoveImage} title="Quitar"><X size={16} /></button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button type="button" className="outline-button" onClick={() => courseImageRef.current?.click()} disabled={saving} style={{ flex: 1 }}>
                        {saving && uploadingImage ? <><Loader2 size={16} className="spin" /> Subiendo...</> : <><Upload size={16} /> Subir imagen</>}
                      </button>
                      <input ref={courseImageRef} type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                    </div>
                  )
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input className={`auth-input${imageUrlError ? ' invalid' : ''}`} type="url" value={imageUrl} onChange={(e) => { setImageUrl(e.target.value); validation.touch('imageUrl'); }} onBlur={() => validation.touch('imageUrl')} placeholder="https://ejemplo.com/imagen.jpg" aria-invalid={Boolean(imageUrlError)} aria-describedby={imageUrlError ? 'course-image-url-error' : undefined} />
                    {imageUrlError && <small className="auth-field-error" id="course-image-url-error">{imageUrlError}</small>}
                    {imageUrl && <img src={imageUrl} alt="preview" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border)' }} />}
                  </div>
                )}
              </div>
              <div className="editor-input-block">
                <label>{t.courseIcon}</label>
                <button type="button" className="selection-trigger" style={{ minHeight: 48, height: 48, padding: '7px 10px' }} onClick={() => setIconPickerOpen(true)}>
                  <strong style={{ fontSize: 13 }}>{iconName || 'Seleccionar icono'}</strong>
                  <span className={`course-icon ${resolvedAccent}`} style={{ height: 34, width: 34, borderRadius: 8, flexShrink: 0 }}>{iconName ? (() => { const PreviewIcon = getIcon(iconName); return <PreviewIcon size={17} />; })() : <Settings size={17} />}</span>
                </button>
              </div>
              <div className="editor-input-block">
                <label>{t.courseAccent}</label>
                <button type="button" className="selection-trigger" style={{ minHeight: 48, height: 48, padding: '7px 10px' }} onClick={() => setAccentPickerOpen(true)}>
                  <strong style={{ fontSize: 13 }}>{accent || 'Seleccionar color de acento'}</strong>
                  <span className={`course-icon ${resolvedAccent}`} style={{ height: 34, width: 34, borderRadius: 8, flexShrink: 0 }}><BookOpen size={17} /></span>
                </button>
              </div>
            </div>
            <div className="form-actions-row"><button className="primary-button" onClick={handleSaveInfo} disabled={saving || !title.trim() || Boolean(imageUrlError)}>{saving ? t.loading : t.saveCourse}</button></div>
          </div>
        )}
        {tab === 'modules' && courseId && <ModulesTab t={t} course={course} onRefresh={onSaved} />}
        {tab === 'exams' && courseId && <ExamsTab t={t} courseId={courseId} modules={course.modules ?? []} questions={course.exam_questions ?? []} onRefresh={onSaved} />}
        {tab === 'assignments' && courseId && <AssignmentsTab t={t} courseId={courseId} assignments={course.assignments ?? []} jobRoles={jobRoles} departments={departments} onRefresh={onSaved} />}
        {tab === 'prerequisites' && courseId && <PrerequisitesTab t={t} courseId={courseId} prerequisites={course.prerequisites ?? []} allCourses={allCourses} onRefresh={onSaved} />}
      </div>
      {iconPickerOpen && (
        <SelectionModal
          eyebrow={t.courseEditor}
          title="Seleccionar icono"
          options={[
            { value: '', label: 'Seleccionar icono', icon: <span className={`course-icon ${resolvedAccent}`} style={{ height: 38, width: 38, borderRadius: 9 }}><Settings size={18} /></span> },
            ...availableIcons.map((name) => {
              const Icon = getIcon(name);
              return { value: name, label: name, icon: <span className={`course-icon ${resolvedAccent}`} style={{ height: 38, width: 38, borderRadius: 9 }}><Icon size={18} /></span> };
            }),
          ]}
          selectedValue={iconName}
          searchPlaceholder="Buscar icono"
          onSelect={(value) => { setIconName(value); setIconPickerOpen(false); }}
          onClose={() => setIconPickerOpen(false)}
        />
      )}
      {accentPickerOpen && (
        <SelectionModal
          eyebrow={t.courseEditor}
          title="Seleccionar color de acento"
          options={[
            { value: '', label: 'Seleccionar color de acento', icon: <span className={`course-icon ${resolvedAccent}`} style={{ height: 38, width: 38, borderRadius: 9 }}><BookOpen size={18} /></span> },
            ...availableAccents.map((name) => ({
              value: name,
              label: name,
              icon: <span className={`course-icon ${name}`} style={{ height: 38, width: 38, borderRadius: 9 }}><BookOpen size={18} /></span>,
            })),
          ]}
          selectedValue={accent}
          searchPlaceholder="Buscar color"
          onSelect={(value) => { setAccent(value); setAccentPickerOpen(false); }}
          onClose={() => setAccentPickerOpen(false)}
        />
      )}
    </div>
  );
}

// ===================== MODULES TAB =====================
function ModulesTab({ t, course, onRefresh }: {
  t: AdminStrings;
  course: CourseWithRelations;
  onRefresh: () => void;
}) {
  const courseId = course.id;
  const modules = course.modules ?? [];
  const { t: playerStrings } = usePreferences();
  const [showForm, setShowForm] = useState(false);
  const [previewModule, setPreviewModule] = useState<Module | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ModuleType>('text');
  const [typeChoice, setTypeChoice] = useState<ModuleType | 'ppt'>('text');
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const [duration, setDuration] = useState('');
  const [body, setBody] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [resourceType, setResourceType] = useState<ResourceType | null>(null);
  const [resourceFileId, setResourceFileId] = useState('');
  const [resourceName, setResourceName] = useState('');
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [resourceInputMode, setResourceInputMode] = useState<'upload' | 'url'>('upload');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const validation = useLiveValidation();
  const titleError = validation.error('title', !title.trim(), 'El título del módulo es obligatorio.');
  const resourceUrlError = validation.error('resourceUrl', resourceInputMode === 'url' && Boolean(resourceUrl.trim()) && !isValidWebUrl(resourceUrl.trim()), 'Ingresa un enlace válido que comience con http:// o https://.');
  const canSave = Boolean(title.trim()) && !resourceUrlError;

  const resetForm = () => { setEditingId(null); setTitle(''); setType('text'); setTypeChoice('text'); setTypePickerOpen(false); setDuration(''); setBody(''); setResourceUrl(''); setResourceType(null); setResourceFileId(''); setResourceName(''); setResourceFile(null); setResourceInputMode('upload'); setError(null); validation.reset(); setShowForm(false); };
  const resetFormKeepOpen = () => {
    setEditingId(null);
    setTitle('');
    setType('text');
    setTypeChoice('text');
    setTypePickerOpen(false);
    setDuration('');
    setBody('');
    setResourceUrl('');
    setResourceType(null);
    setResourceFileId('');
    setResourceName('');
    setResourceFile(null);
    setResourceInputMode('upload');
    setError(null);
    validation.reset();
    setShowForm(true);
  };

  const openEdit = (m: Module) => {
    setEditingId(m.id);
    setTitle(m.title);
    setType(m.type);
    setTypeChoice(m.resource_type === 'powerpoint' ? 'ppt' : m.type === 'image' || m.type === 'video' || m.type === 'pdf' ? m.type : 'text');
    setTypePickerOpen(false);
    setDuration(m.duration ?? '');
    setBody(m.body ?? '');
    setResourceUrl(m.resource_url ?? '');
    setResourceType(m.resource_type as ResourceType | null);
    setResourceFileId(m.resource_file_id ?? '');
    setResourceName(m.resource_url ? m.resource_url.split('/').pop() ?? '' : '');
    setResourceInputMode(m.resource_url ? 'url' : 'upload');
    setError(null);
    validation.reset();
    setShowForm(true);
  };

  const mapResourceTypeToModuleType = (resourceType: ResourceType | null): ModuleType => {
    if (resourceType === 'image') return 'image';
    if (resourceType === 'video') return 'video';
    if (resourceType === 'pdf' || resourceType === 'powerpoint') return 'pdf';
    return 'text';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const detectedType = detectResourceType(file.type, file.name);
    setResourceFile(file);
    setResourceName(file.name);
    setResourceType(detectedType);
    setResourceInputMode('upload');
    setType(mapResourceTypeToModuleType(detectedType));
    setTypeChoice(detectedType === 'powerpoint' ? 'ppt' : detectedType);
  };

  const handleRemoveResource = async () => {
    if (resourceFileId) {
      try { await deleteFromImageKit(resourceFileId); } catch { /* ignore */ }
    }
    setResourceUrl(''); setResourceFileId(''); setResourceName(''); setResourceType(null); setResourceFile(null); setResourceInputMode('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async () => {
    validation.touch('title');
    validation.touch('resourceUrl');
    if (!title.trim() || (resourceInputMode === 'url' && resourceUrl.trim() && !isValidWebUrl(resourceUrl.trim()))) { setError(t.moduleTitle); return; }
    setSaving(true); setUploading(true);
    let finalResourceUrl = resourceInputMode === 'url' ? resourceUrl.trim() : resourceUrl;
    let finalResourceFileId = resourceFileId;
    let finalResourceType = resourceType;
    if (resourceInputMode === 'upload' && resourceFile) {
      try {
        const result = await uploadToImageKit(resourceFile, `courses/${courseId}/modules`);
        finalResourceUrl = result.url;
        finalResourceFileId = result.fileId;
        finalResourceType = detectResourceType(result.mimeType || resourceFile.type, result.name || resourceFile.name);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al subir archivo');
        setUploading(false); setSaving(false);
        return;
      }
    }
    if (resourceInputMode === 'url' && finalResourceUrl) {
      finalResourceType = detectResourceType(undefined, finalResourceUrl) ?? resourceType ?? 'pdf';
    }
    const resolvedModuleType = finalResourceType ? mapResourceTypeToModuleType(finalResourceType) : type;
    setType(resolvedModuleType);
    setUploading(false);
    const payload = {
      title,
      type: resolvedModuleType,
      duration,
      body: body || undefined,
      resource_url: finalResourceUrl || null,
      resource_type: finalResourceType,
      resource_file_id: finalResourceFileId || null,
    };
    if (editingId) {
      const { error: err } = await updateModule(editingId, payload);
      if (err) { setError(err); setSaving(false); return; }
      setSaving(false); resetForm(); toast('Módulo actualizado', 'success'); onRefresh();
    } else {
      const { error: err } = await createModule({ ...payload, course_id: courseId, order_index: modules.length });
      if (err) { setError(err); setSaving(false); return; }
      setSaving(false); resetFormKeepOpen(); toast('Módulo creado', 'success'); onRefresh();
    }
  };

  const typeIcon = (tp: string, rt?: string | null) => rt === 'powerpoint' ? <Presentation size={14} /> : tp === 'video' ? <Video size={14} /> : tp === 'image' || tp === 'infographic' ? <ImageIcon size={14} /> : tp === 'pdf' ? <FileText size={14} /> : <BookOpen size={14} />;

  const resourceIcon = (rt: string | null) => {
    if (rt === 'video') return <Video size={14} />;
    if (rt === 'image') return <ImageIcon size={14} />;
    if (rt === 'pdf') return <FileText size={14} />;
    if (rt === 'powerpoint') return <Presentation size={14} />;
    return <Download size={14} />;
  };

  const resourceLabel = (rt: string | null) => {
    if (rt === 'image') return 'Imagen';
    if (rt === 'video') return 'Video';
    if (rt === 'pdf') return 'PDF';
    if (rt === 'powerpoint') return 'PowerPoint';
    return 'Archivo';
  };

  const moduleTypeLabel = (module: Module) => {
    if (module.resource_type === 'powerpoint') return 'PowerPoint';
    if (module.type === 'text') return 'Texto';
    if (module.type === 'image' || module.type === 'infographic') return 'Imagen';
    if (module.type === 'video') return 'Video';
    if (module.type === 'pdf') return 'PDF';
    return 'Módulo';
  };

  const moduleTypeOptions = [
    { value: 'text' as const, label: 'Texto', hint: 'Lectura', icon: <FileText size={20} /> },
    { value: 'image' as const, label: 'Imagen', hint: 'Infografía', icon: <ImageIcon size={20} /> },
    { value: 'video' as const, label: 'Video', hint: 'YouTube / Vimeo', icon: <Video size={20} /> },
    { value: 'pdf' as const, label: 'PDF', hint: 'Documento', icon: <FileText size={20} /> },
    { value: 'ppt' as const, label: 'PPT', hint: 'PowerPoint', icon: <Presentation size={20} /> },
  ];
  const selectedModuleType = moduleTypeOptions.find((option) => option.value === typeChoice) ?? moduleTypeOptions[0];

  return (
    <div className="editor-section">
      <CourseSectionHeader title={t.modules} description={`${modules.length} ${t.modulesLabel}`} action={<button className="outline-button" onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16} />{t.addModule}</button>} />
      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingId ? 'Editar módulo' : t.addModule}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group field-group-full"><label>{t.moduleTitle}</label><input className={`auth-input${titleError ? ' invalid' : ''}`} value={title} onChange={(e) => { setTitle(e.target.value); validation.touch('title'); }} onBlur={() => validation.touch('title')} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? 'module-title-error' : undefined} />{titleError && <small className="auth-field-error" id="module-title-error">{titleError}</small>}</div>
            <div className="field-group"><label>{t.moduleType}</label>
              <button type="button" className="selection-trigger" onClick={() => setTypePickerOpen(true)} aria-haspopup="dialog">
                <span>{selectedModuleType.label}</span>
                {selectedModuleType.icon}
              </button>
            </div>
            <div className="field-group"><label>{t.moduleDuration}</label><input className="auth-input" value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
            <div className="field-group field-group-full"><label>{t.moduleBody} <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}>(opcional)</span></label><textarea className="auth-input" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Descripción o contenido del módulo..." /></div>
            <div className="field-group field-group-full">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                <label style={{ marginBottom: 0 }}>Recurso del módulo (Imagen, Video, PDF o PowerPoint)</label>
                <div style={{ display: 'inline-flex', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 999, padding: 3 }}>
                  <button type="button" className={resourceInputMode === 'upload' ? 'primary-button' : 'outline-button'} style={{ padding: '6px 10px', fontSize: 12, borderRadius: 999, minWidth: 110 }} onClick={() => setResourceInputMode('upload')}>
                    Archivo
                  </button>
                  <button type="button" className={resourceInputMode === 'url' ? 'primary-button' : 'outline-button'} style={{ padding: '6px 10px', fontSize: 12, borderRadius: 999, minWidth: 110 }} onClick={() => { setResourceInputMode('url'); setResourceFile(null); setResourceFileId(''); setResourceName(''); if (fileInputRef.current) fileInputRef.current.value = ''; }}>
                    Enlace
                  </button>
                </div>
              </div>

              {resourceInputMode === 'upload' ? (
                (resourceUrl || resourceFile) ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface-2)' }}>
                    {resourceIcon(resourceType)}
                    <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resourceFile?.name ?? resourceName}</span>
                    <button type="button" className="icon-button" onClick={handleRemoveResource} title="Quitar"><X size={16} /></button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button type="button" className="outline-button" onClick={() => fileInputRef.current?.click()} disabled={saving} style={{ flex: 1 }}>
                      {saving && uploading ? <><Loader2 size={16} className="spin" /> Subiendo...</> : <><Upload size={16} /> Seleccionar archivo</>}
                    </button>
                    <input ref={fileInputRef} type="file" accept=".pdf,.ppt,.pptx,image/*,video/*,.png,.jpg,.jpeg,.mp4,.mov,.webm" onChange={handleFileSelect} style={{ display: 'none' }} />
                  </div>
                )
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input className={`auth-input${resourceUrlError ? ' invalid' : ''}`} type="url" value={resourceUrl} onChange={(e) => { setResourceUrl(e.target.value); setResourceType(detectResourceType(undefined, e.target.value)); validation.touch('resourceUrl'); }} onBlur={() => validation.touch('resourceUrl')} placeholder="https://ejemplo.com/recurso.pdf" aria-invalid={Boolean(resourceUrlError)} aria-describedby={resourceUrlError ? 'module-resource-url-error' : undefined} />
                  {resourceUrlError && <small className="auth-field-error" id="module-resource-url-error">{resourceUrlError}</small>}
                  {resourceUrl && <span style={{ fontSize: 12, color: 'var(--muted)' }}>{resourceType ? resourceLabel(resourceType) : 'Enlace externo'}</span>}
                </div>
              )}
            </div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSave} disabled={saving || uploading || !canSave}>{saving ? t.loading : t.save}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {typePickerOpen && createPortal(<div className="modal-backdrop" onClick={() => setTypePickerOpen(false)}><div className="course-modal module-type-modal" role="dialog" aria-modal="true" aria-labelledby="module-type-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={() => setTypePickerOpen(false)} aria-label="Cerrar"><X size={19} /></button>
        <div className="modal-body">
          <p className="eyebrow">TIPOS DE MÓDULO DISPONIBLES</p>
          <h2 id="module-type-title">Seleccionar tipo de módulo</h2>
          <div className="module-type-options">
            {moduleTypeOptions.map((option) => (
              <button key={option.value} type="button" className={`module-type-option${typeChoice === option.value ? ' active' : ''}`} onClick={() => {
                setTypeChoice(option.value);
                setType(option.value === 'ppt' ? 'pdf' : option.value);
                setTypePickerOpen(false);
              }} aria-pressed={typeChoice === option.value}>
                {option.icon}
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </div>
      </div></div>, document.body)}

      {previewModule && createPortal(<div className="modal-backdrop module-preview-backdrop" onClick={() => setPreviewModule(null)}><div className="module-preview-modal" role="dialog" aria-modal="true" aria-label={`Vista previa: ${previewModule.title}`} onClick={(e) => e.stopPropagation()}>
        <CoursePlayer
          t={playerStrings}
          course={course}
          initialModuleId={previewModule.id}
          courseState={{ completedModules: modules.map(() => false) }}
          previewMode
          onBack={() => setPreviewModule(null)}
          onExam={() => undefined}
          onMarkComplete={() => undefined}
        />
      </div></div>, document.body)}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await deleteModule(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Módulo eliminado', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}

      {modules.length === 0 ? <p className="muted" style={{ padding: '20px 0' }}>{t.noData}</p> :
       <PaginatedList items={modules}>{(pageModules, firstItemIndex) => <div className="admin-list-stack">{pageModules.map((m, i) => {
         const typeStyle = m.resource_type === 'powerpoint' ? 'ppt' : m.type === 'infographic' ? 'image' : m.type;
         return (
         <div key={m.id} className="module-list-row">
           <div className={`module-list-type-icon module-type-${typeStyle}`}>{typeIcon(m.type, m.resource_type)}</div>
           <div className="module-list-content">
             <div className="module-list-title"><span>{firstItemIndex + i + 1}</span><strong>{m.title}</strong></div>
             <div className="module-list-meta">
               <span className={`module-list-type-label module-type-${typeStyle}`}>{moduleTypeLabel(m)}</span>
               <span className="module-list-duration"><Clock size={13} />{m.duration || 'Duración no definida'}</span>
             </div>
           </div>
           <div className="module-list-actions">
             <button className="icon-button course-management-action action-preview" onClick={() => setPreviewModule(m)} title="Vista previa" aria-label={`Vista previa de ${m.title}`}><Eye size={16} /></button>
             <button className="icon-button course-management-action action-edit" onClick={() => openEdit(m)} title="Editar" aria-label={`Editar ${m.title}`}><Pencil size={16} /></button>
             <button className="icon-button course-management-action action-delete" onClick={() => setDeleteConfirm(m.id)} title="Eliminar" aria-label={`Eliminar ${m.title}`}><Trash2 size={16} /></button>
           </div>
         </div>
         );
       })}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== EXAMS TAB =====================
function ExamsTab({ t, courseId, modules, questions, onRefresh }: {
  t: AdminStrings;
  courseId: string;
  modules: Module[];
  questions: ExamQuestion[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [difficulty, setDifficulty] = useState('medium');
  const [points, setPoints] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const validation = useLiveValidation();
  const filledOptions = options.map((value, originalIndex) => ({ value: value.trim(), originalIndex })).filter((option) => option.value);
  const correctOptionIndex = filledOptions.findIndex((option) => option.originalIndex === correctIndex);
  const questionError = validation.error('question', !question.trim(), 'El enunciado es obligatorio.');
  const optionsError = validation.error('options', filledOptions.length < 2, 'Agrega al menos dos opciones con contenido.');
  const correctAnswerError = validation.error('correctAnswer', correctOptionIndex < 0, 'Marca como correcta una opción con contenido.');
  const pointsError = validation.error('points', !Number.isInteger(Number(points)) || Number(points) <= 0, 'Los puntos deben ser un número entero mayor que cero.');
  const canSave = Boolean(question.trim() && filledOptions.length >= 2 && correctOptionIndex >= 0 && Number.isInteger(Number(points)) && Number(points) > 0);

  const examGroups = [
    { id: '__final__', label: 'Examen final del curso', moduleId: null, questions: questions.filter((q) => !q.module_id) },
    ...modules.map((m) => ({ id: m.id, label: `Examen de ${m.title}`, moduleId: m.id, questions: questions.filter((q) => q.module_id === m.id) })),
  ];

  const resetForm = () => { setEditingId(null); setQuestion(''); setOptions(['', '']); setCorrectIndex(0); setDifficulty('medium'); setPoints('1'); setError(null); validation.reset(); setShowForm(false); };
  const resetFormKeepOpen = () => {
    setEditingId(null);
    setQuestion('');
    setOptions(['', '']);
    setCorrectIndex(0);
    setDifficulty('medium');
    setPoints('1');
    setError(null);
    validation.reset();
    setShowForm(true);
  };

  const openEdit = (q: ExamQuestion) => {
    setEditingId(q.id);
    setSelectedExamId(q.module_id ?? '__final__');
    setQuestion(q.question);
    setOptions(q.options.length > 0 ? [...q.options] : ['', '']);
    setCorrectIndex(q.correct_index);
    setDifficulty(q.difficulty);
    setPoints(String(q.points));
    setError(null);
    validation.reset();
    setShowForm(true);
  };

  const openNewQuestion = (examId: string | null) => {
    setEditingId(null);
    setSelectedExamId(examId ?? '__final__');
    setQuestion('');
    setOptions(['', '']);
    setCorrectIndex(0);
    setDifficulty('medium');
    setPoints('1');
    setError(null);
    validation.reset();
    setShowForm(true);
  };

  const updateOption = (idx: number, value: string) => {
    setOptions(prev => prev.map((o, i) => i === idx ? value : o));
  };

  const addOption = () => {
    setOptions(prev => [...prev, '']);
  };

  const removeOption = (idx: number) => {
    setOptions(prev => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length < 2) return prev;
      if (correctIndex >= next.length) setCorrectIndex(next.length - 1);
      return next;
    });
  };

  const handleSave = async () => {
    validation.touch('question');
    validation.touch('options');
    validation.touch('correctAnswer');
    validation.touch('points');
    if (!canSave) return;
    setSaving(true);
    const targetExam = examGroups.find((g) => g.id === selectedExamId) ?? examGroups[0];
    const payload = {
      question: question.trim(),
      options: filledOptions.map((option) => option.value),
      correct_index: correctOptionIndex,
      difficulty: difficulty as 'easy' | 'medium' | 'hard',
      points: parseInt(points) || 1,
      module_id: targetExam?.moduleId ?? null,
    };
    if (editingId) {
      const { error: err } = await updateExamQuestion(editingId, payload);
      if (err) { setError(err); setSaving(false); return; }
      setSaving(false); resetForm(); toast('Pregunta actualizada', 'success'); onRefresh();
    } else {
      const { error: err } = await createExamQuestion({ ...payload, course_id: courseId, order_index: (targetExam?.questions.length ?? 0) });
      if (err) { setError(err); setSaving(false); return; }
      setSaving(false); resetFormKeepOpen(); toast('Pregunta creada', 'success'); onRefresh();
    }
  };

  return (
    <div className="editor-section">
      <CourseSectionHeader title={t.exams} description={`${questions.length} ${questions.length === 1 ? 'pregunta' : 'preguntas'}`} />

      {examGroups.map((exam) => (
        <section key={exam.id} className={`exam-group${exam.moduleId === null ? ' exam-group-final' : ''}`}>
          <div className="exam-group-header">
            <div className={`exam-group-icon${exam.moduleId === null ? ' final' : ''}`}>
              {exam.moduleId === null ? <Award size={18} /> : <BookOpen size={18} />}
            </div>
            <div className="exam-group-heading-copy">
              <span className="exam-group-kicker">{exam.moduleId === null ? 'EVALUACIÓN GENERAL' : 'EVALUACIÓN POR MÓDULO'}</span>
              <h3>{exam.label}</h3>
              <span className="exam-group-count">{exam.questions.length} {exam.questions.length === 1 ? 'pregunta' : 'preguntas'}</span>
            </div>
            <button className="outline-button exam-add-question" onClick={() => openNewQuestion(exam.moduleId)}><Plus size={16} />{t.addQuestion}</button>
          </div>

          {exam.questions.length === 0 ? <div className="exam-empty-state"><FileText size={17} /><span>{t.noData}</span></div> :
            <PaginatedList items={exam.questions}>{(pageQuestions, firstItemIndex) => <div className="exam-question-list">{pageQuestions.map((q, i) => (
              <div key={q.id} className="exam-question-row">
                <span className="exam-question-number">{String(firstItemIndex + i + 1).padStart(2, '0')}</span>
                <div className="exam-question-copy">
                  <strong>{q.question}</strong>
                  <span>{q.options.length} {t.options.toLowerCase()} <i /> {q.difficulty === 'easy' ? t.easy : q.difficulty === 'hard' ? t.hard : t.medium} <i /> {q.points} {t.pointsLabel.toLowerCase()}</span>
                </div>
                <div className="exam-question-actions">
                  <button className="icon-button course-management-action action-edit" onClick={() => openEdit(q)} title="Editar" aria-label={`Editar pregunta: ${q.question}`}><Pencil size={16} /></button>
                  <button className="icon-button course-management-action action-delete" onClick={() => setDeleteConfirm(q.id)} title="Eliminar" aria-label={`Eliminar pregunta: ${q.question}`}><Trash2 size={16} /></button>
                </div>
              </div>
            ))}</div>}</PaginatedList>}
        </section>
      ))}

      {showForm && createPortal(<div className="modal-backdrop" onClick={resetForm}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={resetForm}><X size={19} /></button>
        <div className="modal-body">
          <h2>{editingId ? 'Editar pregunta' : `${examGroups.find((g) => g.id === selectedExamId)?.label ?? 'Examen'} · ${t.addQuestion}`}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group field-group-full"><label>{t.questionText}</label><input className={`auth-input${questionError ? ' invalid' : ''}`} value={question} onChange={(e) => { setQuestion(e.target.value); validation.touch('question'); }} onBlur={() => validation.touch('question')} aria-invalid={Boolean(questionError)} aria-describedby={questionError ? 'exam-question-error' : undefined} />{questionError && <small className="auth-field-error" id="exam-question-error">{questionError}</small>}</div>
            <div className="field-group field-group-full">
              <label>{t.options}</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {options.map((opt, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={() => { setCorrectIndex(idx); validation.touch('correctAnswer'); }} title="Marcar como correcta" style={{ flex: '0 0 auto', width: 28, height: 28, borderRadius: '50%', border: correctIndex === idx ? '2px solid var(--success)' : '2px solid var(--line-2)', background: correctIndex === idx ? 'var(--success)' : 'transparent', color: correctIndex === idx ? '#fff' : 'var(--muted)', display: 'grid', placeItems: 'center', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>{correctIndex === idx ? <Check size={14} /> : String.fromCharCode(65 + idx)}</button>
                    <input className={`auth-input${optionsError ? ' invalid' : ''}`} value={opt} onChange={(e) => { updateOption(idx, e.target.value); validation.touch('options'); }} onBlur={() => validation.touch('options')} placeholder={`Opción ${String.fromCharCode(65 + idx)}`} style={{ flex: 1 }} aria-invalid={Boolean(optionsError)} aria-describedby={optionsError ? 'exam-options-error' : undefined} />
                    {options.length > 2 && <button type="button" className="icon-button" onClick={() => removeOption(idx)} title="Quitar"><X size={16} /></button>}
                  </div>
                ))}
                {optionsError && <small className="auth-field-error" id="exam-options-error">{optionsError}</small>}
                {correctAnswerError && <small className="auth-field-error">{correctAnswerError}</small>}
                <button type="button" className="outline-button" onClick={addOption} style={{ width: 'fit-content', minHeight: 36, padding: '6px 12px' }}><Plus size={14} /> Agregar opción</button>
              </div>
            </div>
            <div className="field-group"><label>{t.difficultyLevel}</label>
              <select className="auth-input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="easy">{t.easy}</option><option value="medium">{t.medium}</option><option value="hard">{t.hard}</option>
              </select>
            </div>
            <div className="field-group"><label>{t.pointsLabel}</label><input className={`auth-input${pointsError ? ' invalid' : ''}`} type="number" min="1" step="1" value={points} onChange={(e) => { setPoints(e.target.value); validation.touch('points'); }} onBlur={() => validation.touch('points')} aria-invalid={Boolean(pointsError)} aria-describedby={pointsError ? 'exam-points-error' : undefined} />{pointsError && <small className="auth-field-error" id="exam-points-error">{pointsError}</small>}</div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={resetForm}>{t.cancel}</button>
            <button className="primary-button" onClick={handleSave} disabled={saving || !canSave}>{saving ? t.loading : t.save}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await deleteExamQuestion(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Pregunta eliminada', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}
    </div>
  );
}

// ===================== ASSIGNMENTS TAB =====================
function AssignmentsTab({ t, courseId, assignments, jobRoles, departments, onRefresh }: {
  t: AdminStrings;
  courseId: string;
  assignments: CourseAssignment[];
  jobRoles: JobRole[];
  departments: Department[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [roleId, setRoleId] = useState('');
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [isMandatory, setIsMandatory] = useState(true);
  const [priority, setPriority] = useState('medium');
  const [deadlineDays, setDeadlineDays] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const validation = useLiveValidation();
  const roleError = validation.error('role', !roleId, 'Selecciona un cargo.');
  const hasInvalidDeadline = Boolean(deadlineDays.trim()) && (!Number.isInteger(Number(deadlineDays)) || Number(deadlineDays) <= 0);
  const deadlineError = validation.error('deadline', hasInvalidDeadline, 'El plazo debe ser un número entero mayor que cero.');
  const canAssign = Boolean(roleId) && !hasInvalidDeadline;

  const assignedRoleIds = assignments.map((a) => a.job_role_id);
  const availableRoles = jobRoles.filter((r) => !assignedRoleIds.includes(r.id));

  const handleAssign = async () => {
    validation.touch('role');
    validation.touch('deadline');
    if (!roleId || hasInvalidDeadline) { setError(!roleId ? t.selectRole : 'Revisa el plazo en días.'); return; }
    setSaving(true);
    const { error: err } = await assignCourseToRole(courseId, roleId, isMandatory, priority, deadlineDays ? parseInt(deadlineDays) : null, 0);
    if (err) { setError(err); setSaving(false); return; }
    setSaving(false); setRoleId(''); setDeadlineDays(''); setError(null); validation.reset(); setShowForm(false); toast('Curso asignado al cargo', 'success'); onRefresh();
  };

  const getRoleName = (id: string) => {
    const role = jobRoles.find((r) => r.id === id);
    if (!role) return '';
    const dept = departments.find((d) => d.id === role.department_id)?.name;
    return dept ? `${role.name} · ${dept}` : role.name;
  };

  return (
    <div className="editor-section">
      <CourseSectionHeader title={t.manageAssignments} description={`${assignments.length} ${t.assignedRole}s`} action={<button className="outline-button" onClick={() => { validation.reset(); setError(null); setShowForm(true); }}><Plus size={16} />{t.assignCourse}</button>} />
      {showForm && createPortal(<div className="modal-backdrop" onClick={() => { setShowForm(false); validation.reset(); }}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => { setShowForm(false); validation.reset(); }}><X size={19} /></button>
        <div className="modal-body">
          <h2>{t.assignCourse}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group field-group-full"><label>{t.jobRole}</label>
              <button type="button" className={`selection-trigger${roleError ? ' invalid' : ''}`} onClick={() => { validation.touch('role'); setRolePickerOpen(true); }} aria-haspopup="dialog" aria-invalid={Boolean(roleError)} aria-describedby={roleError ? 'assignment-role-error' : undefined}>
                <span>{roleId ? getRoleName(roleId) : t.selectRole}</span>
                <Users size={16} />
              </button>
              {roleError && <small className="auth-field-error" id="assignment-role-error">{roleError}</small>}
            </div>
            <div className="field-group"><label>{t.mandatory}</label>
              <div className="auth-role-select">
                <button className={isMandatory ? 'active' : ''} onClick={() => setIsMandatory(true)}><Check size={16} />{t.mandatory}</button>
                <button className={!isMandatory ? 'active' : ''} onClick={() => setIsMandatory(false)}>{t.optional}</button>
              </div>
            </div>
            <div className="field-group"><label>{t.priority}</label>
              <select className="auth-input" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">{t.low}</option><option value="medium">{t.medium}</option>
                <option value="high">{t.high}</option><option value="critical">{t.critical}</option>
              </select>
            </div>
            <div className="field-group"><label>{t.deadlineDays}</label><input className={`auth-input${deadlineError ? ' invalid' : ''}`} type="number" min="1" step="1" value={deadlineDays} onChange={(e) => { setDeadlineDays(e.target.value); validation.touch('deadline'); }} onBlur={() => validation.touch('deadline')} aria-invalid={Boolean(deadlineError)} aria-describedby={deadlineError ? 'assignment-deadline-error' : undefined} />{deadlineError && <small className="auth-field-error" id="assignment-deadline-error">{deadlineError}</small>}</div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={() => setShowForm(false)}>{t.cancel}</button>
            <button className="primary-button" onClick={handleAssign} disabled={saving || !canAssign}>{saving ? t.loading : t.save}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {rolePickerOpen && <SelectionModal
        eyebrow={t.assignCourse}
        title="Seleccionar cargo"
        options={availableRoles.map((role) => ({
          value: role.id,
          label: role.name,
          hint: departments.find((department) => department.id === role.department_id)?.name,
        }))}
        selectedValue={roleId}
        searchPlaceholder="Buscar cargo"
        onSelect={(value) => { setRoleId(value); validation.touch('role'); setError(null); setRolePickerOpen(false); }}
        onClose={() => setRolePickerOpen(false)}
      />}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await removeAssignment(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Asignación eliminada', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}

      {assignments.length === 0 ? <p className="muted" style={{ padding: '20px 0' }}>{t.noData}</p> :
      <PaginatedList items={assignments}>{(pageAssignments) => <div className="assignment-list">{pageAssignments.map((a) => {
         const priority = a.priority ?? 'medium';
         const priorityLabel = priority === 'critical' ? t.critical : priority === 'high' ? t.high : priority === 'low' ? t.low : t.medium;
         return (
         <article key={a.id} className="course-assignment-row">
           <div className="assignment-role-icon"><Users size={18} /></div>
           <div className="assignment-row-content">
             <strong>{getRoleName(a.job_role_id)}</strong>
             <div className="assignment-row-meta">
               <span className={`assignment-status ${a.is_mandatory ? 'mandatory' : 'optional'}`}>{a.is_mandatory ? <Check size={12} /> : null}{a.is_mandatory ? t.mandatory : t.optional}</span>
               <span className={`assignment-priority ${priority}`}><i />{priorityLabel}</span>
               {a.completion_deadline_days && <span className="assignment-deadline"><Clock3 size={12} />{a.completion_deadline_days} {t.deadlineDays.toLowerCase()}</span>}
             </div>
           </div>
           <button className="icon-button assignment-remove" onClick={() => setDeleteConfirm(a.id)} title={t.delete} aria-label={`${t.delete}: ${getRoleName(a.job_role_id)}`}><Trash2 size={16} /></button>
         </article>
         );
      })}</div>}</PaginatedList>}
    </div>
  );
}

// ===================== PREREQUISITES TAB =====================
function PrerequisitesTab({ t, courseId, prerequisites, allCourses, onRefresh }: {
  t: AdminStrings;
  courseId: string;
  prerequisites: CoursePrerequisite[];
  allCourses: CourseWithRelations[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [prereqId, setPrereqId] = useState('');
  const [coursePickerOpen, setCoursePickerOpen] = useState(false);
  const [isMandatory, setIsMandatory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const validation = useLiveValidation();
  const prerequisiteError = validation.error('prerequisite', !prereqId, 'Selecciona un curso prerrequisito.');
  const canAdd = Boolean(prereqId);

  const availableCourses = allCourses.filter((c) => c.id !== courseId && !prerequisites.some((p) => p.prerequisite_course_id === c.id));

  const handleAdd = async () => {
    validation.touch('prerequisite');
    if (!prereqId) { setError(t.selectPrerequisite); return; }
    setSaving(true);
    const { error: err } = await addPrerequisite(courseId, prereqId, isMandatory);
    if (err) { setError(err); setSaving(false); return; }
    setSaving(false); setPrereqId(''); setError(null); validation.reset(); setShowForm(false); toast('Prerequisito agregado', 'success'); onRefresh();
  };

  const getCourseTitle = (id: string) => allCourses.find((c) => c.id === id)?.title ?? '';

  return (
    <div className="editor-section">
      <CourseSectionHeader title={t.prerequisites} description={`${prerequisites.length} ${t.prerequisites.toLowerCase()}`} action={<button className="outline-button" onClick={() => { validation.reset(); setError(null); setShowForm(true); }}><Plus size={16} />{t.addPrerequisite}</button>} />
      {showForm && createPortal(<div className="modal-backdrop" onClick={() => { setShowForm(false); validation.reset(); }}><div className="course-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => { setShowForm(false); validation.reset(); }}><X size={19} /></button>
        <div className="modal-body">
          <h2>{t.addPrerequisite}</h2>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}><AlertCircle size={16} />{error}</div>}
          <div className="modal-form-grid" style={{ marginTop: 10 }}>
            <div className="field-group field-group-full"><label>{t.selectPrerequisite}</label>
              <button type="button" className={`selection-trigger${prerequisiteError ? ' invalid' : ''}`} onClick={() => { validation.touch('prerequisite'); setCoursePickerOpen(true); }} aria-haspopup="dialog" aria-invalid={Boolean(prerequisiteError)} aria-describedby={prerequisiteError ? 'prerequisite-course-error' : undefined}>
                <span>{getCourseTitle(prereqId) || t.selectCourse}</span>
                <BookOpen size={16} />
              </button>
              {prerequisiteError && <small className="auth-field-error" id="prerequisite-course-error">{prerequisiteError}</small>}
            </div>
            <div className="field-group field-group-full"><label>{t.mandatory}</label>
              <div className="auth-role-select">
                <button className={isMandatory ? 'active' : ''} onClick={() => setIsMandatory(true)}><Check size={16} />{t.mandatory}</button>
                <button className={!isMandatory ? 'active' : ''} onClick={() => setIsMandatory(false)}>{t.optional}</button>
              </div>
            </div>
          </div>
          <div className="form-actions-row" style={{ marginTop: 4 }}>
            <button className="outline-button" onClick={() => setShowForm(false)}>{t.cancel}</button>
            <button className="primary-button" onClick={handleAdd} disabled={saving || !canAdd}>{saving ? t.loading : t.save}</button>
          </div>
        </div>
      </div></div>, document.body)}

      {coursePickerOpen && <SelectionModal
        eyebrow={t.addPrerequisite}
        title="Seleccionar curso"
        options={availableCourses.map((course) => ({ value: course.id, label: course.title }))}
        selectedValue={prereqId}
        searchPlaceholder="Buscar curso"
        onSelect={(value) => { setPrereqId(value); validation.touch('prerequisite'); setError(null); setCoursePickerOpen(false); }}
        onClose={() => setCoursePickerOpen(false)}
      />}

      {deleteConfirm && createPortal(<div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="exit-warning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exit-warning-icon"><Trash2 size={40} /></div>
        <h2>{t.deleteConfirm}</h2>
        <div className="exit-warning-actions"><button className="outline-button" onClick={() => setDeleteConfirm(null)}>{t.cancel}</button>
        <button className="primary-button exit-confirm" disabled={deleting} onClick={async () => { setDeleting(true); await removePrerequisite(deleteConfirm); setDeleting(false); setDeleteConfirm(null); toast('Prerequisito eliminado', 'success'); onRefresh(); }}>{deleting ? t.loading : t.delete}</button></div>
      </div></div>, document.body)}

      {prerequisites.length === 0 ? <p className="muted" style={{ padding: '20px 0' }}>{t.noPrerequisites}</p> :
      <PaginatedList items={prerequisites}>{(pagePrerequisites, firstItemIndex) => <div className="prerequisite-list">{pagePrerequisites.map((p, index) => (
         <article key={p.id} className="prerequisite-row">
           <span className="prerequisite-order">{String(firstItemIndex + index + 1).padStart(2, '0')}</span>
           <div className="prerequisite-row-content"><strong>{getCourseTitle(p.prerequisite_course_id)}</strong><span className={`prerequisite-status${p.is_mandatory ? ' mandatory' : ''}`}>{p.is_mandatory ? t.mandatory : t.optional}</span></div>
           <button className="icon-button prerequisite-remove" onClick={() => setDeleteConfirm(p.id)} title={t.delete} aria-label={`${t.delete}: ${getCourseTitle(p.prerequisite_course_id)}`}><Trash2 size={16} /></button>
         </article>
      ))}</div>}</PaginatedList>}
    </div>
  );
}
