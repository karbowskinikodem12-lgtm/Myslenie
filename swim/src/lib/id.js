export function uid(prefix = 'id') {
  const rnd = (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '');
  return `${prefix}_${rnd.slice(0, 16)}`;
}
