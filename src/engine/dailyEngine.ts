import {
  DailyOverride,
  DayOfWeek,
  DAYS_OF_WEEK,
  MergeClassRule,
  MergeClassTarget,
  ProxyAssignment,
  RoutineEntry,
  RoutineSlot,
  SchoolProfile,
  SubjectItem,
  Teacher,
  TeacherDayOverride,
} from '../types/school';
import {
  getJointStreamsForHSSubject,
  wouldCreateThreeConsecutive,
} from './routineEngine';
import { getMaxPeriodsForDay, getPeriodsForClassDay } from '../data/defaults';

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayOfWeekFromDate(dateStr: string): DayOfWeek | 'Sun' {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay(); // 0=Sun, 1=Mon ... 6=Sat
  if (jsDay === 0) return 'Sun';
  return DAYS_OF_WEEK[jsDay - 1];
}

export function createEmptyDailyOverride(date: string): DailyOverride {
  return {
    date,
    teacherOverrides: {},
    classesOff: [],
    sectionsOff: [],
    dismissals: [],
    merges: [],
    dateSwaps: [],
    proxyAssignments: {},
  };
}

export interface LiveSlotBox {
  slotKey: string; // `${classId}::${section}::${period}::${entryIndex}`
  classId: string;
  section: string;
  period: number;
  entryIndex: number;
  subject: string;
  room?: string;
  originalTeacherId: string;
  effectiveTeacherId: string;
  status: 'normal' | 'needs_proxy' | 'proxy_assigned' | 'dismissed' | 'merged_away';
  reason?: string;
  mergedWithLabels?: string[];
  proxyAssignment?: ProxyAssignment;
}

export interface TeacherPeriodStripItem {
  period: number;
  state: 'class' | 'proxy' | 'free' | 'dismissed' | 'unavailable';
  label: string;
}

export interface LiveTeacherSummary {
  teacher: Teacher;
  status: 'present' | 'absent' | 'on_duty' | 'partial_unavailable' | 'not_working_today';
  unavailablePeriods: number[];
  onDutyFullDay: boolean;
  workload: number;
  periodStrip: TeacherPeriodStripItem[];
}

export interface ProxyCandidateOption {
  teacher: Teacher;
  todayWorkload: number;
  todayPeriods: TeacherPeriodStripItem[];
  wouldCauseThreeConsecutive: boolean;
  subjectMatchLabel: string;
  score: number;
}

export interface LiveDailyState {
  date: string;
  dayOfWeek: DayOfWeek | 'Sun';
  isSunday: boolean;
  maxDayPeriods: number;
  activeSlots: LiveSlotBox[];
  redBoxes: LiveSlotBox[];
  greenBoxes: LiveSlotBox[];
  teacherSummaries: LiveTeacherSummary[];
  dismissedSectionKeys: Set<string>;
}

export function computeLiveDailyState(
  date: string,
  profile: SchoolProfile,
  teachers: Teacher[],
  baseSlots: RoutineSlot[],
  override: DailyOverride | undefined
): LiveDailyState {
  const dayOfWeek = getDayOfWeekFromDate(date);
  const isSunday = dayOfWeek === 'Sun';
  const activeOverride = override || createEmptyDailyOverride(date);

  if (isSunday) {
    return {
      date,
      dayOfWeek,
      isSunday: true,
      maxDayPeriods: 0,
      activeSlots: [],
      redBoxes: [],
      greenBoxes: [],
      teacherSummaries: teachers
        .filter((t) => t.active)
        .map((t) => ({
          teacher: t,
          status: 'not_working_today',
          unavailablePeriods: [],
          onDutyFullDay: false,
          workload: 0,
          periodStrip: Array.from({ length: profile.periodsPerDay }, (_, idx) => ({
            period: idx + 1,
            state: 'dismissed',
            label: 'Sun',
          })),
        })),
      dismissedSectionKeys: new Set(),
    };
  }

  const enabledClassMap = new Map(
    profile.classes.filter((c) => c.enabled).map((c) => [c.id, c])
  );

  const maxDayPeriods = getMaxPeriodsForDay(profile, dayOfWeek);

  // Gather today's base slots (only within each class/stream's day period limit) and clone entries
  const todaySlotMap = new Map<string, RoutineEntry[]>();
  for (const s of baseSlots) {
    if (s.day !== dayOfWeek) continue;
    const cls = enabledClassMap.get(s.classId);
    if (!cls || !cls.sectionNames.includes(s.section)) continue;
    if (s.period > getPeriodsForClassDay(profile, s.classId, dayOfWeek, s.section)) continue;
    todaySlotMap.set(
      `${s.classId}::${s.section}::${s.period}`,
      s.entries.map((e) => ({ ...e }))
    );
  }

  // Apply date-specific Early Leave swaps (never mutating base routine)
  for (const sw of activeOverride.dateSwaps) {
    const keyEarly = `${sw.earlierClassId}::${sw.earlierSection}::${sw.earlierPeriod}`;
    const keyLate = `${sw.laterClassId}::${sw.laterSection}::${sw.laterPeriod}`;
    const earlyEntries = todaySlotMap.get(keyEarly) || [];
    const lateEntries = todaySlotMap.get(keyLate) || [];

    const eIdx = earlyEntries.findIndex(
      (e) => e.teacherId === sw.partnerTeacherId && e.subject === sw.earlierSubject
    );
    const lIdx = lateEntries.findIndex(
      (e) => e.teacherId === sw.departingTeacherId && e.subject === sw.laterSubject
    );

    if (eIdx !== -1 && lIdx !== -1) {
      // Swap teachers + classes: departing takes earlier class+subject? Wait:
      // Departing teacher wants THEIR own later class moved earlier OR wants to finish their 5 classes earlier!
      // Specifically: Departing teacher teaches in the earlier gap period (e.g. taking their class or partner's class),
      // and partner takes the later period! Even cleaner: swap the entire RoutineEntry between earlier slot & later slot
      // OR swap teacher assignments if classes must stick to subjects:
      // Wait: if Class VIII has Math in P5 (Departing) and Class VIII has History in P2 (Partner),
      // swapping the two slots in Class VIII OR swapping teacher slots across classes:
      // Let's swap the slot entries if same class, or swap teacher/subject assignment!
      // Actually in Indian schools, if Teacher A (Math) has P5 in VIII-A and Teacher B (Hist) has P2 in VIII-A,
      // swapping P2 and P5 moves Math to P2 (Teacher A teaches VIII-A Math in P2!) and History to P5 (Teacher B teaches VIII-A Hist in P5!).
      // And if they are in different classes (e.g. A has VIII-A P5, B has VII-B P2), swapping teachers/subjects only works if A takes VII-B in P2 (or swaps periods in A's class).
      // Here we swap the teacher+subject assignment so Departing teaches Partner's earlier period (or same class swapped period) and Partner teaches Departing's later period!
      const temp = { ...earlyEntries[eIdx] };
      earlyEntries[eIdx] = { ...lateEntries[lIdx] };
      lateEntries[lIdx] = temp;
      todaySlotMap.set(keyEarly, earlyEntries);
      todaySlotMap.set(keyLate, lateEntries);
    }
  }

  // Build merge lookup: key `${classId}::${section}` -> MergeClassRule
  const mergeByTarget = new Map<string, MergeClassRule>();
  for (const m of activeOverride.merges) {
    for (const t of m.targets) {
      mergeByTarget.set(`${t.classId}::${t.section}`, m);
    }
  }

  // Build dismissal lookup: `${classId}::${section}` -> dismissAfterPeriod
  const dismissalAfterMap = new Map<string, number>();
  for (const d of activeOverride.dismissals) {
    dismissalAfterMap.set(`${d.classId}::${d.section}`, d.dismissAfterPeriod);
  }

  const classesOffSet = new Set(activeOverride.classesOff);
  const sectionsOffSet = new Set(activeOverride.sectionsOff);

  const isPeriodDismissed = (classId: string, section: string, period: number): boolean => {
    if (classesOffSet.has(classId)) return true;
    if (sectionsOffSet.has(`${classId}::${section}`)) return true;
    const afterP = dismissalAfterMap.get(`${classId}::${section}`);
    if (afterP !== undefined && period > afterP) return true;
    return false;
  };

  const teacherOverrideMap = activeOverride.teacherOverrides;

  const isTeacherUnavailableAtPeriod = (
    teacherId: string,
    period: number
  ): { unavailable: boolean; reason?: string } => {
    const ov: TeacherDayOverride | undefined = teacherOverrideMap[teacherId];
    if (!ov || ov.status === 'present') return { unavailable: false };
    if (ov.status === 'absent') return { unavailable: true, reason: 'Full-Day Absent' };
    if (ov.status === 'on_duty') {
      if (ov.onDutyFullDay || ov.unavailablePeriods.includes(period)) {
        return { unavailable: true, reason: 'On Duty' };
      }
      return { unavailable: false };
    }
    if (ov.status === 'partial_unavailable') {
      if (ov.unavailablePeriods.includes(period)) {
        return { unavailable: true, reason: 'Unavailable (Partial)' };
      }
      return { unavailable: false };
    }
    return { unavailable: false };
  };

  const activeSlots: LiveSlotBox[] = [];
  const redBoxes: LiveSlotBox[] = [];
  const greenBoxes: LiveSlotBox[] = [];

  // Helper to resolve proxy even when stored on a joint XI-XII sibling stream
  const findProxyForSlot = (
    slotKey: string,
    classId: string,
    section: string,
    period: number,
    subject: string,
    originalTeacherId: string
  ): ProxyAssignment | undefined => {
    if (activeOverride.proxyAssignments[slotKey]) {
      return activeOverride.proxyAssignments[slotKey];
    }
    if ((classId === 'XI' || classId === 'XII') && originalTeacherId) {
      const joint = getJointStreamsForHSSubject(profile, classId, section, subject);
      if (joint.isJoint) {
        return Object.values(activeOverride.proxyAssignments).find(
          (pxy) =>
            pxy.classId === classId &&
            pxy.period === period &&
            pxy.subject === subject &&
            pxy.originalTeacherId === originalTeacherId &&
            joint.jointStreams.includes(pxy.section as never)
        );
      }
    }
    return undefined;
  };

  const seenJointBoxKeys = new Set<string>();

  for (const cls of enabledClassMap.values()) {
    for (const section of cls.sectionNames) {
      const secKey = `${cls.id}::${section}`;
      const mergeRule = mergeByTarget.get(secKey);
      const isGoverningMerge =
        mergeRule &&
        mergeRule.governingTarget.classId === cls.id &&
        mergeRule.governingTarget.section === section;
      const isMergedAway = Boolean(mergeRule && !isGoverningMerge);

      const secLimit = getPeriodsForClassDay(profile, cls.id, dayOfWeek, section);
      for (let period = 1; period <= secLimit; period++) {
        const entries = todaySlotMap.get(`${cls.id}::${section}::${period}`) || [];
        const dismissed = isPeriodDismissed(cls.id, section, period);

        entries.forEach((entry, entryIndex) => {
          const slotKey = `${cls.id}::${section}::${period}::${entryIndex}`;
          if (dismissed) {
            activeSlots.push({
              slotKey,
              classId: cls.id,
              section,
              period,
              entryIndex,
              subject: entry.subject,
              room: entry.room,
              originalTeacherId: entry.teacherId,
              effectiveTeacherId: '',
              status: 'dismissed',
              reason: 'Class/Section Off or Dismissed',
            });
            return;
          }

          if (isMergedAway) {
            activeSlots.push({
              slotKey,
              classId: cls.id,
              section,
              period,
              entryIndex,
              subject: entry.subject,
              room: entry.room,
              originalTeacherId: entry.teacherId,
              effectiveTeacherId: '',
              status: 'merged_away',
              reason: `Merged with ${mergeRule!.governingTarget.classId}-${mergeRule!.governingTarget.section}`,
            });
            return;
          }

          const mergedWithLabels = isGoverningMerge
            ? mergeRule!.targets
                .filter((t) => !(t.classId === cls.id && t.section === section))
                .map((t) => `${t.classId}-${t.section}`)
            : [];

          // Detect joint XI-XII sibling streams sharing this same class/period/subject/teacher
          let jointGroupKey: string | null = null;
          if ((cls.id === 'XI' || cls.id === 'XII') && entry.teacherId) {
            const joint = getJointStreamsForHSSubject(profile, cls.id, section, entry.subject);
            if (joint.isJoint) {
              const activeSiblingStreams = joint.jointStreams.filter((js) => {
                if (js === section) return true;
                if (period > getPeriodsForClassDay(profile, cls.id, dayOfWeek, js)) return false;
                if (isPeriodDismissed(cls.id, js, period)) return false;
                const sibEntries = todaySlotMap.get(`${cls.id}::${js}::${period}`) || [];
                return sibEntries.some(
                  (se) => se.subject === entry.subject && se.teacherId === entry.teacherId
                );
              });
              if (activeSiblingStreams.length > 1) {
                jointGroupKey = `${cls.id}::${period}::${entry.subject}::${entry.teacherId}`;
                activeSiblingStreams
                  .filter((js) => js !== section)
                  .forEach((js) => mergedWithLabels.push(js));
              }
            }
          }

          const finalMergedLabels = mergedWithLabels.length > 0 ? mergedWithLabels : undefined;

          if (!entry.teacherId) {
            const proxy = activeOverride.proxyAssignments[slotKey];
            const box: LiveSlotBox = {
              slotKey,
              classId: cls.id,
              section,
              period,
              entryIndex,
              subject: entry.subject,
              room: entry.room,
              originalTeacherId: '',
              effectiveTeacherId: proxy?.proxyTeacherId || '',
              status: proxy ? 'proxy_assigned' : 'needs_proxy',
              reason: 'Unassigned Slot',
              mergedWithLabels: finalMergedLabels,
              proxyAssignment: proxy,
            };
            activeSlots.push(box);
            if (proxy) greenBoxes.push(box);
            else redBoxes.push(box);
            return;
          }

          const unavail = isTeacherUnavailableAtPeriod(entry.teacherId, period);
          if (unavail.unavailable) {
            const proxy = findProxyForSlot(
              slotKey,
              cls.id,
              section,
              period,
              entry.subject,
              entry.teacherId
            );
            const box: LiveSlotBox = {
              slotKey,
              classId: cls.id,
              section,
              period,
              entryIndex,
              subject: entry.subject,
              room: entry.room,
              originalTeacherId: entry.teacherId,
              effectiveTeacherId: proxy?.proxyTeacherId || '',
              status: proxy ? 'proxy_assigned' : 'needs_proxy',
              reason: unavail.reason,
              mergedWithLabels: finalMergedLabels,
              proxyAssignment: proxy,
            };
            activeSlots.push(box);

            // Only push one Red/Green card for a combined XI-XII classroom
            if (!jointGroupKey || !seenJointBoxKeys.has(jointGroupKey)) {
              if (jointGroupKey) seenJointBoxKeys.add(jointGroupKey);
              if (proxy) greenBoxes.push(box);
              else redBoxes.push(box);
            }
            return;
          }

          activeSlots.push({
            slotKey,
            classId: cls.id,
            section,
            period,
            entryIndex,
            subject: entry.subject,
            room: entry.room,
            originalTeacherId: entry.teacherId,
            effectiveTeacherId: entry.teacherId,
            status: 'normal',
            mergedWithLabels: finalMergedLabels,
          });
        });
      }
    }
  }

  // Build LiveTeacherSummary for every active teacher
  const teacherSummaries: LiveTeacherSummary[] = teachers
    .filter((t) => t.active)
    .map((teacher) => {
      const worksToday = teacher.workingDays.includes(dayOfWeek);
      const ov = teacherOverrideMap[teacher.id];

      let status: LiveTeacherSummary['status'] = !worksToday
        ? 'not_working_today'
        : ov?.status || 'present';

      const unavailablePeriods = ov?.unavailablePeriods || [];
      const onDutyFullDay = Boolean(ov?.status === 'on_duty' && ov?.onDutyFullDay);

      let workload = 0;
      const periodStrip: TeacherPeriodStripItem[] = [];

      for (let p = 1; p <= maxDayPeriods; p++) {
        if (!worksToday) {
          periodStrip.push({ period: p, state: 'dismissed', label: 'Off Day' });
          continue;
        }

        const unavail = isTeacherUnavailableAtPeriod(teacher.id, p);
        if (unavail.unavailable) {
          periodStrip.push({
            period: p,
            state: 'unavailable',
            label:
              status === 'absent'
                ? 'Absent'
                : status === 'on_duty'
                  ? 'On Duty'
                  : 'Unavail',
          });
          continue;
        }

        // Check if teacher has regular or proxy slot(s) at period p (counting joint XI-XII once)
        const assignedProxies = activeSlots.filter(
          (b) => b.period === p && b.status === 'proxy_assigned' && b.effectiveTeacherId === teacher.id
        );
        if (assignedProxies.length > 0) {
          workload++;
          const firstPxy = assignedProxies[0];
          const pxyLabel =
            assignedProxies.length > 1
              ? `Pxy ${firstPxy.classId}(${assignedProxies.map((b) => b.section.slice(0, 3)).join('+')})`
              : `Pxy ${firstPxy.classId}-${firstPxy.section}`;
          periodStrip.push({
            period: p,
            state: 'proxy',
            label: pxyLabel,
          });
          continue;
        }

        const regularClasses = activeSlots.filter(
          (b) => b.period === p && b.status === 'normal' && b.effectiveTeacherId === teacher.id
        );
        if (regularClasses.length > 0) {
          workload++;
          const firstCls = regularClasses[0];
          const mergeTag = firstCls.mergedWithLabels?.length ? '+' : '';
          const clsLabel =
            regularClasses.length > 1
              ? `${firstCls.classId} (${regularClasses.map((b) => b.section.slice(0, 3)).join('+')})`
              : `${firstCls.classId}-${firstCls.section}${mergeTag}`;
          periodStrip.push({
            period: p,
            state: 'class',
            label: clsLabel,
          });
          continue;
        }

        // Check if teacher originally had a slot at p that got dismissed or merged away
        const dismissedOrMerged = activeSlots.find(
          (b) =>
            b.period === p &&
            b.originalTeacherId === teacher.id &&
            (b.status === 'dismissed' || b.status === 'merged_away')
        );
        if (dismissedOrMerged) {
          periodStrip.push({
            period: p,
            state: 'free',
            label: dismissedOrMerged.status === 'dismissed' ? 'Free (Chuti)' : 'Free (Merged)',
          });
          continue;
        }

        periodStrip.push({ period: p, state: 'free', label: 'Free' });
      }

      return {
        teacher,
        status,
        unavailablePeriods,
        onDutyFullDay,
        workload,
        periodStrip,
      };
    });

  return {
    date,
    dayOfWeek,
    isSunday: false,
    maxDayPeriods,
    activeSlots,
    redBoxes,
    greenBoxes,
    teacherSummaries,
    dismissedSectionKeys: sectionsOffSet,
  };
}

export function getEligibleProxyCandidates(
  box: LiveSlotBox,
  liveState: LiveDailyState,
  subjects: SubjectItem[]
): ProxyCandidateOption[] {
  if (liveState.isSunday) return [];

  const targetSubjectStream =
    subjects.find((s) => s.name.toLowerCase() === box.subject.toLowerCase())?.stream || 'General';

  return liveState.teacherSummaries
    .filter((summary) => {
      const t = summary.teacher;
      if (t.id === box.originalTeacherId) return false;
      if (summary.status === 'not_working_today' || summary.status === 'absent') return false;
      if (summary.status === 'on_duty' && (summary.onDutyFullDay || summary.unavailablePeriods.includes(box.period))) {
        return false;
      }
      if (summary.status === 'partial_unavailable' && summary.unavailablePeriods.includes(box.period)) {
        return false;
      }

      const periodItem = summary.periodStrip.find((p) => p.period === box.period);
      if (!periodItem) return false;
      // Candidate is only free if not currently teaching a class or another proxy at box.period
      if (periodItem.state === 'class' || periodItem.state === 'proxy' || periodItem.state === 'unavailable') {
        return false;
      }
      return true;
    })
    .map((summary) => {
      const t = summary.teacher;
      const busyPeriods = summary.periodStrip
        .filter((p) => p.state === 'class' || p.state === 'proxy')
        .map((p) => p.period);

      const threeConsec = wouldCreateThreeConsecutive(busyPeriods, box.period);

      let matchScore = 0;
      let matchLabel = 'General Cover';
      if (t.appointmentSubject === box.subject || t.preferredSubjects.includes(box.subject)) {
        matchScore = 40;
        matchLabel = 'Exact Subject';
      } else if (t.capableSubjects.includes(box.subject)) {
        matchScore = 25;
        matchLabel = 'Capable Subject';
      } else if (t.stream === targetSubjectStream) {
        matchScore = 15;
        matchLabel = `Same Stream (${t.stream})`;
      }

      const score = matchScore - summary.workload * 22 - (threeConsec ? 150 : 0);

      return {
        teacher: t,
        todayWorkload: summary.workload,
        todayPeriods: summary.periodStrip,
        wouldCauseThreeConsecutive: threeConsec,
        subjectMatchLabel: matchLabel,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export interface MergeOptionAnalysis {
  target: MergeClassTarget;
  label: string;
  teacherWorkloads: { teacherName: string; subject: string; period: number; workload: number; unavailable: boolean }[];
  averageWorkload: number;
  unavailableCount: number;
  isRecommended: boolean;
  reason: string;
}

export function analyzeMergeOptions(
  targets: MergeClassTarget[],
  liveState: LiveDailyState,
  teachers: Teacher[]
): MergeOptionAnalysis[] {
  if (targets.length === 0) return [];
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const summaryMap = new Map(liveState.teacherSummaries.map((s) => [s.teacher.id, s]));

  const analyses: MergeOptionAnalysis[] = targets.map((target) => {
    const slots = liveState.activeSlots.filter(
      (s) =>
        s.classId === target.classId &&
        s.section === target.section &&
        s.status !== 'dismissed'
    );

    const workloads = slots.map((s) => {
      const tId = s.effectiveTeacherId || s.originalTeacherId;
      const t = teacherMap.get(tId);
      const sum = summaryMap.get(tId);
      const unavail = !tId || s.status === 'needs_proxy';
      return {
        teacherName: t ? t.shortName || t.name : 'Unassigned',
        subject: s.subject,
        period: s.period,
        workload: sum?.workload || 0,
        unavailable: unavail,
      };
    });

    const unavailableCount = workloads.filter((w) => w.unavailable).length;
    const totalLoad = workloads.reduce((acc, w) => acc + w.workload, 0);
    const averageWorkload = workloads.length > 0 ? Number((totalLoad / workloads.length).toFixed(1)) : 0;

    return {
      target,
      label: `${target.classId}-${target.section}`,
      teacherWorkloads: workloads,
      averageWorkload,
      unavailableCount,
      isRecommended: false,
      reason: '',
    };
  });

  // Recommend option with fewest unavailable/absent teachers, and lowest average daily workload (balances daily loads & minimizes disruptions)
  const ranked = [...analyses].sort((a, b) => {
    if (a.unavailableCount !== b.unavailableCount) return a.unavailableCount - b.unavailableCount;
    return a.averageWorkload - b.averageWorkload;
  });

  if (ranked.length > 0) {
    const best = ranked[0];
    best.isRecommended = true;
    best.reason =
      best.unavailableCount === 0
        ? `All assigned teachers present · lightest avg daily workload (${best.averageWorkload} periods)`
        : `Fewest uncovered slots (${best.unavailableCount}) · avg workload ${best.averageWorkload} periods`;
  }

  return analyses;
}

export interface EarlyLeaveSwapSuggestion {
  id: string;
  departingTeacher: Teacher;
  partnerTeacher: Teacher;
  earlierPeriod: number;
  laterPeriod: number;
  earlierClassId: string;
  earlierSection: string;
  earlierSubject: string;
  laterClassId: string;
  laterSection: string;
  laterSubject: string;
  departingCreates3Consec: boolean;
  partnerCreates3Consec: boolean;
  partnerWorkload: number;
  departingNewFinishPeriod: number;
  qualityScore: number;
}

export function findEarlyLeaveSwapOptions(
  departingTeacherId: string,
  liveState: LiveDailyState,
  teachers: Teacher[]
): EarlyLeaveSwapSuggestion[] {
  if (liveState.isSunday) return [];

  const depSummary = liveState.teacherSummaries.find((s) => s.teacher.id === departingTeacherId);
  if (!depSummary || depSummary.status === 'absent' || depSummary.status === 'not_working_today') {
    return [];
  }

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const depBusyPeriods = depSummary.periodStrip
    .filter((p) => p.state === 'class' || p.state === 'proxy')
    .map((p) => p.period);

  if (depBusyPeriods.length === 0) return [];

  const maxPeriod = Math.max(...depBusyPeriods);
  const gapPeriods = depSummary.periodStrip
    .filter((p) => p.period < maxPeriod && p.state === 'free')
    .map((p) => p.period);

  if (gapPeriods.length === 0) return [];

  // Look at departing teacher's later classes (starting from latest backward)
  const depLaterSlots = liveState.activeSlots
    .filter(
      (s) =>
        s.status === 'normal' &&
        s.effectiveTeacherId === departingTeacherId &&
        s.period > Math.min(...gapPeriods)
    )
    .sort((a, b) => b.period - a.period);

  const suggestions: EarlyLeaveSwapSuggestion[] = [];

  for (const laterSlot of depLaterSlots) {
    for (const gapP of gapPeriods) {
      if (gapP >= laterSlot.period) continue;

      // Find teachers currently teaching a normal active class at gapP
      const gapSlots = liveState.activeSlots.filter(
        (s) => s.period === gapP && s.status === 'normal' && s.effectiveTeacherId !== departingTeacherId
      );

      for (const earlySlot of gapSlots) {
        const partner = teacherMap.get(earlySlot.effectiveTeacherId);
        if (!partner) continue;
        const partnerSummary = liveState.teacherSummaries.find((s) => s.teacher.id === partner.id);
        if (!partnerSummary) continue;

        // Partner must be FREE at laterSlot.period and working/available
        const partnerAtLater = partnerSummary.periodStrip.find((p) => p.period === laterSlot.period);
        if (!partnerAtLater || partnerAtLater.state !== 'free') continue;

        // Check consecutive period rule after swap
        const depAfterPeriods = depBusyPeriods
          .filter((p) => p !== laterSlot.period)
          .concat(gapP);
        const dep3Consec = wouldCreateThreeConsecutive(depAfterPeriods, gapP);

        const partnerBusyPeriods = partnerSummary.periodStrip
          .filter((p) => p.state === 'class' || p.state === 'proxy')
          .map((p) => p.period);
        const partnerAfterPeriods = partnerBusyPeriods
          .filter((p) => p !== gapP)
          .concat(laterSlot.period);
        const partner3Consec = wouldCreateThreeConsecutive(partnerAfterPeriods, laterSlot.period);

        const newMaxPeriod = Math.max(...depAfterPeriods);
        const periodsSaved = maxPeriod - newMaxPeriod;

        const qualityScore =
          periodsSaved * 30 -
          (dep3Consec ? 60 : 0) -
          (partner3Consec ? 60 : 0) -
          Math.abs(depSummary.workload - partnerSummary.workload) * 5;

        suggestions.push({
          id: `${gapP}_${laterSlot.period}_${partner.id}_${earlySlot.classId}_${earlySlot.section}`,
          departingTeacher: depSummary.teacher,
          partnerTeacher: partner,
          earlierPeriod: gapP,
          laterPeriod: laterSlot.period,
          earlierClassId: earlySlot.classId,
          earlierSection: earlySlot.section,
          earlierSubject: earlySlot.subject,
          laterClassId: laterSlot.classId,
          laterSection: laterSlot.section,
          laterSubject: laterSlot.subject,
          departingCreates3Consec: dep3Consec,
          partnerCreates3Consec: partner3Consec,
          partnerWorkload: partnerSummary.workload,
          departingNewFinishPeriod: newMaxPeriod,
          qualityScore,
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.qualityScore - a.qualityScore).slice(0, 12);
}
