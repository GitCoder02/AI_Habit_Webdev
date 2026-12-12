/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'light-gray-bg': '#F5F7FA',
        'subtle-gray': '#E0E3E8',
        'mint-green': {
          DEFAULT: '#1C7A6E',
          '50': '#E8F6F5',
          '100': '#D4EBE9',
          '200': '#AEE3DD',
          '300': '#88DBC0',
          '400': '#2EC4B6',
          '500': '#219688',
          '600': '#176159',
          '700': '#134E48',
          '800': '#0F3D38',
          '900': '#0B2E2A',
        },
        'energetic-orange': {
          DEFAULT: '#B45309',
          '50': '#FFFBEB',
          '100': '#FEF3C7',
          '200': '#FDE68A',
          '300': '#FCD34D',
          '400': '#FF9F1C',
          '500': '#92400E',
          '600': '#78350F',
          '700': '#78350F',
          '800': '#5C280B',
          '900': '#451A03',
        },
        'pastel-pink': '#F7D2DD',
        'pastel-blue': '#A0D2EB',
        'pastel-purple': '#D0BDF4',
        'pastel-teal': '#C4F2EE',
      },
    },
  },
  plugins: [],
}