export const FEEDBACK_MS = { copy: 1500, download: 1500, translate: 1800 };
const states = new WeakMap();
export function flashButton(button, { content, ms, state, label }) {
  let saved = states.get(button);
  if (!saved) {
    saved = { nodes: [...button.childNodes], aria: button.getAttribute('aria-label'), minWidth: button.style.minWidth };
    states.set(button, saved);
    button.style.minWidth = `${button.getBoundingClientRect().width}px`;
  }
  clearTimeout(saved.timer);
  button.replaceChildren(typeof content === 'string' ? document.createTextNode(content) : content);
  const announcement = label || button.textContent;
  button.setAttribute('aria-label', announcement);
  button.dataset.feedback = state;
  const live = document.getElementById('feedback-announcement');
  if (live) live.textContent = announcement;
  saved.timer = setTimeout(() => {
    if (!button.isConnected) { states.delete(button); return; }
    button.replaceChildren(...saved.nodes);
    if (saved.aria === null) button.removeAttribute('aria-label'); else button.setAttribute('aria-label', saved.aria);
    button.style.minWidth = saved.minWidth;
    delete button.dataset.feedback;
    states.delete(button);
  }, ms);
}
export async function withFeedback(button, action, options) {
  let value;
  try { value = await action(); }
  catch (error) { try { flashButton(button, options.error); } catch {} throw error; }
  try { flashButton(button, options.success); } catch {}
  return value;
}
