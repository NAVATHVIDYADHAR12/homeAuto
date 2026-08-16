import React, { useState, useEffect, useCallback } from 'react';
import { useSmartHome } from '../context/SmartHomeContext';
import { MessageCircle, ArrowUp } from 'lucide-react';

// Bottom-right action stack: a persistent chat launcher, with a back-to-top
// button that rises above it once the page has been scrolled down.
export const FloatingActions = () => {
  const { setJarvisActive, unreadNotificationCount } = useSmartHome();
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setShowTop(window.scrollY > 280);
        ticking = false;
      });
    };

    onScroll(); // reflect the position we loaded at
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = useCallback(() => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, 0); // older browsers ignore the options object
    }
  }, []);

  return (
    // bottom-24 on small screens clears the mobile bottom nav bar.
    <div className="fixed right-4 sm:right-6 bottom-24 lg:bottom-6 z-40 flex flex-col items-end gap-3 print:hidden">

      {/* Back to top — fades and lifts into place on scroll down, retracts at the top */}
      <button
        onClick={scrollToTop}
        aria-hidden={!showTop}
        tabIndex={showTop ? 0 : -1}
        title="Back to top"
        aria-label="Back to top"
        className={`group flex items-center justify-center w-12 h-12 rounded-full bg-[#0a1424]/90 backdrop-blur-xl border border-cyan-400/40 text-cyan-300 shadow-[0_8px_28px_rgba(0,0,0,0.5),0_0_18px_rgba(0,243,255,0.2)] transition-all duration-300 ease-out hover:bg-cyan-500/20 hover:border-cyan-400 hover:text-white ${
          showTop
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-4 scale-90 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-5 h-5 transition-transform group-hover:-translate-y-0.5" />
      </button>

      {/* Chat with Jarvis — always available */}
      <button
        onClick={() => setJarvisActive(true)}
        title="Chat with Jarvis"
        aria-label="Chat with Jarvis"
        className="relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-purple-600/50 to-cyan-500/50 backdrop-blur-xl border border-cyan-400/50 text-white shadow-[0_10px_32px_rgba(0,0,0,0.55),0_0_24px_rgba(0,243,255,0.35)] transition-all duration-300 hover:scale-110 hover:shadow-[0_10px_32px_rgba(0,0,0,0.55),0_0_34px_rgba(0,243,255,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
      >
        {/* Pulsing halo so the launcher reads as live */}
        <span className="absolute inset-0 rounded-full border border-cyan-400/40 animate-ping opacity-40 pointer-events-none" />
        <MessageCircle className="w-6 h-6 relative" />

        {unreadNotificationCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-[0_0_8px_rgba(244,63,94,0.8)]">
            {unreadNotificationCount}
          </span>
        )}
      </button>

    </div>
  );
};
