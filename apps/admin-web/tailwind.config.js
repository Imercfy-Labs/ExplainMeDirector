/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        page: { bg: '#0B0F19' },
        panel: { bg: '#121827', bg2: '#0F1524' },
        card: { bg: '#151C2E' },
        accent: { blue: '#4F7CFF', green: '#22C55E', yellow: '#FACC15', red: '#EF4444' },
      },
    },
  },
  plugins: [],
};
