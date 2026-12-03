import React, { useMemo, useState } from 'react';
import { Calendar, UserX, Trash2 } from 'lucide-react';
import { AbsentRecord, Teacher } from '../types/school';

interface AbsentInfoViewProps {
  absentRecords: AbsentRecord[];
  teachers: Teacher[];
  onDeleteAbsentRecord: (recordId: string) => void;
}

export const AbsentInfoView: React.FC<AbsentInfoViewProps> = ({
  absentRecords,
  teachers,
  onDeleteAbsentRecord,
}) => {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    absentRecords.forEach((r) => set.add(r.month));
    return Array.from(set).sort().reverse();
  }, [absentRecords, currentMonth]);

  const [selectedMonth, setSelectedMonth] = useState(availableMonths[0] || currentMonth);

  const monthRecords = useMemo(
    () =>
      absentRecords
        .filter((r) => r.month === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [absentRecords, selectedMonth]
  );

  // Aggregate month-wise per teacher
  const teacherBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { teacherId: string; name: string; role: string; dates: string[] }
    >();

    for (const rec of monthRecords) {
      const existing = map.get(rec.teacherId);
      if (existing) {
        existing.dates.push(rec.date);
      } else {
        const latestTeacher = teachers.find((t) => t.id === rec.teacherId);
        map.set(rec.teacherId, {
          teacherId: rec.teacherId,
          name: latestTeacher?.name || rec.teacherName,
          role: latestTeacher?.role || rec.teacherRole,
          dates: [rec.date],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.dates.length - a.dates.length);
  }, [monthRecords, teachers]);

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, 1);
    return dt.toLocaleDateString([], { month: 'long', year: 'numeric' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
            Absent Teacher Information
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Month-wise historical record of full-day absences marked on the Dashboard. On Duty and Partial Unavailable periods are strictly excluded.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
          <Calendar className="w-4 h-4 text-slate-500" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Month-wise Teacher Summary */}
      <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-900">
            Teacher-Wise Summary — {formatMonthLabel(selectedMonth)}
          </h2>
          <span className="text-xs font-mono-tabular font-semibold text-slate-600">
            Total Full-Day Absences: {monthRecords.length}
          </span>
        </div>

        {teacherBreakdown.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <UserX className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No full-day teacher absences recorded in {formatMonthLabel(selectedMonth)}.
            </p>
            <p className="text-xs text-slate-500">
              Only teachers marked &ldquo;Absent&rdquo; (full day) via Dashboard → Teacher List appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 pr-4">Teacher Name</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-center">Days Absent</th>
                  <th className="py-2.5 pl-3">Absent Dates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacherBreakdown.map((row) => (
                  <tr key={row.teacherId}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{row.name}</td>
                    <td className="py-3 px-3 text-slate-600">{row.role}</td>
                    <td className="py-3 px-3 text-center font-mono-tabular font-bold text-rose-700">
                      {row.dates.length}
                    </td>
                    <td className="py-3 pl-3 font-mono-tabular text-xs text-slate-700">
                      {[...row.dates].sort().join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Date-by-Date Chronological Log */}
      {monthRecords.length > 0 && (
        <section className="bg-white/95 rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <h2 className="font-display font-bold text-base text-slate-900">
            Date-by-Date Absence Log
          </h2>
          <div className="divide-y divide-slate-100">
            {monthRecords.map((rec) => (
              <div
                key={rec.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {rec.date}
                  </span>
                  <span className="font-semibold text-slate-800">{rec.teacherName}</span>
                  <span className="text-slate-500">({rec.teacherRole})</span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAbsentRecord(rec.id)}
                  aria-label="Remove absence record"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
