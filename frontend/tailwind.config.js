/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        wa: {
          bg: {
            dark: '#0b141a',
            light: '#efeae2',
          },
          panel: {
            dark: '#111b21',
            light: '#ffffff',
          },
          header: {
            dark: '#202c33',
            light: '#f0f2f5',
          },
          hover: {
            dark: '#2a3942',
            light: '#f5f6f6',
          },
          bubble: {
            sent: {
              dark: '#005c4b',
              light: '#d9fdd3',
            },
            received: {
              dark: '#202c33',
              light: '#ffffff',
            }
          },
          accent: {
            dark: '#00a884',
            light: '#008069',
          },
          border: {
            dark: '#222d34',
            light: '#e9edef',
          },
          text: {
            main: {
              dark: '#e9edef',
              light: '#111b21',
            },
            muted: {
              dark: '#8696a0',
              light: '#667781',
            }
          }
        }
      },
      transitionTimingFunction: {
        'wa-ease': 'cubic-bezier(0.16, 1, 0.3, 1)',
      }
    },
  },
  plugins: [],
}
