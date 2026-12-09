import {
  ClassSubjectQuota,
  DAYS_OF_WEEK,
  DayOfWeek,
  HSStreamName,
  RoutineConflict,
  RoutineEntry,
  RoutineSlot,
  SchoolProfile,
  StreamType,
  SubjectItem,
  Teacher,
} from '../types/school';
import {
  buildDefaultClassSubjectsForClass,
  getPeriodsForClassDay,
} from '../data/defaults';

export function makeSlotId(
  day: DayOfWeek,
  classId: string,
  section: string,
  period: number
): string {
  return `${day}_${classId}_${section}_${period}`;
}

export function getTeacherDisplayName(teacher: Teacher | undefined): string {
  if (!teacher) return 'Unassigned';
  return teacher.shortName || teacher.name;
}

export function getConsecutiveRun(periods: number[], candidatePeriod: number): number {
  const set = new Set([...periods, candidatePeriod]);
  let run = 1;
  let p = candidatePeriod - 1;
  while (set.has(p)) {
    run++;
    p--;
  }
  p = candidatePeriod + 1;
  while (set.has(p)) {
    run++;
    p++;
  }
  return run;
}

export function wouldCreateThreeConsecutive(
  periods: number[],
  candidatePeriod: number
): boolean {
  return getConsecutiveRun(periods, candidatePeriod) >= 3;
}

function getStreamForSubject(subjectName: string, subjects: SubjectItem[]): StreamType {
  const found = subjects.find((s) => s.name.toLowerCase() === subjectName.toLowerCase());
  return found ? found.stream : 'General';
}

function isCoreSubject(subjectName: string, subjects: SubjectItem[]): boolean {
  const found = subjects.find((s) => s.name.toLowerCase() === subjectName.toLowerCase());
  return found ? found.isCore : true;
}

function isActivitySubject(subjectName: string, subjects: SubjectItem[]): boolean {
  const found = subjects.find((s) => s.name.toLowerCase() === subjectName.toLowerCase());
  return found ? found.isActivity : false;
}

export function getConfiguredQuotasForTarget(
  profile: SchoolProfile,
  classId: string,
  sectionOrStream: string
): ClassSubjectQuota[] {
  if (classId === 'XI' || classId === 'XII') {
    const hs = profile.hsSettings?.[classId];
    if (hs) {
      const streamQuotas = hs.streamSubjects?.[sectionOrStream as HSStreamName];
      if (streamQuotas && streamQuotas.length > 0) return streamQuotas;
    }
    return [];
  }
  const configured = profile.classSubjects?.[classId];
  if (configured && configured.length > 0) return configured;
  return buildDefaultClassSubjectsForClass(classId, profile.schoolType);
}

export interface JointStreamInfo {
  isJoint: boolean;
  jointStreams: HSStreamName[];
  tag: string;
}

export function getJointStreamsForHSSubject(
  profile: SchoolProfile,
  classId: string,
  stream: string,
  subjectName: string
): JointStreamInfo {
  if (classId !== 'XI' && classId !== 'XII') {
    return { isJoint: false, jointStreams: [], tag: '' };
  }
  const hs = profile.hsSettings?.[classId];
  if (!hs) return { isJoint: false, jointStreams: [], tag: '' };

  const enabled = new Set(hs.enabledStreams);
  const sName = stream as HSStreamName;
  if (!enabled.has(sName)) return { isJoint: false, jointStreams: [], tag: '' };

  const combined = new Set<HSStreamName>([sName]);
  const tags: string[] = [];

  if (
    hs.commonCompulsorySubjects.includes(subjectName) &&
    hs.commonCompulsoryStreams.includes(sName)
  ) {
    hs.commonCompulsoryStreams.forEach((st) => {
      if (enabled.has(st)) combined.add(st);
    });
    tags.push('Common');
  }

  if (
    (sName === 'Science' || sName === 'Bio-Science') &&
    hs.scienceBioSharedSubjects.includes(subjectName)
  ) {
    (['Science', 'Bio-Science'] as HSStreamName[]).forEach((st) => {
      if (enabled.has(st)) combined.add(st);
    });
    tags.push('Sci+Bio');
  }

  if (
    (sName === 'Arts' || sName === 'Bio-Science') &&
    hs.artsBioSharedSubjects.includes(subjectName)
  ) {
    (['Arts', 'Bio-Science'] as HSStreamName[]).forEach((st) => {
      if (enabled.has(st)) combined.add(st);
    });
    tags.push('Arts+Bio');
  }

  const jointStreams = hs.enabledStreams.filter((st) => combined.has(st));
  return {
    isJoint: jointStreams.length > 1,
    jointStreams,
    tag: jointStreams.length > 1 ? tags.join(' & ') : '',
  };
}

export function isValidJointBooking(
  dupSlots: RoutineSlot[],
  teacherId: string,
  profile: SchoolProfile
): boolean {
  if (dupSlots.length <= 1) return true;
  // Duplicate occurrences within the exact same class-section slot are never a valid joint booking
  const uniqueSections = new Set(dupSlots.map((s) => `${s.classId}::${s.section}`));
  if (uniqueSections.size !== dupSlots.length) return false;

  const first = dupSlots[0];
  if (first.classId !== 'XI' && first.classId !== 'XII') return false;

  const firstEntry = first.entries.find((e) => e.teacherId === teacherId);
  if (!firstEntry || !firstEntry.subject) return false;

  // All duplicate slots must be the same HS class, same subject, and allowed joint streams
  const allowedSet = new Set(
    getJointStreamsForHSSubject(profile, first.classId, first.section, firstEntry.subject)
      .jointStreams
  );
  if (allowedSet.size <= 1) return false;

  return dupSlots.every((s) => {
    if (s.classId !== first.classId) return false;
    const ent = s.entries.find((e) => e.teacherId === teacherId);
    if (!ent || ent.subject !== firstEntry.subject) return false;
    return allowedSet.has(s.section as HSStreamName);
  });
}

function scoreTeacherForSubject(
  teacher: Teacher,
  subjectName: string,
  classId: string,
  profile: SchoolProfile,
  subjects: SubjectItem[]
): number {
  if (profile.schoolType === 'Primary' || ['PP', 'I', 'II', 'III', 'IV'].includes(classId)) {
    const idx = teacher.preferredSubjects.indexOf(subjectName);
    if (idx === 0) return 100;
    if (idx === 1) return 85;
    if (idx === 2) return 70;
    if (teacher.appointmentSubject === subjectName) return 80;
    if (teacher.capableSubjects.includes(subjectName)) return 60;
    return 35;
  }

  if (teacher.appointmentSubject === subjectName) return 100;
  if (teacher.capableSubjects.includes(subjectName)) return 75;

  // Stream-based related subject fallback (especially for Classes V-VIII)
  const subjStream = getStreamForSubject(subjectName, subjects);
  const isMiddle = ['V', 'VI', 'VII', 'VIII'].includes(classId);
  if (teacher.stream === subjStream) {
    return isMiddle ? 55 : 40;
  }
  if (
    isMiddle &&
    ((teacher.stream === 'Arts' && subjStream === 'Language') ||
      (teacher.stream === 'Language' && subjStream === 'Arts'))
  ) {
    return 38;
  }

  return 10;
}

export function generateAutoRoutine(
  profile: SchoolProfile,
  teachers: Teacher[],
  subjects: SubjectItem[],
  existingSlots: RoutineSlot[],
  keepLocked: boolean
): RoutineSlot[] {
  const activeTeachers = teachers.filter((t) => t.active);
  const enabledClasses = profile.classes.filter((c) => c.enabled);
  const periodsPerDay = profile.periodsPerDay;

  const existingMap = new Map<string, RoutineSlot>();
  for (const s of existingSlots) {
    existingMap.set(s.id, s);
  }

  // Track teacher bookings: day -> period -> Set<teacherId>
  const busyMap = new Map<string, Set<string>>();
  // Track teacher daily unique periods: `${day}_${teacherId}` -> Set<number>
  const teacherDayPeriods = new Map<string, Set<number>>();
  // Track teacher weekly unique periods: teacherId -> number
  const teacherWeeklyCount = new Map<string, number>();

  for (const t of activeTeachers) {
    teacherWeeklyCount.set(t.id, 0);
    for (const d of DAYS_OF_WEEK) {
      teacherDayPeriods.set(`${d}_${t.id}`, new Set());
    }
  }

  const slotResultMap = new Map<string, RoutineSlot>();

  const markTeacherAssigned = (day: DayOfWeek, period: number, teacherId: string) => {
    if (!teacherId) return;
    const busyKey = `${day}_${period}`;
    if (!busyMap.has(busyKey)) busyMap.set(busyKey, new Set());
    busyMap.get(busyKey)!.add(teacherId);

    const tdKey = `${day}_${teacherId}`;
    const periodSet = teacherDayPeriods.get(tdKey) || new Set<number>();
    if (!periodSet.has(period)) {
      periodSet.add(period);
      teacherDayPeriods.set(tdKey, periodSet);
      teacherWeeklyCount.set(teacherId, (teacherWeeklyCount.get(teacherId) || 0) + 1);
    }
  };

  // Track subject weekly counts per `${classId}::${section}` -> Map<subject, number>
  const sectionSubjectCount = new Map<string, Map<string, number>>();
  const incSectionSubject = (classId: string, section: string, subject: string) => {
    const key = `${classId}::${section}`;
    if (!sectionSubjectCount.has(key)) sectionSubjectCount.set(key, new Map());
    const m = sectionSubjectCount.get(key)!;
    m.set(subject, (m.get(subject) || 0) + 1);
  };
  const getSectionSubjectCount = (classId: string, section: string, subject: string) =>
    sectionSubjectCount.get(`${classId}::${section}`)?.get(subject) || 0;

  // First pass: preserve locked slots if requested and within day-class period limit
  const lockedIds = new Set<string>();
  for (const day of DAYS_OF_WEEK) {
    for (const cls of enabledClasses) {
      for (const section of cls.sectionNames) {
        const dayLimit = getPeriodsForClassDay(profile, cls.id, day, section);
        for (let period = 1; period <= dayLimit; period++) {
          const id = makeSlotId(day, cls.id, section, period);
          const prev = existingMap.get(id);
          if (keepLocked && prev && prev.locked && prev.entries.length > 0) {
            lockedIds.add(id);
            const cloned: RoutineSlot = {
              ...prev,
              entries: prev.entries.map((e) => ({ ...e })),
              locked: true,
            };
            slotResultMap.set(id, cloned);
            for (const entry of cloned.entries) {
              if (entry.teacherId) {
                markTeacherAssigned(day, period, entry.teacherId);
              }
              if (entry.subject) {
                incSectionSubject(cls.id, section, entry.subject);
              }
            }
          }
        }
      }
    }
  }

  const pickBestTeacher = (
    day: DayOfWeek,
    period: number,
    classId: string,
    subjectName: string,
    excludeTeacherIds: Set<string> = new Set()
  ): Teacher | null => {
    const busyKey = `${day}_${period}`;
    const busySet = busyMap.get(busyKey) || new Set<string>();

    const eligible = activeTeachers.filter((t) => {
      if (excludeTeacherIds.has(t.id)) return false;
      if (!t.workingDays.includes(day)) return false;
      if (busySet.has(t.id)) return false;
      const dayPeriods = Array.from(teacherDayPeriods.get(`${day}_${t.id}`) || []);
      if (dayPeriods.length >= t.maxDailyPeriods) return false;
      const weekCount = teacherWeeklyCount.get(t.id) || 0;
      if (weekCount >= t.maxWeeklyPeriods) return false;
      return true;
    });

    if (eligible.length === 0) return null;

    const ranked = eligible
      .map((t) => {
        const dayPeriods = Array.from(teacherDayPeriods.get(`${day}_${t.id}`) || []);
        const threeConsec = wouldCreateThreeConsecutive(dayPeriods, period);
        const subjScore = scoreTeacherForSubject(t, subjectName, classId, profile, subjects);
        const weekCount = teacherWeeklyCount.get(t.id) || 0;
        const utilRatio = weekCount / Math.max(1, t.maxWeeklyPeriods);
        const dailyRatio = dayPeriods.length / Math.max(1, t.maxDailyPeriods);

        const composite =
          (threeConsec ? -1200 : 0) +
          subjScore * 1.45 -
          utilRatio * 95 -
          dailyRatio * 55;

        return { teacher: t, composite };
      })
      .sort((a, b) => b.composite - a.composite);

    return ranked[0]?.teacher || null;
  };

  // Helper to get subjects taught today in a given class/section
  const getDaySubjectsUsed = (day: DayOfWeek, classId: string, section: string): Set<string> => {
    const used = new Set<string>();
    for (let p = 1; p <= periodsPerDay; p++) {
      const s = slotResultMap.get(makeSlotId(day, classId, section, p));
      s?.entries.forEach((e) => e.subject && used.add(e.subject));
    }
    return used;
  };

  // Second pass A: Schedule Class XI and XII Streams with Joint/Common & Parallel rules
  const hsClasses = enabledClasses.filter((c) => c.id === 'XI' || c.id === 'XII');
  for (const hsCls of hsClasses) {
    const streams = hsCls.sectionNames as HSStreamName[];

    DAYS_OF_WEEK.forEach((day, dayIdx) => {
      for (let pOffset = 0; pOffset < periodsPerDay; pOffset++) {
        // Rotate period order lightly or sequential 1..periodsPerDay
        const period = pOffset + 1;
        const beforeTiffin = period <= profile.tiffinAfterPeriod;

        // First process streams whose subjects might be joint (Science, Bio-Science, Arts, Commerce)
        // Rotate stream start index by day + period so streams get balanced priority
        const orderedStreams = streams
          .map((st, idx) => ({ st, order: (idx + dayIdx + pOffset) % streams.length }))
          .sort((a, b) => a.order - b.order)
          .map((x) => x.st);

        for (const stream of orderedStreams) {
          const streamDayLimit = getPeriodsForClassDay(profile, hsCls.id, day, stream);
          if (period > streamDayLimit) continue; // Outside configured periods for this HS stream & day

          const slotId = makeSlotId(day, hsCls.id, stream, period);
          if (slotResultMap.has(slotId)) continue; // Already filled via lock or joint sync

          const quotas = getConfiguredQuotasForTarget(profile, hsCls.id, stream);
          if (quotas.length === 0) {
            slotResultMap.set(slotId, {
              id: slotId,
              day,
              classId: hsCls.id,
              section: stream,
              period,
              entries: [],
              locked: false,
            });
            continue;
          }

          const usedToday = getDaySubjectsUsed(day, hsCls.id, stream);

          // Rank stream subjects by remaining quota & freshness today & coreBeforeTiffin & joint readiness
          const rankedSubjects = quotas
            .map((q) => {
              const scheduled = getSectionSubjectCount(hsCls.id, stream, q.subject);
              const remaining = q.weeklyPeriods - scheduled;
              const alreadyToday = usedToday.has(q.subject);
              const jointInfo = getJointStreamsForHSSubject(profile, hsCls.id, stream, q.subject);

              // Check if joint partner streams are also active and free at this period
              const jointPartnersFree =
                !jointInfo.isJoint ||
                jointInfo.jointStreams.every((js) => {
                  if (period > getPeriodsForClassDay(profile, hsCls.id, day, js)) return false;
                  if (js === stream) return true;
                  const partnerId = makeSlotId(day, hsCls.id, js, period);
                  return !slotResultMap.has(partnerId);
                });

              const coreBonus =
                beforeTiffin && profile.coreBeforeTiffin && isCoreSubject(q.subject, subjects)
                  ? 18
                  : 0;
              const activityPenalty =
                beforeTiffin && isActivitySubject(q.subject, subjects) ? -40 : 0;

              const score =
                remaining * 25 +
                (remaining > 0 ? 50 : -120) +
                (alreadyToday ? -35 : 30) +
                coreBonus +
                activityPenalty +
                (jointInfo.isJoint && jointPartnersFree ? 12 : 0) +
                (jointInfo.isJoint && !jointPartnersFree ? -200 : 0);

              return { subject: q.subject, score, jointInfo, jointPartnersFree };
            })
            .sort((a, b) => b.score - a.score);

          // Choose top subject that has an available teacher
          let picked = rankedSubjects[0];
          let pickedTeacher = picked
            ? pickBestTeacher(day, period, hsCls.id, picked.subject)
            : null;

          if (
            pickedTeacher &&
            scoreTeacherForSubject(pickedTeacher, picked.subject, hsCls.id, profile, subjects) < 50
          ) {
            for (const cand of rankedSubjects.slice(1, 5)) {
              const t = pickBestTeacher(day, period, hsCls.id, cand.subject);
              if (
                t &&
                scoreTeacherForSubject(t, cand.subject, hsCls.id, profile, subjects) >= 75
              ) {
                picked = cand;
                pickedTeacher = t;
                break;
              }
            }
          }

          if (!picked) continue;

          const teacherId = pickedTeacher?.id || '';
          if (teacherId) markTeacherAssigned(day, period, teacherId);

          if (picked.jointInfo.isJoint && picked.jointPartnersFree) {
            // Schedule across all joint streams simultaneously in this period under the same teacher!
            for (const js of picked.jointInfo.jointStreams) {
              const jsId = makeSlotId(day, hsCls.id, js, period);
              if (slotResultMap.has(jsId)) continue;
              incSectionSubject(hsCls.id, js, picked.subject);
              slotResultMap.set(jsId, {
                id: jsId,
                day,
                classId: hsCls.id,
                section: js,
                period,
                entries: [{ subject: picked.subject, teacherId }],
                locked: false,
              });
            }
          } else {
            // Check if this subject belongs to an explicit Parallel / Split rule for this stream
            const hsStreamPairs =
              profile.hsSettings?.[hsCls.id as 'XI' | 'XII']?.parallelPairs || [];
            const matchingPair = hsStreamPairs.find(
              (pr) => pr.stream === stream && pr.subjects.includes(picked.subject)
            );

            if (matchingPair && matchingPair.subjects.length > 1) {
              const parallelEntries: RoutineEntry[] = [];
              const usedTeachersInSlot = new Set<string>();
              const primaryIdx = matchingPair.subjects.indexOf(picked.subject);
              parallelEntries.push({
                subject: picked.subject,
                teacherId,
                room: matchingPair.rooms?.[primaryIdx] || 'Room 1',
              });
              if (teacherId) usedTeachersInSlot.add(teacherId);
              incSectionSubject(hsCls.id, stream, picked.subject);

              matchingPair.subjects.forEach((partnerSub, subIdx) => {
                if (partnerSub === picked.subject) return;
                const pQuota = quotas.find((q) => q.subject === partnerSub);
                const pRem = pQuota
                  ? pQuota.weeklyPeriods - getSectionSubjectCount(hsCls.id, stream, partnerSub)
                  : 1;
                if (pRem <= 0) return;

                const partnerTeacher = pickBestTeacher(
                  day,
                  period,
                  hsCls.id,
                  partnerSub,
                  usedTeachersInSlot
                );
                if (!partnerTeacher) return;

                markTeacherAssigned(day, period, partnerTeacher.id);
                usedTeachersInSlot.add(partnerTeacher.id);
                incSectionSubject(hsCls.id, stream, partnerSub);
                parallelEntries.push({
                  subject: partnerSub,
                  teacherId: partnerTeacher.id,
                  room: matchingPair.rooms?.[subIdx] || `Room ${parallelEntries.length + 1}`,
                });
              });

              slotResultMap.set(slotId, {
                id: slotId,
                day,
                classId: hsCls.id,
                section: stream,
                period,
                entries: parallelEntries,
                locked: false,
              });
            } else {
              incSectionSubject(hsCls.id, stream, picked.subject);
              slotResultMap.set(slotId, {
                id: slotId,
                day,
                classId: hsCls.id,
                section: stream,
                period,
                entries: [{ subject: picked.subject, teacherId }],
                locked: false,
              });
            }
          }
        }
      }
    });

    // Parallel Split Overflow Pass for XI-XII:
    // If any stream still has unfulfilled weekly quotas after filling 1 period per slot,
    // pair remaining subjects simultaneously in separate rooms with distinct free teachers!
    for (const stream of streams) {
      const quotas = getConfiguredQuotasForTarget(profile, hsCls.id, stream);
      for (const q of quotas) {
        let remaining = q.weeklyPeriods - getSectionSubjectCount(hsCls.id, stream, q.subject);
        let guard = 0;
        while (remaining > 0 && guard < 18) {
          guard++;
          let placed = false;

          for (const day of DAYS_OF_WEEK) {
            if (placed) break;
            const streamDayLimit = getPeriodsForClassDay(profile, hsCls.id, day, stream);
            const dayUsed = getDaySubjectsUsed(day, hsCls.id, stream);
            if (dayUsed.has(q.subject)) continue;

            for (let period = 1; period <= streamDayLimit; period++) {
              const sid = makeSlotId(day, hsCls.id, stream, period);
              const existingSlot = slotResultMap.get(sid);
              if (!existingSlot || existingSlot.locked) continue;
              if (existingSlot.entries.length >= 4) continue;
              if (existingSlot.entries.some((e) => e.subject === q.subject)) continue;

              // Never split a common compulsory or joint stream classroom slot
              const hasJointEntry = existingSlot.entries.some(
                (e) => getJointStreamsForHSSubject(profile, hsCls.id, stream, e.subject).isJoint
              );
              if (hasJointEntry) continue;

              const usedTeachersHere = new Set(
                existingSlot.entries.map((e) => e.teacherId).filter(Boolean)
              );
              const splitTeacher = pickBestTeacher(
                day,
                period,
                hsCls.id,
                q.subject,
                usedTeachersHere
              );
              if (!splitTeacher) continue;

              markTeacherAssigned(day, period, splitTeacher.id);
              incSectionSubject(hsCls.id, stream, q.subject);

              const normalizedEntries = existingSlot.entries.map((e, i) => ({
                ...e,
                room: e.room || `Room ${i + 1}`,
              }));
              normalizedEntries.push({
                subject: q.subject,
                teacherId: splitTeacher.id,
                room: `Room ${normalizedEntries.length + 1}`,
              });
              existingSlot.entries = normalizedEntries;
              remaining--;
              placed = true;
              break;
            }
          }

          if (!placed) break;
        }
      }
    }
  }

  // Second pass B: Standard classes (PP - X) obeying Class-Wise Subject Quotas
  const stdClasses = enabledClasses.filter((c) => c.id !== 'XI' && c.id !== 'XII');
  DAYS_OF_WEEK.forEach((day, dayIdx) => {
    const rotatedClasses = stdClasses
      .map((c, idx) => ({ c, order: (idx + dayIdx) % Math.max(1, stdClasses.length) }))
      .sort((a, b) => a.order - b.order)
      .map((x) => x.c);

    for (const cls of rotatedClasses) {
      const quotas = getConfiguredQuotasForTarget(profile, cls.id, cls.sectionNames[0] || 'A');
      const isMiddleOrHigh = ['V', 'VI', 'VII', 'VIII', 'IX', 'X'].includes(cls.id);

      cls.sectionNames.forEach((section, secIdx) => {
        const classDayLimit = getPeriodsForClassDay(profile, cls.id, day, section);
        for (let period = 1; period <= classDayLimit; period++) {
          const id = makeSlotId(day, cls.id, section, period);
          if (lockedIds.has(id) || slotResultMap.has(id)) continue;

          const beforeTiffin = period <= profile.tiffinAfterPeriod;
          const usedToday = getDaySubjectsUsed(day, cls.id, section);

          const ranked = quotas
            .map((q, qIdx) => {
              const scheduled = getSectionSubjectCount(cls.id, section, q.subject);
              const remaining = q.weeklyPeriods - scheduled;
              const alreadyToday = usedToday.has(q.subject);
              const isAct = isActivitySubject(q.subject, subjects);
              const isCore = isCoreSubject(q.subject, subjects);

              const rotationBias = ((qIdx + dayIdx * 3 + secIdx * 2 + period) % Math.max(1, quotas.length)) * 0.5;
              const activityWindowBonus =
                isMiddleOrHigh && !beforeTiffin && isAct && remaining > 0 ? 22 : 0;
              const activityBeforeTiffinPenalty =
                beforeTiffin && isAct ? -80 : 0;
              const coreBeforeTiffinBonus =
                beforeTiffin && profile.coreBeforeTiffin && isCore ? 24 : 0;

              const score =
                remaining * 28 +
                (remaining > 0 ? 50 : -150) +
                (alreadyToday ? -42 : 34) +
                coreBeforeTiffinBonus +
                activityWindowBonus +
                activityBeforeTiffinPenalty +
                rotationBias;

              return { subject: q.subject, score };
            })
            .sort((a, b) => b.score - a.score);

          let chosenSubject = ranked[0]?.subject || 'Bengali';
          let bestTeacher = pickBestTeacher(day, period, cls.id, chosenSubject);

          if (
            bestTeacher &&
            scoreTeacherForSubject(bestTeacher, chosenSubject, cls.id, profile, subjects) < 50
          ) {
            for (const cand of ranked.slice(1, 5)) {
              if (
                beforeTiffin &&
                profile.coreBeforeTiffin &&
                !isCoreSubject(cand.subject, subjects)
              ) {
                continue;
              }
              const altTeacher = pickBestTeacher(day, period, cls.id, cand.subject);
              if (
                altTeacher &&
                scoreTeacherForSubject(altTeacher, cand.subject, cls.id, profile, subjects) >= 75
              ) {
                chosenSubject = cand.subject;
                bestTeacher = altTeacher;
                break;
              }
            }
          }

          const entries: RoutineEntry[] = [];
          if (bestTeacher) {
            markTeacherAssigned(day, period, bestTeacher.id);
            entries.push({ subject: chosenSubject, teacherId: bestTeacher.id });
          } else {
            entries.push({ subject: chosenSubject, teacherId: '' });
          }
          incSectionSubject(cls.id, section, chosenSubject);

          slotResultMap.set(id, {
            id,
            day,
            classId: cls.id,
            section,
            period,
            entries,
            locked: false,
          });
        }
      });
    }
  });

  return Array.from(slotResultMap.values());
}

export function detectRoutineConflicts(
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[]
): RoutineConflict[] {
  const conflicts: RoutineConflict[] = [];
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const doubleBookIndex = new Map<string, RoutineSlot[]>();
  const consecutiveIndex = new Map<string, Map<number, string>>();

  const enabledClassMap = new Map(
    profile.classes.filter((c) => c.enabled).map((c) => [c.id, c])
  );

  const roomBookIndex = new Map<string, { slot: RoutineSlot; room: string; entry: RoutineEntry }[]>();

  for (const slot of slots) {
    const clsCfg = enabledClassMap.get(slot.classId);
    if (!clsCfg || !clsCfg.sectionNames.includes(slot.section)) continue;
    const dayLimit = getPeriodsForClassDay(profile, slot.classId, slot.day, slot.section);

    if (slot.period > dayLimit) {
      if (slot.entries.some((e) => Boolean(e.subject || e.teacherId))) {
        const assignedEntry = slot.entries.find((e) => e.teacherId);
        const teacher = assignedEntry?.teacherId ? teacherMap.get(assignedEntry.teacherId) : undefined;
        conflicts.push({
          id: `plimit_${slot.id}`,
          type: 'period_limit_exceeded',
          severity: 'warning',
          day: slot.day,
          period: slot.period,
          teacherId: teacher?.id || '',
          teacherName: teacher?.name || 'Unassigned',
          message: `Class ${slot.classId}-${slot.section} is limited to ${dayLimit} period(s) on ${slot.day}, but has an entry in Period ${slot.period}.`,
          affectedSlotIds: [slot.id],
          suggestion: `Clear Period ${slot.period} on ${slot.day} or increase ${slot.classId} ${slot.day} period limit in School Profile.`,
        });
      }
      continue;
    }

    // Intra-slot simultaneous parallel checks (same teacher or same room inside the same period)
    const seenTeachersInSlot = new Set<string>();
    const seenRoomsInSlot = new Map<string, string>();
    for (const entry of slot.entries) {
      const cleanRoom = entry.room?.trim();
      if (cleanRoom && slot.entries.length > 1) {
        const normRoom = cleanRoom.toLowerCase();
        if (seenRoomsInSlot.has(normRoom)) {
          conflicts.push({
            id: `room_intra_${slot.id}_${normRoom}`,
            type: 'room_conflict',
            severity: 'error',
            day: slot.day,
            period: slot.period,
            teacherId: entry.teacherId || '',
            teacherName: teacherMap.get(entry.teacherId)?.name || 'Room Conflict',
            message: `${cleanRoom} is assigned to multiple parallel subjects simultaneously in Class ${slot.classId}-${slot.section} (${slot.day} P${slot.period}).`,
            affectedSlotIds: [slot.id],
            suggestion: `Assign separate rooms (e.g. Room 1, Room 2) for parallel subjects in Class ${slot.classId}-${slot.section} P${slot.period}.`,
          });
        } else {
          seenRoomsInSlot.set(normRoom, cleanRoom);
        }
      }

      if (cleanRoom) {
        const rKey = `${slot.day}_${slot.period}_${cleanRoom.toLowerCase()}`;
        if (!roomBookIndex.has(rKey)) roomBookIndex.set(rKey, []);
        roomBookIndex.get(rKey)!.push({ slot, room: cleanRoom, entry });
      }

      if (!entry.teacherId) continue;
      const teacher = teacherMap.get(entry.teacherId);
      if (!teacher) continue;

      if (seenTeachersInSlot.has(teacher.id)) {
        conflicts.push({
          id: `db_intra_${slot.id}_${teacher.id}`,
          type: 'double_booking',
          severity: 'error',
          day: slot.day,
          period: slot.period,
          teacherId: teacher.id,
          teacherName: teacher.name,
          message: `${teacher.name} is assigned to multiple simultaneous parallel subjects in Class ${slot.classId}-${slot.section} (${slot.day} P${slot.period}).`,
          affectedSlotIds: [slot.id],
          suggestion: `Assign a separate teacher for each parallel subject in Class ${slot.classId}-${slot.section} P${slot.period}.`,
        });
        continue;
      }
      seenTeachersInSlot.add(teacher.id);

      if (!teacher.workingDays.includes(slot.day)) {
        conflicts.push({
          id: `wd_${slot.id}_${teacher.id}`,
          type: 'working_day_violation',
          severity: 'error',
          day: slot.day,
          period: slot.period,
          teacherId: teacher.id,
          teacherName: teacher.name,
          message: `${teacher.name} (${teacher.role}) does not attend on ${slot.day}, but is assigned Class ${slot.classId}-${slot.section} (P${slot.period}).`,
          affectedSlotIds: [slot.id],
          suggestion: `Reassign Class ${slot.classId}-${slot.section} P${slot.period} to a teacher working on ${slot.day}.`,
        });
      }

      const dbKey = `${slot.day}_${slot.period}_${teacher.id}`;
      if (!doubleBookIndex.has(dbKey)) doubleBookIndex.set(dbKey, []);
      doubleBookIndex.get(dbKey)!.push(slot);

      // Deduplicate by period number for consecutive period check (combined XI-XII counts as 1 period!)
      const cKey = `${slot.day}_${teacher.id}`;
      if (!consecutiveIndex.has(cKey)) consecutiveIndex.set(cKey, new Map());
      if (!consecutiveIndex.get(cKey)!.has(slot.period)) {
        consecutiveIndex.get(cKey)!.set(slot.period, slot.id);
      }
    }
  }

  for (const [key, dupSlots] of doubleBookIndex.entries()) {
    if (dupSlots.length > 1) {
      const [day, periodStr, teacherId] = key.split('_');
      if (isValidJointBooking(dupSlots, teacherId, profile)) {
        continue; // Valid combined/joint XI-XII stream class!
      }
      const teacher = teacherMap.get(teacherId);
      const classList = dupSlots.map((s) => `${s.classId}-${s.section}`).join(' & ');
      conflicts.push({
        id: `db_${key}`,
        type: 'double_booking',
        severity: 'error',
        day: day as DayOfWeek,
        period: Number(periodStr),
        teacherId,
        teacherName: teacher?.name || 'Unknown',
        message: `${teacher?.name || 'Teacher'} is double-booked on ${day} Period ${periodStr} (${classList}).`,
        affectedSlotIds: dupSlots.map((s) => s.id),
        suggestion: `Keep one class (or configure joint XI–XII stream sharing) and reassign the conflicting slot in Period ${periodStr}.`,
      });
    }
  }

  for (const [key, roomUses] of roomBookIndex.entries()) {
    const distinctSlots = Array.from(new Set(roomUses.map((u) => u.slot.id)));
    if (distinctSlots.length <= 1) continue;
    const first = roomUses[0];
    // Allow same room if it is a combined joint class with the same teacher & subject
    const sameTeacherId = first.entry.teacherId;
    if (
      sameTeacherId &&
      roomUses.every((u) => u.entry.teacherId === sameTeacherId) &&
      isValidJointBooking(
        roomUses.map((u) => u.slot),
        sameTeacherId,
        profile
      )
    ) {
      continue;
    }
    const classList = roomUses.map((u) => `${u.slot.classId}-${u.slot.section} (${u.entry.subject})`).join(' & ');
    conflicts.push({
      id: `room_cross_${key}`,
      type: 'room_conflict',
      severity: 'warning',
      day: first.slot.day,
      period: first.slot.period,
      teacherId: sameTeacherId || '',
      teacherName: first.room,
      message: `${first.room} is booked by multiple non-joint classes on ${first.slot.day} Period ${first.slot.period}: ${classList}.`,
      affectedSlotIds: distinctSlots,
      suggestion: `Assign separate room names (e.g. Room 1, Room 2) in Period ${first.slot.period}.`,
    });
  }

  for (const [key, periodMap] of consecutiveIndex.entries()) {
    const [day, teacherId] = key.split('_');
    const teacher = teacherMap.get(teacherId);
    const sorted = Array.from(periodMap.entries())
      .map(([period, slotId]) => ({ period, slotId }))
      .sort((a, b) => a.period - b.period);

    for (let i = 0; i <= sorted.length - 3; i++) {
      if (
        sorted[i + 1].period === sorted[i].period + 1 &&
        sorted[i + 2].period === sorted[i].period + 2
      ) {
        const periods = `${sorted[i].period}, ${sorted[i + 1].period}, ${sorted[i + 2].period}`;
        conflicts.push({
          id: `consec_${key}_${sorted[i].period}`,
          type: 'three_consecutive',
          severity: 'warning',
          day: day as DayOfWeek,
          period: sorted[i + 1].period,
          teacherId,
          teacherName: teacher?.name || 'Unknown',
          message: `${teacher?.name || 'Teacher'} has 3 consecutive periods on ${day} (P${periods}).`,
          affectedSlotIds: [sorted[i].slotId, sorted[i + 1].slotId, sorted[i + 2].slotId],
          suggestion: `Swap Period ${sorted[i + 1].period} or ${sorted[i + 2].period} with a gap period using Auto-Balance or Manual Swap.`,
        });
      }
    }
  }

  const enabledSet = new Set(profile.classes.filter((c) => c.enabled).map((c) => c.id));
  return conflicts.filter((c) =>
    c.affectedSlotIds.some((sid) => {
      const parts = sid.split('_');
      return enabledSet.has(parts[1]);
    })
  );
}

export function findQuickFixTeachers(
  slot: RoutineSlot,
  subjectName: string,
  teachers: Teacher[],
  slots: RoutineSlot[],
  profile: SchoolProfile,
  subjects: SubjectItem[]
): Teacher[] {
  const busyTeachers = new Set<string>();
  const dayPeriodsByTeacher = new Map<string, number[]>();

  for (const s of slots) {
    if (s.day !== slot.day) continue;
    if (s.period > getPeriodsForClassDay(profile, s.classId, s.day, s.section)) continue;
    for (const e of s.entries) {
      if (!e.teacherId) continue;
      if (s.period === slot.period) {
        busyTeachers.add(e.teacherId);
      }
      const arr = dayPeriodsByTeacher.get(e.teacherId) || [];
      if (!arr.includes(s.period)) arr.push(s.period);
      dayPeriodsByTeacher.set(e.teacherId, arr);
    }
  }

  return teachers
    .filter((t) => t.active && t.workingDays.includes(slot.day) && !busyTeachers.has(t.id))
    .sort((a, b) => {
      const a3 = wouldCreateThreeConsecutive(dayPeriodsByTeacher.get(a.id) || [], slot.period) ? -500 : 0;
      const b3 = wouldCreateThreeConsecutive(dayPeriodsByTeacher.get(b.id) || [], slot.period) ? -500 : 0;
      const aScore = scoreTeacherForSubject(a, subjectName, slot.classId, profile, subjects) + a3;
      const bScore = scoreTeacherForSubject(b, subjectName, slot.classId, profile, subjects) + b3;
      return bScore - aScore;
    });
}

export function autoBalanceRoutine(
  profile: SchoolProfile,
  teachers: Teacher[],
  subjects: SubjectItem[],
  slots: RoutineSlot[]
): { updatedSlots: RoutineSlot[]; improvements: number } {
  const cloned: RoutineSlot[] = slots.map((s) => ({
    ...s,
    entries: s.entries.map((e) => ({ ...e })),
  }));
  const activeTeachers = teachers.filter((t) => t.active);
  if (activeTeachers.length < 2) return { updatedSlots: cloned, improvements: 0 };

  let improvements = 0;

  const activeSlots = cloned.filter(
    (s) => s.period <= getPeriodsForClassDay(profile, s.classId, s.day, s.section)
  );

  const getWeeklyCounts = () => {
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    activeTeachers.forEach((t) => counts.set(t.id, 0));
    for (const s of activeSlots) {
      for (const e of s.entries) {
        if (!e.teacherId || !counts.has(e.teacherId)) continue;
        const uniqueKey = `${s.day}_${s.period}_${e.teacherId}`;
        if (seen.has(uniqueKey)) continue;
        seen.add(uniqueKey);
        counts.set(e.teacherId, (counts.get(e.teacherId) || 0) + 1);
      }
    }
    return counts;
  };

  for (let pass = 0; pass < 24; pass++) {
    const counts = getWeeklyCounts();
    const sortedByRatio = [...activeTeachers].sort((a, b) => {
      const ra = (counts.get(a.id) || 0) / Math.max(1, a.maxWeeklyPeriods);
      const rb = (counts.get(b.id) || 0) / Math.max(1, b.maxWeeklyPeriods);
      return rb - ra;
    });

    const heaviest = sortedByRatio[0];
    const lightest = sortedByRatio[sortedByRatio.length - 1];
    const heavyCount = counts.get(heaviest.id) || 0;
    const lightCount = counts.get(lightest.id) || 0;

    if (heavyCount - lightCount <= 1) break;

    let moved = false;
    for (const slot of activeSlots) {
      if (slot.locked) continue;
      const entryIdx = slot.entries.findIndex((e) => e.teacherId === heaviest.id);
      if (entryIdx === -1) continue;

      const entry = slot.entries[entryIdx];
      // Find any joint partner slots sharing this exact (day, period, classId, subject, teacher)
      const jointSiblings = activeSlots.filter(
        (other) =>
          other.day === slot.day &&
          other.period === slot.period &&
          other.classId === slot.classId &&
          other.entries.some((oe) => oe.teacherId === heaviest.id && oe.subject === entry.subject)
      );
      if (jointSiblings.some((js) => js.locked)) continue;

      if (!lightest.workingDays.includes(slot.day)) continue;
      if (lightCount >= lightest.maxWeeklyPeriods) continue;

      const lightDayPeriods: number[] = [];
      let lightBusy = false;
      for (const other of activeSlots) {
        if (other.day !== slot.day) continue;
        if (other.entries.some((e) => e.teacherId === lightest.id)) {
          if (other.period === slot.period) lightBusy = true;
          if (!lightDayPeriods.includes(other.period)) lightDayPeriods.push(other.period);
        }
      }

      if (lightBusy) continue;
      if (lightDayPeriods.length >= lightest.maxDailyPeriods) continue;
      if (wouldCreateThreeConsecutive(lightDayPeriods, slot.period)) continue;

      const subjCompat = scoreTeacherForSubject(
        lightest,
        entry.subject,
        slot.classId,
        profile,
        subjects
      );
      if (subjCompat < 35) continue;

      // Move all joint siblings together to preserve joint XI-XII class consistency
      for (const js of jointSiblings) {
        js.entries = js.entries.map((oe) =>
          oe.teacherId === heaviest.id && oe.subject === entry.subject
            ? { ...oe, teacherId: lightest.id }
            : oe
        );
      }
      improvements++;
      moved = true;
      break;
    }

    if (!moved) break;
  }

  return { updatedSlots: cloned, improvements };
}

export function computeTeacherWeeklySummary(
  teachers: Teacher[],
  slots: RoutineSlot[],
  profile?: SchoolProfile
): Record<string, { weekly: number; byDay: Record<DayOfWeek, number> }> {
  const summary: Record<string, { weekly: number; byDay: Record<DayOfWeek, number> }> = {};
  const seen = new Set<string>();
  const enabledMap = profile
    ? new Map(profile.classes.filter((c) => c.enabled).map((c) => [c.id, c]))
    : null;

  for (const t of teachers) {
    summary[t.id] = {
      weekly: 0,
      byDay: { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 },
    };
  }
  for (const s of slots) {
    if (profile && enabledMap) {
      const clsCfg = enabledMap.get(s.classId);
      if (!clsCfg || !clsCfg.sectionNames.includes(s.section)) continue;
      if (s.period > getPeriodsForClassDay(profile, s.classId, s.day, s.section)) continue;
    }
    for (const e of s.entries) {
      if (e.teacherId && summary[e.teacherId]) {
        // Count combined XI-XII stream slot once per period taught
        const uniqueKey = `${s.day}_${s.period}_${e.teacherId}`;
        if (seen.has(uniqueKey)) continue;
        seen.add(uniqueKey);
        summary[e.teacherId].weekly += 1;
        summary[e.teacherId].byDay[s.day] += 1;
      }
    }
  }
  return summary;
}

export function createBlankRoutineSlots(
  profile: SchoolProfile,
  existingSlots: RoutineSlot[],
  keepLocked: boolean
): RoutineSlot[] {
  const existingMap = new Map(existingSlots.map((s) => [s.id, s]));
  const result: RoutineSlot[] = [];

  for (const day of DAYS_OF_WEEK) {
    for (const cls of profile.classes.filter((c) => c.enabled)) {
      for (const section of cls.sectionNames) {
        const dayLimit = getPeriodsForClassDay(profile, cls.id, day, section);
        for (let period = 1; period <= dayLimit; period++) {
          const id = makeSlotId(day, cls.id, section, period);
          const prev = existingMap.get(id);
          if (keepLocked && prev && prev.locked) {
            result.push({
              ...prev,
              entries: prev.entries.map((e) => ({ ...e })),
              locked: true,
            });
          } else {
            result.push({
              id,
              day,
              classId: cls.id,
              section,
              period,
              entries: [],
              locked: false,
            });
          }
        }
      }
    }
  }
  return result;
}

export interface ManualTeacherOption {
  teacher: Teacher;
  worksToday: boolean;
  busyInClass: string | null;
  busyInParallelTrack: boolean;
  jointStreamMatch: string | null;
  dayLoad: number;
  weeklyLoad: number;
  createsThreeConsecutive: boolean;
  fitLabel: string;
  fitScore: number;
  isRecommended: boolean;
}

export function getManualTeacherGuidance(
  slot: RoutineSlot,
  subjectName: string,
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[],
  subjects: SubjectItem[],
  otherParallelTeacherIds: Set<string> = new Set()
): ManualTeacherOption[] {
  const activeTeachers = teachers.filter((t) => t.active);
  const weeklySummary = computeTeacherWeeklySummary(activeTeachers, slots, profile);
  const jointInfo = getJointStreamsForHSSubject(profile, slot.classId, slot.section, subjectName);

  const options: ManualTeacherOption[] = activeTeachers.map((teacher) => {
    const worksToday = teacher.workingDays.includes(slot.day);
    const busyInParallelTrack = otherParallelTeacherIds.has(teacher.id);
    let busyInClass: string | null = null;
    let jointStreamMatch: string | null = null;
    const dayPeriods: number[] = [];

    for (const s of slots) {
      if (s.day !== slot.day || s.id === slot.id) continue;
      if (s.period > getPeriodsForClassDay(profile, s.classId, s.day, s.section)) continue;
      const matchedEntry = s.entries.find((e) => e.teacherId === teacher.id);
      if (matchedEntry) {
        if (!dayPeriods.includes(s.period)) dayPeriods.push(s.period);
        if (s.period === slot.period) {
          if (
            jointInfo.isJoint &&
            slot.entries.length <= 1 &&
            s.classId === slot.classId &&
            matchedEntry.subject === subjectName &&
            jointInfo.jointStreams.includes(s.section as HSStreamName)
          ) {
            jointStreamMatch = `${s.classId}-${s.section}`;
          } else {
            busyInClass = `${s.classId}-${s.section}`;
          }
        }
      }
    }

    const createsThreeConsecutive = jointStreamMatch
      ? false
      : wouldCreateThreeConsecutive(dayPeriods, slot.period);
    const fitScore = scoreTeacherForSubject(teacher, subjectName, slot.classId, profile, subjects);

    let fitLabel = 'General Cover';
    if (jointStreamMatch) {
      fitLabel = `Joint Class (${jointInfo.tag})`;
    } else if (profile.schoolType === 'Primary' || ['PP', 'I', 'II', 'III', 'IV'].includes(slot.classId)) {
      if (teacher.preferredSubjects.includes(subjectName)) fitLabel = 'Primary Preferred';
      else if (teacher.appointmentSubject === subjectName) fitLabel = 'Primary Match';
    } else if (teacher.appointmentSubject === subjectName) {
      fitLabel = 'Exact Subject';
    } else if (teacher.capableSubjects.includes(subjectName)) {
      fitLabel = 'Capable Subject';
    } else if (fitScore >= 38) {
      fitLabel = `Related (${teacher.stream})`;
    }

    const dayLoad = weeklySummary[teacher.id]?.byDay[slot.day] || 0;
    const weeklyLoad = weeklySummary[teacher.id]?.weekly || 0;

    return {
      teacher,
      worksToday,
      busyInClass,
      busyInParallelTrack,
      jointStreamMatch,
      dayLoad,
      weeklyLoad,
      createsThreeConsecutive,
      fitLabel,
      fitScore,
      isRecommended: false,
    };
  });

  options.sort((a, b) => {
    const aAvail = a.worksToday && !a.busyInClass && !a.busyInParallelTrack ? 1 : 0;
    const bAvail = b.worksToday && !b.busyInClass && !b.busyInParallelTrack ? 1 : 0;
    if (aAvail !== bAvail) return bAvail - aAvail;

    const aJoint = a.jointStreamMatch ? 200 : 0;
    const bJoint = b.jointStreamMatch ? 200 : 0;

    const aScore =
      a.fitScore +
      aJoint -
      a.weeklyLoad * 2.5 -
      a.dayLoad * 6 -
      (a.createsThreeConsecutive ? 200 : 0);
    const bScore =
      b.fitScore +
      bJoint -
      b.weeklyLoad * 2.5 -
      b.dayLoad * 6 -
      (b.createsThreeConsecutive ? 200 : 0);
    return bScore - aScore;
  });

  const best = options.find(
    (o) => o.worksToday && !o.busyInClass && !o.busyInParallelTrack && !o.createsThreeConsecutive
  );
  if (best) best.isRecommended = true;

  return options;
}

export interface ManualSubjectOption {
  subject: SubjectItem;
  alreadyUsedToday: boolean;
  recommendedBeforeTiffin: boolean;
  isActivityForClass: boolean;
  weeklyScheduled: number;
  weeklyTarget: number;
  jointTag: string;
}

export function getManualSubjectGuidance(
  slot: RoutineSlot,
  profile: SchoolProfile,
  subjects: SubjectItem[],
  slots: RoutineSlot[]
): ManualSubjectOption[] {
  const usedToday = new Set<string>();
  const weeklyCounts = new Map<string, number>();

  for (const s of slots) {
    if (s.classId === slot.classId && s.section === slot.section) {
      if (s.period > getPeriodsForClassDay(profile, s.classId, s.day, s.section)) continue;
      if (s.day === slot.day && s.id !== slot.id) {
        s.entries.forEach((e) => e.subject && usedToday.add(e.subject));
      }
      s.entries.forEach((e) => {
        if (e.subject) {
          weeklyCounts.set(e.subject, (weeklyCounts.get(e.subject) || 0) + 1);
        }
      });
    }
  }

  const configuredQuotas = getConfiguredQuotasForTarget(profile, slot.classId, slot.section);
  const quotaMap = new Map(configuredQuotas.map((q) => [q.subject, q.weeklyPeriods]));

  // Strictly show only configured subjects for this class/stream when configured
  const filteredSubjects =
    configuredQuotas.length > 0
      ? configuredQuotas.map((q) => {
          const existing = subjects.find((s) => s.name === q.subject);
          return (
            existing || {
              id: `sub_dyn_${q.subject}`,
              name: q.subject,
              shortCode: q.subject.slice(0, 4).toUpperCase(),
              stream: 'General' as StreamType,
              isCore: true,
              isActivity: false,
              isCustom: true,
            }
          );
        })
      : subjects;

  const beforeTiffin = slot.period <= profile.tiffinAfterPeriod;
  const isVtoX = ['V', 'VI', 'VII', 'VIII', 'IX', 'X'].includes(slot.classId);

  return filteredSubjects
    .map((subject) => {
      const jointInfo = getJointStreamsForHSSubject(
        profile,
        slot.classId,
        slot.section,
        subject.name
      );
      return {
        subject,
        alreadyUsedToday: usedToday.has(subject.name),
        recommendedBeforeTiffin: profile.coreBeforeTiffin && beforeTiffin && subject.isCore,
        isActivityForClass: isVtoX && subject.isActivity,
        weeklyScheduled: weeklyCounts.get(subject.name) || 0,
        weeklyTarget: quotaMap.get(subject.name) || 0,
        jointTag: jointInfo.tag,
      };
    })
    .sort((a, b) => {
      const aRem = a.weeklyTarget - a.weeklyScheduled;
      const bRem = b.weeklyTarget - b.weeklyScheduled;
      if (a.alreadyUsedToday !== b.alreadyUsedToday) return a.alreadyUsedToday ? 1 : -1;
      if (aRem > 0 !== bRem > 0) return aRem > 0 ? -1 : 1;
      if (a.recommendedBeforeTiffin !== b.recommendedBeforeTiffin) {
        return a.recommendedBeforeTiffin ? -1 : 1;
      }
      return bRem - aRem;
    });
}

export interface ClassSubjectDistributionRow {
  classId: string;
  section: string;
  items: { subject: string; scheduled: number; target: number }[];
}

export function computeClassSubjectDistribution(
  profile: SchoolProfile,
  slots: RoutineSlot[]
): ClassSubjectDistributionRow[] {
  const rows: ClassSubjectDistributionRow[] = [];
  for (const cls of profile.classes.filter((c) => c.enabled)) {
    for (const sec of cls.sectionNames) {
      const quotas = getConfiguredQuotasForTarget(profile, cls.id, sec);
      const counts = new Map<string, number>();
      for (const s of slots) {
        if (s.classId === cls.id && s.section === sec) {
          if (s.period > getPeriodsForClassDay(profile, s.classId, s.day, s.section)) continue;
          s.entries.forEach((e) => {
            if (e.subject) counts.set(e.subject, (counts.get(e.subject) || 0) + 1);
          });
        }
      }
      rows.push({
        classId: cls.id,
        section: sec,
        items: quotas.map((q) => ({
          subject: q.subject,
          scheduled: counts.get(q.subject) || 0,
          target: q.weeklyPeriods,
        })),
      });
    }
  }
  return rows;
}
