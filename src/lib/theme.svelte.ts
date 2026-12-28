export const theme = $state({ dark: localStorage.getItem('theme') === 'dark' })

export function applyTheme() {
  document.documentElement.dataset.theme = theme.dark ? 'dark' : 'light'
  localStorage.setItem('theme', theme.dark ? 'dark' : 'light')
}
