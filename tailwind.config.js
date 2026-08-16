/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./public/**/*.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      screens: {
        // Only past this width is there room for all 11 nav labels to sit on
        // the same row as the logo and the control cluster.
        '3xl': '1700px',
      },
      colors: {
        cyber: {
          dark: '#050811',
          panel: 'rgba(10, 16, 30, 0.75)',
          card: 'rgba(15, 23, 42, 0.65)',
          border: 'rgba(56, 189, 248, 0.2)',
          cyan: '#00f3ff',
          neon: '#00ff88',
          purple: '#a855f7',
          pink: '#ec4899',
          amber: '#f59e0b',
          blue: '#3b82f6',
        }
      },
      fontFamily: {
        sans: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['Fira Code', 'JetBrains Mono', 'monospace'],
      },
      animation: {
        'pulse-glow': 'pulseGlow 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 4s ease-in-out infinite',
        'spin-slow': 'spin 16s linear infinite',
        'spin-fast': 'spin 2.2s linear infinite',
        'radar-sweep': 'radarSweep 4s linear infinite',
        'fadeIn': 'fadeIn 0.22s ease-out both',
        'scaleIn': 'scaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) both',
        'wave': 'wave 0.9s ease-in-out infinite',
        // Staggered landing-page entrance: the panel lands first, its copy
        // fades in over it a beat later. `both` fill-mode holds the 0% frame
        // during the delay so nothing flashes before its turn.
        'revealBox': 'revealBox 0.6s cubic-bezier(0.16, 1, 0.3, 1) both',
        'revealText': 'revealText 0.5s ease-out both',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '1', filter: 'drop-shadow(0 0 15px rgba(0, 243, 255, 0.6))' },
          '50%': { opacity: '0.6', filter: 'drop-shadow(0 0 5px rgba(0, 243, 255, 0.2))' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        radarSweep: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        wave: {
          '0%, 100%': { transform: 'scaleY(0.35)' },
          '50%': { transform: 'scaleY(1)' },
        },
        revealBox: {
          '0%': { opacity: '0', transform: 'translateY(28px) scale(0.96)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        revealText: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
};
