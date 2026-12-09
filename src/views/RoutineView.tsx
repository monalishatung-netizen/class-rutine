import React, { useMemo, useState } from 'react';
import {
  Wand2,
  Scale,
  ArrowRightLeft,
  Lock,
  Unlock,
  AlertTriangle,
  AlertCircle,
  Check,
  X,
  Plus,
  Trash2,
  PenTool,
  Sparkles,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  RoutineEntry,
  RoutineSlot,
  SchoolProfile,
  SubjectItem,
  Teacher,
} from '../types/school';
import {
  autoBalanceRoutine,
  computeClassSubjectDistribution,
  computeTeacherWeeklySummary,
  createBlankRoutineSlots,
  detectRoutineConflicts,
  findQuickFixTeachers,
  generateAutoRoutine,
  getConfiguredQuotasForTarget,
  getJointStreamsForHSSubject,
  getManualSubjectGuidance,
  getManualTeacherGuidance,
  isValidJointBooking,
  makeSlotId,
  wouldCreateThreeConsecutive,
} from '../engine/routineEngine';
import {
  computeLiveDailyState,
  findEarlyLeaveSwapOptions,
} from '../engine/dailyEngine';
import { getMaxPeriodsForDay, getPeriodsForClassDay } from '../data/defaults';

interface RoutineViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  subjects: SubjectItem[];
  slots: RoutineSlot[];
  onReplaceSlots: (nextSlots: RoutineSlot[]) => void;
  onUpdateSlot: (slot: RoutineSlot) => void;
}

type RoutineSubTab =
  | 'class_grid'
  | 'teacher_grid'
  | 'early_leave'
  | 'conflicts_balance';

export const RoutineView: React.FC<RoutineViewProps> = ({
  profile,
  teachers,
  subjects,
  slots,
  onReplaceSlots,
  onUpdateSlot,
}) => {
  const enabledClasses = profile.classes.filter((c) => c.enabled);
  const activeTeachers = teachers.filter((t) => t.active);

  const [subTab, setSubTab] = useState<RoutineSubTab>('class_grid');
  const [selectedClassId, setSelectedClassId] = useState(enabledClasses[0]?.id || 'V');
  const [selectedSection, setSelectedSection] = useState(
    enabledClasses[0]?.sectionNames[0] || 'A'
  );
  const [selectedTeacherId, setSelectedTeacherId] = useState(activeTeachers[0]?.id || '');
  const [earlySwapDay, setEarlySwapDay] = useState<DayOfWeek>('Mon');

  // Swap Mode state
  const [swapMode, setSwapMode] = useState(false);
  const [swapFirstSlotId, setSwapFirstSlotId] = useState<string | null>(null);
  const [swapWarningConfirm, setSwapWarningConfirm] = useState<{
    slotAId: string;
    slotBId: string;
    alerts: string[];
  } | null>(null);

  // Pre-generation / Blank Manual lock prompt modal
  const [lockPromptMode, setLockPromptMode] = useState<'auto' | 'manual_blank' | null>(null);

  // Class-Wise Guided Manual/Edit Slot Modal
  const [editingSlot, setEditingSlot] = useState<RoutineSlot | null>(null);
  const [activeTrackIdx, setActiveTrackIdx] = useState(0);
  const [syncJointStreams, setSyncJointStreams] = useState(true);
  const [pendingConsecOverride, setPendingConsecOverride] = useState<{
    slot: RoutineSlot;
    messages: string[];
    isHardBlocked: boolean;
  } | null>(null);

  // Teacher-Wise Quick Manual Assignment Modal (when clicking a Free cell in Teacher-Wise Grid)
  const [teacherAssignTarget, setTeacherAssignTarget] = useState<{
    teacherId: string;
    day: DayOfWeek;
    period: number;
    classId: string;
    section: string;
    subject: string;
  } | null>(null);

  // Status feedback banner
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const slotMap = useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots]);

  const conflicts = useMemo(
    () => detectRoutineConflicts(profile, teachers, slots),
    [profile, teachers, slots]
  );

  const weeklySummary = useMemo(
    () => computeTeacherWeeklySummary(activeTeachers, slots, profile),
    [activeTeachers, slots, profile]
  );

  const classDistribution = useMemo(
    () => computeClassSubjectDistribution(profile, slots),
    [profile, slots]
  );

  const lockedCount = useMemo(() => slots.filter((s) => s.locked).length, [slots]);

  const activeCls =
    enabledClasses.find((c) => c.id === selectedClassId) || enabledClasses[0];
  const validSection =
    activeCls?.sectionNames.includes(selectedSection)
      ? selectedSection
      : activeCls?.sectionNames[0] || 'A';

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleRequestGenerate = () => {
    if (lockedCount > 0) {
      setLockPromptMode('auto');
    } else {
      const next = generateAutoRoutine(profile, teachers, subjects, slots, false);
      onReplaceSlots(next);
      notify('Generated balanced weekly Auto Routine.');
    }
  };

  const handleRequestManualBlank = () => {
    if (lockedCount > 0) {
      setLockPromptMode('manual_blank');
    } else {
      const blank = createBlankRoutineSlots(profile, slots, false);
      onReplaceSlots(blank);
      setSubTab('class_grid');
      notify('Started fresh blank Manual Routine grid. Tap any period cell to assign.');
    }
  };

  const handleConfirmLockAction = (keepLocks: boolean) => {
    if (lockPromptMode === 'auto') {
      const next = generateAutoRoutine(profile, teachers, subjects, slots, keepLocks);
      onReplaceSlots(next);
      notify(
        keepLocks
          ? `Generated Auto Routine while keeping ${lockedCount} locked slot(s).`
          : 'Unlocked all slots and generated a fresh Auto Routine.'
      );
    } else if (lockPromptMode === 'manual_blank') {
      const blank = createBlankRoutineSlots(profile, slots, keepLocks);
      onReplaceSlots(blank);
      setSubTab('class_grid');
      notify(
        keepLocks
          ? `Cleared unlocked slots for Manual Routine (kept ${lockedCount} locked slot(s)).`
          : 'Cleared all slots for a fresh Manual Routine from scratch.'
      );
    }
    setLockPromptMode(null);
  };

  const handleAutoBalance = () => {
    const { updatedSlots, improvements } = autoBalanceRoutine(
      profile,
      teachers,
      subjects,
      slots
    );
    onReplaceSlots(updatedSlots);
    notify(
      improvements > 0
        ? `Auto-balance completed: smoothed ${improvements} workload assignment(s).`
        : 'Workloads are already as balanced as constraints permit.'
    );
  };

  const handleToggleLock = (
    slotId: string,
    day: DayOfWeek,
    classId: string,
    section: string,
    period: number
  ) => {
    const existing = slotMap.get(slotId) || {
      id: slotId,
      day,
      classId,
      section,
      period,
      entries: [],
      locked: false,
    };
    onUpdateSlot({ ...existing, locked: !existing.locked });
  };

  const executeSwap = (slotAId: string, slotBId: string) => {
    const slotA = slotMap.get(slotAId);
    const slotB = slotMap.get(slotBId);
    if (!slotA || !slotB) return;

    const updated = slots.map((s) => {
      if (s.id === slotAId) return { ...s, entries: slotB.entries.map((e) => ({ ...e })) };
      if (s.id === slotBId) return { ...s, entries: slotA.entries.map((e) => ({ ...e })) };
      return s;
    });

    onReplaceSlots(updated);
    setSwapFirstSlotId(null);
    setSwapMode(false);
    setSwapWarningConfirm(null);
    notify('Swapped two periods cleanly.');
  };

  const handleSlotClickForSwapOrEdit = (
    day: DayOfWeek,
    classId: string,
    section: string,
    period: number,
    preferredTeacherId?: string
  ) => {
    const id = makeSlotId(day, classId, section, period);
    const slot = slotMap.get(id) || {
      id,
      day,
      classId,
      section,
      period,
      entries: [],
      locked: false,
    };

    if (!swapMode) {
      const targetQuotas = getConfiguredQuotasForTarget(profile, classId, section);
      const defaultSub = targetQuotas[0]?.subject || subjects[0]?.name || 'Bengali';
      const preferredIdx = preferredTeacherId
        ? slot.entries.findIndex((e) => e.teacherId === preferredTeacherId)
        : -1;
      setActiveTrackIdx(preferredIdx >= 0 ? preferredIdx : 0);
      setSyncJointStreams(true);
      setPendingConsecOverride(null);
      setEditingSlot({
        ...slot,
        entries:
          slot.entries.length > 0
            ? slot.entries.map((e) => ({ ...e }))
            : [{ subject: defaultSub, teacherId: '' }],
      });
      return;
    }

    if (!swapFirstSlotId) {
      setSwapFirstSlotId(id);
      return;
    }

    if (swapFirstSlotId === id) {
      setSwapFirstSlotId(null);
      return;
    }

    const first = slotMap.get(swapFirstSlotId);
    if (!first) {
      setSwapFirstSlotId(null);
      return;
    }

    const simulated = slots.map((s) => {
      if (s.id === first.id) return { ...s, entries: slot.entries };
      if (s.id === slot.id) return { ...s, entries: first.entries };
      return s;
    });
    const nextConflicts = detectRoutineConflicts(profile, teachers, simulated).filter(
      (c) => c.affectedSlotIds.includes(first.id) || c.affectedSlotIds.includes(slot.id)
    );

    if (nextConflicts.length > 0) {
      setSwapWarningConfirm({
        slotAId: first.id,
        slotBId: slot.id,
        alerts: nextConflicts.map((c) => c.message),
      });
    } else {
      executeSwap(first.id, slot.id);
    }
  };

  const validateSlotBeforeSave = (
    candidateSlot: RoutineSlot
  ): { hardErrors: string[]; softWarnings: string[] } => {
    const hardErrors: string[] = [];
    const softWarnings: string[] = [];
    const seenTeachersInSlot = new Set<string>();
    const seenRoomsInSlot = new Map<string, string>();

    for (const entry of candidateSlot.entries) {
      const trimmedRoom = (entry.room || '').trim();
      if (candidateSlot.entries.length > 1 && trimmedRoom) {
        const roomKey = trimmedRoom.toLowerCase();
        if (seenRoomsInSlot.has(roomKey)) {
          hardErrors.push(
            `Parallel subjects must use separate rooms (duplicate room "${trimmedRoom}" in ${seenRoomsInSlot.get(roomKey)} & ${entry.subject}).`
          );
        } else {
          seenRoomsInSlot.set(roomKey, entry.subject);
        }
      }

      if (!entry.teacherId) continue;
      const teacher = teacherMap.get(entry.teacherId);
      if (!teacher) continue;

      if (seenTeachersInSlot.has(entry.teacherId)) {
        hardErrors.push(
          `${teacher.name} cannot be assigned to two simultaneous parallel subjects in Period ${candidateSlot.period}. Pick a separate teacher.`
        );
      } else {
        seenTeachersInSlot.add(entry.teacherId);
      }

      if (!teacher.workingDays.includes(candidateSlot.day)) {
        softWarnings.push(
          `${teacher.name} (${teacher.role}) does not attend on ${candidateSlot.day}.`
        );
      }

      const samePeriodOtherSlots = slots.filter(
        (s) =>
          s.id !== candidateSlot.id &&
          s.day === candidateSlot.day &&
          s.period === candidateSlot.period &&
          s.entries.some((e) => e.teacherId === entry.teacherId)
      );

      if (samePeriodOtherSlots.length > 0) {
        const isJointValid =
          syncJointStreams &&
          candidateSlot.entries.length <= 1 &&
          getJointStreamsForHSSubject(
            profile,
            candidateSlot.classId,
            candidateSlot.section,
            entry.subject
          ).isJoint &&
          samePeriodOtherSlots.every((s) => s.classId === candidateSlot.classId);

        const existingValid =
          candidateSlot.entries.length <= 1 &&
          isValidJointBooking([candidateSlot, ...samePeriodOtherSlots], entry.teacherId, profile);

        if (!isJointValid && !existingValid) {
          hardErrors.push(
            `Simultaneous double-booking blocked: ${teacher.name} is already assigned to ${samePeriodOtherSlots
              .map((s) => `${s.classId}-${s.section}`)
              .join(', ')} on ${candidateSlot.day} P${candidateSlot.period}.`
          );
        }
      }

      const dayPeriods = Array.from(
        new Set(
          slots
            .filter(
              (s) =>
                s.id !== candidateSlot.id &&
                s.day === candidateSlot.day &&
                s.entries.some((e) => e.teacherId === entry.teacherId)
            )
            .map((s) => s.period)
        )
      );

      if (wouldCreateThreeConsecutive(dayPeriods, candidateSlot.period)) {
        softWarnings.push(
          `${teacher.name} will have 3 consecutive periods on ${candidateSlot.day} around Period ${candidateSlot.period}.`
        );
      }
    }
    return { hardErrors, softWarnings };
  };

  const handleSaveEditedSlot = (forceOverride = false) => {
    if (!editingSlot) return;

    const targetLimit = getPeriodsForClassDay(
      profile,
      editingSlot.classId,
      editingSlot.day,
      editingSlot.section
    );
    if (editingSlot.period > targetLimit) {
      notify(
        `Blocked: Class ${editingSlot.classId}-${editingSlot.section} only has ${targetLimit} period(s) on ${editingSlot.day}.`
      );
      return;
    }

    const sanitizedSlot: RoutineSlot = {
      ...editingSlot,
      entries: editingSlot.entries.map((e) => ({
        subject: e.subject,
        teacherId: e.teacherId,
        ...(e.room?.trim() ? { room: e.room.trim() } : {}),
      })),
    };

    const { hardErrors, softWarnings } = validateSlotBeforeSave(sanitizedSlot);
    if (hardErrors.length > 0) {
      setPendingConsecOverride({
        slot: sanitizedSlot,
        messages: [...hardErrors, ...softWarnings],
        isHardBlocked: true,
      });
      return;
    }

    if (!forceOverride && softWarnings.length > 0) {
      setPendingConsecOverride({
        slot: sanitizedSlot,
        messages: softWarnings,
        isHardBlocked: false,
      });
      return;
    }

    const primaryEntry = sanitizedSlot.entries[0];
    const jointInfo =
      syncJointStreams && primaryEntry && sanitizedSlot.entries.length === 1
        ? getJointStreamsForHSSubject(
            profile,
            sanitizedSlot.classId,
            sanitizedSlot.section,
            primaryEntry.subject
          )
        : { isJoint: false, jointStreams: [], tag: '' };

    const activeJointStreams = jointInfo.jointStreams.filter(
      (stream) =>
        getPeriodsForClassDay(profile, sanitizedSlot.classId, sanitizedSlot.day, stream) >=
        sanitizedSlot.period
    );

    if (jointInfo.isJoint && sanitizedSlot.entries.length === 1 && activeJointStreams.length > 0) {
      const nextMap = new Map(slots.map((s) => [s.id, s]));
      for (const stream of activeJointStreams) {
        const targetId = makeSlotId(
          sanitizedSlot.day,
          sanitizedSlot.classId,
          stream,
          sanitizedSlot.period
        );
        const existingTarget = nextMap.get(targetId);
        nextMap.set(targetId, {
          id: targetId,
          day: sanitizedSlot.day,
          classId: sanitizedSlot.classId,
          section: stream,
          period: sanitizedSlot.period,
          entries: [{ ...primaryEntry }],
          locked:
            stream === sanitizedSlot.section
              ? sanitizedSlot.locked
              : existingTarget?.locked || sanitizedSlot.locked,
        });
      }
      onReplaceSlots(Array.from(nextMap.values()));
      notify(
        `Saved & synced ${primaryEntry.subject} across ${activeJointStreams.join(', ')}.`
      );
    } else {
      onUpdateSlot(sanitizedSlot);
      notify('Saved routine slot.');
    }

    setPendingConsecOverride(null);
    setEditingSlot(null);
  };

  const handleClearEditedSlot = () => {
    if (!editingSlot) return;
    onUpdateSlot({ ...editingSlot, entries: [] });
    setPendingConsecOverride(null);
    setEditingSlot(null);
    notify('Cleared slot to unassigned.');
  };

  const handleQuickFixConflict = (slotId: string, teacherIdToFix: string, newTeacherId: string) => {
    const slot = slotMap.get(slotId);
    if (!slot) return;
    const nextSlot: RoutineSlot = {
      ...slot,
      entries: slot.entries.map((e) =>
        e.teacherId === teacherIdToFix ? { ...e, teacherId: newTeacherId } : e
      ),
    };
    onUpdateSlot(nextSlot);
    notify('Applied quick fix reassignment.');
  };

  // Guided suggestions for currently open Class-Wise Slot Editor
  const guidedSubjects = useMemo(() => {
    if (!editingSlot) return [];
    return getManualSubjectGuidance(editingSlot, profile, subjects, slots);
  }, [editingSlot, profile, subjects, slots]);

  const activeEditSubject =
    editingSlot?.entries[activeTrackIdx]?.subject || subjects[0]?.name || 'Bengali';

  const guidedTeachers = useMemo(() => {
    if (!editingSlot) return [];
    const otherParallelTeacherIds = new Set(
      editingSlot.entries
        .filter((_, idx) => idx !== activeTrackIdx)
        .map((e) => e.teacherId)
        .filter(Boolean)
    );
    return getManualTeacherGuidance(
      editingSlot,
      activeEditSubject,
      profile,
      teachers,
      slots,
      subjects,
      otherParallelTeacherIds
    );
  }, [editingSlot, activeEditSubject, activeTrackIdx, profile, teachers, slots, subjects]);

  return (
    <div className="space-y-5">
      {/* Header & Engine Action Bar */}
      <div className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
              Routine Management (Manual & Auto)
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Build a Manual Routine slot-by-slot (Class-wise or Teacher-wise) with live rule guidance, or run Auto-Generation & Auto-Balance.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRequestManualBlank}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2"
            >
              <PenTool className="w-4 h-4" />
              Manual Routine (Blank)
            </button>

            <button
              type="button"
              onClick={handleRequestGenerate}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2"
            >
              <Wand2 className="w-4 h-4" />
              Auto Routine
            </button>

            <button
              type="button"
              onClick={handleAutoBalance}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <Scale className="w-4 h-4" />
              Auto-Balance
            </button>

            <button
              type="button"
              onClick={() => {
                setSwapMode((v) => !v);
                setSwapFirstSlotId(null);
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
                swapMode
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <ArrowRightLeft className="w-4 h-4" />
              {swapMode ? 'Cancel Swap' : 'Two-Period Swap'}
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            {statusMessage}
          </div>
        )}

        {swapMode && (
          <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950">
            {swapFirstSlotId
              ? 'Step 2: Tap a second period cell to swap with the selected slot.'
              : 'Swap Mode Active — Step 1: Tap the first period cell you want to swap.'}
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl w-fit">
          {(
            [
              { id: 'class_grid', label: 'Class-Wise Manual / Edit' },
              { id: 'teacher_grid', label: 'Teacher-Wise Manual / Edit' },
              { id: 'early_leave', label: 'Early Leave Swap Helper' },
              {
                id: 'conflicts_balance',
                label: `Conflicts (${conflicts.length}) & Workload`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-TAB 1: CLASS-WISE GRID */}
      {subTab === 'class_grid' && activeCls && (
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={activeCls.id}
                onChange={(e) => {
                  const next = enabledClasses.find((c) => c.id === e.target.value);
                  setSelectedClassId(e.target.value);
                  if (next) setSelectedSection(next.sectionNames[0]);
                }}
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {enabledClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
                {activeCls.sectionNames.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSelectedSection(sec)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      validSection === sec ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {activeCls.isHigherSecondary ? sec : `Sec ${sec}`}
                  </button>
                ))}
              </div>
            </div>

            <span className="text-xs text-slate-500">
              Tap any cell for guided Manual placement · Lock (🔒) keeps slot across regenerations
              {activeCls.isHigherSecondary
                ? ' · Stream-wise & joint XI–XII classes synced automatically'
                : ''}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2 px-2 text-left w-16">Day</th>
                  {Array.from({ length: profile.periodsPerDay }, (_, idx) => idx + 1).map((p) => {
                    const timing = profile.periodTimings[p - 1];
                    return (
                      <th key={p} className="py-2 px-1.5 text-center font-mono-tabular">
                        <div>P{p}</div>
                        {timing && (
                          <div className="text-[10px] font-normal text-slate-400">
                            {timing.startTime}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {DAYS_OF_WEEK.map((day) => {
                  const dayLimit = getPeriodsForClassDay(
                    profile,
                    activeCls.id,
                    day,
                    validSection
                  );
                  return (
                    <tr key={day}>
                      <td className="py-2 px-2 font-bold text-slate-900">
                        <div>{day}</div>
                        {dayLimit < profile.periodsPerDay && (
                          <div className="text-[10px] font-medium text-amber-700 font-mono-tabular">
                            {dayLimit}p max
                          </div>
                        )}
                      </td>
                      {Array.from({ length: profile.periodsPerDay }, (_, idx) => idx + 1).map(
                        (period) => {
                          const slotId = makeSlotId(day, activeCls.id, validSection, period);
                          const slot = slotMap.get(slotId);
                          const isOverLimit = period > dayLimit;

                          if (isOverLimit) {
                            const hasStaleEntries = Boolean(slot && slot.entries.length > 0);
                            return (
                              <td key={period} className="p-1 align-top">
                                {hasStaleEntries && slot ? (
                                  <div className="rounded-xl border border-rose-300 bg-rose-50 p-2 min-h-[72px] flex flex-col justify-between gap-1">
                                    <div className="text-[10px] font-bold text-rose-800">
                                      Over Limit (Max {dayLimit}p)
                                    </div>
                                    <div className="text-[11px] text-rose-950 truncate">
                                      {slot.entries.map((e) => e.subject).join(' / ')}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateSlot({ ...slot, entries: [], locked: false })
                                      }
                                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold"
                                    >
                                      Clear
                                    </button>
                                  </div>
                                ) : (
                                  <div className="rounded-xl border border-slate-200/70 bg-slate-100/70 p-2 min-h-[72px] flex flex-col items-center justify-center text-center text-slate-400">
                                    <span className="text-[11px] font-semibold">Half-Day Off</span>
                                    <span className="text-[10px] font-mono-tabular">
                                      Max {dayLimit}p
                                    </span>
                                  </div>
                                )}
                              </td>
                            );
                          }

                          const isSwapSource = swapFirstSlotId === slotId;
                          const slotConflict = conflicts.find((c) =>
                            c.affectedSlotIds.includes(slotId)
                          );
                          const hasTeacher = slot?.entries.some((e) => Boolean(e.teacherId));

                          return (
                            <td key={period} className="p-1 align-top">
                              <div
                                className={`relative rounded-xl border p-2 min-h-[72px] flex flex-col justify-between transition ${
                                  isSwapSource
                                    ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400'
                                    : slotConflict?.severity === 'error'
                                      ? 'border-rose-400 bg-rose-50'
                                      : slotConflict?.severity === 'warning'
                                        ? 'border-amber-300 bg-amber-50/50'
                                        : slot?.locked
                                          ? 'border-indigo-300 bg-indigo-50/40'
                                          : !hasTeacher
                                            ? 'border-dashed border-slate-300 bg-slate-50/60 hover:border-indigo-400'
                                            : 'border-slate-200 bg-white hover:border-slate-400'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSlotClickForSwapOrEdit(
                                      day,
                                      activeCls.id,
                                      validSection,
                                      period
                                    )
                                  }
                                  className="text-left w-full flex-1 space-y-1 pr-4"
                                >
                                  {!slot || slot.entries.length === 0 ? (
                                    <span className="text-slate-400 text-[11px] font-medium">
                                      + Assign
                                    </span>
                                  ) : (
                                    slot.entries.map((entry, idx) => {
                                      const t = teacherMap.get(entry.teacherId);
                                      return (
                                        <div
                                          key={idx}
                                          className={idx > 0 ? 'pt-1 border-t border-slate-200' : ''}
                                        >
                                          <div className="font-semibold text-slate-900 leading-tight truncate">
                                            {entry.subject}
                                          </div>
                                          <div
                                            className={`text-[11px] truncate ${
                                              t ? 'text-slate-600' : 'text-rose-600 font-semibold'
                                            }`}
                                          >
                                            {t ? t.shortName || t.name : 'Pick Teacher'}
                                            {entry.room ? ` · ${entry.room}` : ''}
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleLock(
                                      slotId,
                                      day,
                                      activeCls.id,
                                      validSection,
                                      period
                                    );
                                  }}
                                  aria-label={slot?.locked ? 'Unlock slot' : 'Lock slot'}
                                  className={`absolute top-1.5 right-1.5 p-1 rounded-md ${
                                    slot?.locked
                                      ? 'text-indigo-700 bg-indigo-100'
                                      : 'text-slate-300 hover:text-slate-600'
                                  }`}
                                >
                                  {slot?.locked ? (
                                    <Lock className="w-3 h-3" />
                                  ) : (
                                    <Unlock className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </td>
                          );
                        }
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-TAB 2: TEACHER-WISE GRID (FULLY CLICKABLE FOR BOTH ASSIGNED & FREE CELLS) */}
      {subTab === 'teacher_grid' && (
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold min-w-[240px]"
            >
              {activeTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.role} · {weeklySummary[t.id]?.weekly || 0}p/wk)
                </option>
              ))}
            </select>

            <span className="text-xs text-slate-500">
              Tap any Free or Assigned cell to manually schedule or edit · Off Days strictly enforced
            </span>
          </div>

          {(() => {
            const currentTeacher = teacherMap.get(selectedTeacherId);
            if (!currentTeacher) return null;

            return (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2 px-2 text-left w-16">Day</th>
                      {Array.from({ length: profile.periodsPerDay }, (_, idx) => idx + 1).map(
                        (p) => (
                          <th key={p} className="py-2 px-1.5 text-center font-mono-tabular">
                            P{p}
                          </th>
                        )
                      )}
                      <th className="py-2 px-2 text-center">Day Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {DAYS_OF_WEEK.map((day) => {
                      const works = currentTeacher.workingDays.includes(day);
                      const maxDayP = getMaxPeriodsForDay(profile, day);
                      let dayTotal = 0;

                      return (
                        <tr key={day} className={!works ? 'bg-slate-50/80' : ''}>
                          <td className="py-2.5 px-2 font-bold text-slate-900">
                            <div>{day}</div>
                            {maxDayP < profile.periodsPerDay && (
                              <div className="text-[10px] font-medium text-amber-700 font-mono-tabular">
                                {maxDayP}p max
                              </div>
                            )}
                          </td>
                          {Array.from({ length: profile.periodsPerDay }, (_, idx) => idx + 1).map(
                            (p) => {
                              if (!works) {
                                return (
                                  <td key={p} className="p-1 text-center text-slate-400">
                                    Off Day
                                  </td>
                                );
                              }
                              const matchedSlots = slots.filter(
                                (s) =>
                                  s.day === day &&
                                  s.period === p &&
                                  s.entries.some((e) => e.teacherId === currentTeacher.id)
                              );

                              if (matchedSlots.length === 0 && p > maxDayP) {
                                return (
                                  <td key={p} className="p-1 text-center">
                                    <div className="w-full min-h-[60px] rounded-xl border border-slate-200/70 bg-slate-100/70 flex items-center justify-center text-[11px] font-medium text-slate-400">
                                      Half-Day Off
                                    </div>
                                  </td>
                                );
                              }

                              if (matchedSlots.length > 0) dayTotal += 1;

                              const validJointGroup =
                                matchedSlots.length > 1 &&
                                isValidJointBooking(matchedSlots, currentTeacher.id, profile);

                              return (
                                <td key={p} className="p-1">
                                  {matchedSlots.length === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const activeClassOpt =
                                          enabledClasses.find((c) =>
                                            c.sectionNames.some(
                                              (sec) =>
                                                getPeriodsForClassDay(profile, c.id, day, sec) >= p
                                            )
                                          ) || enabledClasses[0];
                                        const defaultSec =
                                          activeClassOpt?.sectionNames.find(
                                            (sec) =>
                                              getPeriodsForClassDay(
                                                profile,
                                                activeClassOpt.id,
                                                day,
                                                sec
                                              ) >= p
                                          ) ||
                                          activeClassOpt?.sectionNames[0] ||
                                          'A';
                                        const configuredQuotas = activeClassOpt
                                          ? getConfiguredQuotasForTarget(
                                              profile,
                                              activeClassOpt.id,
                                              defaultSec
                                            )
                                          : [];
                                        const defaultSub =
                                          configuredQuotas.find(
                                            (q) =>
                                              q.subject === currentTeacher.appointmentSubject ||
                                              currentTeacher.preferredSubjects.includes(q.subject)
                                          )?.subject ||
                                          configuredQuotas[0]?.subject ||
                                          currentTeacher.appointmentSubject ||
                                          subjects[0]?.name ||
                                          'Bengali';
                                        setTeacherAssignTarget({
                                          teacherId: currentTeacher.id,
                                          day,
                                          period: p,
                                          classId: activeClassOpt?.id || 'V',
                                          section: defaultSec,
                                          subject: defaultSub,
                                        });
                                      }}
                                      className="w-full min-h-[60px] rounded-xl border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/30 flex items-center justify-center text-slate-400 hover:text-indigo-700 font-medium transition"
                                    >
                                      + Assign
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSlotClickForSwapOrEdit(
                                          day,
                                          matchedSlots[0].classId,
                                          matchedSlots[0].section,
                                          p,
                                          currentTeacher.id
                                        )
                                      }
                                      className={`w-full min-h-[60px] rounded-xl border p-2 text-left transition ${
                                        matchedSlots.length > 1 && !validJointGroup
                                          ? 'bg-rose-50 border-rose-400'
                                          : 'bg-indigo-50/50 border-indigo-200 hover:border-indigo-400'
                                      }`}
                                    >
                                      {validJointGroup ? (
                                        <div>
                                          <div className="font-bold text-slate-900 font-mono-tabular leading-tight">
                                            {matchedSlots[0].classId} (
                                            {matchedSlots
                                              .map((ms) =>
                                                ms.section === 'Bio-Science'
                                                  ? 'Bio'
                                                  : ms.section.slice(0, 3)
                                              )
                                              .join('+')}
                                            )
                                          </div>
                                          <div className="text-[11px] text-indigo-800 font-semibold truncate">
                                            {(() => {
                                              const ent = matchedSlots[0].entries.find(
                                                (e) => e.teacherId === currentTeacher.id
                                              );
                                              return ent
                                                ? `${ent.subject}${ent.room ? ` · ${ent.room}` : ''}`
                                                : '';
                                            })()}
                                          </div>
                                        </div>
                                      ) : (
                                        matchedSlots.map((ms) => {
                                          const ent = ms.entries.find(
                                            (e) => e.teacherId === currentTeacher.id
                                          );
                                          return (
                                            <div key={ms.id}>
                                              <div className="font-bold text-slate-900 font-mono-tabular">
                                                {ms.classId}-{ms.section}
                                                {ent?.room ? ` · ${ent.room}` : ''}
                                              </div>
                                              <div className="text-[11px] text-slate-700 truncate">
                                                {ent?.subject}
                                              </div>
                                            </div>
                                          );
                                        })
                                      )}
                                    </button>
                                  )}
                                </td>
                              );
                            }
                          )}
                          <td className="py-2 px-2 text-center font-mono-tabular font-bold text-slate-900">
                            {dayTotal}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      )}

      {/* SUB-TAB 3: CONFLICTS & WORKLOAD DISTRIBUTION */}
      {subTab === 'conflicts_balance' && (
        <div className="space-y-5">
          <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <h2 className="font-display font-bold text-base text-slate-900">
              Conflict Alerts & Quick Fix Suggestions ({conflicts.length})
            </h2>

            {conflicts.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <Check className="w-4 h-4" />
                Zero conflicts detected! No double-bookings, working-day violations, or 3-consecutive-period alerts.
              </div>
            ) : (
              <div className="space-y-2.5">
                {conflicts.map((c) => {
                  const firstSlot = slotMap.get(c.affectedSlotIds[0]);
                  const subjectName =
                    firstSlot?.entries.find((e) => e.teacherId === c.teacherId)?.subject ||
                    firstSlot?.entries[0]?.subject ||
                    'Bengali';
                  const quickFixCandidates = firstSlot
                    ? findQuickFixTeachers(
                        firstSlot,
                        subjectName,
                        teachers,
                        slots,
                        profile,
                        subjects
                      ).slice(0, 3)
                    : [];

                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl border space-y-2 ${
                        c.severity === 'error'
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {c.severity === 'error' ? (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1">
                          <p className="text-xs font-bold">{c.message}</p>
                          {c.suggestion && <p className="text-xs opacity-85">{c.suggestion}</p>}
                        </div>
                      </div>

                      {firstSlot && quickFixCandidates.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold">Quick Fix Reassign:</span>
                          {quickFixCandidates.map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() =>
                                handleQuickFixConflict(firstSlot.id, c.teacherId, cand.id)
                              }
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-indigo-500 text-xs font-semibold text-slate-900"
                            >
                              {cand.shortName || cand.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <h2 className="font-display font-bold text-base text-slate-900">
              Weekly Workload Equalization Overview
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3">Teacher</th>
                    {DAYS_OF_WEEK.map((d) => (
                      <th key={d} className="py-2 px-2 text-center font-mono-tabular">
                        {d}
                      </th>
                    ))}
                    <th className="py-2 px-2 text-center">Weekly</th>
                    <th className="py-2 px-2 text-center">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeTeachers.map((t) => {
                    const sum = weeklySummary[t.id];
                    return (
                      <tr key={t.id}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">
                          {t.name}{' '}
                          <span className="text-slate-500 font-normal">({t.role})</span>
                        </td>
                        {DAYS_OF_WEEK.map((d) => (
                          <td key={d} className="py-2 px-2 text-center font-mono-tabular">
                            {t.workingDays.includes(d) ? sum?.byDay[d] || 0 : '—'}
                          </td>
                        ))}
                        <td className="py-2 px-2 text-center font-mono-tabular font-bold text-indigo-700">
                          {sum?.weekly || 0}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-tabular text-slate-500">
                          {t.maxWeeklyPeriods}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Class & Stream Subject Distribution Check
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Compares scheduled weekly periods in the current routine against your configured Class & HS Stream quotas (scheduled / target).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {classDistribution.map((row) => (
                <div
                  key={`${row.classId}_${row.section}`}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="font-display font-bold text-xs text-slate-900">
                    Class {row.classId} ·{' '}
                    {row.classId === 'XI' || row.classId === 'XII'
                      ? `${row.section} Stream`
                      : `Section ${row.section}`}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                    {row.items.map((item) => {
                      const diff = item.scheduled - item.target;
                      const colorClass =
                        diff === 0
                          ? 'text-emerald-700 font-semibold'
                          : Math.abs(diff) === 1
                            ? 'text-amber-700 font-semibold'
                            : 'text-rose-700 font-bold';
                      return (
                        <span key={item.subject} className="text-slate-700">
                          {item.subject}:{' '}
                          <span className={`font-mono-tabular ${colorClass}`}>
                            {item.scheduled}/{item.target}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 4: EARLY LEAVE / CONTINUOUS CLASS SWAP HELPER */}
      {subTab === 'early_leave' && (() => {
        const weekdayRefDates: Record<DayOfWeek, string> = {
          Mon: '2026-11-30',
          Tue: '2026-12-01',
          Wed: '2026-12-02',
          Thu: '2026-12-03',
          Fri: '2026-12-04',
          Sat: '2026-12-05',
        };
        const targetDate = weekdayRefDates[earlySwapDay];
        const simDaily = computeLiveDailyState(targetDate, profile, teachers, slots, undefined);
        const depSummary = simDaily.teacherSummaries.find(
          (s) => s.teacher.id === selectedTeacherId
        );
        const swapOptions = selectedTeacherId
          ? findEarlyLeaveSwapOptions(selectedTeacherId, simDaily, teachers)
          : [];

        return (
          <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Early Leave / Continuous Class Swap Helper (Base Routine)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Consolidate a teacher&apos;s classes consecutively earlier on a weekday by swapping later periods with balanced partners. (For date-only swaps without changing the base routine, use Dashboard → Early Leave Swap.)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {activeTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.role})
                  </option>
                ))}
              </select>

              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {DAYS_OF_WEEK.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setEarlySwapDay(d)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                      earlySwapDay === d ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {depSummary && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  {depSummary.teacher.name} on {earlySwapDay} ({depSummary.workload} / {simDaily.maxDayPeriods} periods)
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                  {depSummary.periodStrip.map((p) => (
                    <div
                      key={p.period}
                      className={`p-1.5 rounded-lg border text-center text-[10px] font-mono-tabular ${
                        p.state === 'class'
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-950 font-semibold'
                          : 'bg-white border-slate-200 text-slate-400'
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
              {swapOptions.length === 0 ? (
                <p className="text-xs text-slate-600 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  No earlier-gap swap suggestions needed or available for this teacher on {earlySwapDay}.
                </p>
              ) : (
                swapOptions.map((sug) => (
                  <div
                    key={sug.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-slate-900">
                        Swap with {sug.partnerTeacher.name} (Load: {sug.partnerWorkload}p · New finish: P{sug.departingNewFinishPeriod})
                      </p>
                      <p className="text-slate-700">
                        Move {sug.departingTeacher.shortName} from P{sug.laterPeriod} ({sug.laterClassId}-{sug.laterSection} {sug.laterSubject}) to P{sug.earlierPeriod} ({sug.earlierClassId}-{sug.earlierSection} {sug.earlierSubject}).
                      </p>
                      {(sug.departingCreates3Consec || sug.partnerCreates3Consec) && (
                        <p className="text-amber-700 font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Creates 3 consecutive periods warning
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const earlySlotId = makeSlotId(
                          earlySwapDay,
                          sug.earlierClassId,
                          sug.earlierSection,
                          sug.earlierPeriod
                        );
                        const lateSlotId = makeSlotId(
                          earlySwapDay,
                          sug.laterClassId,
                          sug.laterSection,
                          sug.laterPeriod
                        );
                        executeSwap(earlySlotId, lateSlotId);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                    >
                      Apply Base Swap
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        );
      })()}

      {/* PRE-GENERATION / MANUAL BLANK LOCK PROMPT MODAL */}
      {lockPromptMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="flex items-center gap-2.5 text-indigo-700">
              <Lock className="w-5 h-5" />
              <h3 className="font-display font-bold text-lg text-slate-900">
                Existing Locked Slots Detected
              </h3>
            </div>
            <p className="text-sm text-slate-700">
              You currently have <strong>{lockedCount} locked (🔒)</strong> period slot(s). How would you like to proceed?
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleConfirmLockAction(true)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
              >
                {lockPromptMode === 'auto'
                  ? `Keep ${lockedCount} Locked Slot(s) & Auto-Generate Rest`
                  : `Keep ${lockedCount} Locked Slot(s) & Clear Unlocked`}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmLockAction(false)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-semibold"
              >
                {lockPromptMode === 'auto'
                  ? 'Unlock All & Auto-Generate Fresh'
                  : 'Unlock All & Start Completely Blank'}
              </button>
              <button
                type="button"
                onClick={() => setLockPromptMode(null)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SWAP WARNING MODAL */}
      {swapWarningConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display font-bold text-lg text-slate-900">
                Swap Conflict / Consecutive Alert
              </h3>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
              {swapWarningConfirm.alerts.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapWarningConfirm(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                Cancel Swap
              </button>
              <button
                type="button"
                onClick={() =>
                  executeSwap(swapWarningConfirm.slotAId, swapWarningConfirm.slotBId)
                }
                className="min-h-[42px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                Admin Override & Swap
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GUIDED CLASS-WISE MANUAL / EDIT SLOT MODAL */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  Manual / Edit Slot — {editingSlot.day} · Class {editingSlot.classId}-
                  {editingSlot.section} · P{editingSlot.period}
                </h3>
                <p className="text-xs text-slate-600">
                  {editingSlot.period <= profile.tiffinAfterPeriod
                    ? 'Before Tiffin (Core academic subjects prioritized)'
                    : 'After Tiffin (Core, electives & weekly activities)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingSlot(null);
                  setPendingConsecOverride(null);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 p-5 overflow-y-auto space-y-4">
              {/* Parallel track cards for XI-XII */}
              {editingSlot.entries.map((entry: RoutineEntry, idx: number) => {
                const trackTeacher = teacherMap.get(entry.teacherId);
                return (
                  <div
                    key={idx}
                    onClick={() => setActiveTrackIdx(idx)}
                    className={`p-3.5 rounded-xl border space-y-3 transition ${
                      activeTrackIdx === idx
                        ? 'border-indigo-400 bg-indigo-50/30 ring-1 ring-indigo-300'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800">
                          {editingSlot.classId === 'XI' || editingSlot.classId === 'XII'
                            ? `Parallel Subject Track ${idx + 1}`
                            : 'Selected Subject & Teacher'}
                        </span>
                        <span className="text-[11px] font-medium text-indigo-800">
                          · {trackTeacher ? trackTeacher.shortName || trackTeacher.name : 'Pick Teacher'}
                          {entry.room ? ` · ${entry.room}` : ''}
                        </span>
                      </div>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingSlot({
                              ...editingSlot,
                              entries: editingSlot.entries.filter((_, i) => i !== idx),
                            });
                            setActiveTrackIdx(0);
                            setPendingConsecOverride(null);
                          }}
                          className="text-rose-600 text-xs font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove Track
                        </button>
                      )}
                    </div>

                    {(editingSlot.classId === 'XI' || editingSlot.classId === 'XII') && (
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-semibold text-slate-600 shrink-0">
                          Room / Lab:
                        </label>
                        <input
                          type="text"
                          value={entry.room || ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = editingSlot.entries.map((it, i) =>
                              i === idx ? { ...it, room: val } : it
                            );
                            setEditingSlot({ ...editingSlot, entries: next });
                            setPendingConsecOverride(null);
                          }}
                          placeholder={`e.g. Room ${idx + 1}, Nutrition Lab`}
                          className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                        />
                      </div>
                    )}

                    {/* Quick Subject Selection with Rotation, Weekly Quota & Before-Tiffin Guidance */}
                    <div>
                      <p className="text-[11px] font-semibold text-slate-600 mb-1.5">
                        Configured Subjects (Scheduled/Target weekly periods shown):
                      </p>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {guidedSubjects.map((gs) => {
                          const isPicked = entry.subject === gs.subject.name;
                          const pickedInOtherTrack = editingSlot.entries.some(
                            (it, i) => i !== idx && it.subject === gs.subject.name
                          );
                          return (
                            <button
                              key={gs.subject.id}
                              type="button"
                              onClick={() => {
                                const next = editingSlot.entries.map((it, i) =>
                                  i === idx ? { ...it, subject: gs.subject.name } : it
                                );
                                setEditingSlot({ ...editingSlot, entries: next });
                                setPendingConsecOverride(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                                isPicked
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : pickedInOtherTrack
                                    ? 'bg-slate-100 text-slate-400 border-slate-200'
                                    : gs.alreadyUsedToday
                                      ? 'bg-slate-100 text-slate-400 border-slate-200'
                                      : gs.recommendedBeforeTiffin
                                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                        : gs.isActivityForClass
                                          ? 'bg-purple-50 text-purple-900 border-purple-200'
                                          : 'bg-white text-slate-800 border-slate-300'
                              }`}
                            >
                              {gs.subject.name}
                              {gs.weeklyTarget > 0
                                ? ` (${gs.weeklyScheduled}/${gs.weeklyTarget})`
                                : ''}
                              {gs.jointTag ? ` · ${gs.jointTag}` : ''}
                              {pickedInOtherTrack
                                ? ' · Parallel'
                                : gs.alreadyUsedToday
                                  ? ' · Used'
                                  : ''}
                            </button>
                          );
                        })}
                      </div>
                      <select
                        value={entry.subject}
                        onChange={(e) => {
                          const next = editingSlot.entries.map((it, i) =>
                            i === idx ? { ...it, subject: e.target.value } : it
                          );
                          setEditingSlot({ ...editingSlot, entries: next });
                          setPendingConsecOverride(null);
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                      >
                        {!guidedSubjects.some((g) => g.subject.name === entry.subject) &&
                          entry.subject && (
                            <option value={entry.subject}>{entry.subject} (Current)</option>
                          )}
                        {guidedSubjects.map((gs) => (
                          <option key={gs.subject.id} value={gs.subject.name}>
                            {gs.subject.name}
                            {gs.weeklyTarget > 0
                              ? ` (${gs.weeklyScheduled}/${gs.weeklyTarget}p/wk)`
                              : ''}
                            {gs.jointTag ? ` · ${gs.jointTag}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}

              {/* Joint Stream Sync Option for XI–XII Common / Shared Subjects */}
              {(() => {
                const primarySub = editingSlot.entries[0]?.subject || '';
                const jointInfo = getJointStreamsForHSSubject(
                  profile,
                  editingSlot.classId,
                  editingSlot.section,
                  primarySub
                );
                if (!jointInfo.isJoint || editingSlot.entries.length > 1) return null;
                const activeJointStreams = jointInfo.jointStreams.filter(
                  (st) =>
                    getPeriodsForClassDay(profile, editingSlot.classId, editingSlot.day, st) >=
                    editingSlot.period
                );
                const skippedStreams = jointInfo.jointStreams.filter(
                  (st) => !activeJointStreams.includes(st)
                );
                return (
                  <label className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-start gap-2.5 cursor-pointer text-xs text-indigo-950">
                    <input
                      type="checkbox"
                      checked={syncJointStreams}
                      onChange={(e) => setSyncJointStreams(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600 mt-0.5 shrink-0"
                    />
                    <span>
                      <strong className="block">
                        Joint Class ({jointInfo.tag}): Sync across {activeJointStreams.join(', ')}
                      </strong>
                      <span className="text-[11px] text-indigo-800">
                        Assigns this exact subject & teacher to active combined {editingSlot.classId} streams in Period {editingSlot.period} with zero conflict.
                        {skippedStreams.length > 0
                          ? ` Excluded on ${editingSlot.day} P${editingSlot.period} (below period limit): ${skippedStreams.join(', ')}.`
                          : ''}
                      </span>
                    </span>
                  </label>
                );
              })()}

              {(editingSlot.classId === 'XI' || editingSlot.classId === 'XII') &&
                editingSlot.entries.length < 5 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = editingSlot.entries.length;
                      const usedSubjects = new Set(editingSlot.entries.map((e) => e.subject));
                      const configured = getConfiguredQuotasForTarget(
                        profile,
                        editingSlot.classId,
                        editingSlot.section
                      );
                      const nextSubject =
                        configured.find((q) => !usedSubjects.has(q.subject))?.subject ||
                        subjects.find((s) => !usedSubjects.has(s.name))?.name ||
                        subjects[nextIdx % Math.max(1, subjects.length)]?.name ||
                        'English';
                      const updatedEntries = editingSlot.entries.map((e, i) =>
                        i === 0 && !e.room ? { ...e, room: 'Room 1' } : e
                      );
                      setEditingSlot({
                        ...editingSlot,
                        entries: [
                          ...updatedEntries,
                          {
                            subject: nextSubject,
                            teacherId: '',
                            room: `Room ${nextIdx + 1}`,
                          },
                        ],
                      });
                      setActiveTrackIdx(nextIdx);
                      setPendingConsecOverride(null);
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-dashed border-indigo-400 text-indigo-700 hover:bg-indigo-50/50 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add Parallel Subject & Room (XI–XII)
                  </button>
                )}

              {/* Live Guided Teacher Picker for Active Track */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Guided Teacher for Track {activeTrackIdx + 1}: {activeEditSubject} (Separate Teacher Required)
                  </span>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {guidedTeachers.map((opt) => {
                    const currentPickedId = editingSlot.entries[activeTrackIdx]?.teacherId;
                    const isSelected = currentPickedId === opt.teacher.id;
                    const isSimultaneousConflict =
                      opt.busyInParallelTrack ||
                      (Boolean(opt.busyInClass) && !opt.jointStreamMatch);
                    const hasSoftAlert = !opt.worksToday;

                    return (
                      <button
                        key={opt.teacher.id}
                        type="button"
                        disabled={isSimultaneousConflict}
                        onClick={() => {
                          if (isSimultaneousConflict) return;
                          const next = editingSlot.entries.map((it, i) =>
                            i === activeTrackIdx ? { ...it, teacherId: opt.teacher.id } : it
                          );
                          setEditingSlot({ ...editingSlot, entries: next });
                          setPendingConsecOverride(null);
                        }}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                            : isSimultaneousConflict
                              ? 'border-rose-200 bg-rose-50/60 opacity-65 cursor-not-allowed'
                              : hasSoftAlert
                                ? 'border-amber-200 bg-amber-50/40'
                                : opt.isRecommended
                                  ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50'
                                  : 'border-slate-200 bg-white hover:border-slate-400'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-xs text-slate-900">
                              {opt.teacher.name}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              ({opt.teacher.role}) · {opt.fitLabel}
                            </span>
                            {opt.jointStreamMatch && (
                              <span className="text-[10px] font-bold text-indigo-700">
                                · Syncs with {opt.jointStreamMatch}
                              </span>
                            )}
                            {opt.isRecommended && (
                              <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-0.5">
                                <Sparkles className="w-3 h-3" /> Best Fit
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 font-mono-tabular mt-0.5 flex flex-wrap gap-2">
                            <span>
                              {editingSlot.day}: {opt.dayLoad}/{opt.teacher.maxDailyPeriods}
                            </span>
                            <span>
                              Week: {opt.weeklyLoad}/{opt.teacher.maxWeeklyPeriods}
                            </span>
                            {!opt.worksToday && (
                              <span className="text-rose-700 font-bold">
                                Off Day ({editingSlot.day})
                              </span>
                            )}
                            {opt.busyInParallelTrack && (
                              <span className="text-rose-700 font-bold">
                                In Parallel Track (Same Period)
                              </span>
                            )}
                            {!opt.busyInParallelTrack && opt.busyInClass && (
                              <span
                                className={`font-bold ${
                                  opt.jointStreamMatch ? 'text-indigo-700' : 'text-rose-700'
                                }`}
                              >
                                {opt.jointStreamMatch
                                  ? `Joint: ${opt.busyInClass}`
                                  : `Busy in ${opt.busyInClass}`}
                              </span>
                            )}
                            {opt.worksToday &&
                              !opt.busyInParallelTrack &&
                              !opt.busyInClass &&
                              opt.createsThreeConsecutive && (
                                <span className="text-amber-700 font-bold">
                                  Creates 3 Consecutive
                                </span>
                              )}
                          </div>
                        </div>

                        {isSelected && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingSlot.locked}
                  onChange={(e) =>
                    setEditingSlot({ ...editingSlot, locked: e.target.checked })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
                Lock this slot (🔒 Keep preserved during auto-generation & balancing)
              </label>
            </div>

            <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 shrink-0">
              {pendingConsecOverride ? (
                <div
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    pendingConsecOverride.isHardBlocked
                      ? 'bg-rose-50 border-rose-300'
                      : 'bg-amber-50 border-amber-300'
                  }`}
                >
                  <p
                    className={`text-xs font-bold flex items-center gap-1.5 ${
                      pendingConsecOverride.isHardBlocked ? 'text-rose-950' : 'text-amber-950'
                    }`}
                  >
                    {pendingConsecOverride.isHardBlocked ? (
                      <AlertCircle className="w-4 h-4 text-rose-700" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700" />
                    )}
                    {pendingConsecOverride.isHardBlocked
                      ? 'Simultaneous Conflict — Separate Teacher & Room Required'
                      : 'Rule Alert — Explicit Admin Override Required'}
                  </p>
                  <ul
                    className={`text-xs list-disc pl-4 space-y-1 ${
                      pendingConsecOverride.isHardBlocked ? 'text-rose-900' : 'text-amber-900'
                    }`}
                  >
                    {pendingConsecOverride.messages.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPendingConsecOverride(null)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold"
                    >
                      {pendingConsecOverride.isHardBlocked ? 'Fix Assignment' : 'Adjust Slot'}
                    </button>
                    {!pendingConsecOverride.isHardBlocked && (
                      <button
                        type="button"
                        onClick={() => handleSaveEditedSlot(true)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                      >
                        Override & Save Anyway
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleClearEditedSlot}
                    className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                  >
                    Clear Slot
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSlot(null)}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEditedSlot(false)}
                      className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
                    >
                      Save Slot
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TEACHER-WISE QUICK MANUAL ASSIGNMENT MODAL (Tapping a Free Cell) */}
      {teacherAssignTarget && (() => {
        const targetTeacher = teacherMap.get(teacherAssignTarget.teacherId);
        if (!targetTeacher) return null;

        const targetCls =
          enabledClasses.find((c) => c.id === teacherAssignTarget.classId) ||
          enabledClasses[0];
        const validSec =
          targetCls?.sectionNames.includes(teacherAssignTarget.section)
            ? teacherAssignTarget.section
            : targetCls?.sectionNames[0] || 'A';

        const targetDayLimit = getPeriodsForClassDay(
          profile,
          targetCls.id,
          teacherAssignTarget.day,
          validSec
        );
        const exceedsDayLimit = teacherAssignTarget.period > targetDayLimit;

        const targetSlotId = makeSlotId(
          teacherAssignTarget.day,
          targetCls.id,
          validSec,
          teacherAssignTarget.period
        );
        const existingTargetSlot = slotMap.get(targetSlotId);

        const dayPeriods = slots
          .filter(
            (s) =>
              s.day === teacherAssignTarget.day &&
              s.entries.some((e) => e.teacherId === targetTeacher.id)
          )
          .map((s) => s.period);
        const creates3Consec = wouldCreateThreeConsecutive(
          dayPeriods,
          teacherAssignTarget.period
        );

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900">
                    Assign {targetTeacher.name} — {teacherAssignTarget.day} P
                    {teacherAssignTarget.period}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Teacher-Wise Manual Routine Builder
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTeacherAssignTarget(null)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 p-5 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Class
                    </label>
                    <select
                      value={targetCls.id}
                      onChange={(e) => {
                        const next = enabledClasses.find((c) => c.id === e.target.value);
                        setTeacherAssignTarget({
                          ...teacherAssignTarget,
                          classId: e.target.value,
                          section: next?.sectionNames[0] || 'A',
                        });
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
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
                      {targetCls.isHigherSecondary ? 'Stream' : 'Section'}
                    </label>
                    <select
                      value={validSec}
                      onChange={(e) => {
                        const nextSec = e.target.value;
                        const nextQuotas = getConfiguredQuotasForTarget(
                          profile,
                          targetCls.id,
                          nextSec
                        );
                        setTeacherAssignTarget({
                          ...teacherAssignTarget,
                          section: nextSec,
                          subject: nextQuotas[0]?.subject || teacherAssignTarget.subject,
                        });
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                    >
                      {targetCls.sectionNames.map((sec) => {
                        const secLimit = getPeriodsForClassDay(
                          profile,
                          targetCls.id,
                          teacherAssignTarget.day,
                          sec
                        );
                        return (
                          <option key={sec} value={sec}>
                            {targetCls.isHigherSecondary ? sec : `Section ${sec}`}
                            {teacherAssignTarget.period > secLimit
                              ? ` (Off · Max ${secLimit}p)`
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {exceedsDayLimit && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      Blocked: Class {targetCls.id}-{validSec} only runs {targetDayLimit} period(s) on{' '}
                      {teacherAssignTarget.day}. Pick another active class or change the day-wise period limit in School Profile.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Subject
                  </label>
                  <select
                    value={teacherAssignTarget.subject}
                    onChange={(e) =>
                      setTeacherAssignTarget({
                        ...teacherAssignTarget,
                        subject: e.target.value,
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                  >
                    {(() => {
                      const quotas = getConfiguredQuotasForTarget(profile, targetCls.id, validSec);
                      const list =
                        quotas.length > 0
                          ? quotas.map((q) => q.subject)
                          : subjects.map((s) => s.name);
                      const hasCurrent = list.includes(teacherAssignTarget.subject);
                      return (
                        <>
                          {!hasCurrent && teacherAssignTarget.subject && (
                            <option value={teacherAssignTarget.subject}>
                              {teacherAssignTarget.subject}
                            </option>
                          )}
                          {list.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </>
                      );
                    })()}
                  </select>
                </div>

                {!exceedsDayLimit && existingTargetSlot && existingTargetSlot.entries.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    Note: Class {targetCls.id}-{validSec} P{teacherAssignTarget.period} currently has{' '}
                    <strong>
                      {existingTargetSlot.entries
                        .map(
                          (e) =>
                            `${e.subject} (${teacherMap.get(e.teacherId)?.shortName || 'Unassigned'})`
                        )
                        .join(' / ')}
                    </strong>
                    . Saving will replace that slot.
                  </div>
                )}

                {!exceedsDayLimit && creates3Consec && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    Caution: This gives {targetTeacher.shortName} 3 consecutive periods on {teacherAssignTarget.day}. Saving applies an Admin Override.
                  </div>
                )}
              </div>

              <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 shrink-0 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTeacherAssignTarget(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={exceedsDayLimit}
                  onClick={() => {
                    if (exceedsDayLimit) return;
                    const nextSlot: RoutineSlot = {
                      id: targetSlotId,
                      day: teacherAssignTarget.day,
                      classId: targetCls.id,
                      section: validSec,
                      period: teacherAssignTarget.period,
                      entries: [
                        {
                          subject: teacherAssignTarget.subject,
                          teacherId: targetTeacher.id,
                        },
                      ],
                      locked: existingTargetSlot?.locked || false,
                    };
                    onUpdateSlot(nextSlot);
                    setTeacherAssignTarget(null);
                    notify(
                      `Assigned ${targetTeacher.shortName} to ${targetCls.id}-${validSec} P${teacherAssignTarget.period}.`
                    );
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-semibold"
                >
                  {creates3Consec ? 'Override & Assign' : 'Assign Class'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
