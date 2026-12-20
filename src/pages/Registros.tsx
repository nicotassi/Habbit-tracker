import type { ReactNode } from 'react';
import { Seg } from '../components/ui';
import { navigate } from '../router';

export type RegTab = 'entrenar' | 'notas' | 'focus';

/** Registros: lo que hiciste con las herramientas de tus hábitos, en un solo lugar. */
export function Registros({ tab, children }: { tab: RegTab; children: ReactNode }) {
  return (
    <div className="registros">
      <div className="page-head">
        <div><div className="eyebrow">Lo que fuiste haciendo</div><h1 className="title">Tus <em>registros</em></h1></div>
      </div>
      <div className="reg-tabs">
        <Seg value={tab} onChange={(v) => navigate(v)} options={[{ v: 'entrenar', l: '🏋 Entrenamientos' }, { v: 'notas', l: '📓 Cuaderno' }, { v: 'focus', l: '⏱ Tiempo' }]} />
      </div>
      <div className="embedded">{children}</div>
    </div>
  );
}
