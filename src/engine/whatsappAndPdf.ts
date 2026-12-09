import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  RoutineSlot,
  SchoolProfile,
  Teacher,
} from '../types/school';
import { LiveDailyState, LiveSlotBox } from './dailyEngine';
import { makeSlotId } from './routineEngine';
import { getMaxPeriodsForDay, getPeriodsForClassDay } from '../data/defaults';

export type WhatsAppTone = 'warm' | 'official' | 'team';

export function generateWhatsAppProxyMessage(
  box: LiveSlotBox,
  proxyTeacher: Teacher,
  originalTeacher: Teacher | undefined,
  dateStr: string,
  profile: SchoolProfile,
  tone: WhatsAppTone = 'warm',
  variantIndex = 0
): string {
  const timing = profile.periodTimings.find((p) => p.periodNumber === box.period);
  const timeText = timing ? ` (${timing.startTime}–${timing.endTime})` : '';
  const mergedSuffix = box.mergedWithLabels?.length
    ? ` [Merged with ${box.mergedWithLabels.join(', ')}]`
    : '';
  const roomSuffix = box.room ? ` (${box.room})` : '';
  const origName = originalTeacher?.name || 'Colleague';
  const headSign = `${profile.headName || 'Head Teacher'} (${profile.headRole})`;

  const warmOpeners = [
    `Good morning *${proxyTeacher.name}* ji, hope you are having a great day!`,
    `Dear *${proxyTeacher.name}*, thank you as always for your support to our students.`,
    `Respected *${proxyTeacher.name}*, a kind request for your cooperation today (${dateStr}).`,
  ];

  const officialOpeners = [
    `*Proxy Class Arrangement — ${dateStr}*`,
    `*Official Proxy Notice (${profile.schoolName}) — ${dateStr}*`,
  ];

  const teamOpeners = [
    `Hello *${proxyTeacher.name}*! Stepping in together for smooth classes today (${dateStr}):`,
    `Dear *${proxyTeacher.name}*, our team needs your helping hand for one period today (${dateStr}):`,
  ];

  if (tone === 'official') {
    const opener = officialOpeners[variantIndex % officialOpeners.length];
    return [
      opener,
      `Dear *${proxyTeacher.name}*, you are requested to kindly engage the following proxy period in absence/unavailability of *${origName}*:`,
      `• *Period:* *Period ${box.period}*${timeText}`,
      `• *Class & Section:* *Class ${box.classId}-${box.section}*${mergedSuffix}${roomSuffix}`,
      `• *Subject:* *${box.subject}*`,
      `Thank you for your prompt cooperation.`,
      `— *${headSign}*, ${profile.schoolName}`,
    ].join('\n');
  }

  if (tone === 'team') {
    const opener = teamOpeners[variantIndex % teamOpeners.length];
    return [
      opener,
      `Could you please take *Period ${box.period}*${timeText} in *Class ${box.classId}-${box.section}*${mergedSuffix}${roomSuffix} (*${box.subject}*) while *${origName}* is away?`,
      `Truly appreciate your teamwork and care for the students!`,
      `Warm regards, *${headSign}*`,
    ].join('\n');
  }

  const opener = warmOpeners[variantIndex % warmOpeners.length];
  return [
    opener,
    `Since *${origName}* is unavailable today (*${dateStr}*), could you kindly cover *Period ${box.period}*${timeText} for *Class ${box.classId}-${box.section}*${mergedSuffix}${roomSuffix} (*${box.subject}*)?`,
    `Your flexibility keeps our academic rhythm seamless. Thank you so much!`,
    `With appreciation, *${headSign}*`,
  ].join('\n');
}

export function generateDailyGroupWhatsAppSummary(
  liveState: LiveDailyState,
  teachers: Teacher[],
  profile: SchoolProfile
): string {
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const lines: string[] = [
    `*${profile.schoolName}*`,
    `*Daily Proxy & Schedule Notice — ${liveState.date} (${liveState.dayOfWeek})*`,
    '',
  ];

  if (liveState.greenBoxes.length === 0) {
    lines.push('No proxy arrangements assigned for this date yet.');
  } else {
    const sorted = [...liveState.greenBoxes].sort((a, b) => a.period - b.period);
    sorted.forEach((box, idx) => {
      const pTeacher = teacherMap.get(box.effectiveTeacherId);
      const oTeacher = teacherMap.get(box.originalTeacherId);
      const timing = profile.periodTimings.find((p) => p.periodNumber === box.period);
      const timeTxt = timing ? ` (${timing.startTime})` : '';
      const roomTxt = box.room ? ` · ${box.room}` : '';
      lines.push(
        `${idx + 1}. *Period ${box.period}*${timeTxt} | *Class ${box.classId}-${box.section}${roomTxt}* (*${box.subject}*) → *${pTeacher?.name || 'TBD'}* _(in place of ${oTeacher?.shortName || oTeacher?.name || 'N/A'})_`
      );
    });
  }

  lines.push('');
  lines.push(`Thank you all for keeping every classroom engaged!`);
  lines.push(`— *${profile.headName || 'Head of Institution'} (${profile.headRole})*`);
  return lines.join('\n');
}

async function saveOrSharePdfDoc(
  doc: jsPDF,
  filename: string
): Promise<{ success: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const dataUri = doc.output('datauristring');
      const base64Data = dataUri.split(',')[1];
      const result = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: Directory.Documents,
      });
      await Share.share({
        title: filename,
        text: `Generated by PB School Routine`,
        url: result.uri,
        dialogTitle: 'Share or Save A4 Routine PDF',
      });
      return { success: true, message: `Saved & shared ${filename}` };
    } catch (err) {
      return {
        success: false,
        message: `Android PDF save failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      };
    }
  }

  doc.save(filename);
  return { success: true, message: `Downloaded ${filename}` };
}

function addPdfHeader(doc: jsPDF, profile: SchoolProfile, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();

  if (profile.logoDataUrl && profile.logoDataUrl.startsWith('data:image/')) {
    try {
      const format = profile.logoDataUrl.includes('png') ? 'PNG' : 'JPEG';
      doc.addImage(profile.logoDataUrl, format, 14, 10, 14, 14);
    } catch {
      // Ignore invalid image format
    }
  }

  const textX = profile.logoDataUrl ? 32 : 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.schoolName || 'PB School Routine', textX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaLine = [profile.address, profile.udiseCode ? `UDISE: ${profile.udiseCode}` : '']
    .filter(Boolean)
    .join('  |  ');
  if (metaLine) {
    doc.text(metaLine, textX, 21);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(subtitle, pageWidth - 14, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Printed: ${new Date().toLocaleDateString()}`, pageWidth - 14, 21, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 26, pageWidth - 14, 26);
}

function addPdfSignatureFooter(doc: jsPDF, profile: SchoolProfile) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Signature of ${profile.headRole}: ________________________ (${profile.headName || 'Head of Institution'})`,
    pageWidth - 14,
    pageHeight - 10,
    { align: 'right' }
  );
}

export async function exportClassWisePdf(
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[],
  classId: string,
  section: string
): Promise<{ success: boolean; message: string }> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const slotMap = new Map(slots.map((s) => [s.id, s]));

  const isHS = classId === 'XI' || classId === 'XII';
  addPdfHeader(
    doc,
    profile,
    `Class Routine: Class ${classId} - ${isHS ? `Stream: ${section}` : `Section ${section}`}`
  );

  const maxClassPeriods = Math.max(
    1,
    ...DAYS_OF_WEEK.map((d) => getPeriodsForClassDay(profile, classId, d, section))
  );

  const head = [
    [
      'Day',
      ...Array.from({ length: maxClassPeriods }, (_, i) => {
        const timing = profile.periodTimings[i];
        return timing ? `P${i + 1}\n(${timing.startTime}-${timing.endTime})` : `Period ${i + 1}`;
      }),
    ],
  ];

  const body = DAYS_OF_WEEK.map((day) => {
    const dayLimit = getPeriodsForClassDay(profile, classId, day, section);
    const row: string[] = [dayLimit < maxClassPeriods ? `${day}\n(${dayLimit}p)` : day];
    for (let p = 1; p <= maxClassPeriods; p++) {
      if (p > dayLimit) {
        row.push('Half-Day Off');
        continue;
      }
      const slot = slotMap.get(makeSlotId(day, classId, section, p));
      if (!slot || slot.entries.length === 0) {
        row.push('—');
      } else {
        row.push(
          slot.entries
            .map((e) => {
              const t = teacherMap.get(e.teacherId);
              const roomTag = e.room ? ` [${e.room}]` : '';
              return `${e.subject}${roomTag}\n(${t ? t.shortName || t.name : 'TBD'})`;
            })
            .join('\n—\n')
        );
      }
    }
    return row;
  });

  autoTable(doc, {
    startY: 30,
    head,
    body,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3, halign: 'center', valign: 'middle' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left' } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.cell.raw === 'Half-Day Off') {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.textColor = [148, 163, 184];
        data.cell.styles.fontSize = 7.5;
      }
    },
  });

  addPdfSignatureFooter(doc, profile);
  return saveOrSharePdfDoc(doc, `Class_${classId}_${section}_Routine.pdf`);
}

export async function exportTeacherWisePdf(
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[],
  teacherId: string
): Promise<{ success: boolean; message: string }> {
  const teacher = teachers.find((t) => t.id === teacherId);
  if (!teacher) return { success: false, message: 'Teacher not found' };

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addPdfHeader(
    doc,
    profile,
    `Teacher Routine: ${teacher.name} (${teacher.role} · ${teacher.appointmentSubject || 'Primary'})`
  );

  const maxSchoolPeriods = Math.max(
    1,
    ...DAYS_OF_WEEK.map((d) => getMaxPeriodsForDay(profile, d))
  );

  const head = [
    [
      'Day',
      ...Array.from({ length: maxSchoolPeriods }, (_, i) => {
        const timing = profile.periodTimings[i];
        return timing ? `P${i + 1}\n(${timing.startTime}-${timing.endTime})` : `Period ${i + 1}`;
      }),
    ],
  ];

  const body = DAYS_OF_WEEK.map((day) => {
    const worksToday = teacher.workingDays.includes(day);
    const dayMax = getMaxPeriodsForDay(profile, day);
    const row: string[] = [dayMax < maxSchoolPeriods ? `${day}\n(${dayMax}p)` : day];
    for (let p = 1; p <= maxSchoolPeriods; p++) {
      if (!worksToday) {
        row.push('OFF DAY');
        continue;
      }
      if (p > dayMax) {
        row.push('Half-Day Off');
        continue;
      }
      const matches = slots.filter(
        (s) =>
          s.day === day &&
          s.period === p &&
          s.period <= getPeriodsForClassDay(profile, s.classId, day, s.section) &&
          s.entries.some((e) => e.teacherId === teacher.id)
      );
      if (matches.length === 0) {
        row.push('Free');
      } else if (
        matches.length > 1 &&
        matches.every((m) => m.classId === matches[0].classId)
      ) {
        const ent = matches[0].entries.find((e) => e.teacherId === teacher.id);
        const streams = matches.map((m) => m.section).join('+');
        row.push(`${matches[0].classId} (${streams})\n${ent?.subject || ''}`);
      } else {
        row.push(
          matches
            .map((s) => {
              const ent = s.entries.find((e) => e.teacherId === teacher.id);
              const roomTag = ent?.room ? ` [${ent.room}]` : '';
              return `${s.classId}-${s.section}${roomTag}\n${ent?.subject || ''}`;
            })
            .join('\n')
        );
      }
    }
    return row;
  });

  autoTable(doc, {
    startY: 30,
    head,
    body,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3, halign: 'center', valign: 'middle' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left' } },
    didParseCell: (data) => {
      if (
        data.section === 'body' &&
        (data.cell.raw === 'Half-Day Off' || data.cell.raw === 'OFF DAY')
      ) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.textColor = [148, 163, 184];
        data.cell.styles.fontSize = 7.5;
      }
    },
  });

  addPdfSignatureFooter(doc, profile);
  return saveOrSharePdfDoc(doc, `Teacher_${teacher.name.replace(/\s+/g, '_')}_Routine.pdf`);
}

export async function exportClassMasterPdf(
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[],
  day: DayOfWeek
): Promise<{ success: boolean; message: string }> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const maxDayPeriods = Math.max(1, getMaxPeriodsForDay(profile, day));

  addPdfHeader(doc, profile, `Class Master Routine — ${day} (${maxDayPeriods} Periods)`);

  const head = [
    [
      'Class / Sec',
      ...Array.from({ length: maxDayPeriods }, (_, i) => `Period ${i + 1}`),
    ],
  ];

  const body: string[][] = [];
  for (const cls of profile.classes.filter((c) => c.enabled)) {
    for (const sec of cls.sectionNames) {
      const secLimit = getPeriodsForClassDay(profile, cls.id, day, sec);
      const row: string[] = [`${cls.id}-${sec}`];
      for (let p = 1; p <= maxDayPeriods; p++) {
        if (p > secLimit) {
          row.push('Off');
          continue;
        }
        const slot = slotMap.get(makeSlotId(day, cls.id, sec, p));
        if (!slot || slot.entries.length === 0) {
          row.push('—');
        } else {
          row.push(
            slot.entries
              .map((e) => {
                const t = teacherMap.get(e.teacherId);
                const roomTag = e.room ? ` (${e.room})` : '';
                return `${e.subject}${roomTag}\n${t ? t.shortName || t.name : 'TBD'}`;
              })
              .join('\n—\n')
          );
        }
      }
      body.push(row);
    }
  }

  autoTable(doc, {
    startY: 30,
    head,
    body,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, halign: 'center', valign: 'middle' },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left', cellWidth: 22 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.cell.raw === 'Off') {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.textColor = [148, 163, 184];
      }
    },
  });

  addPdfSignatureFooter(doc, profile);
  return saveOrSharePdfDoc(doc, `Class_Master_Routine_${day}.pdf`);
}

export async function exportTeacherMasterPdf(
  profile: SchoolProfile,
  teachers: Teacher[],
  slots: RoutineSlot[],
  day: DayOfWeek
): Promise<{ success: boolean; message: string }> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const maxDayPeriods = Math.max(1, getMaxPeriodsForDay(profile, day));

  addPdfHeader(doc, profile, `Teacher Master Routine — ${day} (${maxDayPeriods} Periods)`);

  const head = [
    [
      'Teacher',
      ...Array.from({ length: maxDayPeriods }, (_, i) => `P${i + 1}`),
      'Load',
    ],
  ];

  const body = teachers
    .filter((t) => t.active)
    .map((teacher) => {
      const works = teacher.workingDays.includes(day);
      let load = 0;
      const row: string[] = [`${teacher.shortName || teacher.name}\n(${teacher.role})`];
      for (let p = 1; p <= maxDayPeriods; p++) {
        if (!works) {
          row.push('Off');
          continue;
        }
        const matches = slots.filter(
          (s) =>
            s.day === day &&
            s.period === p &&
            s.period <= getPeriodsForClassDay(profile, s.classId, day, s.section) &&
            s.entries.some((e) => e.teacherId === teacher.id)
        );
        if (matches.length === 0) {
          row.push('—');
        } else {
          load++;
          const ent = matches[0].entries.find((e) => e.teacherId === teacher.id);
          if (matches.length > 1 && matches.every((m) => m.classId === matches[0].classId)) {
            const streams = matches.map((m) => m.section.slice(0, 3)).join('+');
            row.push(`${matches[0].classId} (${streams})\n${ent?.subject || ''}`);
          } else {
            const roomTag = ent?.room ? ` (${ent.room})` : '';
            row.push(`${matches[0].classId}-${matches[0].section}${roomTag}\n${ent?.subject || ''}`);
          }
        }
      }
      row.push(String(load));
      return row;
    });

  autoTable(doc, {
    startY: 30,
    head,
    body,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, halign: 'center', valign: 'middle' },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'left', cellWidth: 34 } },
  });

  addPdfSignatureFooter(doc, profile);
  return saveOrSharePdfDoc(doc, `Teacher_Master_Routine_${day}.pdf`);
}

export async function exportDailyProxySheetPdf(
  profile: SchoolProfile,
  teachers: Teacher[],
  liveState: LiveDailyState
): Promise<{ success: boolean; message: string }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  addPdfHeader(
    doc,
    profile,
    `Daily Proxy & Override Sheet — ${liveState.date} (${liveState.dayOfWeek})`
  );

  // Absent / On Duty / Partial Summary
  const affected = liveState.teacherSummaries.filter(
    (s) => s.status !== 'present' && s.status !== 'not_working_today'
  );

  const statusRows = affected.map((s) => [
    s.teacher.name,
    s.teacher.role,
    s.status === 'absent'
      ? 'Full-Day Absent'
      : s.status === 'on_duty'
        ? s.onDutyFullDay
          ? 'On Duty (Full Day)'
          : `On Duty (P${s.unavailablePeriods.join(', P')})`
        : `Partial Unavail (P${s.unavailablePeriods.join(', P')})`,
    String(s.workload),
  ]);

  autoTable(doc, {
    startY: 30,
    head: [['Teacher', 'Role', 'Daily Availability Status', 'Kept Periods']],
    body: statusRows.length > 0 ? statusRows : [['All scheduled teachers present', '—', '—', '—']],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [51, 65, 85], textColor: 255 },
  });

  const proxyBoxes = [...liveState.greenBoxes, ...liveState.redBoxes].sort(
    (a, b) => a.period - b.period
  );

  const proxyRows = proxyBoxes.map((b) => {
    const orig = teacherMap.get(b.originalTeacherId);
    const pxy = teacherMap.get(b.effectiveTeacherId);
    const roomTxt = b.room ? ` · ${b.room}` : '';
    return [
      `P${b.period}`,
      `${b.classId}-${b.section}${roomTxt}${b.mergedWithLabels?.length ? ` (+${b.mergedWithLabels.join(',')})` : ''}`,
      b.subject,
      orig ? orig.name : 'Unassigned',
      pxy ? `${pxy.name} (${pxy.role})` : 'PENDING (RED)',
      b.status === 'proxy_assigned' ? 'Assigned' : 'Uncovered',
    ];
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 55;

  autoTable(doc, {
    startY: finalY + 8,
    head: [['Period', 'Class', 'Subject', 'Original Teacher', 'Proxy Teacher', 'Status']],
    body: proxyRows.length > 0 ? proxyRows : [['—', 'No uncovered periods on this date', '—', '—', '—', '—']],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  addPdfSignatureFooter(doc, profile);
  return saveOrSharePdfDoc(doc, `Daily_Proxy_Sheet_${liveState.date}.pdf`);
}
