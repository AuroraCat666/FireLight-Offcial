/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        /* 主色：霓虹青 */
        accent: {
          DEFAULT: 'rgb(var(--fl-accent, 46 230 246) / <alpha-value>)',
          strong: 'rgb(var(--fl-accent-strong, 46 230 246) / <alpha-value>)',
          deep: 'rgb(var(--fl-accent-deep, 46 230 246) / <alpha-value>)',
          soft: 'rgb(var(--fl-accent-soft, 23 179 201) / <alpha-value>)',
          pink: 'rgb(var(--fl-accent-pink, 255 61 139) / <alpha-value>)',
        },
        neon: {
          blue: 'rgb(var(--fl-neon-blue, 46 230 246) / <alpha-value>)',
          purple: 'rgb(var(--fl-neon-purple, 139 92 255) / <alpha-value>)',
          cyan: 'rgb(var(--fl-neon-cyan, 46 230 246) / <alpha-value>)',
          indigo: 'rgb(var(--fl-neon-indigo, 139 92 255) / <alpha-value>)',
        },
        /* 文本阶（深色主题：数字越大越亮）*/
        ink: {
          50: 'rgb(var(--fl-ink-50, 13 16 23) / <alpha-value>)',
          100: 'rgb(var(--fl-ink-100, 23 27 40) / <alpha-value>)',
          200: 'rgb(var(--fl-ink-200, 31 36 52) / <alpha-value>)',
          300: 'rgb(var(--fl-ink-300, 91 100 120) / <alpha-value>)',
          400: 'rgb(var(--fl-ink-400, 125 134 152) / <alpha-value>)',
          500: 'rgb(var(--fl-ink-500, 152 161 181) / <alpha-value>)',
          600: 'rgb(var(--fl-ink-600, 168 176 200) / <alpha-value>)',
          700: 'rgb(var(--fl-ink-700, 168 176 200) / <alpha-value>)',
          800: 'rgb(var(--fl-ink-800, 213 218 232) / <alpha-value>)',
          850: 'rgb(var(--fl-ink-850, 228 232 242) / <alpha-value>)',
          900: 'rgb(var(--fl-ink-900, 238 241 248) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'ink-spread': 'inkSpread 1.2s ease-out',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
        slideUp: { '0%': { opacity: 0, transform: 'translateY(16px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        pulseGlow: {
          '0%,100%': { boxShadow: '0 0 8px rgba(124,108,247,0.35)' },
          '50%': { boxShadow: '0 0 24px rgba(124,108,247,0.65)' },
        },
        inkSpread: {
          '0%': { transform: 'scale(0.8)', opacity: 0.3, filter: 'blur(4px)' },
          '100%': { transform: 'scale(1)', opacity: 1, filter: 'blur(0)' },
        },
      },
    },
  },
  plugins: [],
};
