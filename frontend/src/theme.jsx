import { createContext, useContext, useLayoutEffect, useState } from 'react'

const key = 'lexinorma-theme'
const ThemeContext = createContext(null)

function readTheme() {
  try {
    return localStorage.getItem(key) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f0edeb' : '#131317')
    try {
      localStorage.setItem(key, theme)
    } catch {
      // The control still works for this visit when storage is unavailable.
    }
  }, [theme])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function ThemeControl() {
  const { theme, setTheme } = useContext(ThemeContext)
  return <div className="theme-control" role="group" aria-label="Tema de la interfaz">
    <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Claro</button>
    <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Oscuro</button>
  </div>
}
