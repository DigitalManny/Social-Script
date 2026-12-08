// Independent of transcript actions. Each panel starts with the system theme.
const button = document.getElementById('dark-toggle');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  button.setAttribute('aria-pressed', String(dark));
  button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  button.firstElementChild.textContent = dark ? '☀' : '☾';
}

applyTheme(systemTheme.matches);
button.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme !== 'dark');
});
systemTheme.addEventListener('change', event => applyTheme(event.matches));
