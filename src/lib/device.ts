/** A random id for this browser, kept in localStorage (not in the database, so a restored backup never copies it). */
export function deviceId(): string {
  const KEY = 'device-id';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(KEY, id); }
    return id;
  } catch { return 'local'; }
}
