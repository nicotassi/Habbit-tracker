import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Markdown } from 'tiptap-markdown';
import MarkdownIt from 'markdown-it';
import { useStore, getData } from '../lib/store';
import { navigate } from '../router';
import { MONTHS, WEEKDAYS_LONG, fromKey, prettyDate, todayKey } from '../lib/date';
import { entryOf, isDone } from '../lib/stats';
import { Empty, Modal, Seg, askConfirm, toast } from '../components/ui';
import { celebrate } from '../components/HabitRow';
import { deleteEntry, entriesFor, entriesOf, journalHabits, newEntryId, promptFor, saveEntry, takePendingDate, type JournalEntry } from '../lib/journal';
import type { Habit } from '../lib/types';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

/* Las tareas se guardan con "*" (las listas comunes con "-"): así, una lista seguida de tareas
   no se mezcla al volver a abrir la nota. */
const Tasks = TaskList.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: { renderList: (n: unknown, indent: string, first: () => string) => void }, node: unknown) {
          state.renderList(node, '  ', () => '* ');
        },
      },
    };
  },
});
/** markdown → HTML seguro (sin HTML crudo), con casillas de tareas. */
export function renderMd(text: string): string {
  return md.render(text)
    .replace(/<li>\s*(<p>)?\[ \]\s*/g, '<li class="md-task">$1☐ ')
    .replace(/<li>\s*(<p>)?\[[xX]\]\s*/g, '<li class="md-task done">$1☑ ');
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const longDate = (d: string) => { const x = fromKey(d); return `${WEEKDAYS_LONG[x.getDay()]} ${x.getDate()} de ${MONTHS[x.getMonth()].toLowerCase()} de ${x.getFullYear()}`; };

/* ===================== ruta ===================== */

export function Journal({ arg }: { arg?: string }) {
  const data = useStore();
  if (arg?.startsWith('nueva-')) {
    const h = data.habits.find((x) => x.id === arg.slice(6));
    if (h) return <EntryEditor key={arg} habit={h} />;
  }
  if (arg?.startsWith('n-')) {
    const e = entriesOf(data).find((x) => x.id === arg);
    const h = e && data.habits.find((x) => x.id === e.habitId);
    if (e && h) return <EntryEditor key={arg} habit={h} entry={e} />;
  }
  const filter = arg && data.habits.some((h) => h.id === arg) ? arg : undefined;
  return <JournalHome habitId={filter} />;
}

/* ===================== cuaderno ===================== */

function JournalHome({ habitId }: { habitId?: string }) {
  const data = useStore();
  const [q, setQ] = useState('');
  const [exp, setExp] = useState(false);
  const [pick, setPick] = useState(false);
  const all = entriesOf(data);
  const habits = useMemo(() => {
    const ids = new Set([...journalHabits(data).map((h) => h.id), ...all.map((e) => e.habitId)]);
    return data.habits.filter((h) => ids.has(h.id));
  }, [data.habits, all]); // eslint-disable-line
  const hOf = (id: string) => data.habits.find((h) => h.id === id);
  const list = entriesFor(data, habitId).filter((e) => !q.trim() || e.text.toLowerCase().includes(q.trim().toLowerCase()));
  const groups: [string, JournalEntry[]][] = [];
  for (const e of list) {
    const k = e.date.slice(0, 7);
    const g = groups.find((x) => x[0] === k);
    if (g) g[1].push(e); else groups.push([k, [e]]);
  }
  const writable = habitId ? data.habits.filter((h) => h.id === habitId) : journalHabits(data);
  const write = () => {
    if (writable.length === 1) navigate(`notas/nueva-${writable[0].id}`);
    else setPick(true);
  };

  return (
    <div className="journal">
      <div className="page-head">
        <div><div className="eyebrow">Lo que fuiste anotando</div><h1 className="title">Tu <em>cuaderno</em></h1></div>
        <div className="row" style={{ gap: 8 }}>
          {all.length > 0 && <button className="btn" onClick={() => setExp(true)}>⇩ Exportar</button>}
          {writable.length > 0 && <button className="btn primary" onClick={write}>✎ Escribir</button>}
        </div>
      </div>

      {habits.length > 1 && (
        <div className="chips-scroll">
          <button className={`chip ${!habitId ? 'on' : ''}`} onClick={() => navigate('notas')}>Todo</button>
          {habits.map((h) => <button key={h.id} className={`chip ${habitId === h.id ? 'on' : ''}`} onClick={() => navigate(`notas/${h.id}`)}>{h.emoji} {h.name}</button>)}
        </div>
      )}
      {all.length > 4 && <input className="input" style={{ margin: '4px 0 14px' }} placeholder="Buscar en tus notas…" value={q} onChange={(e) => setQ(e.target.value)} />}

      {!all.length ? (
        <div className="card">
          <Empty emoji="📓" title={journalHabits(data).length ? 'Todavía no escribiste nada' : 'Activá “Anotar al hacerlo” en un hábito'}>
            <p>{journalHabits(data).length
              ? 'Cuando marques un hábito con cuaderno (o toques ✎ Escribir), se abre una hoja. Cada vez queda guardada con su fecha.'
              : 'En Hábitos, editá uno (por ejemplo Orar o Meditar) y activá “Anotar al hacerlo”. Desde ahí, al marcarlo se abre tu hoja para escribir.'}</p>
            {!journalHabits(data).length && <button className="btn primary" onClick={() => navigate('habits')}>Ir a hábitos</button>}
          </Empty>
        </div>
      ) : !list.length ? (
        <p className="small muted">No hay notas{q ? ' con esa búsqueda' : ''}.</p>
      ) : (
        <div className="col" style={{ gap: 18 }}>
          {groups.map(([m, es]) => (
            <section key={m} className="col" style={{ gap: 10 }}>
              <div className="eyebrow">{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</div>
              {es.map((e) => {
                const h = hOf(e.habitId);
                const d = fromKey(e.date);
                return (
                  <button key={e.id} className="note-card" onClick={() => navigate(`notas/${e.id}`)}>
                    <div className="nc-date"><b>{d.getDate()}</b><span>{WEEKDAYS_LONG[d.getDay()].slice(0, 3)}</span></div>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="nc-head">{h ? <span className="nc-habit" style={{ color: h.color }}>{h.emoji} {h.name}</span> : <span className="nc-habit">Nota</span>}<span className="tiny muted">{timeOf(e.at)} h</span></div>
                      <div className="nc-body md" dangerouslySetInnerHTML={{ __html: renderMd(e.text) }} />
                    </div>
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      )}

      <Modal open={pick} onClose={() => setPick(false)}>
        <div className="col" style={{ gap: 10 }}>
          <h3 className="h3" style={{ margin: 0 }}>¿De qué hábito?</h3>
          {writable.map((h) => <button key={h.id} className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => { setPick(false); navigate(`notas/nueva-${h.id}`); }}>{h.emoji} {h.name}</button>)}
        </div>
      </Modal>
      {exp && <ExportModal habitId={habitId} habits={habits} onClose={() => setExp(false)} />}
    </div>
  );
}

/* ===================== hoja (editor con markdown en vivo) ===================== */

function Toolbar({ ed }: { ed: Editor }) {
  const b = (label: string, title: string, on: boolean, run: () => void) => (
    <button type="button" className={`tb-btn ${on ? 'on' : ''}`} title={title} aria-label={title} onMouseDown={(e) => { e.preventDefault(); run(); }}>{label}</button>
  );
  const c = () => ed.chain().focus();
  return (
    <div className="md-toolbar" role="toolbar" aria-label="Formato">
      {b('B', 'Negrita', ed.isActive('bold'), () => c().toggleBold().run())}
      {b('I', 'Cursiva', ed.isActive('italic'), () => c().toggleItalic().run())}
      {b('S', 'Tachado', ed.isActive('strike'), () => c().toggleStrike().run())}
      {b('T1', 'Título', ed.isActive('heading', { level: 1 }), () => c().toggleHeading({ level: 1 }).run())}
      {b('T2', 'Subtítulo', ed.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
      {b('•', 'Lista', ed.isActive('bulletList'), () => c().toggleBulletList().run())}
      {b('1.', 'Lista numerada', ed.isActive('orderedList'), () => c().toggleOrderedList().run())}
      {b('☐', 'Tareas', ed.isActive('taskList'), () => c().toggleTaskList().run())}
      {b('❝', 'Cita', ed.isActive('blockquote'), () => c().toggleBlockquote().run())}
      {b('—', 'Separador', false, () => c().setHorizontalRule().run())}
      {b('↶', 'Deshacer', false, () => c().undo().run())}
    </div>
  );
}

function EntryEditor({ habit: h, entry }: { habit: Habit; entry?: JournalEntry }) {
  const setEntry = useStore((s) => s.setEntry);
  const [date] = useState(() => entry?.date ?? takePendingDate());
  const idRef = useRef<string | null>(entry?.id ?? null);
  const atRef = useRef(entry?.at ?? Date.now());
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [words, setWords] = useState(0);
  const [, force] = useState(0);
  const isNew = !entry;

  const persist = (text: string) => {
    if (!text.trim()) return;
    idRef.current = saveEntry({ id: idRef.current ?? newEntryId(), habitId: h.id, date, at: atRef.current, text });
  };
  const ed = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({ placeholder: promptFor(h) }),
      Tasks, TaskItem.configure({ nested: true }),
      Markdown.configure({ html: false, tightLists: true, breaks: true, linkify: true, transformPastedText: true }),
    ],
    content: entry?.text ?? '',
    autofocus: isNew ? 'end' : false,
    onUpdate: ({ editor }) => {
      const text = getMd(editor);
      setWords(text.trim() ? text.trim().split(/\s+/).length : 0);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => persist(text), 500);
    },
    onSelectionUpdate: () => force((x) => x + 1),
  });
  useEffect(() => {
    if (ed) { const t = getMd(ed); setWords(t.trim() ? t.trim().split(/\s+/).length : 0); }
    return () => { clearTimeout(timer.current); if (ed && !ed.isDestroyed) persist(getMd(ed)); };
  }, [ed]); // eslint-disable-line

  const e = entryOf(getData().logs, date, h.id);
  const done = isDone(h, e, date);
  const marks = h.kind === 'check' && !done;
  const mark = () => {
    if (!marks) return;
    setEntry(date, h.id, { ...e, value: 1, skipped: false, at: e?.at ?? (date === todayKey() ? undefined : fromKey(date).getTime() + 12 * 3600000) });
    celebrate(null, date);
  };
  const leave = () => { if (history.length > 1) history.back(); else navigate('notas'); };
  const finish = () => {
    clearTimeout(timer.current);
    const text = ed ? getMd(ed) : '';
    if (text.trim()) persist(text);
    else if (idRef.current) { deleteEntry(idRef.current); idRef.current = null; }
    mark();
    toast(text.trim() ? (marks ? `Guardado · ${h.name} hecho` : 'Nota guardada') : marks ? `${h.name} hecho` : 'Sin cambios', '✓');
    leave();
  };

  return (
    <div className="entry">
      <div className="entry-head">
        <button className="btn ghost sm" aria-label="Volver" onClick={() => { if (ed && getMd(ed)) finish(); else { if (idRef.current && isNew) { deleteEntry(idRef.current); idRef.current = null; } leave(); } }}>‹</button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="eh-habit" style={{ color: h.color }}>{h.emoji} {h.name}</div>
          <div className="tiny muted">{date === todayKey() ? 'Hoy' : prettyDate(date)} · {timeOf(atRef.current)} h{words ? ` · ${words} ${words === 1 ? 'palabra' : 'palabras'}` : ''}</div>
        </div>
        <button className="btn primary sm" onClick={finish}>Listo ✓</button>
      </div>
      {ed && <Toolbar ed={ed} />}
      <div className="paper">
        <EditorContent editor={ed} className="md md-editor" />
      </div>
      <div className="entry-foot">
        {marks
          ? <><span className="tiny muted">Al tocar “Listo”, {h.name} queda hecho {date === todayKey() ? 'hoy' : 'ese día'}.</span>{isNew && <button className="linkbtn tiny" onClick={() => { clearTimeout(timer.current); ed?.commands.clearContent(); if (idRef.current) { deleteEntry(idRef.current); idRef.current = null; } mark(); toast(`${h.name} hecho`, '✓'); leave(); }}>Marcar sin escribir</button>}</>
          : <span className="tiny muted">Se guarda solo mientras escribís.</span>}
        {!isNew && <button className="linkbtn tiny" style={{ color: 'var(--bad)' }} onClick={async () => { if (await askConfirm('¿Borrar esta nota?', { danger: true, ok: 'Borrar', body: 'El hábito queda como está.' })) { clearTimeout(timer.current); deleteEntry(entry!.id); idRef.current = null; ed?.commands.clearContent(); navigate('notas'); } }}>Borrar nota</button>}
      </div>
      <details className="md-help">
        <summary className="tiny muted">Atajos de formato</summary>
        <div className="tiny muted"><code># </code> título · <code>## </code> subtítulo · <code>**negrita**</code> · <code>*cursiva*</code> · <code>- </code> lista · <code>1. </code> numerada · <code>[ ] </code> tarea · <code>&gt; </code> cita · <code>---</code> separador</div>
      </details>
    </div>
  );
}

function getMd(ed: Editor): string {
  return ((ed.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown() ?? '').trim();
}

/* ===================== exportar ===================== */

function ExportModal({ habitId, habits, onClose }: { habitId?: string; habits: Habit[]; onClose: () => void }) {
  const data = useStore();
  const [hid, setHid] = useState<string>(habitId ?? 'all');
  const [span, setSpan] = useState<'todo' | 'anio' | 'mes'>('todo');
  const today = todayKey();
  const from = span === 'mes' ? today.slice(0, 7) + '-01' : span === 'anio' ? today.slice(0, 4) + '-01-01' : '0000';
  const list = entriesFor(data, hid === 'all' ? undefined : hid).filter((e) => e.date >= from).sort((a, b) => (a.date === b.date ? a.at - b.at : a.date.localeCompare(b.date)));
  const days = new Set(list.map((e) => e.date)).size;
  const title = hid === 'all' ? 'Mi cuaderno' : `${habits.find((h) => h.id === hid)?.name ?? 'Cuaderno'}`;
  const hOf = (id: string) => data.habits.find((h) => h.id === id);

  const pdf = () => { printJournal(list, title, hOf); onClose(); };
  const mdFile = () => {
    const out = [`# ${title}`, '', `_${list.length} notas · exportado el ${longDate(today)} desde Ritmo_`, ''];
    let last = '';
    for (const e of list) {
      const h = hOf(e.habitId);
      if (e.date !== last) { out.push('', '---', '', `## ${capital(longDate(e.date))}`, ''); last = e.date; }
      out.push(`### ${h ? `${h.emoji} ${h.name}` : 'Nota'} · ${timeOf(e.at)} h`, '', e.text, '');
    }
    download(`${slug(title)}-${today}.md`, out.join('\n'), 'text/markdown');
    toast('Archivo descargado', '⇩');
    onClose();
  };

  return (
    <Modal open onClose={onClose}>
      <div className="col" style={{ gap: 12 }}>
        <h3 className="h3" style={{ margin: 0 }}>Exportar tus notas</h3>
        {habits.length > 1 && (
          <label className="field"><span className="label">Qué</span>
            <select className="input" value={hid} onChange={(e) => setHid(e.target.value)}>
              <option value="all">Todo el cuaderno</option>
              {habits.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}
            </select>
          </label>
        )}
        <div className="field"><span className="label">Desde</span><Seg value={span} onChange={setSpan} options={[{ v: 'todo', l: 'Todo' }, { v: 'anio', l: 'Este año' }, { v: 'mes', l: 'Este mes' }]} /></div>
        <p className="small muted" style={{ margin: 0 }}>{list.length} {list.length === 1 ? 'nota' : 'notas'} en {days} {days === 1 ? 'día' : 'días'}.</p>
        <button className="btn primary" disabled={!list.length} onClick={pdf}>📄 PDF · una página por día</button>
        <span className="tiny muted" style={{ marginTop: -6 }}>Se abre la ventana de imprimir: elegí “Guardar como PDF”.</span>
        <button className="btn" disabled={!list.length} onClick={mdFile}>Ⓜ Archivo Markdown (.md)</button>
        <span className="tiny muted" style={{ marginTop: -6 }}>Para Obsidian, Notion o cualquier editor. Cada día con su título.</span>
      </div>
    </Modal>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cuaderno';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Arma las páginas (una por día) y abre imprimir → Guardar como PDF. */
function printJournal(list: JournalEntry[], title: string, hOf: (id: string) => Habit | undefined) {
  document.getElementById('print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'print-root';
  const byDay: [string, JournalEntry[]][] = [];
  for (const e of list) { const g = byDay.find((x) => x[0] === e.date); if (g) g[1].push(e); else byDay.push([e.date, [e]]); }
  const first = list[0]?.date, last = list[list.length - 1]?.date;
  root.innerHTML = `
    <section class="pj-page pj-cover">
      <div class="pj-brand">Ritmo</div>
      <h1>${esc(title)}</h1>
      <p>${first ? `${esc(capital(longDate(first)))}${first !== last ? ` — ${esc(longDate(last!))}` : ''}` : ''}</p>
      <p>${list.length} ${list.length === 1 ? 'nota' : 'notas'} · ${byDay.length} ${byDay.length === 1 ? 'día' : 'días'}</p>
    </section>
    ${byDay.map(([d, es]) => `
      <section class="pj-page">
        <h2>${esc(capital(longDate(d)))}</h2>
        ${es.map((e) => { const h = hOf(e.habitId); return `
          <article>
            <div class="pj-meta">${h ? `${esc(h.emoji)} ${esc(h.name)}` : 'Nota'} · ${timeOf(e.at)} h</div>
            <div class="pj-body">${renderMd(e.text)}</div>
          </article>`; }).join('')}
      </section>`).join('')}`;
  document.body.appendChild(root);
  const prevTitle = document.title;
  document.title = `${title} · Ritmo`;
  const done = () => { root.remove(); document.title = prevTitle; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { window.print(); setTimeout(() => { if (document.getElementById('print-root')) done(); }, 60000); }, 120);
}
