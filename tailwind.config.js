/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#F97316',
        'primary-soft': '#FB923C',
        accent: '#38BDF8',
        'accent-soft': '#7DD3FC',
        surface: '#1C1917',
        card: '#262321',
        muted: '#2F2A27',
        borderline: '#3F3A36',
      },
      fontFamily: {
        heading: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        sans: ['Barlow', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
