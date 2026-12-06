// Íconos de línea finos para la navegación principal.
const P: Record<string, JSX.Element> = {
  // sol que amanece
  inicio: <><path d="M3 18h18" /><path d="M7 18a5 5 0 0 1 10 0" /><path d="M12 7v3M5.6 10.6l1.8 1.8M18.4 10.6l-1.8 1.8M3.5 14.5h2M18.5 14.5h2" /></>,
  // luna
  examen: <path d="M19 14.5A7.5 7.5 0 1 1 10.5 5a6 6 0 0 0 8.5 9.5Z" />,
  // camino
  camino: <><path d="M8 21c0-4 8-5 8-9s-6-4-6-7" /><circle cx="10" cy="4" r="1.2" /><circle cx="8" cy="21" r="1.2" /></>,
  // brote
  habits: <><path d="M12 21v-9" /><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6Z" /><path d="M12 14c0-3-2-5-6-5 0 3 2 5 6 5Z" /></>,
  // menú
  mas: <path d="M4 7h16M4 12h16M4 17h16" />,
};

export function NavIcon({ id, fallback }: { id: string; fallback?: string }) {
  const p = P[id];
  if (!p) return <>{fallback}</>;
  return (
    <svg className="nav-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>
  );
}
