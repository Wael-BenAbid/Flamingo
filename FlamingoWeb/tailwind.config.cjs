const plugin = require('tailwindcss/plugin');

/**
 * Brand scales that replace Tailwind's stock palettes, so every existing
 * slate/emerald/red/amber/blue class lands on the Flamingo palette.
 */
function brandScales() {
  const neutral = { 50: '#F9F7F3', 100: '#F1EDE6', 200: '#E6E0D6', 300: '#CFC8BC', 400: '#97A0AD', 500: '#6B7889', 600: '#536173', 700: '#3A4A60', 800: '#263A55', 900: '#192F4D', 950: '#10213A' };
  const green = { 50: '#EEFAF5', 100: '#D6F2E7', 200: '#ADE5D0', 300: '#7DD4B5', 400: '#52C5A2', 500: '#35B995', 600: '#26997A', 700: '#1E7A60', 800: '#1A604D', 900: '#164F40', 950: '#0B2E25' };
  const red = { 50: '#FCF1F0', 100: '#F8DEDC', 200: '#F0BDB9', 300: '#E39590', 400: '#D66C65', 500: '#C9524B', 600: '#B4413A', 700: '#963530', 800: '#7A2D29', 900: '#652824', 950: '#371210' };
  const coral = { 50: '#FDF4F4', 100: '#FBE9EA', 200: '#F6D2D4', 300: '#F0B4B8', 400: '#E98C91', 500: '#DD6E75', 600: '#C4565E', 700: '#A4454D', 800: '#873A41', 900: '#713439', 950: '#3F181C' };
  const amber = { 50: '#FDF8EE', 100: '#FBF0DC', 200: '#F5DDB0', 300: '#EEC67D', 400: '#E6AF52', 500: '#E0A33A', 600: '#C2831F', 700: '#9E6514', 800: '#7F5013', 900: '#684213', 950: '#3A2306' };
  const blue = { 50: '#F1F4F8', 100: '#E4E9F0', 200: '#C9D3E1', 300: '#A3B3C9', 400: '#7389A8', 500: '#4F6889', 600: '#3B5273', 700: '#2D4262', 800: '#223655', 900: '#192F4D', 950: '#0F1E33' };
  return {
    slate: neutral, gray: neutral, zinc: neutral, neutral, stone: neutral,
    green, emerald: green, teal: green, lime: green,
    red, rose: coral, pink: coral,
    amber, yellow: amber, orange: amber,
    blue, sky: blue, indigo: blue, cyan: blue,
  };
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', './shared/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border) / <alpha-value>)',
        input: 'hsl(var(--input) / <alpha-value>)',
        ring: 'hsl(var(--ring) / <alpha-value>)',
        background: 'hsl(var(--background) / <alpha-value>)',
        foreground: 'hsl(var(--foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          foreground: 'hsl(var(--primary-foreground) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary) / <alpha-value>)',
          foreground: 'hsl(var(--secondary-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive) / <alpha-value>)',
          foreground: 'hsl(var(--destructive-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted) / <alpha-value>)',
          foreground: 'hsl(var(--muted-foreground) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          foreground: 'hsl(var(--accent-foreground) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover) / <alpha-value>)',
          foreground: 'hsl(var(--popover-foreground) / <alpha-value>)',
        },
        card: {
          DEFAULT: 'hsl(var(--card) / <alpha-value>)',
          foreground: 'hsl(var(--card-foreground) / <alpha-value>)',
        },
        sidebar: {
          DEFAULT: 'hsl(var(--sidebar) / <alpha-value>)',
          foreground: 'hsl(var(--sidebar-foreground) / <alpha-value>)',
          primary: 'hsl(var(--sidebar-primary) / <alpha-value>)',
          'primary-foreground': 'hsl(var(--sidebar-primary-foreground) / <alpha-value>)',
          accent: 'hsl(var(--sidebar-accent) / <alpha-value>)',
          'accent-foreground': 'hsl(var(--sidebar-accent-foreground) / <alpha-value>)',
          border: 'hsl(var(--sidebar-border) / <alpha-value>)',
          ring: 'hsl(var(--sidebar-ring) / <alpha-value>)',
        },
        chart: {
          1: 'hsl(var(--chart-1) / <alpha-value>)',
          2: 'hsl(var(--chart-2) / <alpha-value>)',
          3: 'hsl(var(--chart-3) / <alpha-value>)',
          4: 'hsl(var(--chart-4) / <alpha-value>)',
          5: 'hsl(var(--chart-5) / <alpha-value>)',
        },
        /* ── Flamingo palette ─────────────────────────────────────────
           Navy #192F4D · Ivory #F7F4EF · Coral #E98C91 · Green #35B995 */
        navy: { DEFAULT: '#192F4D', light: '#2D4262', soft: '#E4E9F0' },
        ivory: { DEFAULT: '#F7F4EF', dark: '#F1EDE6' },
        // strong: the only coral that carries white text (4.57:1)
        coral: { DEFAULT: '#E98C91', strong: '#CC4753', ink: '#B4505A', soft: '#FBE9EA' },
        flamingo: {
          DEFAULT: '#E98C91',
          rose: '#E98C91',
          'rose-dark': '#B4505A',
          'rose-light': '#FBE9EA',
        },
        gold: { DEFAULT: '#E0A33A', light: '#FBF0DC' },
        sand: { DEFAULT: '#F7F4EF', dark: '#F1EDE6' },
        mist: '#8FA3B5',
        success: {
          DEFAULT: 'hsl(var(--success) / <alpha-value>)',
          foreground: 'hsl(var(--success-foreground) / <alpha-value>)',
          ink: '#1E7A60',
          soft: '#E3F5EF',
          light: '#E3F5EF',
          dark: '#1E7A60',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning) / <alpha-value>)',
          foreground: 'hsl(var(--warning-foreground) / <alpha-value>)',
          ink: '#8A5A0B',
          soft: '#FBF0DC',
          light: '#FBF0DC',
          dark: '#8A5A0B',
        },
        error: { DEFAULT: '#C2453E', ink: '#B4413A', soft: '#FCF1F0', light: '#FCF1F0', dark: '#963530' },
        info: {
          DEFAULT: 'hsl(var(--info) / <alpha-value>)',
          foreground: 'hsl(var(--info-foreground) / <alpha-value>)',
        },

        /* Role tokens used by StatusBadge / DiscountChips (hex so opacity
           modifiers such as bg-tertiary-container/80 work). */
        'primary-container': '#FBE9EA',
        'on-primary-container': '#6E2A31',
        'secondary-container': '#E4E9F0',
        'on-secondary-container': '#192F4D',
        tertiary: { DEFAULT: '#192F4D', foreground: '#FFFFFF' },
        'on-tertiary': '#FFFFFF',
        'tertiary-container': '#E4E9F0',
        'on-tertiary-container': '#192F4D',
        'surface-variant': '#F1EDE6',
        'on-surface': '#192F4D',
        'on-surface-variant': '#5E6E82',

        /* ── Default Tailwind palettes remapped onto the brand ──────────
           Pages written with slate/emerald/red/amber/blue utilities render
           in Flamingo colours instead of stock Tailwind hues. */
        ...brandScales(),
      },
      borderRadius: {
        none: '0px',
        sm: '6px',
        DEFAULT: '8px',
        md: '8px',
        lg: '10px',
        xl: '14px',
        '2xl': '18px',
        '3xl': '24px',
        full: '9999px',
      },
      fontFamily: {
        sans: ['Manrope Variable', 'Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
        heading: ['Manrope Variable', 'Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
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
      spacing: {
        '0': '0px',
        '1': '4px',
        '2': '8px',
        '3': '12px',
        '4': '16px',
        '5': '20px',
        '6': '24px',
        '8': '32px',
        '10': '40px',
        '12': '48px',
        '16': '64px',
      },
      boxShadow: {
        'level-0': 'none',
        'level-1': '0 1px 2px rgba(25, 47, 77, 0.06)',
        'level-2': '0 2px 6px -1px rgba(25, 47, 77, 0.08)',
        'level-3': '0 8px 24px -8px rgba(25, 47, 77, 0.16)',
        'level-4': '0 16px 40px -12px rgba(25, 47, 77, 0.22)',
        'level-5': '0 24px 64px -16px rgba(25, 47, 77, 0.28)',
      },
      transitionDuration: {
        'instant': '0ms',
        'fast': '100ms',
        'normal': '150ms',
        'slow': '250ms',
        'slower': '350ms',
      },
      transitionTimingFunction: {
        'standard': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'emphasized': 'cubic-bezier(0.2, 0, 0, 1)',
        'decelerated': 'cubic-bezier(0, 0, 0.2, 1)',
        'accelerated': 'cubic-bezier(0.4, 0, 1, 1)',
      },
      minHeight: {
        'touch-min': '48px',
        'touch-comfortable': '56px',
      },
      minWidth: {
        'touch-min': '48px',
        'touch-comfortable': '56px',
      },
      ringWidth: {
        3: '3px',
      },
      backdropBlur: {
        xs: '2px',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        enter: {
          from: {
            opacity: 'var(--tw-enter-opacity, 1)',
            transform:
              'translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1))',
          },
          to: {
            opacity: '1',
            transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
          },
        },
        exit: {
          from: {
            opacity: '1',
            transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
          },
          to: {
            opacity: 'var(--tw-exit-opacity, 1)',
            transform:
              'translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1))',
          },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        enter: 'enter 150ms cubic-bezier(0.16, 1, 0.3, 1) both',
        exit: 'exit 150ms cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [
    plugin(function ({ addVariant, addUtilities }) {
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
        '.outline-hidden': {
          outline: '2px solid transparent',
          'outline-offset': '2px',
        },
        '.text-balance': {
          'text-wrap': 'balance',
        },
        '.text-pretty': {
          'text-wrap': 'pretty',
        },
        '.field-sizing-content': {
          'field-sizing': 'content',
        },
        '.animate-in': {
          animation: 'enter 150ms cubic-bezier(0.16, 1, 0.3, 1) both',
        },
        '.animate-out': {
          animation: 'exit 150ms cubic-bezier(0.16, 1, 0.3, 1) both',
        },
        '.fade-in-0': {
          '--tw-enter-opacity': '0',
        },
        '.fade-out-0': {
          '--tw-exit-opacity': '0',
        },
        '.zoom-in-95': {
          '--tw-enter-scale': '0.95',
        },
        '.zoom-out-95': {
          '--tw-exit-scale': '0.95',
        },
        '.slide-in-from-top-2': {
          '--tw-enter-translate-y': '-0.5rem',
        },
        '.slide-in-from-bottom-2': {
          '--tw-enter-translate-y': '0.5rem',
        },
        '.slide-in-from-left-2': {
          '--tw-enter-translate-x': '-0.5rem',
        },
        '.slide-in-from-right-2': {
          '--tw-enter-translate-x': '0.5rem',
        },
        /* Tabular Numbers Utility */
        '.tabular-nums': {
          'font-variant-numeric': 'tabular-nums',
        },
        /* Touch Target Utilities */
        '.touch-target-min': {
          'min-height': '48px',
          'min-width': '48px',
        },
        '.touch-target-comfortable': {
          'min-height': '56px',
          'min-width': '56px',
        },
        /* Focus Ring */
        '.focus-ring': {
          'outline': '2px solid transparent',
          'outline-offset': '2px',
        },
        '.focus-ring:focus-visible': {
          'outline-color': 'hsl(var(--primary))',
          'outline-offset': '2px',
        },
        /* Screen Reader Only */
        '.sr-only': {
          'position': 'absolute',
          'width': '1px',
          'height': '1px',
          'padding': '0',
          'margin': '-1px',
          'overflow': 'hidden',
          'clip': 'rect(0, 0, 0, 0)',
          'white-space': 'nowrap',
          'border-width': '0',
        },
      });
    }),
  ],
};
