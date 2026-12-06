import { useMemo, useState } from 'react';
import { useStore, uid } from '../lib/store';
import type { Role } from '../lib/types';
import { activeHabits } from '../lib/stats';
import { shortDate, todayKey } from '../lib/date';
import { neglectedRoles, ROLE_COLORS, ROLE_PRESETS, rolesOf, rolesReport, rolesSentence, suggestRolesFor, type RoleReport } from '../lib/roles';
import { RoleSpark, roleTone } from '../components/RolesCard';
import { Empty, Ring, toast } from '../components/ui';
import { navigate } from '../router';

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
const TREND = { up: '▲ subiendo', down: '▼ bajando', flat: '= estable', new: '' } as const;

/** Paso 1 y 2: elegir roles y asignar hábitos. */
function RolesSetup({ onDone }: { onDone: () => void }) {
  const data = useStore();
  const setSettings = useStore((s) => s.setSettings);
  const updateHabit = useStore((s) => s.updateHabit);
  const current = data.settings.roles ?? [];
  const habits = activeHabits(data);
  const [step, setStep] = useState<1 | 2>(1);
  // borrador de roles: los actuales + presets no usados (apagados)
  const [roles, setRoles] = useState<(Role & { on: boolean; hint?: string })[]>(() => {
    const out: (Role & { on: boolean; hint?: string })[] = current.map((r) => ({ ...r, on: true, hint: ROLE_PRESETS.find((p) => p.name === r.name)?.hint }));
    for (const p of ROLE_PRESETS) {
      if (out.some((r) => r.name === p.name)) continue;
      out.push({ id: uid(), name: p.name, emoji: p.emoji, color: p.color, hint: p.hint, on: !current.length && ['fe', 'esposo', 'padre', 'atleta', 'profesional'].includes(p.key) });
    }
    return out;
  });
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('⭐');
  const [assign, setAssign] = useState<Record<string, string[]>>({});

  const chosen = roles.filter((r) => r.on);
  const addCustom = () => {
    const name = newName.trim();
    if (!name) return;
    if (roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) return toast('Ese rol ya está', '🎭');
    const used = new Set(roles.map((r) => r.color));
    setRoles([...roles, { id: uid(), name, emoji: newEmoji.trim() || '⭐', color: ROLE_COLORS.find((c) => !used.has(c)) ?? ROLE_COLORS[roles.length % ROLE_COLORS.length], on: true }]);
    setNewName('');
    setNewEmoji('⭐');
  };

  const goAssign = () => {
    if (!chosen.length) return toast('Elegí al menos un rol', '🎭');
    const plain: Role[] = chosen.map(({ id, name, emoji, color }) => ({ id, name, emoji, color }));
    const next: Record<string, string[]> = {};
    for (const h of habits) {
      const mine = rolesOf(h, plain);
      next[h.id] = mine.length ? mine : suggestRolesFor(h, plain);
    }
    setAssign(next);
    setStep(2);
  };
  const toggle = (hid: string, rid: string) => setAssign((a) => {
    const cur = a[hid] ?? [];
    return { ...a, [hid]: cur.includes(rid) ? cur.filter((x) => x !== rid) : [...cur, rid] };
  });
  const save = () => {
    const plain: Role[] = chosen.map(({ id, name, emoji, color }) => ({ id, name, emoji, color }));
    setSettings({ roles: plain });
    for (const h of habits) {
      const next = assign[h.id] ?? [];
      const prev = h.roles ?? [];
      if (next.length !== prev.length || next.some((x) => !prev.includes(x))) updateHabit(h.id, { roles: next });
    }
    toast('Roles guardados', '🎭');
    onDone();
  };

  if (step === 1) {
    return (
      <div className="col" style={{ gap: 16 }}>
        <div className="card">
          <div className="card-head"><div><h3 className="h3">1 · ¿Quién querés ser?</h3><span className="sub">Elegí los roles que importan en tu vida. Después cada hábito suma a uno o más.</span></div></div>
          <div className="roles-pick">
            {roles.map((r) => (
              <button key={r.id} type="button" className={`role-pick ${r.on ? 'on' : ''}`} style={{ ['--rc' as string]: r.color }} aria-pressed={r.on}
                onClick={() => setRoles(roles.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)))}>
                <span className="role-pick-emoji">{r.emoji}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="role-pick-name">{r.name}</span>
                  {r.hint && <span className="tiny muted role-pick-hint">{r.hint}</span>}
                </span>
                <span className="role-check" aria-hidden="true">{r.on ? '✓' : ''}</span>
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <input className="input emoji-input" value={newEmoji} maxLength={4} aria-label="Emoji del rol" onChange={(e) => setNewEmoji(e.target.value)} />
            <input className="input grow" value={newName} maxLength={30} placeholder="Otro rol (ej: Hijo, Hermano, Líder)" aria-label="Nombre del rol"
              onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} />
            <button type="button" className="btn sm" onClick={addCustom}>Agregar</button>
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          {current.length > 0 && <button className="btn ghost" onClick={onDone}>Cancelar</button>}
          <button className="btn primary" onClick={goAssign}>Siguiente: tus hábitos →</button>
        </div>
      </div>
    );
  }

  const orphans = habits.filter((h) => !(assign[h.id] ?? []).length).length;
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card">
        <div className="card-head"><div><h3 className="h3">2 · ¿A qué rol suma cada hábito?</h3><span className="sub">Ya te los asigné por tipo y nombre. Tocá para cambiar: un hábito puede sumar a varios roles.</span></div></div>
        <div className="col" style={{ gap: 4 }}>
          {habits.map((h) => (
            <div key={h.id} className="role-assign">
              <div className="small role-assign-name">{h.emoji} {h.name}{h.nonNegotiable && <span className="tiny muted"> · no negociable</span>}</div>
              <div className="row wrap" style={{ gap: 6 }}>
                {chosen.map((r) => {
                  const on = (assign[h.id] ?? []).includes(r.id);
                  return (
                    <button key={r.id} type="button" className={`chip role-chip ${on ? 'on' : ''}`} style={{ ['--rc' as string]: r.color }} aria-pressed={on} onClick={() => toggle(h.id, r.id)}>
                      {r.emoji} {r.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {!habits.length && <p className="small muted" style={{ margin: 0 }}>Todavía no tenés hábitos. Creá algunos y después asignalos acá.</p>}
        </div>
        {orphans > 0 && <p className="tiny muted" style={{ margin: '10px 0 0' }}>{orphans === 1 ? '1 hábito no suma' : `${orphans} hábitos no suman`} a ningún rol (está bien si son solo para vos).</p>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn ghost" onClick={() => setStep(1)}>← Roles</button>
        <button className="btn primary" onClick={save}>Guardar</button>
      </div>
    </div>
  );
}

function RoleCard({ r, warn }: { r: RoleReport; warn?: string }) {
  const [open, setOpen] = useState(false);
  const last = r.history.at(-1);
  return (
    <div className="card role-card" style={{ ['--rc' as string]: r.role.color }}>
      <div className="row" style={{ gap: 14 }}>
        <Ring value={r.now.rate ?? 0} size={64} stroke={6} color={r.role.color}>
          <span style={{ fontSize: 24 }}>{r.role.emoji}</span>
        </Ring>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between" style={{ gap: 8 }}>
            <h3 className="h3" style={{ margin: 0 }}>{r.role.name}</h3>
            <b className="role-pct" style={{ color: roleTone(r.now.rate) }}>{pct(r.now.rate)}</b>
          </div>
          <div className="tiny muted">
            {r.now.habits.length ? `Esta semana · ${r.now.habits.length} ${r.now.habits.length === 1 ? 'hábito' : 'hábitos'}` : 'Ningún hábito suma a este rol todavía'}
            {last !== undefined && ` · la anterior ${pct(last)}`}
            {TREND[r.trend] && <span className={r.trend === 'up' ? 'delta-up' : r.trend === 'down' ? 'delta-down' : ''}> · {TREND[r.trend]}</span>}
          </div>
        </div>
      </div>
      <div className="row" style={{ gap: 10, marginTop: 12, alignItems: 'flex-end' }}>
        <RoleSpark r={r} />
        <span className="tiny muted">últimas {r.history.length} semanas + esta</span>
      </div>
      {warn && <div className="coach-note warn" style={{ marginTop: 10 }}><span className="cn-ico">⚠️</span><div className="small">{warn}</div></div>}
      {r.now.habits.length > 0 && (
        <>
          <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar hábitos' : 'Ver qué suma'}</button>
          {open && (
            <div className="col" style={{ gap: 6, marginTop: 6 }}>
              {[...r.now.habits].sort((a, b) => b.rate - a.rate).map((x) => (
                <button key={x.habit.id} className="role-habit" onClick={() => navigate(`habit-${x.habit.id}`)}>
                  <span className="small grow" style={{ minWidth: 0, textAlign: 'left' }}>{x.habit.emoji} {x.habit.name}{x.habit.nonNegotiable && <span className="tiny muted"> ×2</span>}</span>
                  <span className="tiny muted">{x.done}/{x.expected}</span>
                  <b className="small" style={{ color: roleTone(x.rate), minWidth: 38, textAlign: 'right' }}>{pct(x.rate)}</b>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function Roles() {
  const data = useStore();
  const roles = data.settings.roles ?? [];
  const [editing, setEditing] = useState(!roles.length);
  const today = todayKey();
  const reports = useMemo(() => rolesReport(data, today), [data, today]);
  const alerts = useMemo(() => neglectedRoles(reports), [reports]);

  const head = (
    <div className="page-head">
      <div><div className="eyebrow">Tus roles, no solo tus hábitos</div><h1 className="title">Mis <em>roles</em></h1></div>
      {!editing && roles.length > 0 && <button className="btn sm" onClick={() => setEditing(true)}>✏️ Editar roles</button>}
    </div>
  );

  if (!activeHabits(data).length && !roles.length) {
    return <div>{head}<div className="card"><Empty emoji="🎭" title="Primero, tus hábitos"><p>Creá algunos hábitos y después definí qué roles querés vivir: cada hábito va a sumar a uno o más.</p><button className="btn primary" onClick={() => navigate('habits')}>Ir a hábitos</button></Empty></div></div>;
  }

  if (editing || !roles.length) {
    return (
      <div>
        {head}
        {!roles.length && (
          <div className="past-banner" style={{ marginBottom: 16 }}>
            <span>🎭 Tus hábitos son medios; lo que importa es quién sos. Elegí tus roles (Hombre de fe, Esposo, Padre, Atleta…) y cada semana te muestro cuánto fuiste cada uno, y te aviso si alguno queda descuidado.</span>
          </div>
        )}
        <RolesSetup onDone={() => setEditing(false)} />
      </div>
    );
  }

  const sentence = rolesSentence(reports, 'now');
  const lastSentence = rolesSentence(reports, 'last');
  const warnOf = (id: string) => alerts.find((a) => a.r.role.id === id)?.text;
  const sorted = [...reports].sort((a, b) => (b.now.rate ?? -1) - (a.now.rate ?? -1));
  const weakest = [...reports].filter((r) => r.now.rate !== undefined).sort((a, b) => a.now.rate! - b.now.rate!)[0];
  const lift = weakest?.now.habits.find((x) => x.rate < 1);

  return (
    <div>
      {head}
      <div className="hero role-hero" style={{ marginBottom: 16 }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="muted small">Semana del {shortDate(reports[0].now.from)} al {shortDate(reports[0].now.to)}</div>
          <div className="serif coach-headline">{sentence || 'Todavía no hay datos de esta semana'}</div>
          {lastSentence && <div className="small" style={{ opacity: .75, marginTop: 6 }}>{lastSentence}</div>}
          {weakest && lift && weakest.now.rate! < 0.75 && (
            <div className="small" style={{ marginTop: 10 }}>🎯 Para levantar tu rol de {weakest.role.name}: {lift.habit.emoji} {lift.habit.name} ({lift.done}/{lift.expected} esta semana).</div>
          )}
        </div>
      </div>
      {alerts.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-head"><div><h3 className="h3">⚠️ Roles descuidados</h3><span className="sub">Varias semanas seguidas por debajo del 50%</span></div></div>
          <div className="col" style={{ gap: 8 }}>{alerts.map((a) => <div key={a.r.role.id} className="coach-note warn"><span className="cn-ico">{a.r.role.emoji}</span><div className="small">{a.text}</div></div>)}</div>
        </div>
      )}
      <div className="grid g2">
        {sorted.map((r) => <RoleCard key={r.role.id} r={r} warn={warnOf(r.role.id)} />)}
      </div>
      <p className="tiny muted" style={{ marginTop: 16 }}>
        Cómo se calcula: el % de un rol es cuánto cumpliste los hábitos que le suman esta semana (hasta hoy). Los no negociables pesan el doble.
        Los de “X veces por semana” se miden contra lo esperable a esta altura de la semana, y lo que hacés de más en días que no te tocaban también suma.
      </p>
    </div>
  );
}
