import React, { useState, useEffect, useCallback } from 'react';
import { useSmartHome } from '../context/SmartHomeContext';
import {
  Zap,
  Sun,
  BatteryCharging,
  Leaf,
  Cpu,
  Mic,
  Activity,
  LayoutDashboard,
  Box,
  Sliders,
  Share2,
  BarChart3,
  Wifi,
  Settings,
  Bell,
  FileText,
  LogOut,
  Clock
} from 'lucide-react';

export const Navbar = () => {
  const {
    totalConsumption,
    solarGeneration,
    batteryLevel,
    gridImport,
    gridExport,
    ecoMode,
    setEcoMode,
    activeTab,
    setActiveTab,
    setJarvisActive,
    setNotificationOpen,
    unreadNotificationCount,
    logoutUser
  } = useSmartHome();

  // Auto-hide transport: the bar retracts as you scroll down and slides back
  // the moment you scroll up.
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      // rAF-throttled so the listener never fights the browser's paint budget.
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;

        setScrolled(y > 8);

        if (y < 90) {
          setHidden(false);            // always visible near the top
        } else if (delta > 6) {
          setHidden(true);             // scrolling down -> retract
        } else if (delta < -6) {
          setHidden(false);            // scrolling up -> reveal
        }

        lastY = y;
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Logo acts as "home": switch to the dashboard AND return to the top, so the
  // click has a visible effect even when that tab is already active.
  const goHome = useCallback(() => {
    setActiveTab('dashboard');
    setHidden(false);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, 0); // older browsers ignore the options object
    }
  }, [setActiveTab]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'digitaltwin', label: '3D Twin', icon: Box },
    { id: 'appliances', label: 'Appliances', icon: Sliders },
    { id: 'timing', label: 'Timing Suite', icon: Clock },
    { id: 'ai', label: 'AI Forecast', icon: Cpu },
    { id: 'energyflow', label: 'Energy Flow', icon: Share2 },
    { id: 'sustainability', label: 'Eco Center', icon: Leaf },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'iot', label: 'IoT Stream', icon: Wifi },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <header
      className={`sticky top-0 z-40 w-full glass-panel border-b border-cyan-500/20 backdrop-blur-xl bg-[#050811]/90 transition-transform duration-300 ease-out will-change-transform ${
        hidden ? '-translate-y-[110%]' : 'translate-y-0'
      } ${scrolled ? 'shadow-[0_10px_35px_rgba(0,0,0,0.55),0_0_24px_rgba(0,243,255,0.10)]' : ''}`}
    >
      {/* Full-bleed: no max-width or auto margins, so the logo sits flush
          against the left edge of the viewport instead of being centered in. */}
      <div className="w-full px-3 sm:px-4">

        {/* One unified row: logo, floating nav pill and controls all together. */}
        <div className="flex items-center justify-between gap-3 h-[76px] xl:h-[92px]">

          {/* Logo & Brand */}
          <button
            type="button"
            onClick={goHome}
            className="group flex items-center gap-3 shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl"
            title="Edge AI — back to Dashboard"
            aria-label="Edge AI — back to Dashboard"
          >
            <div className="relative shrink-0 p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/40 text-cyan-400 shadow-[0_0_15px_rgba(0,243,255,0.3)] animate-pulse-glow">
              <Cpu className="w-6 h-6" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
            </div>
            <div className="flex flex-col justify-center leading-none">
              <span className="flex items-baseline gap-2 whitespace-nowrap">
                <span className="font-sans font-bold text-lg tracking-[0.18em] text-white group-hover:text-cyan-100 transition-colors">
                  EDGE AI
                </span>
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-semibold rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 whitespace-nowrap">
                  v3.0 PRO
                </span>
              </span>
              <span className="mt-1 hidden sm:block text-[10px] text-slate-400 font-mono tracking-[0.14em] whitespace-nowrap">
                SMART HOME &amp; ENERGY OS
              </span>
            </div>
          </button>

          {/* Floating Navigation Pill — a detached glass capsule riding on its
              own shadow, in the same row as the logo and controls.
              Shown from lg up, which closes the old 1024-1279px dead zone.
              Inactive items collapse to icons so all 11 always fit on one line
              without scrolling or wrapping; every label returns at 3xl. */}
          <nav className="hidden lg:flex items-center gap-1 shrink-0 rounded-full border border-cyan-400/25 bg-[#080e1c]/90 backdrop-blur-2xl pl-2 pr-3 xl:pl-[18px] xl:pr-[38px] py-2 xl:py-3 shadow-[0_10px_35px_rgba(0,0,0,0.55),0_0_22px_rgba(0,243,255,0.14)] ring-1 ring-inset ring-white/5">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 shrink-0 whitespace-nowrap px-2.5 xl:px-3.5 py-1.5 xl:py-2.5 rounded-full text-xs xl:text-[13px] font-medium transition-all duration-300 ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-[0_0_12px_rgba(0,243,255,0.25)]'
                      : 'text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  {/* The current section always names itself; the rest reveal
                      their labels once the viewport is wide enough. */}
                  <span className={isActive ? 'inline' : 'hidden 3xl:inline'}>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Controls & Quick Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">

            {/* Eco Mode Toggle */}
            <button
              onClick={() => setEcoMode(!ecoMode)}
              title={ecoMode ? 'AI Eco Active' : 'Performance'}
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-300 ${
                ecoMode
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-[0_0_12px_rgba(0,255,136,0.2)]'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline lg:hidden 2xl:inline whitespace-nowrap">{ecoMode ? 'AI Eco Active' : 'Performance'}</span>
            </button>

            {/* Notifications */}
            <button
              onClick={() => setNotificationOpen(true)}
              className="relative p-2.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition-colors"
              title="Notifications"
            >
              <Bell className="w-4 h-4 text-cyan-400" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-[0_0_8px_rgba(244,63,94,0.8)]">
                  {unreadNotificationCount}
                </span>
              )}
            </button>

            {/* Jarvis */}
            <button
              onClick={() => setJarvisActive(true)}
              className="relative p-2.5 rounded-full bg-gradient-to-r from-purple-600/30 to-cyan-500/30 border border-cyan-400/50 text-cyan-300 hover:text-white shadow-[0_0_15px_rgba(0,243,255,0.3)] transition-all hover:scale-105"
              title="Jarvis AI Voice Core"
            >
              <Mic className="w-4 h-4 text-cyan-300" />
            </button>

            {/* Logout */}
            <button
              onClick={logoutUser}
              className="p-2.5 rounded-full bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 border border-slate-800 transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>

          </div>

        </div>

        {/* Live Energy Ticker Banner */}
        <div className="border-t border-cyan-500/10 py-2 text-xs font-mono grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-300">
          <div className="flex items-center space-x-2">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-slate-400">Total Load:</span>
            <span className="font-semibold text-amber-300">{totalConsumption} kW</span>
          </div>

          <div className="flex items-center space-x-2">
            <Sun className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
            <span className="text-slate-400">Solar Gen:</span>
            <span className="font-semibold text-yellow-300">{solarGeneration} kW</span>
          </div>

          <div className="flex items-center space-x-2">
            <BatteryCharging className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="text-slate-400">Battery:</span>
            <span className="font-semibold text-cyan-300">{batteryLevel}%</span>
          </div>

          <div className="flex items-center space-x-2">
            <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400">Grid:</span>
            <span className="font-semibold text-emerald-300">
              {gridExport > 0 ? `Exporting +${gridExport} kW` : gridImport > 0 ? `Importing ${gridImport} kW` : '100% Self-Powered'}
            </span>
          </div>
        </div>

      </div>
    </header>
  );
};
