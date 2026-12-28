const plugin = require('tailwindcss/plugin');
const theme = require('./src/theme/colors.json');

/* Every colour lives in src/theme/colors.json (light, dark and the four accents).
   It becomes a CSS variable here, so a class such as bg-card or text-slate-500
   follows the chosen theme by itself. Never write a raw colour in a page. */

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const variables = (tokens) =>
  Object.fromEntries(Object.entries(tokens).map(([name, hex]) => [`--${name}`, channels(hex)]));
const color = (name) => `rgb(var(--${name}) / <alpha-value>)`;

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const scale = (name) => Object.fromEntries(SHADES.map((shade) => [shade, color(`${name}-${shade}`)]));

const neutral = scale('neutral');
const green = scale('green');
const red = scale('red');
const rose = scale('rose');
const amber = scale('amber');
const blue = scale('blue');

const status = (name) => ({ DEFAULT: color(name), ink: color(`${name}-ink`), soft: color(`${name}-soft`) });
const shadow = (offsets, alpha) => `${offsets} rgb(var(--shadow) / ${alpha})`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './bienvenue.html', './src/**/*.{js,ts,jsx,tsx}', './shared/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: color('background'),
        foreground: color('foreground'),
        border: color('border'),
        input: color('input'),
        ring: color('primary'),
        overlay: color('overlay'),
        bar: color('bar'),
        card: { DEFAULT: color('card'), foreground: color('foreground') },
        popover: { DEFAULT: color('popover'), foreground: color('foreground') },
        muted: { DEFAULT: color('muted'), foreground: color('muted-foreground') },
        secondary: { DEFAULT: color('muted'), foreground: color('foreground') },
        // The accent chosen in Paramètres. DEFAULT and end carry white text.
        primary: {
          DEFAULT: color('primary'),
          end: color('primary-end'),
          ink: color('primary-ink'),
          soft: color('primary-soft'),
          foreground: '#FFFFFF',
        },
        accent: { DEFAULT: color('accent'), foreground: color('foreground') },
        destructive: { DEFAULT: color('destructive'), foreground: '#FFFFFF' },
        // Meanings: the same whatever the accent.
        success: status('success'),
        warning: status('warning'),
        error: status('error'),
        info: status('info'),
        sidebar: { DEFAULT: color('sidebar'), end: color('sidebar-end'), foreground: color('sidebar-foreground') },

        slate: neutral, gray: neutral, zinc: neutral, neutral, stone: neutral,
        green, emerald: green, teal: green, lime: green,
        red,
        rose, pink: rose,
        amber, yellow: amber, orange: amber,
        blue, sky: blue, indigo: blue, cyan: blue,
      },
      backgroundImage: {
        'primary-gradient': 'linear-gradient(120deg, rgb(var(--primary)), rgb(var(--primary-end)))',
        'sidebar-gradient': 'linear-gradient(175deg, rgb(var(--sidebar)), rgb(var(--sidebar-end)))',
      },
      borderRadius: {
        none: '0px',
        sm: '6px',
        DEFAULT: '8px',
        md: '9px',
        lg: '12px',
        xl: '16px',
        '2xl': '22px',
        '3xl': '28px',
        full: '9999px',
      },
      fontFamily: {
        sans: ['Manrope Variable', 'Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
        heading: ['Gabarito Variable', 'Manrope Variable', 'Segoe UI', 'system-ui', 'sans-serif'],
        serif: ['Manrope Variable', 'Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['Manrope Variable', 'Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'body-sm': ['14px', { lineHeight: '1.45' }],
        'price-lg': ['32px', { lineHeight: '1.2', fontWeight: '600' }],
        'price-md': ['24px', { lineHeight: '1.25', fontWeight: '600' }],
        'price-sm': ['16px', { lineHeight: '1.4', fontWeight: '500' }],
        'timer-lg': ['48px', { lineHeight: '1.1', fontWeight: '600' }],
        'timer-md': ['28px', { lineHeight: '1.2', fontWeight: '600' }],
      },
      boxShadow: {
        'level-0': 'none',
        'level-1': `${shadow('0 1px 2px', 0.06)}, ${shadow('0 10px 24px -20px', 0.35)}`,
        'level-2': `${shadow('0 2px 6px -1px', 0.1)}, ${shadow('0 16px 32px -22px', 0.4)}`,
        'level-3': shadow('0 14px 34px -14px', 0.28),
        'level-4': shadow('0 24px 54px -18px', 0.36),
        'level-5': shadow('0 32px 72px -20px', 0.44),
        glow: '0 10px 24px -10px rgb(var(--primary) / 0.65)',
      },
      transitionDuration: { fast: '100ms' },
      transitionTimingFunction: {
        standard: 'cubic-bezier(0.16, 1, 0.3, 1)',
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      ringWidth: { 3: '3px' },
      keyframes: {
        enter: {
          from: {
            opacity: 'var(--tw-enter-opacity, 1)',
            transform:
              'translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1))',
          },
        },
        exit: {
          to: {
            opacity: 'var(--tw-exit-opacity, 1)',
            transform:
              'translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1))',
          },
        },
        rise: { from: { opacity: '0', transform: 'translateY(14px) scale(0.985)' } },
        'grow-up': { from: { transform: 'scaleY(0)' } },
        'grow-right': { from: { transform: 'scaleX(0)' } },
        drift: { to: { transform: 'translate3d(-50%, 0, 0)' } },
        bob: { '0%, 100%': { transform: 'translateY(0) rotate(-1.5deg)' }, '50%': { transform: 'translateY(-9px) rotate(1.5deg)' } },
        glint: { '0%, 100%': { opacity: '0.25', transform: 'scaleX(0.7)' }, '50%': { opacity: '0.85', transform: 'scaleX(1)' } },
        twinkle: { '0%, 100%': { opacity: '0.35' }, '50%': { opacity: '1' } },
        shimmer: { to: { transform: 'translateX(100%)' } },
        ring: { '0%, 60%, 100%': { transform: 'rotate(0)' }, '10%, 30%': { transform: 'rotate(12deg)' }, '20%, 40%': { transform: 'rotate(-10deg)' } },
      },
      animation: {
        rise: 'rise 520ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        'grow-up': 'grow-up 760ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        'grow-right': 'grow-right 900ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        bob: 'bob 6s ease-in-out infinite',
        glint: 'glint 4.5s ease-in-out infinite',
        twinkle: 'twinkle 4s ease-in-out infinite',
        ring: 'ring 1.6s ease-in-out 2',
      },
    },
  },
  plugins: [
    plugin(function ({ addBase, addVariant, addUtilities }) {
      const { corail } = theme.accents;
      addBase({
        ':root, .light': { ...variables(theme.light), ...variables(corail.light) },
        '.dark': { ...variables(theme.dark), ...variables(corail.dark) },
        ...Object.fromEntries(Object.entries(theme.accents).flatMap(([name, accent]) => [
          [`[data-accent='${name}']`, variables(accent.light)],
          [`.dark[data-accent='${name}']`, variables(accent.dark)],
        ])),
      });

      const dataVariants = {
        'data-open': '&[data-open]',
        'data-closed': '&[data-closed]',
        'data-disabled': '&[data-disabled]',
        'data-placeholder': '&[data-placeholder]',
        'data-checked': '&[data-checked]',
        'data-unchecked': '&[data-unchecked]',
        'data-active': '&[data-active]',
        'data-starting-style': '&[data-starting-style]',
        'data-ending-style': '&[data-ending-style]',
      };

      for (const [name, selector] of Object.entries(dataVariants)) {
        addVariant(name, selector);
      }

      addVariant('supports-backdrop-filter', '@supports (backdrop-filter: blur(0))');

      addUtilities({
        '.outline-hidden': { outline: '2px solid transparent', 'outline-offset': '2px' },
        '.field-sizing-content': { 'field-sizing': 'content' },
        '.animate-in': { animation: 'enter 220ms cubic-bezier(0.16, 1, 0.3, 1) both' },
        '.animate-out': { animation: 'exit 150ms cubic-bezier(0.4, 0, 1, 1) both' },
        '.fade-in-0': { '--tw-enter-opacity': '0' },
        '.fade-out-0': { '--tw-exit-opacity': '0' },
        '.zoom-in-95': { '--tw-enter-scale': '0.95' },
        '.zoom-out-95': { '--tw-exit-scale': '0.95' },
        '.slide-in-from-top-2': { '--tw-enter-translate-y': '-0.5rem' },
        '.slide-in-from-bottom-2': { '--tw-enter-translate-y': '0.5rem' },
        '.slide-in-from-left-2': { '--tw-enter-translate-x': '-0.5rem' },
        '.slide-in-from-right-2': { '--tw-enter-translate-x': '0.5rem' },
        '.touch-target-min': { 'min-height': '48px', 'min-width': '48px' },
        '.touch-target-comfortable': { 'min-height': '56px', 'min-width': '56px' },
      });
    }),
  ],
};
