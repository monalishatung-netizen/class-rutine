import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Trash2,
  HardDriveDownload,
  RotateCcw,
  Sparkles,
  Check,
  Plus,
  Copy,
  BookOpen,
  Layers,
  CalendarClock,
} from 'lucide-react';
import {
  ClassConfig,
  ClassSubjectQuota,
  DayOfWeek,
  DAYS_OF_WEEK,
  HS_STREAMS,
  HSStreamName,
  HSStreamSettings,
  SchoolProfile,
  SchoolType,
  SubjectItem,
} from '../types/school';
import {
  buildAllDefaultClassSubjects,
  buildAllDefaultDayPeriods,
  buildClassesForSchoolType,
  buildDefaultClassSubjectsForClass,
  buildDefaultDayPeriodsForRow,
  buildDefaultTimings,
  generateSectionNames,
  getPeriodsForClassDay,
  getWeeklyAvailablePeriodsForTarget,
} from '../data/defaults';
import { NumericInput } from '../components/NumericInput';
import { SchoolLogo } from '../components/SchoolLogo';

interface SchoolProfileViewProps {
  profile: SchoolProfile;
  subjects: SubjectItem[];
  onUpdateProfile: (next: SchoolProfile) => void;
  onExportBackup: () => void;
  onImportBackupFile: (file: File) => void;
  onLoadStarterData: () => void;
  onResetEmptySchool: () => void;
}

export const SchoolProfileView: React.FC<SchoolProfileViewProps> = ({
  profile,
  subjects,
  onUpdateProfile,
  onExportBackup,
  onImportBackupFile,
  onLoadStarterData,
  onResetEmptySchool,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmAction, setConfirmAction] = useState<'starter' | 'empty' | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const enabledStandardClasses = useMemo(
    () => profile.classes.filter((c) => c.enabled && c.id !== 'XI' && c.id !== 'XII'),
    [profile.classes]
  );
  const enabledHSClasses = useMemo(
    () => profile.classes.filter((c) => c.enabled && (c.id === 'XI' || c.id === 'XII')),
    [profile.classes]
  );

  const [selectedStdClassId, setSelectedStdClassId] = useState<string>(
    enabledStandardClasses[0]?.id || 'V'
  );
  const [selectedAddSubject, setSelectedAddSubject] = useState<string>('');

  const [selectedHSClass, setSelectedHSClass] = useState<'XI' | 'XII'>('XI');
  const [selectedHSStream, setSelectedHSStream] = useState<HSStreamName>('Science');
  const [selectedHSAddSubject, setSelectedHSAddSubject] = useState<string>('');
  const [parallelStream, setParallelStream] = useState<HSStreamName>('Arts');
  const [parallelSubA, setParallelSubA] = useState<string>('');
  const [parallelRoomA, setParallelRoomA] = useState<string>('Room 1');
  const [parallelSubB, setParallelSubB] = useState<string>('');
  const [parallelRoomB, setParallelRoomB] = useState<string>('Room 2');

  const flashSaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleFieldChange = <K extends keyof SchoolProfile>(key: K, value: SchoolProfile[K]) => {
    onUpdateProfile({ ...profile, [key]: value });
    flashSaved();
  };

  const handleSchoolTypeChange = (nextType: SchoolType) => {
    const nextPeriods = nextType === 'Primary' ? 6 : 8;
    const nextTiffin = nextType === 'Primary' ? 3 : 4;
    const nextClasses = buildClassesForSchoolType(nextType);
    onUpdateProfile({
      ...profile,
      schoolType: nextType,
      periodsPerDay: nextPeriods,
      tiffinAfterPeriod: nextTiffin,
      classes: nextClasses,
      periodTimings: buildDefaultTimings(nextPeriods),
      classSubjects: buildAllDefaultClassSubjects(nextType),
      dayPeriods: buildAllDefaultDayPeriods(nextPeriods),
    });
    flashSaved();
  };

  const handlePeriodsPerDayChange = (nextCount: number) => {
    const oldMax = profile.periodsPerDay;
    const clamped = Math.max(4, Math.min(10, nextCount));
    const currentTimings = [...profile.periodTimings];
    const defaultTimings = buildDefaultTimings(clamped);
    const mergedTimings = defaultTimings.map((def, idx) => currentTimings[idx] || def);

    const prevDayPeriods = profile.dayPeriods || buildAllDefaultDayPeriods(oldMax);
    const baseDefaults = buildAllDefaultDayPeriods(clamped);
    const nextDayPeriods: Record<string, Record<DayOfWeek, number>> = {};
    const allKeys = new Set([...Object.keys(baseDefaults), ...Object.keys(prevDayPeriods)]);
    for (const key of allKeys) {
      const prevRow = prevDayPeriods[key];
      const defRow = baseDefaults[key] || buildDefaultDayPeriodsForRow(clamped);
      const nextRow: Record<DayOfWeek, number> = { ...defRow };
      for (const day of DAYS_OF_WEEK) {
        const oldVal = prevRow?.[day];
        if (typeof oldVal === 'number' && !Number.isNaN(oldVal)) {
          if (day !== 'Sat' && oldVal === oldMax) {
            nextRow[day] = clamped;
          } else {
            nextRow[day] = Math.max(0, Math.min(clamped, oldVal));
          }
        }
      }
      nextDayPeriods[key] = nextRow;
    }

    onUpdateProfile({
      ...profile,
      periodsPerDay: clamped,
      tiffinAfterPeriod: Math.min(profile.tiffinAfterPeriod, clamped - 1),
      periodTimings: mergedTimings,
      dayPeriods: nextDayPeriods,
    });
    flashSaved();
  };

  const handleDayPeriodChange = (rowKey: string, day: DayOfWeek, count: number) => {
    const clamped = Math.max(0, Math.min(profile.periodsPerDay, count));
    const existingRow =
      profile.dayPeriods?.[rowKey] || buildDefaultDayPeriodsForRow(profile.periodsPerDay);
    onUpdateProfile({
      ...profile,
      dayPeriods: {
        ...(profile.dayPeriods || {}),
        [rowKey]: {
          ...existingRow,
          [day]: clamped,
        },
      },
    });
    flashSaved();
  };

  const handleApplyDayPeriodsPreset = (allFull: boolean) => {
    onUpdateProfile({
      ...profile,
      dayPeriods: buildAllDefaultDayPeriods(profile.periodsPerDay, allFull),
    });
    flashSaved();
  };

  const handleApplyRowDayPeriods = (rowKey: string, allFull: boolean) => {
    onUpdateProfile({
      ...profile,
      dayPeriods: {
        ...(profile.dayPeriods || {}),
        [rowKey]: buildDefaultDayPeriodsForRow(profile.periodsPerDay, allFull),
      },
    });
    flashSaved();
  };

  const handleToggleClassEnabled = (classId: string) => {
    const nextClasses = profile.classes.map((c) =>
      c.id === classId ? { ...c, enabled: !c.enabled } : c
    );
    onUpdateProfile({ ...profile, classes: nextClasses });
    flashSaved();
  };

  const handleClassSectionCountChange = (classId: string, count: number) => {
    const clamped = Math.max(1, Math.min(8, count));
    const nextClasses: ClassConfig[] = profile.classes.map((c) =>
      c.id === classId
        ? {
            ...c,
            sectionCount: clamped,
            sectionNames: generateSectionNames(clamped),
          }
        : c
    );
    onUpdateProfile({ ...profile, classes: nextClasses });
    flashSaved();
  };

  const handleTimingChange = (
    periodNumber: number,
    field: 'startTime' | 'endTime',
    value: string
  ) => {
    const nextTimings = profile.periodTimings.map((t) =>
      t.periodNumber === periodNumber ? { ...t, [field]: value } : t
    );
    onUpdateProfile({ ...profile, periodTimings: nextTimings });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleFieldChange('logoDataUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // --- Standard Class (PP–X) Subject Quota Handlers ---
  const activeStdClass =
    enabledStandardClasses.find((c) => c.id === selectedStdClassId) || enabledStandardClasses[0];
  const currentStdQuotas: ClassSubjectQuota[] = activeStdClass
    ? profile.classSubjects[activeStdClass.id] ||
      buildDefaultClassSubjectsForClass(activeStdClass.id, profile.schoolType)
    : [];

  const updateStdClassQuotas = (classId: string, nextQuotas: ClassSubjectQuota[]) => {
    onUpdateProfile({
      ...profile,
      classSubjects: {
        ...profile.classSubjects,
        [classId]: nextQuotas,
      },
    });
    flashSaved();
  };

  const handleStdPeriodChange = (classId: string, subjectName: string, periods: number) => {
    const clamped = Math.max(1, Math.min(18, periods));
    const nextQuotas = currentStdQuotas.map((q) =>
      q.subject === subjectName ? { ...q, weeklyPeriods: clamped } : q
    );
    updateStdClassQuotas(classId, nextQuotas);
  };

  const handleRemoveStdSubject = (classId: string, subjectName: string) => {
    const nextQuotas = currentStdQuotas.filter((q) => q.subject !== subjectName);
    updateStdClassQuotas(classId, nextQuotas);
  };

  const handleAddStdSubject = (classId: string, subjectName: string) => {
    if (!subjectName || currentStdQuotas.some((q) => q.subject === subjectName)) return;
    updateStdClassQuotas(classId, [
      ...currentStdQuotas,
      { subject: subjectName, weeklyPeriods: 4 },
    ]);
    setSelectedAddSubject('');
  };

  const handleResetStdClassDefaults = (classId: string) => {
    updateStdClassQuotas(
      classId,
      buildDefaultClassSubjectsForClass(classId, profile.schoolType)
    );
  };

  // --- Class XI & XII Stream Settings Handlers ---
  const activeHSClassId: 'XI' | 'XII' =
    enabledHSClasses.some((c) => c.id === selectedHSClass)
      ? selectedHSClass
      : ((enabledHSClasses[0]?.id as 'XI' | 'XII') || 'XI');
  const hsConfig: HSStreamSettings | undefined = profile.hsSettings?.[activeHSClassId];

  const updateHSSettings = (
    hsId: 'XI' | 'XII',
    updater: (prev: HSStreamSettings) => HSStreamSettings
  ) => {
    const prev = profile.hsSettings[hsId];
    const updated = updater(prev);
    const nextClasses = profile.classes.map((c) =>
      c.id === hsId
        ? {
            ...c,
            sectionCount: updated.enabledStreams.length,
            sectionNames: [...updated.enabledStreams],
          }
        : c
    );
    onUpdateProfile({
      ...profile,
      classes: nextClasses,
      hsSettings: {
        ...profile.hsSettings,
        [hsId]: updated,
      },
    });
    flashSaved();
  };

  const handleToggleHSStream = (stream: HSStreamName) => {
    if (!hsConfig) return;
    const isEnabled = hsConfig.enabledStreams.includes(stream);
    if (isEnabled && hsConfig.enabledStreams.length <= 1) return;
    const nextStreams = isEnabled
      ? hsConfig.enabledStreams.filter((s) => s !== stream)
      : HS_STREAMS.filter((s) => s === stream || hsConfig.enabledStreams.includes(s));

    updateHSSettings(activeHSClassId, (prev) => ({
      ...prev,
      enabledStreams: nextStreams,
    }));

    if (isEnabled && selectedHSStream === stream) {
      setSelectedHSStream(nextStreams[0]);
    }
  };

  const activeHSStream: HSStreamName =
    hsConfig?.enabledStreams.includes(selectedHSStream)
      ? selectedHSStream
      : hsConfig?.enabledStreams[0] || 'Science';

  const currentHSStreamQuotas: ClassSubjectQuota[] =
    hsConfig?.streamSubjects[activeHSStream] || [];

  const handleHSPeriodChange = (subjectName: string, periods: number) => {
    const clamped = Math.max(1, Math.min(18, periods));
    updateHSSettings(activeHSClassId, (prev) => ({
      ...prev,
      streamSubjects: {
        ...prev.streamSubjects,
        [activeHSStream]: prev.streamSubjects[activeHSStream].map((q) =>
          q.subject === subjectName ? { ...q, weeklyPeriods: clamped } : q
        ),
      },
    }));
  };

  const handleRemoveHSSubject = (subjectName: string) => {
    updateHSSettings(activeHSClassId, (prev) => ({
      ...prev,
      streamSubjects: {
        ...prev.streamSubjects,
        [activeHSStream]: prev.streamSubjects[activeHSStream].filter(
          (q) => q.subject !== subjectName
        ),
      },
    }));
  };

  const handleAddHSSubject = (subjectName: string) => {
    if (!subjectName || currentHSStreamQuotas.some((q) => q.subject === subjectName)) return;
    updateHSSettings(activeHSClassId, (prev) => ({
      ...prev,
      streamSubjects: {
        ...prev.streamSubjects,
        [activeHSStream]: [
          ...prev.streamSubjects[activeHSStream],
          { subject: subjectName, weeklyPeriods: 5 },
        ],
      },
    }));
    setSelectedHSAddSubject('');
  };

  const toggleItemInHSList = (
    field:
      | 'commonCompulsorySubjects'
      | 'scienceBioSharedSubjects'
      | 'artsBioSharedSubjects',
    subjectName: string
  ) => {
    updateHSSettings(activeHSClassId, (prev) => {
      const exists = prev[field].includes(subjectName);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((s) => s !== subjectName)
          : [...prev[field], subjectName],
      };
    });
  };

  const toggleCommonStream = (stream: HSStreamName) => {
    updateHSSettings(activeHSClassId, (prev) => {
      const exists = prev.commonCompulsoryStreams.includes(stream);
      if (exists && prev.commonCompulsoryStreams.length <= 1) return prev;
      return {
        ...prev,
        commonCompulsoryStreams: exists
          ? prev.commonCompulsoryStreams.filter((s) => s !== stream)
          : HS_STREAMS.filter(
              (s) => s === stream || prev.commonCompulsoryStreams.includes(s)
            ),
      };
    });
  };

  const handleRemoveParallelPairRule = (ruleId: string) => {
    updateHSSettings(activeHSClassId, (prev) => ({
      ...prev,
      parallelPairs: (prev.parallelPairs || []).filter((r) => r.id !== ruleId),
    }));
  };

  const handleCopyXIToXII = () => {
    const xiCopy: HSStreamSettings = JSON.parse(JSON.stringify(profile.hsSettings.XI));
    const nextClasses = profile.classes.map((c) =>
      c.id === 'XII'
        ? {
            ...c,
            sectionCount: xiCopy.enabledStreams.length,
            sectionNames: [...xiCopy.enabledStreams],
          }
        : c
    );
    onUpdateProfile({
      ...profile,
      classes: nextClasses,
      hsSettings: {
        ...profile.hsSettings,
        XII: xiCopy,
      },
    });
    flashSaved();
  };

  const stdTargetWeeklySlots = activeStdClass
    ? getWeeklyAvailablePeriodsForTarget(profile, activeStdClass.id)
    : profile.periodsPerDay * 6;
  const hsTargetWeeklySlots = getWeeklyAvailablePeriodsForTarget(
    profile,
    activeHSClassId,
    activeHSStream
  );
  const stdConfiguredSum = currentStdQuotas.reduce((acc, q) => acc + q.weeklyPeriods, 0);
  const hsConfiguredSum = currentHSStreamQuotas.reduce((acc, q) => acc + q.weeklyPeriods, 0);

  const dayPeriodMatrixRows = useMemo(() => {
    const rows: Array<{
      rowKey: string;
      label: string;
      classId: string;
      stream?: string;
    }> = [];
    for (const cls of profile.classes) {
      if (!cls.enabled) continue;
      if (cls.id === 'XI' || cls.id === 'XII') {
        const streams = profile.hsSettings?.[cls.id]?.enabledStreams || cls.sectionNames;
        for (const st of streams) {
          rows.push({
            rowKey: `${cls.id}::${st}`,
            label: `${cls.label} · ${st}`,
            classId: cls.id,
            stream: st,
          });
        }
      } else {
        rows.push({
          rowKey: cls.id,
          label: cls.label,
          classId: cls.id,
        });
      }
    }
    return rows;
  }, [profile.classes, profile.hsSettings]);

  // Build candidate lists for shared HS controls from stream subjects + defaults
  const commonSubjectCandidates = useMemo(() => {
    if (!hsConfig) return [];
    const set = new Set<string>(['Bengali', 'English', 'ENVS']);
    hsConfig.enabledStreams.forEach((st) => {
      (hsConfig.streamSubjects[st] || []).forEach((q) => set.add(q.subject));
    });
    return Array.from(set);
  }, [hsConfig]);

  const sciBioSubjectCandidates = useMemo(() => {
    if (!hsConfig) return [];
    const set = new Set<string>(['Physics', 'Chemistry', 'Mathematics', 'Biology']);
    ['Science', 'Bio-Science'].forEach((st) => {
      (hsConfig.streamSubjects[st as HSStreamName] || []).forEach((q) => {
        if (!hsConfig.commonCompulsorySubjects.includes(q.subject)) set.add(q.subject);
      });
    });
    return Array.from(set);
  }, [hsConfig]);

  const artsBioSubjectCandidates = useMemo(() => {
    if (!hsConfig) return [];
    const set = new Set<string>([
      'Nutrition',
      'Geography',
      'Psychology',
      'Computer Application',
      'Education',
    ]);
    ['Arts', 'Bio-Science'].forEach((st) => {
      (hsConfig.streamSubjects[st as HSStreamName] || []).forEach((q) => {
        if (!hsConfig.commonCompulsorySubjects.includes(q.subject)) set.add(q.subject);
      });
    });
    return Array.from(set);
  }, [hsConfig]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
            School Profile, Class & Subject Setup
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Configure institution details, class sections, class-wise subject & weekly period quotas, and Class XI–XII stream sharing.
          </p>
        </div>
        {savedNotice && (
          <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
            <Check className="w-4 h-4" /> Saved Offline
          </span>
        )}
      </div>

      {/* 1. Institution Identity & Custom School Logo */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
        <h2 className="font-display font-bold text-base text-slate-900">
          Institution Details & Emblem
        </h2>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
          <SchoolLogo
            logoDataUrl={profile.logoDataUrl}
            schoolName={profile.schoolName}
            size="lg"
          />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Custom School Logo (Used in A4 PDF Prints)
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                Upload School Logo
              </button>
              {profile.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => handleFieldChange('logoDataUrl', null)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  Use Default Crest
                </button>
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              School Name
            </label>
            <input
              type="text"
              value={profile.schoolName}
              onChange={(e) => handleFieldChange('schoolName', e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              School Type
            </label>
            <select
              value={profile.schoolType}
              onChange={(e) => handleSchoolTypeChange(e.target.value as SchoolType)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
            >
              <option value="Primary">Primary</option>
              <option value="Upper Primary">Upper Primary</option>
              <option value="Secondary">Secondary</option>
              <option value="Higher">Higher</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              UDISE / School Code
            </label>
            <input
              type="text"
              value={profile.udiseCode}
              onChange={(e) => handleFieldChange('udiseCode', e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              School Address
            </label>
            <input
              type="text"
              value={profile.address}
              onChange={(e) => handleFieldChange('address', e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              School Gmail ID (Optional Backup Reference)
            </label>
            <input
              type="email"
              placeholder="school.admin@gmail.com"
              value={profile.gmailId}
              onChange={(e) => handleFieldChange('gmailId', e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Head Teacher Name (Synced with Header & HT Role)
            </label>
            <input
              type="text"
              placeholder="e.g. Pranabesh Bera"
              value={profile.headName}
              onChange={(e) => handleFieldChange('headName', e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Head Designation
            </label>
            <select
              value={profile.headRole}
              onChange={(e) => handleFieldChange('headRole', e.target.value as 'HT' | 'TIC')}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
            >
              <option value="HT">HT (Head Teacher / Headmaster)</option>
              <option value="TIC">TIC (Teacher-in-Charge)</option>
            </select>
          </div>
        </div>
      </section>

      {/* 2. Per-Class Individual Section Counts */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900">
            Class & Individual Section Counts
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Enable classes for your school and assign independent section counts per class (Classes XI & XII are organized by streams below).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {profile.classes.map((cls) => (
            <div
              key={cls.id}
              className={`p-3.5 rounded-xl border transition ${
                cls.enabled
                  ? 'border-indigo-300 bg-indigo-50/40'
                  : 'border-slate-200 bg-slate-50/70 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cls.enabled}
                    onChange={() => handleToggleClassEnabled(cls.id)}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <span className="font-display font-bold text-sm text-slate-900">
                    {cls.label}
                  </span>
                </label>
                {cls.isHigherSecondary && (
                  <span className="text-[11px] font-semibold text-indigo-700">
                    Stream-Wise
                  </span>
                )}
              </div>

              {cls.enabled && !cls.isHigherSecondary && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                  <span className="text-xs font-medium text-slate-700">Sections:</span>
                  <div className="flex items-center gap-2">
                    <NumericInput
                      value={cls.sectionCount}
                      min={1}
                      max={8}
                      ariaLabel={`${cls.label} section count`}
                      onChange={(val) => handleClassSectionCountChange(cls.id, val)}
                      className="w-16 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold"
                    />
                    <span className="text-xs font-mono-tabular text-slate-500">
                      ({cls.sectionNames.join(',')})
                    </span>
                  </div>
                </div>
              )}

              {cls.enabled && cls.isHigherSecondary && (
                <div className="pt-2 border-t border-slate-200/70">
                  <p className="text-[11px] font-medium text-slate-700">
                    Streams: <span className="font-semibold text-indigo-800">{cls.sectionNames.join(', ')}</span>
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2B. Day-Wise & Class-Wise Period Count Configuration (Half-Day Support) */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-indigo-600" />
              Day-Wise & Class-Wise Period Count (Half-Day Support)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Set exact active periods for Mon–Sat per class or XI–XII stream (0–{profile.periodsPerDay}). Defaults to full days Mon–Fri and 4-period half-day on Saturday.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleApplyDayPeriodsPreset(false)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-semibold"
            >
              Mon–Fri {profile.periodsPerDay}p, Sat {Math.min(4, profile.periodsPerDay)}p
            </button>
            <button
              type="button"
              onClick={() => handleApplyDayPeriodsPreset(true)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              All Days {profile.periodsPerDay}p
            </button>
          </div>
        </div>

        {dayPeriodMatrixRows.length === 0 ? (
          <p className="text-xs text-slate-500">Enable at least one class above to configure daily period counts.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[660px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-3 font-semibold">Class / Stream</th>
                  {DAYS_OF_WEEK.map((d) => (
                    <th
                      key={d}
                      className={`py-2 px-1.5 text-center font-mono-tabular ${
                        d === 'Sat' ? 'text-amber-800' : ''
                      }`}
                    >
                      {d}
                    </th>
                  ))}
                  <th className="py-2 px-2 text-center font-semibold">Weekly</th>
                  <th className="py-2 pl-2 text-right font-semibold">Quick</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dayPeriodMatrixRows.map((row) => {
                  const rowTotal = getWeeklyAvailablePeriodsForTarget(
                    profile,
                    row.classId,
                    row.stream
                  );
                  return (
                    <tr key={row.rowKey} className="hover:bg-slate-50/70">
                      <td className="py-2 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                        {row.label}
                      </td>
                      {DAYS_OF_WEEK.map((day) => {
                        const val = getPeriodsForClassDay(profile, row.classId, day, row.stream);
                        const isHalf = val < profile.periodsPerDay;
                        return (
                          <td key={day} className="py-1.5 px-1 text-center">
                            <NumericInput
                              value={val}
                              min={0}
                              max={profile.periodsPerDay}
                              ariaLabel={`${row.label} ${day} periods`}
                              onChange={(nextVal) =>
                                handleDayPeriodChange(row.rowKey, day, nextVal)
                              }
                              className={`w-14 h-9 px-1.5 rounded-lg border text-center text-xs font-bold ${
                                isHalf
                                  ? 'border-amber-300 bg-amber-50/70 text-amber-950'
                                  : 'border-slate-300 bg-white text-slate-900'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="py-2 px-2 text-center font-mono-tabular font-bold text-indigo-700">
                        {rowTotal}p
                      </td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleApplyRowDayPeriods(row.rowKey, false)}
                          className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-600"
                        >
                          Sat {Math.min(4, profile.periodsPerDay)}p
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Class-Wise Subject & Weekly Period Setup (Classes PP–X) */}
      {enabledStandardClasses.length > 0 && activeStdClass && (
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                Class-Wise Subject & Weekly Period Setup (PP–X)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Choose the subjects taught in each class and their weekly period counts. Auto-Routine and Manual dropdowns follow this list.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleResetStdClassDefaults(activeStdClass.id)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start sm:self-auto"
            >
              Reset {activeStdClass.label} Defaults
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl">
            {enabledStandardClasses.map((c) => {
              const active = c.id === activeStdClass.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedStdClassId(c.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pb-1 border-b border-slate-100">
            <span>
              Configured for <strong className="text-slate-900">{activeStdClass.label}</strong>:{' '}
              {currentStdQuotas.length} subjects
            </span>
            <span
              className={`font-mono-tabular font-bold ${
                stdConfiguredSum === stdTargetWeeklySlots
                  ? 'text-emerald-700'
                  : stdConfiguredSum > stdTargetWeeklySlots
                    ? 'text-rose-700'
                    : 'text-amber-700'
              }`}
            >
              Total: {stdConfiguredSum} / {stdTargetWeeklySlots} weekly periods
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {currentStdQuotas.map((q) => (
              <div
                key={q.subject}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
              >
                <span className="text-xs font-semibold text-slate-900 truncate">{q.subject}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <NumericInput
                    value={q.weeklyPeriods}
                    min={1}
                    max={18}
                    ariaLabel={`${activeStdClass.label} ${q.subject} weekly periods`}
                    onChange={(val) => handleStdPeriodChange(activeStdClass.id, q.subject, val)}
                    className="w-14 h-8 px-2 rounded-lg border border-slate-300 bg-white text-center text-xs font-bold"
                  />
                  <span className="text-[11px] text-slate-500">p/wk</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveStdSubject(activeStdClass.id, q.subject)}
                    aria-label={`Remove ${q.subject}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <select
              value={selectedAddSubject}
              onChange={(e) => setSelectedAddSubject(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold min-w-[210px]"
            >
              <option value="">+ Add subject to {activeStdClass.label}...</option>
              {subjects
                .filter((s) => !currentStdQuotas.some((q) => q.subject === s.name))
                .map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name} ({s.stream})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!selectedAddSubject}
              onClick={() => handleAddStdSubject(activeStdClass.id, selectedAddSubject)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Subject
            </button>
          </div>
        </section>
      )}

      {/* 4. Class XI & XII Stream-Wise & Shared/Common Class Settings */}
      {enabledHSClasses.length > 0 && hsConfig && (
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-600" />
                Class XI & XII Stream-Wise & Shared / Common Class Settings
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Configure Science, Bio-Science, Arts, and Commerce subjects separately and define joint compulsory/shared slots so teachers never trigger false double-booking.
              </p>
            </div>
            {enabledHSClasses.length === 2 && (
              <button
                type="button"
                onClick={handleCopyXIToXII}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy XI Settings to XII
              </button>
            )}
          </div>

          {/* Class XI / Class XII Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
              {enabledHSClasses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedHSClass(c.id as 'XI' | 'XII')}
                  className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                    activeHSClassId === c.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Active Streams:</span>
              {HS_STREAMS.map((st) => {
                const enabled = hsConfig.enabledStreams.includes(st);
                return (
                  <label
                    key={st}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                      enabled
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => handleToggleHSStream(st)}
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    {st}
                  </label>
                );
              })}
            </div>
          </div>

          {/* Per-Stream Subjects & Weekly Periods */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 bg-slate-200/70 p-1 rounded-xl">
                {hsConfig.enabledStreams.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedHSStream(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      activeHSStream === st
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <span
                className={`text-xs font-mono-tabular font-bold ${
                  hsConfiguredSum === hsTargetWeeklySlots
                    ? 'text-emerald-700'
                    : hsConfiguredSum > hsTargetWeeklySlots
                      ? 'text-rose-700'
                      : 'text-amber-700'
                }`}
              >
                {activeHSClassId} {activeHSStream}: {hsConfiguredSum} / {hsTargetWeeklySlots} p/wk
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {currentHSStreamQuotas.map((q) => (
                <div
                  key={q.subject}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white"
                >
                  <span className="text-xs font-semibold text-slate-900 truncate">{q.subject}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <NumericInput
                      value={q.weeklyPeriods}
                      min={1}
                      max={18}
                      ariaLabel={`${activeHSClassId} ${activeHSStream} ${q.subject} weekly periods`}
                      onChange={(val) => handleHSPeriodChange(q.subject, val)}
                      className="w-14 h-8 px-2 rounded-lg border border-slate-300 bg-white text-center text-xs font-bold"
                    />
                    <span className="text-[11px] text-slate-500">p/wk</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveHSSubject(q.subject)}
                      aria-label={`Remove ${q.subject}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={selectedHSAddSubject}
                onChange={(e) => setSelectedHSAddSubject(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold min-w-[220px]"
              >
                <option value="">
                  + Add subject to {activeHSClassId} {activeHSStream}...
                </option>
                {subjects
                  .filter((s) => !currentHSStreamQuotas.some((q) => q.subject === s.name))
                  .map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.stream})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!selectedHSAddSubject}
                onClick={() => handleAddHSSubject(selectedHSAddSubject)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Stream Subject
              </button>
            </div>
          </div>

          {/* Explicit Joint / Shared & Parallel Stream Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* A. Common Compulsory Classes */}
            <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
              <div>
                <h3 className="font-display font-bold text-xs text-indigo-950">
                  1. Common Compulsory Classes ({activeHSClassId})
                </h3>
                <p className="text-[11px] text-indigo-800 mt-0.5">
                  Scheduled together across selected streams under one teacher.
                </p>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 block">
                  Combined Streams:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {hsConfig.enabledStreams.map((st) => {
                    const checked = hsConfig.commonCompulsoryStreams.includes(st);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => toggleCommonStream(st)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          checked
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 block">
                  Common Subjects:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {commonSubjectCandidates.map((sub) => {
                    const active = hsConfig.commonCompulsorySubjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleItemInHSList('commonCompulsorySubjects', sub)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* B. Science + Bio-Science Shared / Parallel Settings */}
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
              <div>
                <h3 className="font-display font-bold text-xs text-emerald-950">
                  2. Science + Bio-Science Shared / Parallel ({activeHSClassId})
                </h3>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Selected subjects (e.g. Physics, Chemistry) run together; unselected subjects (e.g. Math vs Biology) run in parallel.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sciBioSubjectCandidates.map((sub) => {
                  const active = hsConfig.scienceBioSharedSubjects.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => toggleItemInHSList('scienceBioSharedSubjects', sub)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {sub} {active ? '(Shared)' : '(Parallel)'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* C. Arts + Bio-Science Shared / Parallel Settings */}
            <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
              <div>
                <h3 className="font-display font-bold text-xs text-purple-950">
                  3. Arts + Bio-Science Shared / Parallel ({activeHSClassId})
                </h3>
                <p className="text-[11px] text-purple-800 mt-0.5">
                  Selected subjects (e.g. Nutrition, Geography) combine Arts & Bio-Science; other subjects run parallel.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {artsBioSubjectCandidates.map((sub) => {
                  const active = hsConfig.artsBioSharedSubjects.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => toggleItemInHSList('artsBioSharedSubjects', sub)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        active
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {sub} {active ? '(Shared)' : '(Parallel)'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* D. Same-Stream Parallel / Split Subjects in Separate Rooms */}
          {(() => {
            const activeRuleStream = hsConfig.enabledStreams.includes(parallelStream)
              ? parallelStream
              : hsConfig.enabledStreams[0];
            const streamSubs = (hsConfig.streamSubjects[activeRuleStream] || []).filter(
              (q) => !hsConfig.commonCompulsorySubjects.includes(q.subject)
            );
            const effSubA =
              streamSubs.some((q) => q.subject === parallelSubA)
                ? parallelSubA
                : streamSubs[0]?.subject || '';
            const effSubB =
              streamSubs.some((q) => q.subject === parallelSubB && q.subject !== effSubA)
                ? parallelSubB
                : streamSubs.find((q) => q.subject !== effSubA)?.subject || '';
            const rules = hsConfig.parallelPairs || [];

            return (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
                <div>
                  <h3 className="font-display font-bold text-xs text-amber-950">
                    4. Parallel / Split Subjects in Separate Rooms ({activeHSClassId})
                  </h3>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    Pair two optional/elective subjects in the same stream (e.g., Nutrition in Room 1 + Education in Room 2 in Arts) so Auto Routine runs them simultaneously with separate teachers and rooms.
                  </p>
                </div>

                {streamSubs.length >= 2 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Stream
                      </label>
                      <select
                        value={activeRuleStream}
                        onChange={(e) => {
                          setParallelStream(e.target.value as HSStreamName);
                          setParallelSubA('');
                          setParallelSubB('');
                        }}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      >
                        {hsConfig.enabledStreams.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Subject 1
                      </label>
                      <select
                        value={effSubA}
                        onChange={(e) => setParallelSubA(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      >
                        {streamSubs.map((q) => (
                          <option key={q.subject} value={q.subject}>
                            {q.subject}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Room 1
                      </label>
                      <input
                        type="text"
                        value={parallelRoomA}
                        onChange={(e) => setParallelRoomA(e.target.value)}
                        placeholder="Room 1"
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Subject 2
                      </label>
                      <select
                        value={effSubB}
                        onChange={(e) => setParallelSubB(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      >
                        {streamSubs
                          .filter((q) => q.subject !== effSubA)
                          .map((q) => (
                            <option key={q.subject} value={q.subject}>
                              {q.subject}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Room 2
                      </label>
                      <input
                        type="text"
                        value={parallelRoomB}
                        onChange={(e) => setParallelRoomB(e.target.value)}
                        placeholder="Room 2"
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!effSubA || !effSubB || effSubA === effSubB}
                      onClick={() => {
                        setParallelSubA(effSubA);
                        setParallelSubB(effSubB);
                        updateHSSettings(activeHSClassId, (prev) => {
                          const rA = parallelRoomA.trim() || 'Room 1';
                          const rB =
                            parallelRoomB.trim() &&
                            parallelRoomB.trim().toLowerCase() !== rA.toLowerCase()
                              ? parallelRoomB.trim()
                              : 'Room 2';
                          return {
                            ...prev,
                            parallelPairs: [
                              ...(prev.parallelPairs || []),
                              {
                                id: `pp_${Date.now()}`,
                                stream: activeRuleStream,
                                subjects: [effSubA, effSubB],
                                rooms: [rA, rB],
                              },
                            ],
                          };
                        });
                      }}
                      className="h-9 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Pair
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Add at least 2 elective subjects to {activeRuleStream} above to pair them in parallel rooms.
                  </p>
                )}

                {rules.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {rules.map((rule) => (
                      <div
                        key={rule.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs text-slate-900"
                      >
                        <span className="font-bold text-amber-900">{rule.stream}:</span>
                        <span>
                          {rule.subjects
                            .map((s, idx) => `${s} (${rule.rooms?.[idx] || `Room ${idx + 1}`})`)
                            .join(' || ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveParallelPairRule(rule.id)}
                          aria-label="Remove parallel pair rule"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* 5. Periods & Bell Timings */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-900">
          Periods & Timing Rules
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Periods Per Day (4–10)
            </label>
            <NumericInput
              value={profile.periodsPerDay}
              min={4}
              max={10}
              onChange={handlePeriodsPerDayChange}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Tiffin Break After Period
            </label>
            <NumericInput
              value={profile.tiffinAfterPeriod}
              min={1}
              max={Math.max(1, profile.periodsPerDay - 1)}
              onChange={(val) => handleFieldChange('tiffinAfterPeriod', val)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-bold"
            />
          </div>

          <div className="flex items-end">
            <label className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.coreBeforeTiffin}
                onChange={(e) => handleFieldChange('coreBeforeTiffin', e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span className="text-xs font-semibold text-slate-800">
                Prioritize Core Subjects Before Tiffin
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          {profile.periodTimings.slice(0, profile.periodsPerDay).map((t) => (
            <div
              key={t.periodNumber}
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Period {t.periodNumber}</span>
                {t.periodNumber === profile.tiffinAfterPeriod && (
                  <span className="text-[10px] text-amber-700 font-semibold">Tiffin Next</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={t.startTime}
                  onChange={(e) => handleTimingChange(t.periodNumber, 'startTime', e.target.value)}
                  className="w-full h-8 px-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-center"
                />
                <span className="text-slate-400 text-xs">–</span>
                <input
                  type="text"
                  value={t.endTime}
                  onChange={(e) => handleTimingChange(t.periodNumber, 'endTime', e.target.value)}
                  className="w-full h-8 px-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-center"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Offline Backup & Preset Data Management */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900">
            Offline Local Backup & School Reset
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            All data stays stored offline on your device. Export a JSON backup anytime to move between devices or restore after reinstall.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-2"
          >
            <HardDriveDownload className="w-4 h-4" />
            Export Full JSON Backup
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold flex items-center gap-2"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            Restore from JSON File
          </button>

          <button
            type="button"
            onClick={() => setConfirmAction('starter')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            Load Demo School Preset
          </button>

          <button
            type="button"
            onClick={() => setConfirmAction('empty')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Start Empty School
          </button>
        </div>

        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportBackupFile(file);
              e.target.value = '';
            }
          }}
        />

        {confirmAction && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-semibold text-amber-950">
              {confirmAction === 'starter'
                ? 'Replace current school profile, teachers, and routine with the starter Higher Secondary preset?'
                : 'Clear all teachers and routines to start setting up a fresh empty school?'}
            </p>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'starter') onLoadStarterData();
                  else onResetEmptySchool();
                  setConfirmAction(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
