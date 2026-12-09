import { useEffect, useMemo, useState } from 'react';
import {
  AbsentRecord,
  DailyOverride,
  MergeClassRule,
  NavSection,
  RoutineSlot,
  SchoolDatabaseSnapshot,
  SchoolProfile,
  SubjectItem,
  Teacher,
  TeacherDayOverride,
} from './types/school';
import {
  createEmptySnapshot,
  DEFAULT_PROFILE,
  DEFAULT_SUBJECTS,
  normalizeSchoolProfile,
  normalizeSchoolSnapshot,
  STARTER_TEACHERS,
} from './data/defaults';
import {
  exportBackupJsonFile,
  loadSnapshotFromStorage,
  saveSnapshotToStorage,
  validateBackupSnapshot,
} from './storage/db';
import { generateAutoRoutine } from './engine/routineEngine';
import {
  computeLiveDailyState,
  createEmptyDailyOverride,
  getTodayDateString,
  LiveSlotBox,
} from './engine/dailyEngine';
import { exportDailyProxySheetPdf } from './engine/whatsappAndPdf';
import { AlponaBackdrop } from './components/AlponaBackdrop';
import { AppShell } from './components/AppShell';
import { PBAppEmblem } from './components/SchoolLogo';
import { DashboardView } from './views/DashboardView';
import { SchoolProfileView } from './views/SchoolProfileView';
import { TeachersView } from './views/TeachersView';
import { RoutineView } from './views/RoutineView';
import { ExportsView } from './views/ExportsView';
import { AbsentInfoView } from './views/AbsentInfoView';

function buildStarterSnapshot(): SchoolDatabaseSnapshot {
  const initialRoutine = generateAutoRoutine(
    DEFAULT_PROFILE,
    STARTER_TEACHERS,
    DEFAULT_SUBJECTS,
    [],
    false
  );
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: DEFAULT_PROFILE,
    subjects: DEFAULT_SUBJECTS,
    teachers: STARTER_TEACHERS,
    routineSlots: initialRoutine,
    dailyOverrides: {},
    absentRecords: [],
  };
}

function prunePastDailyOverrides(
  dailyOverrides: Record<string, DailyOverride>,
  currentToday: string
): Record<string, DailyOverride> {
  const pruned: Record<string, DailyOverride> = {};
  for (const [dateKey, ov] of Object.entries(dailyOverrides || {})) {
    if (dateKey >= currentToday) {
      pruned[dateKey] = ov;
    }
  }
  return pruned;
}

export default function App() {
  const [snapshot, setSnapshot] = useState<SchoolDatabaseSnapshot | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [todayDate, setTodayDate] = useState<string>(() => getTodayDateString());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Load offline database on startup and auto-clear expired past-day overrides
  useEffect(() => {
    let mounted = true;
    (async () => {
      const existing = await loadSnapshotFromStorage();
      if (!mounted) return;
      if (existing) {
        const currentToday = getTodayDateString();
        setSnapshot({
          ...existing,
          dailyOverrides: prunePastDailyOverrides(existing.dailyOverrides, currentToday),
        });
      } else {
        const starter = buildStarterSnapshot();
        setSnapshot(starter);
        await saveSnapshotToStorage(starter);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Watch for day rollover (midnight or app resume on a new day) to auto-clear past daily overrides
  useEffect(() => {
    const syncToday = () => {
      const latest = getTodayDateString();
      setTodayDate((prevToday) => {
        if (latest !== prevToday) {
          setSnapshot((prevSnap) =>
            prevSnap
              ? {
                  ...prevSnap,
                  dailyOverrides: prunePastDailyOverrides(prevSnap.dailyOverrides, latest),
                }
              : prevSnap
          );
          setSelectedDate((prevSel) => (prevSel < latest ? latest : prevSel));
        }
        return latest;
      });
    };

    const timer = setInterval(syncToday, 30000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Persist every snapshot change offline automatically
  useEffect(() => {
    if (snapshot) {
      saveSnapshotToStorage(snapshot);
    }
  }, [snapshot]);

  const showToast = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => setBannerMessage(null), 3500);
  };

  const currentOverride: DailyOverride = useMemo(() => {
    if (!snapshot) return createEmptyDailyOverride(selectedDate);
    return snapshot.dailyOverrides[selectedDate] || createEmptyDailyOverride(selectedDate);
  }, [snapshot, selectedDate]);

  const liveState = useMemo(() => {
    if (!snapshot) return null;
    return computeLiveDailyState(
      selectedDate,
      snapshot.profile,
      snapshot.teachers,
      snapshot.routineSlots,
      currentOverride
    );
  }, [snapshot, selectedDate, currentOverride]);

  if (!snapshot || !liveState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3.5 bg-indigo-950 text-white px-6 text-center">
        <PBAppEmblem size="xl" />
        <div className="space-y-1">
          <div className="font-display font-bold text-lg tracking-tight">PB School Routine</div>
          <div className="text-xs text-indigo-200">Loading offline school routine database...</div>
        </div>
      </div>
    );
  }

  const updateOverrideForDate = (updater: (prev: DailyOverride) => DailyOverride) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const baseOv = prev.dailyOverrides[selectedDate] || createEmptyDailyOverride(selectedDate);
      const nextOv = updater(baseOv);
      return {
        ...prev,
        dailyOverrides: {
          ...prev.dailyOverrides,
          [selectedDate]: nextOv,
        },
      };
    });
  };

  // Strict Absent Teacher Information Sync:
  // ONLY Full-Day Absent marks go into absentRecords; On Duty & Partial NEVER appear.
  const handleUpdateTeacherOverride = (teacherId: string, next: TeacherDayOverride | null) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const baseOv = prev.dailyOverrides[selectedDate] || createEmptyDailyOverride(selectedDate);
      const nextTeacherOverrides = { ...baseOv.teacherOverrides };
      if (next === null) {
        delete nextTeacherOverrides[teacherId];
      } else {
        nextTeacherOverrides[teacherId] = next;
      }

      // Remove any stale proxy assignments that this teacher was covering if they became unavailable
      const nextProxies = { ...baseOv.proxyAssignments };
      if (next && next.status !== 'present') {
        for (const [k, pxy] of Object.entries(nextProxies)) {
          if (pxy.proxyTeacherId === teacherId) {
            if (
              next.status === 'absent' ||
              (next.status === 'on_duty' &&
                (next.onDutyFullDay || next.unavailablePeriods.includes(pxy.period))) ||
              (next.status === 'partial_unavailable' &&
                next.unavailablePeriods.includes(pxy.period))
            ) {
              delete nextProxies[k];
            }
          }
        }
      }

      // Update persistent Absent Teacher Information log strictly for Full-Day Absent
      const recordId = `${selectedDate}_${teacherId}`;
      let nextAbsentRecords = prev.absentRecords.filter((r) => r.id !== recordId);
      if (next?.status === 'absent') {
        const t = prev.teachers.find((item) => item.id === teacherId);
        if (t) {
          const rec: AbsentRecord = {
            id: recordId,
            date: selectedDate,
            month: selectedDate.slice(0, 7),
            teacherId: t.id,
            teacherName: t.name,
            teacherRole: t.role,
          };
          nextAbsentRecords = [...nextAbsentRecords, rec];
        }
      }

      return {
        ...prev,
        absentRecords: nextAbsentRecords,
        dailyOverrides: {
          ...prev.dailyOverrides,
          [selectedDate]: {
            ...baseOv,
            teacherOverrides: nextTeacherOverrides,
            proxyAssignments: nextProxies,
          },
        },
      };
    });
  };

  const handleToggleClassOff = (classId: string) => {
    updateOverrideForDate((ov) => {
      const exists = ov.classesOff.includes(classId);
      return {
        ...ov,
        classesOff: exists
          ? ov.classesOff.filter((id) => id !== classId)
          : [...ov.classesOff, classId],
      };
    });
  };

  const handleToggleSectionOff = (classId: string, section: string) => {
    const key = `${classId}::${section}`;
    updateOverrideForDate((ov) => {
      const exists = ov.sectionsOff.includes(key);
      return {
        ...ov,
        sectionsOff: exists
          ? ov.sectionsOff.filter((k) => k !== key)
          : [...ov.sectionsOff, key],
      };
    });
  };

  const handleSetDismissal = (
    classId: string,
    section: string,
    dismissAfterPeriod: number | null
  ) => {
    updateOverrideForDate((ov) => {
      const filtered = ov.dismissals.filter(
        (d) => !(d.classId === classId && d.section === section)
      );
      if (dismissAfterPeriod === null) {
        return { ...ov, dismissals: filtered };
      }
      return {
        ...ov,
        dismissals: [
          ...filtered,
          { id: `dis_${classId}_${section}`, classId, section, dismissAfterPeriod },
        ],
      };
    });
  };

  const handleAddMerge = (rule: MergeClassRule) => {
    updateOverrideForDate((ov) => ({
      ...ov,
      merges: [...ov.merges, rule],
    }));
  };

  const handleRemoveMerge = (id: string) => {
    updateOverrideForDate((ov) => ({
      ...ov,
      merges: ov.merges.filter((m) => m.id !== id),
    }));
  };

  const handleAssignProxy = (box: LiveSlotBox, proxyTeacherId: string) => {
    updateOverrideForDate((ov) => ({
      ...ov,
      proxyAssignments: {
        ...ov.proxyAssignments,
        [box.slotKey]: {
          slotKey: box.slotKey,
          classId: box.classId,
          section: box.section,
          period: box.period,
          entryIndex: box.entryIndex,
          originalTeacherId: box.originalTeacherId,
          subject: box.subject,
          proxyTeacherId,
          assignedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const handleUnassignProxy = (slotKey: string) => {
    updateOverrideForDate((ov) => {
      const next = { ...ov.proxyAssignments };
      const removed = next[slotKey];
      delete next[slotKey];
      if (removed && (removed.classId === 'XI' || removed.classId === 'XII')) {
        for (const [k, pxy] of Object.entries(next)) {
          if (
            pxy.classId === removed.classId &&
            pxy.period === removed.period &&
            pxy.subject === removed.subject &&
            pxy.originalTeacherId === removed.originalTeacherId
          ) {
            delete next[k];
          }
        }
      }
      return { ...ov, proxyAssignments: next };
    });
  };

  const handleApplyDateSwap = (swap: Omit<DailyOverride['dateSwaps'][number], 'id'>) => {
    updateOverrideForDate((ov) => ({
      ...ov,
      dateSwaps: [...ov.dateSwaps, { ...swap, id: `swap_${Date.now()}` }],
    }));
  };

  const handleRemoveDateSwap = (swapId: string) => {
    updateOverrideForDate((ov) => ({
      ...ov,
      dateSwaps: ov.dateSwaps.filter((s) => s.id !== swapId),
    }));
  };

  const handleClearSelectedDateOverrides = () => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const nextDaily = { ...prev.dailyOverrides };
      delete nextDaily[selectedDate];
      return {
        ...prev,
        dailyOverrides: nextDaily,
        absentRecords: prev.absentRecords.filter((r) => r.date !== selectedDate),
      };
    });
    showToast(`Cleared daily overrides for ${selectedDate}. Base (Mul) routine restored.`);
  };

  const handleUpdateProfile = (nextProfile: SchoolProfile) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      let nextTeachers = prev.teachers;
      const headChanged =
        nextProfile.headName !== prev.profile.headName ||
        nextProfile.headRole !== prev.profile.headRole;

      if (headChanged && nextProfile.headName.trim()) {
        const hasTargetHeadTeacher = prev.teachers.some(
          (t) => t.role === nextProfile.headRole || t.role === 'HT'
        );
        if (hasTargetHeadTeacher) {
          let updatedOne = false;
          nextTeachers = prev.teachers.map((t) => {
            if (!updatedOne && (t.role === nextProfile.headRole || t.role === 'HT')) {
              updatedOne = true;
              const trimmed = nextProfile.headName.trim();
              const shortName = trimmed
                .split(/\s+/)
                .map((part, idx, arr) =>
                  idx === 0 && arr.length > 1 ? `${part[0]}.` : part
                )
                .join(' ');
              return { ...t, name: trimmed, shortName };
            }
            return t;
          });
        }
      }
      const normalized = normalizeSchoolProfile(nextProfile);
      return { ...prev, profile: normalized, teachers: nextTeachers };
    });
  };

  const handleSaveTeacher = (teacher: Teacher) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const exists = prev.teachers.some((t) => t.id === teacher.id);
      const nextTeachers = exists
        ? prev.teachers.map((t) => (t.id === teacher.id ? teacher : t))
        : [...prev.teachers, teacher];

      let nextProfile = prev.profile;
      if (
        teacher.active &&
        (teacher.role === 'HT' ||
          (teacher.role === 'TIC' &&
            !nextTeachers.some((t) => t.active && t.role === 'HT')))
      ) {
        nextProfile = {
          ...prev.profile,
          headName: teacher.name,
          headRole: teacher.role === 'TIC' ? 'TIC' : 'HT',
        };
      }

      return { ...prev, profile: nextProfile, teachers: nextTeachers };
    });
  };

  const handleDeleteTeacher = (teacherId: string) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
        routineSlots: prev.routineSlots.map((slot) => ({
          ...slot,
          entries: slot.entries.map((e) =>
            e.teacherId === teacherId ? { ...e, teacherId: '' } : e
          ),
        })),
      };
    });
  };

  const handleAddCustomSubject = (subject: SubjectItem) => {
    setSnapshot((prev) =>
      prev ? { ...prev, subjects: [...prev.subjects, subject] } : prev
    );
  };

  const handleDeleteCustomSubject = (subjectId: string) => {
    setSnapshot((prev) =>
      prev
        ? { ...prev, subjects: prev.subjects.filter((s) => s.id !== subjectId) }
        : prev
    );
  };

  const handleReplaceSlots = (nextSlots: RoutineSlot[]) => {
    setSnapshot((prev) => (prev ? { ...prev, routineSlots: nextSlots } : prev));
  };

  const handleUpdateSlot = (slot: RoutineSlot) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const exists = prev.routineSlots.some((s) => s.id === slot.id);
      const nextSlots = exists
        ? prev.routineSlots.map((s) => (s.id === slot.id ? slot : s))
        : [...prev.routineSlots, slot];
      return { ...prev, routineSlots: nextSlots };
    });
  };

  const handleDeleteAbsentRecord = (recordId: string) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const target = prev.absentRecords.find((r) => r.id === recordId);
      const nextDaily = { ...prev.dailyOverrides };
      if (target && nextDaily[target.date]) {
        const nextOv = { ...nextDaily[target.date].teacherOverrides };
        if (nextOv[target.teacherId]?.status === 'absent') {
          delete nextOv[target.teacherId];
        }
        nextDaily[target.date] = {
          ...nextDaily[target.date],
          teacherOverrides: nextOv,
        };
      }
      return {
        ...prev,
        absentRecords: prev.absentRecords.filter((r) => r.id !== recordId),
        dailyOverrides: nextDaily,
      };
    });
  };

  const handleExportBackup = async () => {
    const res = await exportBackupJsonFile(snapshot);
    showToast(res.message);
  };

  const handleImportBackupFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!validateBackupSnapshot(parsed)) {
          showToast('Invalid PB School Routine backup file.');
          return;
        }
        setSnapshot(normalizeSchoolSnapshot(parsed));
        showToast('Restored school data from backup file.');
      } catch {
        showToast('Failed to read backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const syncedHeadTeacher =
    snapshot.teachers.find((t) => t.active && t.role === 'HT') ||
    snapshot.teachers.find((t) => t.active && t.role === 'TIC');
  const effectiveProfile: SchoolProfile = {
    ...snapshot.profile,
    headName: snapshot.profile.headName || syncedHeadTeacher?.name || '',
    headRole: snapshot.profile.headName
      ? snapshot.profile.headRole
      : syncedHeadTeacher?.role === 'TIC'
        ? 'TIC'
        : snapshot.profile.headRole,
  };

  return (
    <AppShell
      activeSection={activeSection}
      onNavigate={setActiveSection}
      profile={effectiveProfile}
      onExportBackup={handleExportBackup}
      onImportBackupFile={handleImportBackupFile}
    >
      <AlponaBackdrop section={activeSection} />

      {bannerMessage && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-md">
          {bannerMessage}
        </div>
      )}

      {activeSection === 'dashboard' && (
        <DashboardView
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          todayDate={todayDate}
          profile={effectiveProfile}
          teachers={snapshot.teachers}
          subjects={snapshot.subjects}
          override={currentOverride}
          liveState={liveState}
          onUpdateTeacherOverride={handleUpdateTeacherOverride}
          onToggleClassOff={handleToggleClassOff}
          onToggleSectionOff={handleToggleSectionOff}
          onSetDismissal={handleSetDismissal}
          onAddMerge={handleAddMerge}
          onRemoveMerge={handleRemoveMerge}
          onAssignProxy={handleAssignProxy}
          onUnassignProxy={handleUnassignProxy}
          onApplyDateSwap={handleApplyDateSwap}
          onRemoveDateSwap={handleRemoveDateSwap}
          onClearDateOverrides={handleClearSelectedDateOverrides}
          onExportDailyPdf={async () => {
            const res = await exportDailyProxySheetPdf(
              effectiveProfile,
              snapshot.teachers,
              liveState
            );
            showToast(res.message);
          }}
        />
      )}

      {activeSection === 'profile' && (
        <SchoolProfileView
          profile={effectiveProfile}
          subjects={snapshot.subjects}
          onUpdateProfile={handleUpdateProfile}
          onExportBackup={handleExportBackup}
          onImportBackupFile={handleImportBackupFile}
          onLoadStarterData={() => {
            setSnapshot(buildStarterSnapshot());
            showToast('Loaded starter Higher Secondary preset.');
          }}
          onResetEmptySchool={() => {
            setSnapshot(createEmptySnapshot());
            showToast('Cleared data for a fresh empty school setup.');
          }}
        />
      )}

      {activeSection === 'teachers' && (
        <TeachersView
          profile={effectiveProfile}
          teachers={snapshot.teachers}
          subjects={snapshot.subjects}
          onSaveTeacher={handleSaveTeacher}
          onDeleteTeacher={handleDeleteTeacher}
          onAddCustomSubject={handleAddCustomSubject}
          onDeleteCustomSubject={handleDeleteCustomSubject}
        />
      )}

      {activeSection === 'routine' && (
        <RoutineView
          profile={effectiveProfile}
          teachers={snapshot.teachers}
          subjects={snapshot.subjects}
          slots={snapshot.routineSlots}
          onReplaceSlots={handleReplaceSlots}
          onUpdateSlot={handleUpdateSlot}
        />
      )}

      {activeSection === 'exports' && (
        <ExportsView
          profile={effectiveProfile}
          teachers={snapshot.teachers}
          slots={snapshot.routineSlots}
          dailyOverrides={snapshot.dailyOverrides}
        />
      )}

      {activeSection === 'absent_info' && (
        <AbsentInfoView
          absentRecords={snapshot.absentRecords}
          teachers={snapshot.teachers}
          onDeleteAbsentRecord={handleDeleteAbsentRecord}
        />
      )}
    </AppShell>
  );
}
