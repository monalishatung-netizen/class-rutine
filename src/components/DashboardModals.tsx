import React, { useMemo, useState } from 'react';
import {
  X,
  AlertTriangle,
  Check,
  Sparkles,
  Copy,
  Send,
  RefreshCw,
  ArrowRightLeft,
} from 'lucide-react';
import {
  DailyOverride,
  MergeClassRule,
  MergeClassTarget,
  SchoolProfile,
  SubjectItem,
  Teacher,
  TeacherAvailabilityStatus,
  TeacherDayOverride,
} from '../types/school';
import {
  analyzeMergeOptions,
  findEarlyLeaveSwapOptions,
  getEligibleProxyCandidates,
  LiveDailyState,
  LiveSlotBox,
} from '../engine/dailyEngine';
import {
  generateDailyGroupWhatsAppSummary,
  generateWhatsAppProxyMessage,
  WhatsAppTone,
} from '../engine/whatsappAndPdf';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { getPeriodsForClassDay } from '../data/defaults';

/* 1. TEACHER LIST MODAL (Absent / On Duty / Partial Unavailable) */
interface TeacherAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  liveState: LiveDailyState;
  profile: SchoolProfile;
  override: DailyOverride;
  onUpdateTeacherOverride: (teacherId: string, next: TeacherDayOverride | null) => void;
}

export const TeacherAttendanceModal: React.FC<TeacherAttendanceModalProps> = ({
  isOpen,
  onClose,
  date,
  liveState,
  profile,
  override,
  onUpdateTeacherOverride,
}) => {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const filtered = liveState.teacherSummaries.filter((s) =>
    s.teacher.name.toLowerCase().includes(search.toLowerCase()) ||
    s.teacher.role.toLowerCase().includes(search.toLowerCase())
  );

  const handleSetStatus = (teacherId: string, status: TeacherAvailabilityStatus) => {
    if (status === 'present') {
      onUpdateTeacherOverride(teacherId, null);
      if (expandedId === teacherId) setExpandedId(null);
      return;
    }
    const existing = override.teacherOverrides[teacherId];
    if (status === 'absent') {
      onUpdateTeacherOverride(teacherId, {
        teacherId,
        status: 'absent',
        unavailablePeriods: [],
      });
      return;
    }
    if (status === 'on_duty') {
      onUpdateTeacherOverride(teacherId, {
        teacherId,
        status: 'on_duty',
        onDutyFullDay: existing?.status === 'on_duty' ? existing.onDutyFullDay ?? true : true,
        unavailablePeriods: existing?.unavailablePeriods || [],
      });
      setExpandedId(teacherId);
      return;
    }
    // partial_unavailable
    onUpdateTeacherOverride(teacherId, {
      teacherId,
      status: 'partial_unavailable',
      unavailablePeriods: existing?.unavailablePeriods || [],
    });
    setExpandedId(teacherId);
  };

  const togglePeriod = (teacherId: string, period: number) => {
    const existing = override.teacherOverrides[teacherId];
    if (!existing) return;
    const has = existing.unavailablePeriods.includes(period);
    const nextPeriods = has
      ? existing.unavailablePeriods.filter((p) => p !== period)
      : [...existing.unavailablePeriods, period].sort((a, b) => a - b);

    onUpdateTeacherOverride(teacherId, {
      ...existing,
      onDutyFullDay: existing.status === 'on_duty' ? false : existing.onDutyFullDay,
      unavailablePeriods: nextPeriods,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Teacher List & Daily Availability ({date})
            </h3>
            <p className="text-xs text-slate-600">
              Only Full-Day Absent is recorded in Absent Teacher Information. On Duty & Partial Unavailable stay excluded.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-600"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher by name or role..."
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4 sm:px-5">
          {filtered.map((item) => {
            const { teacher, status, workload, periodStrip } = item;
            const ov = override.teacherOverrides[teacher.id];
            const notWorking = status === 'not_working_today';

            return (
              <div key={teacher.id} className="py-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900">{teacher.name}</span>
                      <span className="text-xs text-slate-500">
                        {teacher.role} · {teacher.appointmentSubject || 'Primary'} · Today: {workload}p
                      </span>
                    </div>
                    {notWorking && (
                      <p className="text-xs font-medium text-amber-700 mt-0.5">
                        Scheduled Off Day ({liveState.dayOfWeek})
                      </p>
                    )}
                  </div>

                  {!notWorking && (
                    <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
                      {(
                        [
                          { key: 'present', label: 'Present', activeClass: 'bg-white text-slate-900 shadow-xs' },
                          { key: 'absent', label: 'Absent', activeClass: 'bg-rose-600 text-white shadow-xs' },
                          { key: 'on_duty', label: 'On Duty', activeClass: 'bg-amber-600 text-white shadow-xs' },
                          { key: 'partial_unavailable', label: 'Partial', activeClass: 'bg-indigo-600 text-white shadow-xs' },
                        ] as const
                      ).map((btn) => {
                        const isActive = status === btn.key;
                        return (
                          <button
                            key={btn.key}
                            type="button"
                            onClick={() => handleSetStatus(teacher.id, btn.key)}
                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                              isActive ? btn.activeClass : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Period selector for On Duty (full day vs selected periods) or Partial Unavailable */}
                {(status === 'on_duty' || status === 'partial_unavailable') && (
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-700">
                        {status === 'on_duty'
                          ? 'On Duty Coverage (Full Day or Select Specific Periods):'
                          : 'Mark Periods Teacher CANNOT Take (Unmarked periods stay in workload):'}
                      </span>
                      {status === 'on_duty' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTeacherOverride(teacher.id, {
                              teacherId: teacher.id,
                              status: 'on_duty',
                              onDutyFullDay: !ov?.onDutyFullDay,
                              unavailablePeriods: ov?.unavailablePeriods || [],
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            ov?.onDutyFullDay
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {ov?.onDutyFullDay ? 'Full Day On Duty (Active)' : 'Switch to Full Day'}
                        </button>
                      )}
                    </div>

                    {!(status === 'on_duty' && ov?.onDutyFullDay) && (
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from(
                          { length: Math.max(1, liveState.maxDayPeriods || profile.periodsPerDay) },
                          (_, idx) => idx + 1
                        ).map((p) => {
                          const strip = periodStrip.find((s) => s.period === p);
                          const isMarked = ov?.unavailablePeriods.includes(p);
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() => togglePeriod(teacher.id, p)}
                              className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-mono-tabular border transition flex flex-col items-center ${
                                isMarked
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                              }`}
                            >
                              <span className="font-bold">P{p}</span>
                              <span className="text-[10px] opacity-85">
                                {strip?.state === 'class' ? strip.label : strip?.label || 'Free'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 shrink-0 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* 2. CLASS OFF / SECTION OFF / PERIOD DISMISSAL MODAL */
interface ChutiControlModalProps {
  mode: 'class_off' | 'section_off' | 'dismissal' | null;
  onClose: () => void;
  profile: SchoolProfile;
  liveState: LiveDailyState;
  override: DailyOverride;
  onToggleClassOff: (classId: string) => void;
  onToggleSectionOff: (classId: string, section: string) => void;
  onSetDismissal: (classId: string, section: string, dismissAfterPeriod: number | null) => void;
}

export const ChutiControlModal: React.FC<ChutiControlModalProps> = ({
  mode,
  onClose,
  profile,
  liveState,
  override,
  onToggleClassOff,
  onToggleSectionOff,
  onSetDismissal,
}) => {
  const enabledClasses = profile.classes.filter((c) => c.enabled);
  const [selectedClassId, setSelectedClassId] = useState(enabledClasses[0]?.id || 'V');
  const [selectedSection, setSelectedSection] = useState(
    enabledClasses[0]?.sectionNames[0] || 'A'
  );
  const [afterPeriod, setAfterPeriod] = useState(Math.max(1, profile.tiffinAfterPeriod));

  if (!mode) return null;

  const activeCls = enabledClasses.find((c) => c.id === selectedClassId) || enabledClasses[0];
  const validSec =
    activeCls?.sectionNames.includes(selectedSection)
      ? selectedSection
      : activeCls?.sectionNames[0] || 'A';
  const targetDayLimit = activeCls
    ? liveState.dayOfWeek === 'Sun'
      ? profile.periodsPerDay
      : getPeriodsForClassDay(profile, activeCls.id, liveState.dayOfWeek, validSec)
    : profile.periodsPerDay;
  const maxDismissPeriod = Math.max(0, targetDayLimit - 1);
  const effectiveAfterPeriod =
    maxDismissPeriod >= 1 ? Math.max(1, Math.min(maxDismissPeriod, afterPeriod)) : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              {mode === 'class_off'
                ? 'Class Off (Full Class Chuti)'
                : mode === 'section_off'
                  ? 'Section Off (Specific Section Chuti)'
                  : 'Period-Wise Dismissal (Chuti After Period)'}
            </h3>
            <p className="text-xs text-slate-600">
              Applies only to {override.date}. Dismissed periods are excluded from proxies and free up teachers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-4">
          {mode === 'class_off' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {enabledClasses.map((cls) => {
                const isOff = override.classesOff.includes(cls.id);
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onToggleClassOff(cls.id)}
                    className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-between transition ${
                      isOff
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <span>{cls.label}</span>
                    <span className="text-xs">{isOff ? 'OFF' : 'Active'}</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'section_off' && (
            <div className="space-y-3">
              {enabledClasses.map((cls) => (
                <div key={cls.id} className="border border-slate-200 rounded-xl p-3">
                  <p className="text-xs font-bold text-slate-600 mb-2">{cls.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {cls.sectionNames.map((sec) => {
                      const key = `${cls.id}::${sec}`;
                      const isOff =
                        override.classesOff.includes(cls.id) ||
                        override.sectionsOff.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={override.classesOff.includes(cls.id)}
                          onClick={() => onToggleSectionOff(cls.id, sec)}
                          className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                            isOff
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {cls.isHigherSecondary ? sec : `Sec ${sec}`} {isOff ? '(Off)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === 'dismissal' && activeCls && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                  <select
                    value={activeCls.id}
                    onChange={(e) => {
                      const nextCls = enabledClasses.find((c) => c.id === e.target.value);
                      setSelectedClassId(e.target.value);
                      if (nextCls) setSelectedSection(nextCls.sectionNames[0]);
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-medium"
                  >
                    {enabledClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {activeCls.isHigherSecondary ? 'Stream' : 'Section'}
                  </label>
                  <select
                    value={validSec}
                    onChange={(e) => setSelectedSection(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-medium"
                  >
                    {activeCls.sectionNames.map((sec) => (
                      <option key={sec} value={sec}>
                        {activeCls.isHigherSecondary ? `${sec} Stream` : `Section ${sec}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Chuti After Period (Max {targetDayLimit}p)
                  </label>
                  <select
                    value={effectiveAfterPeriod}
                    disabled={maxDismissPeriod < 1}
                    onChange={(e) => setAfterPeriod(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-medium font-mono-tabular disabled:opacity-50"
                  >
                    {maxDismissPeriod < 1 ? (
                      <option value={1}>N/A ({targetDayLimit}p active)</option>
                    ) : (
                      Array.from({ length: maxDismissPeriod }, (_, idx) => idx + 1).map((p) => (
                        <option key={p} value={p}>
                          After Period {p} (P{p + 1}–P{targetDayLimit} Off)
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {maxDismissPeriod < 1 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                  {activeCls.id}-{validSec} only has {targetDayLimit} period(s) on{' '}
                  {liveState.dayOfWeek}. Use Class Off or Section Off instead.
                </div>
              )}

              <button
                type="button"
                disabled={maxDismissPeriod < 1}
                onClick={() => onSetDismissal(activeCls.id, validSec, effectiveAfterPeriod)}
                className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-45 transition"
              >
                Apply Period-Wise Dismissal for {activeCls.id}-{validSec}
              </button>

              {override.dismissals.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <p className="text-xs font-bold text-slate-600">Active Dismissals Today</p>
                  {override.dismissals.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs"
                    >
                      <span className="font-semibold text-amber-950">
                        Class {d.classId}-{d.section} dismissed after Period {d.dismissAfterPeriod}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSetDismissal(d.classId, d.section, null)}
                        className="text-rose-700 font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* 3. MERGE CLASS MODAL WITH WORKLOAD-BASED RECOMMENDED OPTION */
interface MergeClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: SchoolProfile;
  teachers: Teacher[];
  liveState: LiveDailyState;
  override: DailyOverride;
  onAddMerge: (rule: MergeClassRule) => void;
  onRemoveMerge: (id: string) => void;
}

export const MergeClassModal: React.FC<MergeClassModalProps> = ({
  isOpen,
  onClose,
  profile,
  teachers,
  liveState,
  override,
  onAddMerge,
  onRemoveMerge,
}) => {
  const [selectedTargets, setSelectedTargets] = useState<MergeClassTarget[]>([]);
  const [governingKey, setGoverningKey] = useState<string>('');

  const enabledClasses = profile.classes.filter((c) => c.enabled);

  const analyses = useMemo(
    () => analyzeMergeOptions(selectedTargets, liveState, teachers),
    [selectedTargets, liveState, teachers]
  );

  const recommended = analyses.find((a) => a.isRecommended);

  if (!isOpen) return null;

  const toggleTarget = (classId: string, section: string) => {
    const exists = selectedTargets.some((t) => t.classId === classId && t.section === section);
    const next = exists
      ? selectedTargets.filter((t) => !(t.classId === classId && t.section === section))
      : [...selectedTargets, { classId, section }];
    setSelectedTargets(next);
    if (next.length > 0) {
      const nextAnalyses = analyzeMergeOptions(next, liveState, teachers);
      const rec = nextAnalyses.find((a) => a.isRecommended);
      if (rec) setGoverningKey(`${rec.target.classId}::${rec.target.section}`);
    } else {
      setGoverningKey('');
    }
  };

  const quickSelectAllSectionsOfClass = (classId: string) => {
    const cls = enabledClasses.find((c) => c.id === classId);
    if (!cls) return;
    const next = cls.sectionNames.map((section) => ({ classId, section }));
    setSelectedTargets(next);
    const nextAnalyses = analyzeMergeOptions(next, liveState, teachers);
    const rec = nextAnalyses.find((a) => a.isRecommended);
    if (rec) setGoverningKey(`${rec.target.classId}::${rec.target.section}`);
  };

  const handleApplyMerge = () => {
    if (selectedTargets.length < 2) return;
    const [govClassId, govSection] = governingKey.split('::');
    const governingTarget =
      selectedTargets.find((t) => t.classId === govClassId && t.section === govSection) ||
      selectedTargets[0];

    const label = selectedTargets.map((t) => `${t.classId}-${t.section}`).join(' + ');
    onAddMerge({
      id: `merge_${Date.now()}`,
      label,
      targets: selectedTargets,
      governingTarget,
    });
    setSelectedTargets([]);
    setGoverningKey('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Merge Class / Sections ({override.date})
            </h3>
            <p className="text-xs text-slate-600">
              Combine sections of a class or multiple classes together and choose the governing routine.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-5">
          {/* Quick select all sections of multi-section class */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-600">1. Select Sections to Merge (2 or more)</p>
            <div className="space-y-2">
              {enabledClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 w-16">{cls.label}</span>
                    {cls.sectionNames.map((sec) => {
                      const active = selectedTargets.some(
                        (t) => t.classId === cls.id && t.section === sec
                      );
                      return (
                        <button
                          key={`${cls.id}_${sec}`}
                          type="button"
                          onClick={() => toggleTarget(cls.id, sec)}
                          className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold border transition ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {cls.id}-{sec}
                        </button>
                      );
                    })}
                  </div>
                  {cls.sectionNames.length > 1 && (
                    <button
                      type="button"
                      onClick={() => quickSelectAllSectionsOfClass(cls.id)}
                      className="text-xs font-semibold text-indigo-700 hover:underline px-2 py-1"
                    >
                      Merge All {cls.id}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Governing Routine Choice with Workload-Based Recommendation */}
          {selectedTargets.length >= 2 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  2. Choose Which Section&apos;s Routine Governs Merged Session
                </p>
                {recommended && (
                  <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Recommended: {recommended.label}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {analyses.map((opt) => {
                  const key = `${opt.target.classId}::${opt.target.section}`;
                  const selected = governingKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGoverningKey(key)}
                      className={`p-3 rounded-xl border text-left transition ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-600/20'
                          : opt.isRecommended
                            ? 'border-emerald-400 bg-emerald-50/60 hover:bg-emerald-50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-display font-bold text-sm text-slate-900">
                          Use {opt.label} Routine
                        </span>
                        {opt.isRecommended && (
                          <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        Avg teacher load: {opt.averageWorkload}p · Uncovered: {opt.unavailableCount}
                      </p>
                      {opt.isRecommended && (
                        <p className="text-[11px] text-emerald-800 mt-1">{opt.reason}</p>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleApplyMerge}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
              >
                Apply Merge ({selectedTargets.map((t) => `${t.classId}-${t.section}`).join(' + ')})
              </button>
            </div>
          )}

          {override.merges.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200">
              <p className="text-xs font-bold text-slate-600">Active Merges on {override.date}</p>
              {override.merges.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs"
                >
                  <div>
                    <span className="font-bold text-indigo-950">{m.label}</span>
                    <span className="text-indigo-700 ml-2">
                      (Governing: {m.governingTarget.classId}-{m.governingTarget.section})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMerge(m.id)}
                    className="text-rose-700 font-semibold hover:underline"
                  >
                    Undo Merge
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* 4. SMART PROXY CANDIDATE PICKER MODAL (WITH INSTANT TODAY'S PERIOD VIEW) */
interface ProxyPickerModalProps {
  box: LiveSlotBox | null;
  onClose: () => void;
  liveState: LiveDailyState;
  subjects: SubjectItem[];
  teachers: Teacher[];
  onAssignProxy: (box: LiveSlotBox, proxyTeacherId: string) => void;
}

export const ProxyPickerModal: React.FC<ProxyPickerModalProps> = ({
  box,
  onClose,
  liveState,
  subjects,
  teachers,
  onAssignProxy,
}) => {
  if (!box) return null;

  const candidates = getEligibleProxyCandidates(box, liveState, subjects);
  const origTeacher = teachers.find((t) => t.id === box.originalTeacherId);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Select Proxy Teacher — Period {box.period} · Class {box.classId}-{box.section}
              {box.room ? ` · ${box.room}` : ''}
            </h3>
            <p className="text-xs text-slate-600">
              Subject: <strong className="text-slate-900">{box.subject}</strong> · Original:{' '}
              <strong className="text-slate-900">{origTeacher?.name || 'Unassigned'}</strong> ({box.reason})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-2.5">
          {candidates.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm">
              No free eligible teachers are available during Period {box.period} today. Consider merging classes or dismissing this section.
            </div>
          ) : (
            candidates.map((cand) => (
              <div
                key={cand.teacher.id}
                className="p-3.5 rounded-2xl border border-slate-200 hover:border-indigo-400 bg-white transition flex flex-col gap-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-slate-900">
                        {cand.teacher.name}
                      </span>
                      <span className="text-xs text-slate-600">
                        {cand.teacher.role} · {cand.subjectMatchLabel} · Today Load:{' '}
                        <strong className="font-mono-tabular text-slate-900">{cand.todayWorkload}</strong>
                      </span>
                    </div>
                    {cand.wouldCauseThreeConsecutive && (
                      <p className="text-xs text-amber-700 font-semibold flex items-center gap-1 mt-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Caution: Assigning Period {box.period} creates 3 consecutive periods today
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onAssignProxy(box, cand.teacher.id);
                      onClose();
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Check className="w-4 h-4" />
                    Assign Proxy
                  </button>
                </div>

                {/* Instant Today's Period-by-Period View */}
                <div
                  className={`grid gap-1 ${
                    cand.todayPeriods.length <= 4 ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-8'
                  }`}
                >
                  {cand.todayPeriods.map((item) => {
                    const isTargetPeriod = item.period === box.period;
                    const cellStyle = isTargetPeriod
                      ? 'bg-emerald-100 border-emerald-500 text-emerald-950 font-bold ring-1 ring-emerald-500'
                      : item.state === 'class'
                        ? 'bg-slate-100 border-slate-200 text-slate-800'
                        : item.state === 'proxy'
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                          : item.state === 'unavailable'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-white border-slate-200 text-slate-400';

                    return (
                      <div
                        key={item.period}
                        className={`px-1.5 py-1 rounded-lg border text-center text-[10px] font-mono-tabular ${cellStyle}`}
                      >
                        <div className="font-bold">P{item.period}</div>
                        <div className="truncate">{isTargetPeriod ? 'Assign' : item.label}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* 5. WHATSAPP PROXY MESSAGE GENERATOR MODAL */
interface WhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  box: LiveSlotBox | null;
  liveState: LiveDailyState;
  teachers: Teacher[];
  profile: SchoolProfile;
}

export const WhatsAppGeneratorModal: React.FC<WhatsAppModalProps> = ({
  isOpen,
  onClose,
  box,
  liveState,
  teachers,
  profile,
}) => {
  const [tone, setTone] = useState<WhatsAppTone>('warm');
  const [variant, setVariant] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const proxyTeacher = box ? teachers.find((t) => t.id === box.effectiveTeacherId) : undefined;
  const origTeacher = box ? teachers.find((t) => t.id === box.originalTeacherId) : undefined;

  const message =
    box && proxyTeacher
      ? generateWhatsAppProxyMessage(
          box,
          proxyTeacher,
          origTeacher,
          liveState.date,
          profile,
          tone,
          variant
        )
      : generateDailyGroupWhatsAppSummary(liveState, teachers, profile);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = async () => {
    if (Capacitor.isNativePlatform()) {
      await Share.share({
        title: 'Proxy Class Notice',
        text: message,
        dialogTitle: 'Send via WhatsApp',
      });
      return;
    }
    const phone = proxyTeacher?.phone ? proxyTeacher.phone.replace(/\D/g, '') : '';
    const encoded = encodeURIComponent(message);
    const url = phone
      ? `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.location.assign(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              {box ? 'WhatsApp Proxy Message' : 'Staff Group Daily Proxy Notice'}
            </h3>
            <p className="text-xs text-slate-600">
              Formatted with WhatsApp *bold* markers ready to copy or share.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 overflow-y-auto space-y-4">
          {box && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    { key: 'warm', label: 'Warm' },
                    { key: 'official', label: 'Official' },
                    { key: 'team', label: 'Team Spirit' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTone(t.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      tone === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setVariant((v) => v + 1)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Vary Wording
              </button>
            </div>
          )}

          <pre className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs sm:text-sm text-slate-900 whitespace-pre-wrap font-sans leading-relaxed">
            {message}
          </pre>
        </div>

        <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 shrink-0 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied!' : 'Copy Text'}
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            Send WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
};

/* 6. EARLY LEAVE / CONTINUOUS CLASS SWAP HELPER MODAL */
interface EarlyLeaveSwapModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveState: LiveDailyState;
  teachers: Teacher[];
  override: DailyOverride;
  onApplyDateSwap: (swap: Omit<DailyOverride['dateSwaps'][number], 'id'>) => void;
  onRemoveDateSwap: (swapId: string) => void;
}

export const EarlyLeaveSwapModal: React.FC<EarlyLeaveSwapModalProps> = ({
  isOpen,
  onClose,
  liveState,
  teachers,
  override,
  onApplyDateSwap,
  onRemoveDateSwap,
}) => {
  const activeTeachers = teachers.filter((t) => t.active);
  const [selectedTeacherId, setSelectedTeacherId] = useState(activeTeachers[0]?.id || '');

  const depSummary = liveState.teacherSummaries.find((s) => s.teacher.id === selectedTeacherId);
  const suggestions = useMemo(
    () =>
      selectedTeacherId
        ? findEarlyLeaveSwapOptions(selectedTeacherId, liveState, teachers)
        : [],
    [selectedTeacherId, liveState, teachers]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Early Leave / Continuous Class Swap Helper ({liveState.date})
            </h3>
            <p className="text-xs text-slate-600">
              Move a departing teacher&apos;s later periods into earlier gaps by swapping with balanced partners. Base routine stays untouched.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Select Teacher Requesting Early Leave
            </label>
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-medium"
            >
              {activeTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.role})
                </option>
              ))}
            </select>
          </div>

          {depSummary && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  {depSummary.teacher.name}&apos;s Schedule on {liveState.date}
                </span>
                <span className="font-mono-tabular text-slate-600">
                  Workload: {depSummary.workload} periods
                </span>
              </div>
              <div
                className={`grid gap-1 ${
                  depSummary.periodStrip.length <= 4 ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-8'
                }`}
              >
                {depSummary.periodStrip.map((p) => (
                  <div
                    key={p.period}
                    className={`p-1.5 rounded-lg border text-center text-[10px] font-mono-tabular ${
                      p.state === 'class'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-950 font-semibold'
                        : p.state === 'free'
                          ? 'bg-white border-dashed border-slate-300 text-slate-400'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}
                  >
                    <div>P{p.period}</div>
                    <div className="truncate">{p.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-xs font-bold text-slate-700">
              Suggested Balanced Swap Partners (No Double-Booking)
            </p>
            {suggestions.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                No gap-to-later-period swap needed or available for this teacher on {liveState.date}.
              </div>
            ) : (
              suggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ArrowRightLeft className="w-4 h-4 text-indigo-600" />
                      <span className="font-semibold text-sm text-slate-900">
                        Swap with {sug.partnerTeacher.name}
                      </span>
                      <span className="text-xs text-slate-500 font-mono-tabular">
                        (Partner load: {sug.partnerWorkload}p · New finish: P{sug.departingNewFinishPeriod})
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      <strong>{sug.departingTeacher.shortName}</strong> moves from{' '}
                      <strong>P{sug.laterPeriod} ({sug.laterClassId}-{sug.laterSection} {sug.laterSubject})</strong>{' '}
                      into earlier gap <strong>P{sug.earlierPeriod} ({sug.earlierClassId}-{sug.earlierSection} {sug.earlierSubject})</strong>;{' '}
                      <strong>{sug.partnerTeacher.shortName}</strong> covers P{sug.laterPeriod}.
                    </p>
                    {(sug.departingCreates3Consec || sug.partnerCreates3Consec) && (
                      <p className="text-xs text-amber-700 font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Consecutive alert:{' '}
                        {sug.departingCreates3Consec ? `${sug.departingTeacher.shortName} reaches 3 consecutive. ` : ''}
                        {sug.partnerCreates3Consec ? `${sug.partnerTeacher.shortName} reaches 3 consecutive.` : ''}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onApplyDateSwap({
                        departingTeacherId: sug.departingTeacher.id,
                        partnerTeacherId: sug.partnerTeacher.id,
                        earlierPeriod: sug.earlierPeriod,
                        laterPeriod: sug.laterPeriod,
                        earlierClassId: sug.earlierClassId,
                        earlierSection: sug.earlierSection,
                        earlierSubject: sug.earlierSubject,
                        laterClassId: sug.laterClassId,
                        laterSection: sug.laterSection,
                        laterSubject: sug.laterSubject,
                      })
                    }
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                  >
                    Apply Swap Today
                  </button>
                </div>
              ))
            )}
          </div>

          {override.dateSwaps.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200">
              <p className="text-xs font-bold text-slate-600">Applied Date Swaps ({override.date})</p>
              {override.dateSwaps.map((sw) => {
                const dep = teachers.find((t) => t.id === sw.departingTeacherId);
                const par = teachers.find((t) => t.id === sw.partnerTeacherId);
                return (
                  <div
                    key={sw.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs"
                  >
                    <span className="text-emerald-950 font-medium">
                      {dep?.shortName} (P{sw.laterPeriod}) ⇄ {par?.shortName} (P{sw.earlierPeriod})
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveDateSwap(sw.id)}
                      className="text-rose-700 font-semibold hover:underline"
                    >
                      Undo Swap
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
