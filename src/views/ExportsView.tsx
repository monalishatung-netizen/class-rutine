import React, { useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Users,
  CalendarDays,
  ClipboardCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  DailyOverride,
  DAYS_OF_WEEK,
  DayOfWeek,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from '../types/school';
import {
  exportClassMasterPdf,
  exportClassWisePdf,
  exportDailyProxySheetPdf,
  exportTeacherMasterPdf,
  exportTeacherWisePdf,
} from '../engine/whatsappAndPdf';
import { computeLiveDailyState, getTodayDateString } from '../engine/dailyEngine';
import { getMaxPeriodsForDay, getWeeklyAvailablePeriodsForTarget } from '../data/defaults';

interface ExportsViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  slots: RoutineSlot[];
  dailyOverrides: Record<string, DailyOverride>;
}

export const ExportsView: React.FC<ExportsViewProps> = ({
  profile,
  teachers,
  slots,
  dailyOverrides,
}) => {
  const enabledClasses = profile.classes.filter((c) => c.enabled);
  const activeTeachers = teachers.filter((t) => t.active);

  const [classId, setClassId] = useState(enabledClasses[0]?.id || 'V');
  const [section, setSection] = useState(enabledClasses[0]?.sectionNames[0] || 'A');
  const [teacherId, setTeacherId] = useState(activeTeachers[0]?.id || '');
  const [masterDay, setMasterDay] = useState<DayOfWeek>('Mon');
  const [proxyDate, setProxyDate] = useState(getTodayDateString());
  const [toast, setToast] = useState<{ success: boolean; message: string } | null>(null);

  const activeCls = enabledClasses.find((c) => c.id === classId) || enabledClasses[0];
  const validSection =
    activeCls?.sectionNames.includes(section) ? section : activeCls?.sectionNames[0] || 'A';

  const runExport = async (fn: () => Promise<{ success: boolean; message: string }>) => {
    const res = await fn();
    setToast(res);
    setTimeout(() => setToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
          Exports & Print (A4 PDF)
        </h1>
        <p className="text-xs sm:text-sm text-slate-600">
          Generate clean A4 print-ready PDF sheets with school header, emblem, and Head Teacher signature block. Saves and shares natively on Android.
        </p>
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {toast.success ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 1. Class-Wise Routine PDF */}
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-indigo-600" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Class-Wise Weekly Routine (A4 Landscape)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={activeCls?.id || ''}
              onChange={(e) => {
                const next = enabledClasses.find((c) => c.id === e.target.value);
                setClassId(e.target.value);
                if (next) setSection(next.sectionNames[0]);
              }}
              className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
            >
              {enabledClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={validSection}
              onChange={(e) => setSection(e.target.value)}
              className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
            >
              {(activeCls?.sectionNames || ['A']).map((sec) => (
                <option key={sec} value={sec}>
                  {activeCls?.isHigherSecondary ? `${sec} Stream` : `Section ${sec}`}
                </option>
              ))}
            </select>
          </div>

          {activeCls && (
            <p className="text-xs text-slate-500 font-mono-tabular">
              Weekly active slots: {getWeeklyAvailablePeriodsForTarget(profile, activeCls.id, validSection)} periods (half-days shown automatically)
            </p>
          )}

          <button
            type="button"
            disabled={!activeCls}
            onClick={() =>
              activeCls &&
              runExport(() =>
                exportClassWisePdf(profile, teachers, slots, activeCls.id, validSection)
              )
            }
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            Export Class {activeCls?.id}-{validSection} PDF
          </button>

          {activeCls?.isHigherSecondary && (
            <button
              type="button"
              onClick={async () => {
                for (const streamName of activeCls.sectionNames) {
                  await exportClassWisePdf(profile, teachers, slots, activeCls.id, streamName);
                }
                setToast({
                  success: true,
                  message: `Exported ${activeCls.sectionNames.length} stream PDFs for Class ${activeCls.id}.`,
                });
                setTimeout(() => setToast(null), 4000);
              }}
              className="w-full min-h-[40px] rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              Export All {activeCls.id} Stream PDFs ({activeCls.sectionNames.join(', ')})
            </button>
          )}
        </section>

        {/* 2. Teacher-Wise Routine PDF */}
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-600" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Teacher-Wise Weekly Routine (A4 Landscape)
            </h2>
          </div>

          <select
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
          >
            {activeTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.role})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!teacherId}
            onClick={() =>
              runExport(() => exportTeacherWisePdf(profile, teachers, slots, teacherId))
            }
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            Export Teacher Routine PDF
          </button>
        </section>

        {/* 3. Master Routines (Class Master & Teacher Master) */}
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-purple-600" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Master Routine Sheets (A4 Landscape)
            </h2>
          </div>

          <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
            {DAYS_OF_WEEK.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setMasterDay(d)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                  masterDay === d ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500 font-mono-tabular">
            {masterDay} schedule exports {getMaxPeriodsForDay(profile, masterDay)} active period columns
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                runExport(() => exportClassMasterPdf(profile, teachers, slots, masterDay))
              }
              className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              Class Master ({masterDay})
            </button>

            <button
              type="button"
              onClick={() =>
                runExport(() => exportTeacherMasterPdf(profile, teachers, slots, masterDay))
              }
              className="min-h-[44px] px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              Teacher Master ({masterDay})
            </button>
          </div>
        </section>

        {/* 4. Daily Proxy & Override Sheet */}
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-rose-600" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Daily Proxy & Override Sheet (A4 Portrait)
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Select Date
            </label>
            <input
              type="date"
              value={proxyDate}
              onChange={(e) => e.target.value && setProxyDate(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const live = computeLiveDailyState(
                proxyDate,
                profile,
                teachers,
                slots,
                dailyOverrides[proxyDate]
              );
              runExport(() => exportDailyProxySheetPdf(profile, teachers, live));
            }}
            className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <FileDown className="w-4 h-4" />
            Export Daily Proxy Sheet PDF
          </button>
        </section>
      </div>
    </div>
  );
};
