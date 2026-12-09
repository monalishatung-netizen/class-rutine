import React, { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  BookOpen,
  Check,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  SchoolProfile,
  StreamType,
  SubjectItem,
  Teacher,
  TeacherRole,
} from '../types/school';
import { NumericInput } from '../components/NumericInput';

interface TeachersViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  subjects: SubjectItem[];
  onSaveTeacher: (teacher: Teacher) => void;
  onDeleteTeacher: (teacherId: string) => void;
  onAddCustomSubject: (subject: SubjectItem) => void;
  onDeleteCustomSubject: (subjectId: string) => void;
}

const ROLES: TeacherRole[] = ['HT', 'AT', 'TIC', 'PARA TEACHER', 'PART TIMER'];
const STREAMS: StreamType[] = ['Arts', 'Science', 'Commerce', 'Language', 'Vocational', 'General'];

export const TeachersView: React.FC<TeachersViewProps> = ({
  profile,
  teachers,
  subjects,
  onSaveTeacher,
  onDeleteTeacher,
  onAddCustomSubject,
  onDeleteCustomSubject,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [showCustomSubjectManager, setShowCustomSubjectManager] = useState(false);

  // Isolated state for Custom Appointment Subject form (prevents focus loss while typing)
  const [customSubName, setCustomSubName] = useState('');
  const [customSubCode, setCustomSubCode] = useState('');
  const [customSubStream, setCustomSubStream] = useState<StreamType>('Arts');
  const [customSubIsActivity, setCustomSubIsActivity] = useState(false);

  const isPrimarySchool = profile.schoolType === 'Primary';

  const openNewTeacher = () => {
    setEditingTeacher({
      id: `t_${Date.now()}`,
      name: '',
      shortName: '',
      role: 'AT',
      phone: '',
      stream: 'Arts',
      appointmentSubject: subjects[0]?.name || 'Bengali',
      capableSubjects: [],
      preferredSubjects: [],
      workingDays: [...DAYS_OF_WEEK], // Default all Mon-Sat selected
      maxDailyPeriods: 6,
      maxWeeklyPeriods: 28,
      active: true,
    });
  };

  const handleAddSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customSubName.trim();
    if (!trimmed) return;
    if (subjects.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    const code =
      customSubCode.trim().toUpperCase() ||
      trimmed.slice(0, 4).toUpperCase();

    const newSub: SubjectItem = {
      id: `sub_custom_${Date.now()}`,
      name: trimmed,
      shortCode: code,
      stream: customSubStream,
      isCore: !customSubIsActivity,
      isActivity: customSubIsActivity,
      isCustom: true,
    };

    onAddCustomSubject(newSub);
    // Sync immediately into editing teacher if modal is open
    if (editingTeacher) {
      setEditingTeacher({
        ...editingTeacher,
        appointmentSubject: newSub.name,
      });
    }
    setCustomSubName('');
    setCustomSubCode('');
    setCustomSubIsActivity(false);
  };

  const filteredTeachers = teachers.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.appointmentSubject.toLowerCase().includes(search.toLowerCase()) ||
      t.preferredSubjects.some((p) => p.toLowerCase().includes(search.toLowerCase()));
    const matchesRole = roleFilter === 'ALL' || t.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleSubmitTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher || !editingTeacher.name.trim()) return;
    const autoShort =
      editingTeacher.shortName.trim() ||
      editingTeacher.name
        .trim()
        .split(/\s+/)
        .map((part, idx, arr) => (idx === 0 && arr.length > 1 ? `${part[0]}.` : part))
        .join(' ');

    onSaveTeacher({
      ...editingTeacher,
      name: editingTeacher.name.trim(),
      shortName: autoShort,
      workingDays:
        editingTeacher.workingDays.length > 0 ? editingTeacher.workingDays : [...DAYS_OF_WEEK],
    });
    setEditingTeacher(null);
  };

  const toggleWorkingDay = (day: DayOfWeek) => {
    if (!editingTeacher) return;
    const exists = editingTeacher.workingDays.includes(day);
    const next = exists
      ? editingTeacher.workingDays.filter((d) => d !== day)
      : [...editingTeacher.workingDays, day];
    // Preserve Mon-Sat order
    const ordered = DAYS_OF_WEEK.filter((d) => next.includes(d));
    setEditingTeacher({ ...editingTeacher, workingDays: ordered });
  };

  const togglePreferredSubject = (subName: string) => {
    if (!editingTeacher) return;
    const exists = editingTeacher.preferredSubjects.includes(subName);
    if (exists) {
      setEditingTeacher({
        ...editingTeacher,
        preferredSubjects: editingTeacher.preferredSubjects.filter((s) => s !== subName),
      });
    } else if (editingTeacher.preferredSubjects.length < 3) {
      setEditingTeacher({
        ...editingTeacher,
        preferredSubjects: [...editingTeacher.preferredSubjects, subName],
      });
    }
  };

  const toggleCapableSubject = (subName: string) => {
    if (!editingTeacher) return;
    const exists = editingTeacher.capableSubjects.includes(subName);
    setEditingTeacher({
      ...editingTeacher,
      capableSubjects: exists
        ? editingTeacher.capableSubjects.filter((s) => s !== subName)
        : [...editingTeacher.capableSubjects, subName],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
            Teachers & Subject Configuration
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Manage HT, AT, TIC, Para Teachers, and Part Timers with Mon–Sat working days and globally synced subjects.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCustomSubjectManager((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-semibold flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-indigo-600" />
            Custom Subjects ({subjects.length})
          </button>

          <button
            type="button"
            onClick={openNewTeacher}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Teacher
          </button>
        </div>
      </div>

      {/* Custom Appointment Subjects Manager (Zero Focus-Loss Keyboard Input Flow) */}
      {showCustomSubjectManager && (
        <section className="bg-white/95 rounded-2xl border border-indigo-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Custom Appointment Subjects (Globally Synchronized)
              </h2>
              <p className="text-xs text-slate-600">
                Added subjects immediately appear across teacher profiles, routine editors, filters, and PDF exports.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomSubjectManager(false)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddSubjectSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Subject Name (e.g. Nutrition)"
              value={customSubName}
              onChange={(e) => setCustomSubName(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              placeholder="Short Code (e.g. NUTR)"
              value={customSubCode}
              onChange={(e) => setCustomSubCode(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular uppercase"
            />
            <select
              value={customSubStream}
              onChange={(e) => setCustomSubStream(e.target.value as StreamType)}
              className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {STREAMS.map((st) => (
                <option key={st} value={st}>
                  {st} Stream
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
            >
              Add Subject
            </button>
          </form>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={customSubIsActivity}
              onChange={(e) => setCustomSubIsActivity(e.target.checked)}
              className="w-4 h-4 accent-indigo-600"
            />
            Mark as Weekly Activity Slot (e.g. Music, Yoga, Work Education)
          </label>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            {subjects.map((sub) => (
              <div
                key={sub.id}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs flex items-center gap-2"
              >
                <span className="font-semibold text-slate-900">{sub.name}</span>
                <span className="font-mono-tabular text-slate-500">{sub.shortCode}</span>
                <span className="text-slate-400">· {sub.stream}</span>
                {sub.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomSubject(sub.id)}
                    className="text-rose-600 hover:text-rose-800 ml-1"
                    aria-label={`Remove ${sub.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by teacher name or subject..."
            className="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
          />
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
            {['ALL', ...ROLES].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  roleFilter === r ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {r === 'ALL' ? 'All Roles' : r}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Teacher Roster Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredTeachers.map((t) => {
          const isContractOrPart = t.role === 'PART TIMER' || t.role === 'PARA TEACHER';
          return (
            <div
              key={t.id}
              className="bg-white/95 rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base text-slate-900">{t.name}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t.role} · {t.stream} Stream
                      {!t.active && ' · Inactive'}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingTeacher({ ...t })}
                      aria-label={`Edit ${t.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-600"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTeacher(t.id)}
                      aria-label={`Delete ${t.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-700 space-y-1">
                  {isPrimarySchool ? (
                    <p>
                      <span className="text-slate-500">Preferred (max 3):</span>{' '}
                      <strong className="text-slate-900">
                        {t.preferredSubjects.length > 0
                          ? t.preferredSubjects.join(', ')
                          : t.appointmentSubject || 'None selected'}
                      </strong>
                    </p>
                  ) : (
                    <>
                      <p>
                        <span className="text-slate-500">Appointment:</span>{' '}
                        <strong className="text-slate-900">{t.appointmentSubject}</strong>
                      </p>
                      {t.capableSubjects.length > 0 && (
                        <p className="text-slate-600">
                          Related: {t.capableSubjects.join(', ')}
                        </p>
                      )}
                    </>
                  )}
                  <p className="font-mono-tabular text-slate-600">
                    Limits: {t.maxDailyPeriods}/day · {t.maxWeeklyPeriods}/week
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-500">
                  {isContractOrPart ? 'Attending Days:' : 'Working Days:'}
                </span>
                <div className="flex gap-1">
                  {DAYS_OF_WEEK.map((d) => {
                    const activeDay = t.workingDays.includes(d);
                    return (
                      <span
                        key={d}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold ${
                          activeDay
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-100 text-slate-400 line-through'
                        }`}
                      >
                        {d}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Add / Edit Teacher Modal */}
      {editingTeacher && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {teachers.some((t) => t.id === editingTeacher.id)
                  ? 'Edit Teacher Profile'
                  : 'Add New Teacher'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTeacher} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingTeacher.name}
                    onChange={(e) =>
                      setEditingTeacher({ ...editingTeacher, name: e.target.value })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Short Name (For Grids & PDFs)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. A. Chatterjee"
                    value={editingTeacher.shortName}
                    onChange={(e) =>
                      setEditingTeacher({ ...editingTeacher, shortName: e.target.value })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teacher Role
                  </label>
                  <select
                    value={editingTeacher.role}
                    onChange={(e) =>
                      setEditingTeacher({
                        ...editingTeacher,
                        role: e.target.value as TeacherRole,
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    WhatsApp / Phone Number
                  </label>
                  <input
                    type="tel"
                    value={editingTeacher.phone}
                    onChange={(e) =>
                      setEditingTeacher({ ...editingTeacher, phone: e.target.value })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              {/* Weekly Working Days Selector — Prominently Featured for PART TIMER and PARA TEACHER */}
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-indigo-950">
                    Weekly Working Days (Mon–Sat)
                    {(editingTeacher.role === 'PART TIMER' ||
                      editingTeacher.role === 'PARA TEACHER') &&
                      ` — Enforced for ${editingTeacher.role}`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingTeacher({ ...editingTeacher, workingDays: [...DAYS_OF_WEEK] })
                    }
                    className="text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    Select All 6 Days
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = editingTeacher.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleWorkingDay(day)}
                        className={`min-h-[40px] rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1 ${
                          checked
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-500 border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject Selection: Primary (up to 3 Preferred) vs Upper Primary/Secondary/Higher */}
              {isPrimarySchool ? (
                <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Preferred Subjects (Primary Teacher — Select up to 3)
                    </span>
                    <span className="text-xs font-mono-tabular text-indigo-700 font-semibold">
                      {editingTeacher.preferredSubjects.length}/3 selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {subjects.map((sub) => {
                      const selected = editingTeacher.preferredSubjects.includes(sub.name);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => togglePreferredSubject(sub.name)}
                          className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition ${
                            selected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Appointment Subject
                      </label>
                      <select
                        value={editingTeacher.appointmentSubject}
                        onChange={(e) =>
                          setEditingTeacher({
                            ...editingTeacher,
                            appointmentSubject: e.target.value,
                          })
                        }
                        className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                      >
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.name}>
                            {sub.name} ({sub.stream})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Academic Stream (For Related Fallback)
                      </label>
                      <select
                        value={editingTeacher.stream}
                        onChange={(e) =>
                          setEditingTeacher({
                            ...editingTeacher,
                            stream: e.target.value as StreamType,
                          })
                        }
                        className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                      >
                        {STREAMS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <span className="block text-xs font-bold text-slate-700">
                      Additional / Related Capable Subjects
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {subjects
                        .filter((s) => s.name !== editingTeacher.appointmentSubject)
                        .map((sub) => {
                          const selected = editingTeacher.capableSubjects.includes(sub.name);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => toggleCapableSubject(sub.name)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                                selected
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              {sub.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}

              {/* Numeric Limits & Active Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Max Daily Periods
                  </label>
                  <NumericInput
                    value={editingTeacher.maxDailyPeriods}
                    min={1}
                    max={profile.periodsPerDay}
                    onChange={(val) =>
                      setEditingTeacher({ ...editingTeacher, maxDailyPeriods: val })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Max Weekly Periods
                  </label>
                  <NumericInput
                    value={editingTeacher.maxWeeklyPeriods}
                    min={1}
                    max={profile.periodsPerDay * 6}
                    onChange={(val) =>
                      setEditingTeacher({ ...editingTeacher, maxWeeklyPeriods: val })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingTeacher.active}
                      onChange={(e) =>
                        setEditingTeacher({ ...editingTeacher, active: e.target.checked })
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span className="text-xs font-semibold text-slate-800">Active in Routine</span>
                  </label>
                </div>
              </div>

              </div>

              <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 shrink-0 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
                >
                  Save Teacher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
