export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export const DAYS_OF_WEEK: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type SchoolType = 'Primary' | 'Upper Primary' | 'Secondary' | 'Higher';

export type TeacherRole = 'HT' | 'AT' | 'TIC' | 'PARA TEACHER' | 'PART TIMER';

export type StreamType =
  | 'Arts'
  | 'Science'
  | 'Commerce'
  | 'Language'
  | 'Vocational'
  | 'General';

export type HSStreamName = 'Science' | 'Bio-Science' | 'Arts' | 'Commerce';

export const HS_STREAMS: HSStreamName[] = ['Science', 'Bio-Science', 'Arts', 'Commerce'];

export interface ClassSubjectQuota {
  subject: string;
  weeklyPeriods: number;
}

export interface HSParallelPairRule {
  id: string;
  stream: HSStreamName;
  subjects: string[];
  rooms?: string[];
}

export interface HSStreamSettings {
  enabledStreams: HSStreamName[];
  streamSubjects: Record<HSStreamName, ClassSubjectQuota[]>;
  commonCompulsorySubjects: string[];
  commonCompulsoryStreams: HSStreamName[];
  scienceBioSharedSubjects: string[];
  artsBioSharedSubjects: string[];
  parallelPairs?: HSParallelPairRule[];
}

export interface ClassConfig {
  id: string;
  label: string;
  enabled: boolean;
  sectionCount: number;
  sectionNames: string[];
  isHigherSecondary?: boolean;
}

export interface PeriodTiming {
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
}

export interface SchoolProfile {
  schoolName: string;
  udiseCode: string;
  address: string;
  headName: string;
  headRole: 'HT' | 'TIC';
  gmailId: string;
  logoDataUrl: string | null;
  schoolType: SchoolType;
  periodsPerDay: number;
  tiffinAfterPeriod: number;
  coreBeforeTiffin: boolean;
  classes: ClassConfig[];
  periodTimings: PeriodTiming[];
  classSubjects: Record<string, ClassSubjectQuota[]>;
  hsSettings: Record<'XI' | 'XII', HSStreamSettings>;
  dayPeriods: Record<string, Record<DayOfWeek, number>>;
}

export interface SubjectItem {
  id: string;
  name: string;
  shortCode: string;
  stream: StreamType;
  isCore: boolean;
  isActivity: boolean;
  isCustom: boolean;
}

export interface Teacher {
  id: string;
  name: string;
  shortName: string;
  role: TeacherRole;
  phone: string;
  stream: StreamType;
  appointmentSubject: string;
  capableSubjects: string[];
  preferredSubjects: string[]; // Up to 3 for Primary school teachers
  workingDays: DayOfWeek[]; // Defaults to Mon-Sat; editable for PART TIMER & PARA TEACHER
  maxDailyPeriods: number;
  maxWeeklyPeriods: number;
  active: boolean;
}

export interface RoutineEntry {
  subject: string;
  teacherId: string;
  room?: string;
}

export interface RoutineSlot {
  id: string; // `${day}_${classId}_${section}_${period}`
  day: DayOfWeek;
  classId: string;
  section: string;
  period: number;
  entries: RoutineEntry[]; // 1 entry normally; multiple parallel entries with separate rooms/teachers for Classes XI-XII
  locked: boolean;
}

export type TeacherAvailabilityStatus =
  | 'present'
  | 'absent'
  | 'on_duty'
  | 'partial_unavailable';

export interface TeacherDayOverride {
  teacherId: string;
  status: TeacherAvailabilityStatus;
  unavailablePeriods: number[];
  onDutyFullDay?: boolean;
  note?: string;
}

export interface PeriodDismissalRule {
  id: string;
  classId: string;
  section: string;
  dismissAfterPeriod: number;
}

export interface MergeClassTarget {
  classId: string;
  section: string;
}

export interface MergeClassRule {
  id: string;
  label: string;
  targets: MergeClassTarget[];
  governingTarget: MergeClassTarget;
}

export interface DateSwapOverride {
  id: string;
  departingTeacherId: string;
  partnerTeacherId: string;
  earlierPeriod: number;
  laterPeriod: number;
  earlierClassId: string;
  earlierSection: string;
  earlierSubject: string;
  laterClassId: string;
  laterSection: string;
  laterSubject: string;
}

export interface ProxyAssignment {
  slotKey: string; // `${classId}::${section}::${period}::${entryIndex}`
  classId: string;
  section: string;
  period: number;
  entryIndex: number;
  originalTeacherId: string;
  subject: string;
  proxyTeacherId: string;
  assignedAt: string;
}

export interface DailyOverride {
  date: string; // YYYY-MM-DD
  teacherOverrides: Record<string, TeacherDayOverride>;
  classesOff: string[];
  sectionsOff: string[]; // `${classId}::${section}`
  dismissals: PeriodDismissalRule[];
  merges: MergeClassRule[];
  dateSwaps: DateSwapOverride[];
  proxyAssignments: Record<string, ProxyAssignment>;
}

export interface AbsentRecord {
  id: string; // `${date}_${teacherId}`
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  teacherId: string;
  teacherName: string;
  teacherRole: TeacherRole;
  note?: string;
}

export interface SchoolDatabaseSnapshot {
  version: number;
  updatedAt: string;
  profile: SchoolProfile;
  subjects: SubjectItem[];
  teachers: Teacher[];
  routineSlots: RoutineSlot[];
  dailyOverrides: Record<string, DailyOverride>;
  absentRecords: AbsentRecord[];
}

export type NavSection =
  | 'dashboard'
  | 'profile'
  | 'teachers'
  | 'routine'
  | 'exports'
  | 'absent_info';

export interface RoutineConflict {
  id: string;
  type:
    | 'double_booking'
    | 'working_day_violation'
    | 'three_consecutive'
    | 'period_limit_exceeded'
    | 'room_conflict';
  severity: 'error' | 'warning';
  day: DayOfWeek;
  period: number;
  teacherId: string;
  teacherName: string;
  message: string;
  affectedSlotIds: string[];
  suggestion?: string;
}
