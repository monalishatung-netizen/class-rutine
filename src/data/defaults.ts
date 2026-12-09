import {
  ClassConfig,
  ClassSubjectQuota,
  DayOfWeek,
  DAYS_OF_WEEK,
  HS_STREAMS,
  HSStreamName,
  HSStreamSettings,
  PeriodTiming,
  SchoolDatabaseSnapshot,
  SchoolProfile,
  SchoolType,
  SubjectItem,
  Teacher,
} from '../types/school';

export const ALL_CLASS_IDS = [
  'PP',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;

export function generateSectionNames(count: number): string[] {
  const safeCount = Math.max(1, Math.min(8, count));
  return Array.from({ length: safeCount }, (_, idx) => String.fromCharCode(65 + idx));
}

export function buildDefaultDayPeriodsForRow(
  periodsPerDay: number,
  allFull = false
): Record<DayOfWeek, number> {
  const safe = Math.max(1, Math.min(10, periodsPerDay));
  const sat = allFull ? safe : Math.min(4, safe);
  return {
    Mon: safe,
    Tue: safe,
    Wed: safe,
    Thu: safe,
    Fri: safe,
    Sat: sat,
  };
}

export function buildAllDefaultDayPeriods(
  periodsPerDay: number,
  allFull = false
): Record<string, Record<DayOfWeek, number>> {
  const map: Record<string, Record<DayOfWeek, number>> = {};
  for (const id of ALL_CLASS_IDS) {
    map[id] = buildDefaultDayPeriodsForRow(periodsPerDay, allFull);
    if (id === 'XI' || id === 'XII') {
      for (const stream of HS_STREAMS) {
        map[`${id}::${stream}`] = buildDefaultDayPeriodsForRow(periodsPerDay, allFull);
      }
    }
  }
  return map;
}

export function getPeriodsForClassDay(
  profile: SchoolProfile,
  classId: string,
  day: DayOfWeek,
  sectionOrStream?: string
): number {
  const defaultVal =
    day === 'Sat' ? Math.min(4, profile.periodsPerDay) : profile.periodsPerDay;

  if ((classId === 'XI' || classId === 'XII') && sectionOrStream) {
    const streamKey = `${classId}::${sectionOrStream}`;
    const streamVal = profile.dayPeriods?.[streamKey]?.[day];
    if (typeof streamVal === 'number' && !Number.isNaN(streamVal)) {
      return Math.max(0, Math.min(profile.periodsPerDay, streamVal));
    }
  }

  const classVal = profile.dayPeriods?.[classId]?.[day];
  if (typeof classVal === 'number' && !Number.isNaN(classVal)) {
    return Math.max(0, Math.min(profile.periodsPerDay, classVal));
  }

  return defaultVal;
}

export function getWeeklyAvailablePeriodsForTarget(
  profile: SchoolProfile,
  classId: string,
  sectionOrStream?: string
): number {
  return DAYS_OF_WEEK.reduce(
    (sum, day) => sum + getPeriodsForClassDay(profile, classId, day, sectionOrStream),
    0
  );
}

export function getMaxPeriodsForDay(profile: SchoolProfile, day: DayOfWeek): number {
  const enabled = profile.classes.filter((c) => c.enabled);
  if (enabled.length === 0) {
    return day === 'Sat' ? Math.min(4, profile.periodsPerDay) : profile.periodsPerDay;
  }
  let maxP = 0;
  for (const cls of enabled) {
    if (cls.id === 'XI' || cls.id === 'XII') {
      for (const sec of cls.sectionNames) {
        maxP = Math.max(maxP, getPeriodsForClassDay(profile, cls.id, day, sec));
      }
    } else {
      maxP = Math.max(maxP, getPeriodsForClassDay(profile, cls.id, day));
    }
  }
  return Math.max(0, Math.min(profile.periodsPerDay, maxP));
}

export function buildDefaultHSStreamSettings(): HSStreamSettings {
  return {
    enabledStreams: [...HS_STREAMS],
    streamSubjects: {
      Science: [
        { subject: 'Bengali', weeklyPeriods: 6 },
        { subject: 'English', weeklyPeriods: 6 },
        { subject: 'Physics', weeklyPeriods: 8 },
        { subject: 'Chemistry', weeklyPeriods: 8 },
        { subject: 'Mathematics', weeklyPeriods: 8 },
        { subject: 'Computer', weeklyPeriods: 5 },
        { subject: 'ENVS', weeklyPeriods: 3 },
      ],
      'Bio-Science': [
        { subject: 'Bengali', weeklyPeriods: 6 },
        { subject: 'English', weeklyPeriods: 6 },
        { subject: 'Physics', weeklyPeriods: 8 },
        { subject: 'Chemistry', weeklyPeriods: 8 },
        { subject: 'Biology', weeklyPeriods: 8 },
        { subject: 'Nutrition', weeklyPeriods: 5 },
        { subject: 'ENVS', weeklyPeriods: 3 },
      ],
      Arts: [
        { subject: 'Bengali', weeklyPeriods: 6 },
        { subject: 'English', weeklyPeriods: 6 },
        { subject: 'History', weeklyPeriods: 7 },
        { subject: 'Geography', weeklyPeriods: 6 },
        { subject: 'Political Science', weeklyPeriods: 6 },
        { subject: 'Philosophy', weeklyPeriods: 5 },
        { subject: 'Nutrition', weeklyPeriods: 5 },
        { subject: 'ENVS', weeklyPeriods: 3 },
      ],
      Commerce: [
        { subject: 'Bengali', weeklyPeriods: 6 },
        { subject: 'English', weeklyPeriods: 6 },
        { subject: 'Accountancy', weeklyPeriods: 9 },
        { subject: 'Business Studies', weeklyPeriods: 8 },
        { subject: 'Economics', weeklyPeriods: 7 },
        { subject: 'Computer Application', weeklyPeriods: 5 },
        { subject: 'ENVS', weeklyPeriods: 3 },
      ],
    },
    commonCompulsorySubjects: ['Bengali', 'English', 'ENVS'],
    commonCompulsoryStreams: [...HS_STREAMS],
    scienceBioSharedSubjects: ['Physics', 'Chemistry'],
    artsBioSharedSubjects: ['Nutrition', 'Geography'],
    parallelPairs: [],
  };
}

export function buildDefaultClassSubjectsForClass(
  classId: string,
  schoolType: SchoolType
): ClassSubjectQuota[] {
  if (schoolType === 'Primary' || ['PP', 'I', 'II', 'III', 'IV'].includes(classId)) {
    return [
      { subject: 'Bengali', weeklyPeriods: 9 },
      { subject: 'English', weeklyPeriods: 7 },
      { subject: 'Mathematics', weeklyPeriods: 9 },
      { subject: 'Environment & Science', weeklyPeriods: 5 },
      { subject: 'Drawing', weeklyPeriods: 2 },
      { subject: 'Sports', weeklyPeriods: 2 },
    ];
  }

  if (classId === 'V' || classId === 'VI') {
    return [
      { subject: 'Bengali', weeklyPeriods: 7 },
      { subject: 'English', weeklyPeriods: 7 },
      { subject: 'Mathematics', weeklyPeriods: 8 },
      { subject: 'Environment & Science', weeklyPeriods: 6 },
      { subject: 'History', weeklyPeriods: 5 },
      { subject: 'Geography', weeklyPeriods: 5 },
      { subject: 'Sports', weeklyPeriods: 2 },
      { subject: 'Computer', weeklyPeriods: 2 },
      { subject: 'Drawing', weeklyPeriods: 2 },
    ];
  }

  if (classId === 'VII' || classId === 'VIII') {
    return [
      { subject: 'Bengali', weeklyPeriods: 6 },
      { subject: 'English', weeklyPeriods: 6 },
      { subject: 'Mathematics', weeklyPeriods: 7 },
      { subject: 'Physical Science', weeklyPeriods: 5 },
      { subject: 'Life Science', weeklyPeriods: 5 },
      { subject: 'History', weeklyPeriods: 5 },
      { subject: 'Geography', weeklyPeriods: 4 },
      { subject: 'Sanskrit', weeklyPeriods: 3 },
      { subject: 'Sports', weeklyPeriods: 1 },
      { subject: 'Computer', weeklyPeriods: 1 },
      { subject: 'Drawing', weeklyPeriods: 1 },
    ];
  }

  if (classId === 'IX' || classId === 'X') {
    return [
      { subject: 'Bengali', weeklyPeriods: 6 },
      { subject: 'English', weeklyPeriods: 6 },
      { subject: 'Mathematics', weeklyPeriods: 8 },
      { subject: 'Physical Science', weeklyPeriods: 7 },
      { subject: 'Life Science', weeklyPeriods: 6 },
      { subject: 'History', weeklyPeriods: 4 },
      { subject: 'Geography', weeklyPeriods: 4 },
      { subject: 'Sports', weeklyPeriods: 1 },
      { subject: 'Computer', weeklyPeriods: 1 },
      { subject: 'Drawing', weeklyPeriods: 1 },
    ];
  }

  return [];
}

export function buildAllDefaultClassSubjects(
  schoolType: SchoolType
): Record<string, ClassSubjectQuota[]> {
  const map: Record<string, ClassSubjectQuota[]> = {};
  for (const id of ALL_CLASS_IDS) {
    if (id !== 'XI' && id !== 'XII') {
      map[id] = buildDefaultClassSubjectsForClass(id, schoolType);
    }
  }
  return map;
}

export function buildClassesForSchoolType(schoolType: SchoolType): ClassConfig[] {
  const presets: Record<SchoolType, Record<string, { enabled: boolean; sections: number }>> = {
    Primary: {
      PP: { enabled: true, sections: 1 },
      I: { enabled: true, sections: 1 },
      II: { enabled: true, sections: 1 },
      III: { enabled: true, sections: 1 },
      IV: { enabled: true, sections: 1 },
      V: { enabled: false, sections: 1 },
    },
    'Upper Primary': {
      V: { enabled: true, sections: 2 },
      VI: { enabled: true, sections: 2 },
      VII: { enabled: true, sections: 2 },
      VIII: { enabled: true, sections: 2 },
    },
    Secondary: {
      V: { enabled: true, sections: 3 },
      VI: { enabled: true, sections: 2 },
      VII: { enabled: true, sections: 2 },
      VIII: { enabled: true, sections: 2 },
      IX: { enabled: true, sections: 2 },
      X: { enabled: true, sections: 2 },
    },
    Higher: {
      V: { enabled: true, sections: 3 },
      VI: { enabled: true, sections: 2 },
      VII: { enabled: true, sections: 2 },
      VIII: { enabled: true, sections: 2 },
      IX: { enabled: true, sections: 2 },
      X: { enabled: true, sections: 2 },
      XI: { enabled: true, sections: 4 },
      XII: { enabled: true, sections: 4 },
    },
  };

  const preset = presets[schoolType];
  return ALL_CLASS_IDS.map((id) => {
    const cfg = preset[id];
    const isHS = id === 'XI' || id === 'XII';
    const sectionNames = isHS ? [...HS_STREAMS] : generateSectionNames(cfg ? cfg.sections : 1);
    return {
      id,
      label: id === 'PP' ? 'Pre-Primary' : `Class ${id}`,
      enabled: Boolean(cfg?.enabled),
      sectionCount: sectionNames.length,
      sectionNames,
      isHigherSecondary: isHS,
    };
  });
}

export function buildDefaultTimings(periodsPerDay: number): PeriodTiming[] {
  const safeCount = Math.max(4, Math.min(10, periodsPerDay));
  const timings: PeriodTiming[] = [];
  let minutes = 10 * 60 + 50; // 10:50 AM start

  const fmt = (totalMins: number) => {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const h12 = h > 12 ? h - 12 : h;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  for (let p = 1; p <= safeCount; p++) {
    const duration = p <= 4 ? 40 : 35;
    const start = fmt(minutes);
    const end = fmt(minutes + duration);
    timings.push({
      periodNumber: p,
      label: `P${p}`,
      startTime: start,
      endTime: end,
    });
    minutes += duration;
    if (p === Math.floor(safeCount / 2)) {
      minutes += 30; // Tiffin break
    }
  }
  return timings;
}

export const DEFAULT_SUBJECTS: SubjectItem[] = [
  { id: 'sub_ben', name: 'Bengali', shortCode: 'BEN', stream: 'Language', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_eng', name: 'English', shortCode: 'ENG', stream: 'Language', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_math', name: 'Mathematics', shortCode: 'MATH', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_phys', name: 'Physical Science', shortCode: 'P.SC', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_life', name: 'Life Science', shortCode: 'L.SC', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_hist', name: 'History', shortCode: 'HIST', stream: 'Arts', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_geo', name: 'Geography', shortCode: 'GEO', stream: 'Arts', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_sans', name: 'Sanskrit', shortCode: 'SANS', stream: 'Language', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_evs', name: 'Environment & Science', shortCode: 'EVS', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_envs', name: 'ENVS', shortCode: 'ENVS', stream: 'General', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_physics', name: 'Physics', shortCode: 'PHY', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_chem', name: 'Chemistry', shortCode: 'CHEM', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_bio', name: 'Biology', shortCode: 'BIO', stream: 'Science', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_nutr', name: 'Nutrition', shortCode: 'NUTR', stream: 'Science', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_psyc', name: 'Psychology', shortCode: 'PSYC', stream: 'Arts', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_pol', name: 'Political Science', shortCode: 'POL', stream: 'Arts', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_phil', name: 'Philosophy', shortCode: 'PHIL', stream: 'Arts', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_edcn', name: 'Education', shortCode: 'EDCN', stream: 'Arts', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_acct', name: 'Accountancy', shortCode: 'ACCT', stream: 'Commerce', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_bstd', name: 'Business Studies', shortCode: 'BSTD', stream: 'Commerce', isCore: true, isActivity: false, isCustom: false },
  { id: 'sub_econ', name: 'Economics', shortCode: 'ECON', stream: 'Commerce', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_coma', name: 'Computer Application', shortCode: 'COMA', stream: 'Vocational', isCore: false, isActivity: false, isCustom: false },
  { id: 'sub_sports', name: 'Sports', shortCode: 'SPT', stream: 'Vocational', isCore: false, isActivity: true, isCustom: false },
  { id: 'sub_comp', name: 'Computer', shortCode: 'COMP', stream: 'Vocational', isCore: false, isActivity: true, isCustom: false },
  { id: 'sub_draw', name: 'Drawing', shortCode: 'DRW', stream: 'Vocational', isCore: false, isActivity: true, isCustom: false },
];

export const DEFAULT_PROFILE: SchoolProfile = {
  schoolName: 'PB Vidyamandir High School',
  udiseCode: '19180204501',
  address: 'Vidyasagar Road, Purba Medinipur, WB',
  headName: 'Pranabesh Bera',
  headRole: 'HT',
  gmailId: '',
  logoDataUrl: null,
  schoolType: 'Higher',
  periodsPerDay: 8,
  tiffinAfterPeriod: 4,
  coreBeforeTiffin: true,
  classes: buildClassesForSchoolType('Higher'),
  periodTimings: buildDefaultTimings(8),
  classSubjects: buildAllDefaultClassSubjects('Higher'),
  hsSettings: {
    XI: buildDefaultHSStreamSettings(),
    XII: buildDefaultHSStreamSettings(),
  },
  dayPeriods: buildAllDefaultDayPeriods(8),
};

export const STARTER_TEACHERS: Teacher[] = [
  {
    id: 't_1',
    name: 'Pranabesh Bera',
    shortName: 'P. Bera',
    role: 'HT',
    phone: '9830011001',
    stream: 'Science',
    appointmentSubject: 'Mathematics',
    capableSubjects: ['Physical Science', 'Physics'],
    preferredSubjects: ['Mathematics', 'Environment & Science', 'Bengali'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 4,
    maxWeeklyPeriods: 16,
    active: true,
  },
  {
    id: 't_2',
    name: 'Anirban Chatterjee',
    shortName: 'A. Chatterjee',
    role: 'AT',
    phone: '9830011002',
    stream: 'Language',
    appointmentSubject: 'Bengali',
    capableSubjects: ['History', 'Sanskrit', 'ENVS'],
    preferredSubjects: ['Bengali', 'History', 'Drawing'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_3',
    name: 'Sanchita Mukherjee',
    shortName: 'S. Mukherjee',
    role: 'AT',
    phone: '9830011003',
    stream: 'Language',
    appointmentSubject: 'English',
    capableSubjects: ['History', 'Political Science', 'Education'],
    preferredSubjects: ['English', 'Bengali', 'Drawing'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_4',
    name: 'Subhajit Dasgupta',
    shortName: 'S. Dasgupta',
    role: 'AT',
    phone: '9830011004',
    stream: 'Science',
    appointmentSubject: 'Mathematics',
    capableSubjects: ['Physical Science', 'Physics', 'Computer'],
    preferredSubjects: ['Mathematics', 'Environment & Science', 'Computer'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_5',
    name: 'Moumita Sen',
    shortName: 'M. Sen',
    role: 'AT',
    phone: '9830011005',
    stream: 'Science',
    appointmentSubject: 'Physics',
    capableSubjects: ['Physical Science', 'Mathematics', 'Chemistry', 'Environment & Science'],
    preferredSubjects: ['Environment & Science', 'Mathematics', 'English'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_6',
    name: 'Debashis Mondal',
    shortName: 'D. Mondal',
    role: 'AT',
    phone: '9830011006',
    stream: 'Science',
    appointmentSubject: 'Biology',
    capableSubjects: ['Life Science', 'Environment & Science', 'Nutrition', 'ENVS'],
    preferredSubjects: ['Environment & Science', 'Bengali', 'Sports'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_7',
    name: 'Rupsa Roy',
    shortName: 'R. Roy',
    role: 'AT',
    phone: '9830011007',
    stream: 'Arts',
    appointmentSubject: 'History',
    capableSubjects: ['Political Science', 'Philosophy', 'Bengali'],
    preferredSubjects: ['History', 'Bengali', 'Drawing'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_8',
    name: 'Tamal Kanti Jana',
    shortName: 'T. Jana',
    role: 'AT',
    phone: '9830011008',
    stream: 'Arts',
    appointmentSubject: 'Geography',
    capableSubjects: ['History', 'Environment & Science', 'ENVS'],
    preferredSubjects: ['Environment & Science', 'Bengali', 'Sports'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 28,
    active: true,
  },
  {
    id: 't_9',
    name: 'Partha Sarathi Paul',
    shortName: 'P. Paul',
    role: 'AT',
    phone: '9830011009',
    stream: 'Language',
    appointmentSubject: 'Sanskrit',
    capableSubjects: ['Bengali', 'Philosophy', 'History'],
    preferredSubjects: ['Bengali', 'Sanskrit', 'English'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 26,
    active: true,
  },
  {
    id: 't_10',
    name: 'Arpita Bhattacharya',
    shortName: 'A. Bhatt.',
    role: 'PARA TEACHER',
    phone: '9830011010',
    stream: 'Language',
    appointmentSubject: 'English',
    capableSubjects: ['Bengali', 'Drawing', 'History'],
    preferredSubjects: ['English', 'Drawing', 'Bengali'],
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 26,
    active: true,
  },
  {
    id: 't_11',
    name: 'Sudipta Maity',
    shortName: 'S. Maity',
    role: 'PARA TEACHER',
    phone: '9830011011',
    stream: 'Science',
    appointmentSubject: 'Chemistry',
    capableSubjects: ['Physical Science', 'Mathematics', 'Environment & Science'],
    preferredSubjects: ['Mathematics', 'Environment & Science', 'Computer'],
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 24,
    active: true,
  },
  {
    id: 't_12',
    name: 'Koushik Halder',
    shortName: 'K. Halder',
    role: 'PART TIMER',
    phone: '9830011012',
    stream: 'Vocational',
    appointmentSubject: 'Computer',
    capableSubjects: ['Computer Application', 'Sports', 'Physics'],
    preferredSubjects: ['Computer', 'Sports', 'Drawing'],
    workingDays: ['Mon', 'Wed', 'Fri', 'Sat'],
    maxDailyPeriods: 5,
    maxWeeklyPeriods: 18,
    active: true,
  },
  {
    id: 't_13',
    name: 'Nandini Ghosh',
    shortName: 'N. Ghosh',
    role: 'PART TIMER',
    phone: '9830011013',
    stream: 'Commerce',
    appointmentSubject: 'Accountancy',
    capableSubjects: ['Business Studies', 'Economics', 'Political Science'],
    preferredSubjects: ['Mathematics', 'English', 'Drawing'],
    workingDays: ['Tue', 'Thu', 'Sat'],
    maxDailyPeriods: 5,
    maxWeeklyPeriods: 16,
    active: true,
  },
  {
    id: 't_14',
    name: 'Bikramjit Patra',
    shortName: 'B. Patra',
    role: 'AT',
    phone: '9830011014',
    stream: 'Vocational',
    appointmentSubject: 'Sports',
    capableSubjects: ['Drawing', 'Geography', 'ENVS'],
    preferredSubjects: ['Sports', 'Drawing', 'Environment & Science'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 26,
    active: true,
  },
  {
    id: 't_15',
    name: 'Payel Banerjee',
    shortName: 'P. Banerjee',
    role: 'AT',
    phone: '9830011015',
    stream: 'Science',
    appointmentSubject: 'Nutrition',
    capableSubjects: ['Life Science', 'Biology', 'Psychology', 'Philosophy'],
    preferredSubjects: ['Environment & Science', 'Bengali', 'Drawing'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 26,
    active: true,
  },
  {
    id: 't_16',
    name: 'Saurav Kar',
    shortName: 'S. Kar',
    role: 'AT',
    phone: '9830011016',
    stream: 'Commerce',
    appointmentSubject: 'Business Studies',
    capableSubjects: ['Accountancy', 'Economics', 'Computer Application'],
    preferredSubjects: ['Mathematics', 'English', 'Computer'],
    workingDays: [...DAYS_OF_WEEK],
    maxDailyPeriods: 6,
    maxWeeklyPeriods: 26,
    active: true,
  },
];

export function normalizeSchoolProfile(rawProfile: SchoolProfile): SchoolProfile {
  const defaultClassSubs = buildAllDefaultClassSubjects(rawProfile.schoolType);
  const classSubjects: Record<string, ClassSubjectQuota[]> = {
    ...defaultClassSubs,
    ...(rawProfile.classSubjects || {}),
  };

  const defaultXI = buildDefaultHSStreamSettings();
  const defaultXII = buildDefaultHSStreamSettings();
  const hsSettings: Record<'XI' | 'XII', HSStreamSettings> = {
    XI: {
      ...defaultXI,
      ...(rawProfile.hsSettings?.XI || {}),
      streamSubjects: {
        ...defaultXI.streamSubjects,
        ...(rawProfile.hsSettings?.XI?.streamSubjects || {}),
      },
      parallelPairs: rawProfile.hsSettings?.XI?.parallelPairs || [],
    },
    XII: {
      ...defaultXII,
      ...(rawProfile.hsSettings?.XII || {}),
      streamSubjects: {
        ...defaultXII.streamSubjects,
        ...(rawProfile.hsSettings?.XII?.streamSubjects || {}),
      },
      parallelPairs: rawProfile.hsSettings?.XII?.parallelPairs || [],
    },
  };

  const normalizedClasses = rawProfile.classes.map((cls) => {
    if (cls.id === 'XI' || cls.id === 'XII') {
      const enabledStreams: HSStreamName[] =
        hsSettings[cls.id].enabledStreams.length > 0
          ? hsSettings[cls.id].enabledStreams
          : [...HS_STREAMS];
      return {
        ...cls,
        isHigherSecondary: true,
        sectionCount: enabledStreams.length,
        sectionNames: enabledStreams,
      };
    }
    return cls;
  });

  const defaultDayPeriods = buildAllDefaultDayPeriods(rawProfile.periodsPerDay);
  const rawDayPeriods = rawProfile.dayPeriods || {};
  const dayPeriods: Record<string, Record<DayOfWeek, number>> = {};
  for (const key of Object.keys(defaultDayPeriods)) {
    const baseRow = defaultDayPeriods[key];
    const incomingRow = rawDayPeriods[key] || {};
    const mergedRow = { ...baseRow };
    for (const d of DAYS_OF_WEEK) {
      const val = incomingRow[d];
      if (typeof val === 'number' && !Number.isNaN(val)) {
        mergedRow[d] = Math.max(0, Math.min(rawProfile.periodsPerDay, val));
      }
    }
    dayPeriods[key] = mergedRow;
  }

  return {
    ...rawProfile,
    classes: normalizedClasses,
    classSubjects,
    hsSettings,
    dayPeriods,
  };
}

export function normalizeSchoolSnapshot(
  snapshot: SchoolDatabaseSnapshot
): SchoolDatabaseSnapshot {
  const hadDayPeriods = Boolean(snapshot.profile?.dayPeriods);
  const normalizedProfile = normalizeSchoolProfile(snapshot.profile);
  const existingSubjectNames = new Set(snapshot.subjects.map((s) => s.name));
  const mergedSubjects = [
    ...snapshot.subjects,
    ...DEFAULT_SUBJECTS.filter((d) => !existingSubjectNames.has(d.name)),
  ];

  // Upgrade legacy XI-A / XII-A slots if upgrading from pre-stream snapshot
  let upgradedSlots = snapshot.routineSlots.map((slot) => {
    if ((slot.classId === 'XI' || slot.classId === 'XII') && slot.section === 'A') {
      return {
        ...slot,
        section: 'Science',
        id: `${slot.day}_${slot.classId}_Science_${slot.period}`,
      };
    }
    return slot;
  });

  // When upgrading a legacy snapshot that lacked dayPeriods, prune old Saturday P5+ slots
  if (!hadDayPeriods) {
    upgradedSlots = upgradedSlots.filter(
      (slot) =>
        slot.period <=
        getPeriodsForClassDay(normalizedProfile, slot.classId, slot.day, slot.section)
    );
  }

  return {
    ...snapshot,
    profile: normalizedProfile,
    subjects: mergedSubjects,
    routineSlots: upgradedSlots,
  };
}

export function createEmptySnapshot(): SchoolDatabaseSnapshot {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: {
      ...DEFAULT_PROFILE,
      schoolName: 'My School',
      udiseCode: '',
      address: '',
      headName: '',
      gmailId: '',
      logoDataUrl: null,
    },
    subjects: [...DEFAULT_SUBJECTS],
    teachers: [],
    routineSlots: [],
    dailyOverrides: {},
    absentRecords: [],
  };
}
