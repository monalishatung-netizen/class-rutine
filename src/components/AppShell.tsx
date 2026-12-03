import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  X,
  LayoutDashboard,
  Building2,
  Users,
  CalendarRange,
  FileDown,
  UserX,
  HardDriveDownload,
  Upload,
} from 'lucide-react';
import { NavSection, SchoolProfile } from '../types/school';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  profile: SchoolProfile;
  onExportBackup: () => void;
  onImportBackupFile: (file: File) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'School Profile, Class & Subject Setup', icon: Building2 },
  { id: 'teachers', label: 'Teachers', icon: Users },
  { id: 'routine', label: 'Routine Management', icon: CalendarRange },
  { id: 'exports', label: 'Exports & Print', icon: FileDown },
  { id: 'absent_info', label: 'Absent Teacher Information', icon: UserX },
];

/**
 * Large, bold, authentic Bengali Alpona circular mandala featuring Padma (lotus) petals,
 * scalloped rice-paste arches, lata-pata creeper curls, kalka buds, and bindu dots.
 */
const BoldBengaliAlponaMandala: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 280 280" className={className} fill="none">
    {/* Outer Scalloped Alpona Rim & Bindu Halo */}
    <circle cx="140" cy="140" r="132" stroke="white" strokeWidth="2.8" strokeDasharray="7 5" />
    <circle cx="140" cy="140" r="120" stroke="white" strokeWidth="3.2" />
    <circle cx="140" cy="140" r="108" stroke="white" strokeWidth="1.6" />

    {Array.from({ length: 16 }, (_, i) => i * 22.5).map((deg) => (
      <g key={`outer_${deg}`} transform={`rotate(${deg} 140 140)`}>
        {/* Traditional Bengali Chala / Scallop Arch */}
        <path
          d="M124 22 Q140 4 156 22"
          stroke="white"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Outer Bindu Dot */}
        <circle cx="140" cy="7" r="3.4" fill="white" />
        {/* Bold Padma (Lotus) Petal */}
        <path
          d="M140 31 C154 54, 152 74, 140 90 C128 74, 126 54, 140 31 Z"
          fill="white"
          fillOpacity="0.26"
          stroke="white"
          strokeWidth="2.5"
        />
        {/* Inner Lotus Vein */}
        <line x1="140" y1="42" x2="140" y2="80" stroke="white" strokeWidth="1.6" />
      </g>
    ))}

    {/* Middle Lata-Pata Creeper Ring */}
    <circle cx="140" cy="140" r="80" stroke="white" strokeWidth="2.8" />
    <circle cx="140" cy="140" r="68" stroke="white" strokeWidth="1.8" strokeDasharray="4 4" />

    {Array.from({ length: 8 }, (_, i) => i * 45).map((deg) => (
      <g key={`inner_${deg}`} transform={`rotate(${deg} 140 140)`}>
        {/* Kalka / Folk Creeper Motif */}
        <path
          d="M140 72 C156 86, 155 104, 140 116 C125 104, 124 86, 140 72 Z"
          fill="white"
          fillOpacity="0.35"
          stroke="white"
          strokeWidth="2.4"
        />
        <circle cx="140" cy="60" r="3.6" fill="white" />
      </g>
    ))}

    {/* Central Padma Core */}
    <circle cx="140" cy="140" r="26" stroke="white" strokeWidth="3" fill="white" fillOpacity="0.22" />
    <circle cx="140" cy="140" r="11" fill="white" />
  </svg>
);

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onNavigate,
  profile,
  onExportBackup,
  onImportBackupFile,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showFloatingMenuBtn, setShowFloatingMenuBtn] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setShowFloatingMenuBtn(window.scrollY > 190);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackupFile(file);
      e.target.value = '';
      setDrawerOpen(false);
    }
  };

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeSection)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex flex-col relative bg-slate-50 text-slate-900">
      {/* Extra-Large, Grand, Spacious Multi-Colour Animated Header with Bold Rotating Bengali Alpona */}
      <header className="relative z-30 min-h-[212px] sm:min-h-[246px] animated-alpona-header text-white shadow-xl overflow-hidden border-b-2 border-white/30 flex flex-col justify-between">
        {/* Large, Bold, Eye-Catching Slow-Rotating Circular Bengali Alpona (Right Primary Mandala) */}
        <div
          className="absolute -right-10 sm:right-6 top-1/2 -translate-y-1/2 w-60 h-60 sm:w-80 sm:h-80 pointer-events-none opacity-60 alpona-spin-slow"
          aria-hidden="true"
        >
          <BoldBengaliAlponaMandala className="w-full h-full drop-shadow-md" />
        </div>

        {/* Complementary Counter-Rotating Bengali Alpona (Left Secondary Mandala) */}
        <div
          className="absolute -left-16 -top-12 w-52 h-52 sm:w-64 sm:h-64 pointer-events-none opacity-35 alpona-spin-reverse"
          aria-hidden="true"
        >
          <BoldBengaliAlponaMandala className="w-full h-full" />
        </div>

        {/* Top & Bottom Bengali Alpona Lata-Pata Borders */}
        <svg
          className="absolute top-0 left-0 right-0 w-full h-3.5 pointer-events-none opacity-50 rotate-180"
          preserveAspectRatio="none"
          viewBox="0 0 1200 18"
          aria-hidden="true"
        >
          <path
            d="M0 16 Q 20 2 40 16 T 80 16 T 120 16 T 160 16 T 200 16 T 240 16 T 280 16 T 320 16 T 360 16 T 400 16 T 440 16 T 480 16 T 520 16 T 560 16 T 600 16 T 640 16 T 680 16 T 720 16 T 760 16 T 800 16 T 840 16 T 880 16 T 920 16 T 960 16 T 1000 16 T 1040 16 T 1080 16 T 1120 16 T 1160 16 T 1200 16"
            fill="none"
            stroke="white"
            strokeWidth="2.4"
          />
        </svg>

        {/* Top Zone: Large Prominent School Name at the Very Top (No School Logo) + Subtle App Tag & Head Teacher */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-4">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="block w-full text-left focus-visible:outline-2 focus-visible:outline-white rounded-xl"
          >
            <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-white drop-shadow-md leading-tight text-balance">
              {profile.schoolName || 'My School'}
            </h1>
            <div className="mt-2 space-y-1">
              <span className="block text-xs sm:text-sm font-medium tracking-wide text-white/85 drop-shadow-xs">
                PB School Routine · {profile.schoolType} · {profile.periodsPerDay} Periods/Day
              </span>
              <span className="block text-xs sm:text-sm text-white/95 font-semibold drop-shadow-sm">
                Head Teacher ({profile.headRole}): {profile.headName || 'Not Configured'}
                {profile.udiseCode ? ` · UDISE ${profile.udiseCode}` : ''}
              </span>
            </div>
          </button>
        </div>

        {/* Bottom Menu Bar inside Header: Menu (☰) Placed at the Very Bottom of the Header */}
        <div className="relative z-10 border-t border-white/25 bg-black/25 backdrop-blur-xs">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="min-h-[44px] px-3.5 py-2 flex items-center gap-2 rounded-xl bg-black/35 hover:bg-black/55 active:scale-95 transition border border-white/35 focus-visible:outline-2 focus-visible:outline-white shrink-0 shadow-sm font-display font-bold text-sm text-white whitespace-nowrap"
              >
                <Menu className="w-5 h-5 text-white" />
                <span>Menu</span>
              </button>
              <span className="text-xs sm:text-sm font-semibold text-white/95 truncate">
                {activeNavLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-black/30 hover:bg-black/50 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 border border-white/30 shadow-sm"
              title="Export offline JSON backup"
            >
              <HardDriveDownload className="w-4 h-4" />
              <span className="hidden sm:inline">Backup JSON</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Quick Menu Button when scrolled past the extra-large header */}
      {showFloatingMenuBtn && !drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation menu"
          className="fixed bottom-5 right-5 z-40 min-h-[52px] min-w-[52px] px-4 rounded-2xl bg-slate-900/95 text-white shadow-xl border border-white/20 flex items-center gap-2 font-display font-bold text-sm hover:bg-slate-800 active:scale-95 transition"
        >
          <Menu className="w-5 h-5" />
          <span>Menu</span>
        </button>
      )}

      {/* Slide-out Hamburger Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-80 max-w-[86vw] bg-white h-full shadow-2xl flex flex-col justify-between z-10 overflow-y-auto">
            <div>
              <div className="relative animated-alpona-header text-white p-5 flex items-center justify-between gap-3 overflow-hidden">
                <div
                  className="absolute -right-8 -top-8 w-32 h-32 pointer-events-none opacity-45 alpona-spin-slow"
                  aria-hidden="true"
                >
                  <BoldBengaliAlponaMandala className="w-full h-full" />
                </div>
                <div className="relative z-10 min-w-0 space-y-1">
                  <h2 className="font-display font-bold text-lg leading-tight truncate">
                    {profile.schoolName || 'My School'}
                  </h2>
                  <span className="block text-[11px] text-white/85 font-medium truncate">
                    PB School Routine
                  </span>
                  <p className="text-[11px] text-white/90 font-semibold truncate">
                    {profile.headRole}: {profile.headName || 'Not Configured'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="relative z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/25 hover:bg-black/40 text-white shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="p-3 space-y-1" aria-label="Main Menu">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left text-sm font-semibold transition ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                      <span className="leading-snug">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-4 border-t border-slate-200 space-y-2 bg-slate-50">
              <p className="text-xs font-semibold text-slate-500">Offline Local Backup & Restore</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onExportBackup();
                    setDrawerOpen(false);
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100"
                >
                  <HardDriveDownload className="w-4 h-4 text-indigo-600" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100"
                >
                  <Upload className="w-4 h-4 text-emerald-600" />
                  Restore JSON
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {children}
      </main>
    </div>
  );
};
