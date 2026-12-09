import React, { useEffect, useState } from 'react';
import {
  Users,
  CalendarOff,
  SplitSquareVertical,
  Clock,
  Combine,
  ArrowRightLeft,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Trash2,
  FileDown,
} from 'lucide-react';
import {
  DailyOverride,
  MergeClassRule,
  SchoolProfile,
  SubjectItem,
  Teacher,
  TeacherDayOverride,
} from '../types/school';
import { LiveDailyState, LiveSlotBox } from '../engine/dailyEngine';
import {
  ChutiControlModal,
  EarlyLeaveSwapModal,
  MergeClassModal,
  ProxyPickerModal,
  TeacherAttendanceModal,
  WhatsAppGeneratorModal,
} from '../components/DashboardModals';

interface DashboardViewProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  todayDate: string;
  profile: SchoolProfile;
  teachers: Teacher[];
  subjects: SubjectItem[];
  override: DailyOverride;
  liveState: LiveDailyState;
  onUpdateTeacherOverride: (teacherId: string, next: TeacherDayOverride | null) => void;
  onToggleClassOff: (classId: string) => void;
  onToggleSectionOff: (classId: string, section: string) => void;
  onSetDismissal: (classId: string, section: string, dismissAfterPeriod: number | null) => void;
  onAddMerge: (rule: MergeClassRule) => void;
  onRemoveMerge: (id: string) => void;
  onAssignProxy: (box: LiveSlotBox, proxyTeacherId: string) => void;
  onUnassignProxy: (slotKey: string) => void;
  onApplyDateSwap: (swap: Omit<DailyOverride['dateSwaps'][number], 'id'>) => void;
  onRemoveDateSwap: (swapId: string) => void;
  onClearDateOverrides: () => void;
  onExportDailyPdf: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedDate,
  onChangeDate,
  todayDate,
  profile,
  teachers,
  subjects,
  override,
  liveState,
  onUpdateTeacherOverride,
  onToggleClassOff,
  onToggleSectionOff,
  onSetDismissal,
  onAddMerge,
  onRemoveMerge,
  onAssignProxy,
  onUnassignProxy,
  onApplyDateSwap,
  onRemoveDateSwap,
  onClearDateOverrides,
  onExportDailyPdf,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [chutiModalMode, setChutiModalMode] = useState<'class_off' | 'section_off' | 'dismissal' | null>(null);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [earlyLeaveModalOpen, setEarlyLeaveModalOpen] = useState(false);
  const [pickingProxyBox, setPickingProxyBox] = useState<LiveSlotBox | null>(null);
  const [whatsAppBox, setWhatsAppBox] = useState<LiveSlotBox | null>(null);
  const [whatsAppGroupOpen, setWhatsAppGroupOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const formattedLiveTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const formattedLiveDate = now.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const activeOverrideCount =
    Object.keys(override.teacherOverrides).length +
    override.classesOff.length +
    override.sectionsOff.length +
    override.dismissals.length +
    override.merges.length +
    override.dateSwaps.length;

  return (
    <div className="space-y-6">
      {/* Live Date/Time Header Card & Date Switcher */}
      <section className="bg-white/95 backdrop-blur-xs rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {profile.schoolType} ·{' '}
              {liveState.isSunday
                ? 'Sunday Holiday'
                : `${liveState.dayOfWeek}: Up to ${liveState.maxDayPeriods} Periods`}{' '}
              · Live Operations
            </p>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 mt-0.5">
              {formattedLiveDate}
            </h1>
            <p className="font-mono-tabular text-sm font-semibold text-indigo-700 mt-0.5">
              {formattedLiveTime}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
              <label htmlFor="dash-date" className="text-xs font-semibold text-slate-600 pl-2">
                Routine Date:
              </label>
              <input
                id="dash-date"
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onChangeDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-white border border-slate-300 text-xs font-mono-tabular font-semibold text-slate-900"
              />
              {selectedDate !== todayDate && (
                <button
                  type="button"
                  onClick={() => onChangeDate(todayDate)}
                  className="h-9 px-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Today
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onExportDailyPdf}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-2 shrink-0"
            >
              <FileDown className="w-4 h-4" />
              Daily Proxy PDF
            </button>
          </div>
        </div>

        {/* Quick Control Buttons Right Next to "Teacher List" */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTeacherModalOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs"
          >
            <Users className="w-4 h-4" />
            Teacher List
          </button>

          <button
            type="button"
            onClick={() => setChutiModalMode('class_off')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <CalendarOff className="w-4 h-4 text-rose-600" />
            Class Off
          </button>

          <button
            type="button"
            onClick={() => setChutiModalMode('section_off')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <SplitSquareVertical className="w-4 h-4 text-rose-600" />
            Section Off
          </button>

          <button
            type="button"
            onClick={() => setChutiModalMode('dismissal')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            Period Dismissal
          </button>

          <button
            type="button"
            onClick={() => setMergeModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <Combine className="w-4 h-4 text-indigo-600" />
            Merge Class
          </button>

          <button
            type="button"
            onClick={() => setEarlyLeaveModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
            Early Leave Swap
          </button>
        </div>

        {/* Active Date Override Summary Strip & Base (Mul) Routine Notice */}
        <p className="mt-3 text-[11px] text-slate-500">
          Base (Mul) routine stays untouched — daily overrides, proxies &amp; absent marks apply only to {selectedDate} and auto-clear after the day passes.
        </p>

        {activeOverrideCount > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 bg-amber-50/80 border border-amber-200 rounded-xl px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-amber-950">Active on {selectedDate}:</span>
              {Object.keys(override.teacherOverrides).length > 0 && (
                <span className="font-medium">
                  {Object.keys(override.teacherOverrides).length} Teacher Mark(s) ·
                </span>
              )}
              {override.classesOff.map((cid) => (
                <span key={cid} className="font-medium">
                  Class {cid} Off ·
                </span>
              ))}
              {override.sectionsOff.map((sk) => (
                <span key={sk} className="font-medium">
                  {sk.replace('::', '-')} Off ·
                </span>
              ))}
              {override.dismissals.map((d) => (
                <span key={d.id} className="font-medium">
                  {d.classId}-{d.section} Chuti after P{d.dismissAfterPeriod} ·
                </span>
              ))}
              {override.merges.map((m) => (
                <span key={m.id} className="font-medium">
                  Merged ({m.label} → {m.governingTarget.classId}-{m.governingTarget.section}) ·
                </span>
              ))}
              {override.dateSwaps.length > 0 && (
                <span className="font-medium">{override.dateSwaps.length} Early Swap(s)</span>
              )}
            </div>

            <button
              type="button"
              onClick={onClearDateOverrides}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-[11px] font-semibold shrink-0"
            >
              Clear Day Overrides
            </button>
          </div>
        )}
      </section>

      {liveState.isSunday ? (
        <section className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <h2 className="font-display font-bold text-lg text-slate-900">
            Sunday — Weekly Holiday ({selectedDate})
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            No classes are scheduled on Sunday. Pick any weekday (Mon–Sat) above to manage daily proxies, dismissals, or merges.
          </p>
        </section>
      ) : (
        <>
          {/* RED & GREEN PROXY STATUS BOXES */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* RED BOXES: Uncovered Periods */}
            <div className="bg-white/95 rounded-2xl border border-rose-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-rose-600" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Uncovered Periods — Proxy Needed ({liveState.redBoxes.length})
                  </h2>
                </div>
                <span className="text-xs font-semibold text-rose-700">Red Queue</span>
              </div>

              {liveState.redBoxes.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                  Zero uncovered periods for {selectedDate} ({liveState.dayOfWeek}). Open &ldquo;Teacher List&rdquo; above if any teacher is Absent, On Duty, or Partially Unavailable.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {liveState.redBoxes.map((box) => {
                    const orig = teacherMap.get(box.originalTeacherId);
                    return (
                      <div
                        key={box.slotKey}
                        className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono-tabular font-bold text-sm text-rose-950">
                              Period {box.period} · {box.classId}-{box.section}
                            </span>
                            <span className="text-[11px] font-semibold text-rose-700">
                              {box.reason}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 mt-1">
                            {box.subject}
                            {box.room ? ` (${box.room})` : ''}
                            {box.mergedWithLabels?.length ? ` (+${box.mergedWithLabels.join(', ')})` : ''}
                          </p>
                          <p className="text-xs text-rose-800 mt-0.5">
                            Regular: {orig ? orig.name : 'Unassigned'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPickingProxyBox(box)}
                          className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
                        >
                          Assign Proxy Teacher
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* GREEN BOXES: Assigned Proxies */}
            <div className="bg-white/95 rounded-2xl border border-emerald-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Assigned Proxy Classes ({liveState.greenBoxes.length})
                  </h2>
                </div>
                {liveState.greenBoxes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsAppBox(null);
                      setWhatsAppGroupOpen(true);
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Staff Group Notice
                  </button>
                )}
              </div>

              {liveState.greenBoxes.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                  Assigned proxies will turn green here with one-tap WhatsApp HT appreciation messages.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {liveState.greenBoxes.map((box) => {
                    const orig = teacherMap.get(box.originalTeacherId);
                    const pxy = teacherMap.get(box.effectiveTeacherId);
                    return (
                      <div
                        key={box.slotKey}
                        className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono-tabular font-bold text-sm text-emerald-950">
                              Period {box.period} · {box.classId}-{box.section}
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-800">Covered</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 mt-1">
                            {box.subject}
                            {box.room ? ` (${box.room})` : ''} → Proxy: <strong>{pxy?.name || 'Teacher'}</strong>
                          </p>
                          <p className="text-xs text-emerald-800 mt-0.5">
                            In place of {orig?.shortName || orig?.name || 'N/A'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setWhatsAppBox(box);
                              setWhatsAppGroupOpen(true);
                            }}
                            className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() => setPickingProxyBox(box)}
                            className="min-h-[38px] px-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold hover:bg-emerald-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onUnassignProxy(box.slotKey)}
                            aria-label="Remove proxy assignment"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* LIVE TODAY'S TEACHER ROUTINE & WORKLOAD OVERVIEW */}
          <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                  Today&apos;s Routine & Live Workload ({liveState.dayOfWeek} · {liveState.maxDayPeriods} Periods · {selectedDate})
                </h2>
                <p className="text-xs text-slate-600">
                  Recalculates immediately on Absent, On Duty, Partial Unavailable, Class/Section Off, Dismissal, Merge, or Proxy updates.
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-slate-600">
                Active Staff: {liveState.teacherSummaries.length}
              </span>
            </div>

            {liveState.teacherSummaries.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No teachers configured yet. Open Menu → Teachers to add staff.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 pr-3">Teacher</th>
                      <th className="py-2.5 px-2 text-center">Load</th>
                      <th className="py-2.5 px-2">Status</th>
                      {Array.from({ length: Math.max(1, liveState.maxDayPeriods) }, (_, idx) => idx + 1).map((p) => (
                        <th key={p} className="py-2.5 px-1.5 text-center font-mono-tabular">
                          P{p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {liveState.teacherSummaries.map((sum) => {
                      const statusLabel =
                        sum.status === 'present'
                          ? 'Present'
                          : sum.status === 'absent'
                            ? 'Absent'
                            : sum.status === 'on_duty'
                              ? 'On Duty'
                              : sum.status === 'partial_unavailable'
                                ? 'Partial'
                                : 'Off Day';

                      const statusColor =
                        sum.status === 'present'
                          ? 'text-emerald-700'
                          : sum.status === 'absent'
                            ? 'text-rose-700 font-bold'
                            : sum.status === 'on_duty' || sum.status === 'partial_unavailable'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-400';

                      return (
                        <tr key={sum.teacher.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-slate-900">
                              {sum.teacher.shortName || sum.teacher.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {sum.teacher.role} · {sum.teacher.appointmentSubject || 'Primary'}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono-tabular font-bold text-slate-900">
                            {sum.workload}
                          </td>
                          <td className={`py-2.5 px-2 whitespace-nowrap ${statusColor}`}>
                            {statusLabel}
                          </td>
                          {sum.periodStrip.map((cell) => {
                            const bg =
                              cell.state === 'class'
                                ? 'bg-slate-100 text-slate-900 font-medium'
                                : cell.state === 'proxy'
                                  ? 'bg-emerald-100 text-emerald-900 font-bold'
                                  : cell.state === 'unavailable'
                                    ? 'bg-rose-50 text-rose-600'
                                    : cell.state === 'dismissed'
                                      ? 'bg-slate-50 text-slate-400'
                                      : 'text-slate-400';

                            return (
                              <td key={cell.period} className="py-1.5 px-1 text-center">
                                <div className={`px-1.5 py-1.5 rounded-lg font-mono-tabular text-[11px] ${bg}`}>
                                  {cell.label}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Modals */}
      <TeacherAttendanceModal
        isOpen={teacherModalOpen}
        onClose={() => setTeacherModalOpen(false)}
        date={selectedDate}
        liveState={liveState}
        profile={profile}
        override={override}
        onUpdateTeacherOverride={onUpdateTeacherOverride}
      />

      <ChutiControlModal
        mode={chutiModalMode}
        onClose={() => setChutiModalMode(null)}
        profile={profile}
        liveState={liveState}
        override={override}
        onToggleClassOff={onToggleClassOff}
        onToggleSectionOff={onToggleSectionOff}
        onSetDismissal={onSetDismissal}
      />

      <MergeClassModal
        isOpen={mergeModalOpen}
        onClose={() => setMergeModalOpen(false)}
        profile={profile}
        teachers={teachers}
        liveState={liveState}
        override={override}
        onAddMerge={onAddMerge}
        onRemoveMerge={onRemoveMerge}
      />

      <EarlyLeaveSwapModal
        isOpen={earlyLeaveModalOpen}
        onClose={() => setEarlyLeaveModalOpen(false)}
        liveState={liveState}
        teachers={teachers}
        override={override}
        onApplyDateSwap={onApplyDateSwap}
        onRemoveDateSwap={onRemoveDateSwap}
      />

      <ProxyPickerModal
        box={pickingProxyBox}
        onClose={() => setPickingProxyBox(null)}
        liveState={liveState}
        subjects={subjects}
        teachers={teachers}
        onAssignProxy={onAssignProxy}
      />

      <WhatsAppGeneratorModal
        isOpen={whatsAppGroupOpen}
        onClose={() => setWhatsAppGroupOpen(false)}
        box={whatsAppBox}
        liveState={liveState}
        teachers={teachers}
        profile={profile}
      />
    </div>
  );
};
