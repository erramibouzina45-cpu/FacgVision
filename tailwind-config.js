/* FACG-Vision — Configuration Tailwind CSS (sécurisée hors ligne) */
window.tailwind = window.tailwind || {};
window.tailwind.config = {
      theme: {
        extend: {
          colors: {
            navy: {
              50: '#f0f4f8', 100: '#d9e2ec', 200: '#bcccdc', 300: '#9fb3c8',
              400: '#829ab1', 500: '#627d98', 600: '#486581', 700: '#334e68',
              800: '#243b53', 900: '#102a43', 950: '#0b1f33'
            },
            gold: {
              100: '#faf3df', 200: '#f0e2b6', 300: '#e6cf8a', 400: '#d9b95c',
              500: '#c9a227', 600: '#a98620', 700: '#8a6d1a'
            },
            copper: {
              300: '#dca771', 400: '#c98d5f', 500: '#b0764a', 600: '#96613c'
            },
            cream: {
              50: '#fbf9f5', 100: '#f6f1e7', 200: '#ede5d3', 300: '#e1d5bb'
            }
          },
          fontFamily: {
            sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
            mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
          },
          boxShadow: {
            card: '0 1px 2px 0 rgb(16 42 67 / 0.06), 0 8px 24px -12px rgb(16 42 67 / 0.14)',
            lift: '0 18px 40px -16px rgb(16 42 67 / 0.30)',
            glowblue: '0 10px 30px -10px rgb(37 99 235 / 0.45)'
          }
        }
      }
    };
