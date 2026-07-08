/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        console: {
          bg: '#0B0E14',
          panel: '#12161F',
          border: '#232937',
          amber: '#F5A524',
          amberDim: '#8A5E1B',
          text: '#D7DCE5',
          textDim: '#7C8598',
          online: '#3DDC84',
          offline: '#E5484D',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui'],
      },
    },
  },
  plugins: [],
};
