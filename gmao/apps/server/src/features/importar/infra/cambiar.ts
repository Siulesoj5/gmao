import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type Cambio, diferencias } from '../../../shared/cambios.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { camposActivo, CAMPOS_HISTORIAL_ACTIVO, COLUMNAS_ACTIVO } from '../../activos/domain/reglas.ts';
import { cambiosDeFicha, type Evento } from '../../activos/domain/vida.ts';
import type { Activo } from '../../activos/infra/d1-repo.ts';
import { sentenciaEvento } from '../../activos/infra/vida.ts';
import { comprobarEscritura, type Limites, ocultar } from '../../restricciones/domain/reglas.ts';
import { numeroCelda, type Opcion } from '../domain/filas.ts';
import { opcion } from './carga.ts';

/** Cambiar con una hoja máquinas que ya están (ADR 0175). */

/** Cuántas máquinas cambian, como mucho, con una hoja: cada una deja su apunte en el historial. */
export const MAX_CAMBIOS = 200;

export const serieDeOtra = () =>
  new ApiException(
    409,
    'Otra máquina tiene el mismo número de serie: si son dos distintas, di por qué en serie_motivo',
  );

export interface CambioDeMaquina {
  antes: Activo;
  nueva: ReturnType<typeof camposActivo>;
  cambios: Cambio[];
  eventos: Evento[];
}

const NUMEROS = ['anio', 'valor_reposicion', 'ciclo_ideal_s', 'coste_compra'] as const;
const TEXTOS = [
  ...['nombre', 'fabricante', 'modelo', 'numero_serie', 'fecha_puesta_servicio', 'notas', 'fecha_compra'],
  'serie_motivo',
] as const;
const vacia = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());

/** Lo que cambia en una máquina con su fila. Una celda vacía se queda como está: para borrar algo, en su ficha. */
export function cambiosDeHoja(
  a: Activo,
  f: Record<string, unknown>,
  o: { clases: Opcion[]; ubis: Opcion[]; l: Limites },
): CambioDeMaquina {
  if (a.estado === 'baja') fail(400, `La máquina ${a.codigo} está de baja: no se cambia desde una hoja`);
  const trae = (k: string) => !vacia(f[k]);
  const escrito: Record<string, unknown> = {};
  for (const k of TEXTOS) if (trae(k)) escrito[k] = typeof f[k] === 'number' ? String(f[k]) : f[k];
  for (const k of NUMEROS) if (trae(k)) escrito[k] = numeroCelda(f[k]);
  if (trae('clase')) escrito.clase_id = opcion(f.clase, o.clases, 'clase de equipo');
  if (trae('ubicacion')) escrito.ubicacion_id = opcion(f.ubicacion, o.ubis, 'ubicación');
  if (trae('criticidad')) escrito.criticidad = String(f.criticidad).trim().toUpperCase();
  if (trae('titularidad')) escrito.titularidad = String(f.titularidad).trim().toLowerCase();
  const [visto] = ocultar('activos', [a], o.l);
  const nueva = comprobarEscritura('activos', camposActivo({ ...visto!, ...escrito }), a, o.l);
  if (a.criticidad_nivel !== null && nueva.criticidad !== a.criticidad)
    fail(400, 'Su criticidad sale de una evaluación: para cambiarla, evalúala otra vez');
  if (a.modelo_id !== null && (nueva.fabricante !== a.fabricante || nueva.modelo !== a.modelo))
    fail(400, 'Su fabricante y su modelo salen de la tabla de modelos: cámbialos allí o en su ficha');
  const ubicacion = nueva.ubicacion_id === a.ubicacion_id ? a.ubicacion : rutaDe(o.ubis, nueva.ubicacion_id);
  const clase = nueva.clase_id === a.clase_id ? a.clase : (o.clases.find((x) => x.id === nueva.clase_id)?.nombre ?? '');
  const conjunto = a.padre_codigo ?? '';
  return {
    antes: a,
    nueva,
    cambios: diferencias(
      { ...a, conjunto },
      { ...nueva, ubicacion, clase, conjunto },
      { clase: 'Clase', ...CAMPOS_HISTORIAL_ACTIVO },
    ),
    eventos: cambiosDeFicha({ ...a, conjunto }, { ...nueva, ubicacion, conjunto }),
  };
}

const rutaDe = (ubis: Opcion[], id: number | null): string => ubis.find((x) => x.id === id)?.ruta ?? '';

/** Todas de una vez, si nadie las ha tocado desde que se leyeron, con su historial y lo de antes y lo de después. */
export function sentenciasCambiar(
  c: Context<AppEnv>,
  cambian: readonly CambioDeMaquina[],
  motivo: string,
): D1PreparedStatement[] {
  if (!cambian.length) return [];
  const db = c.env.DB;
  const fecha = nowStamp().slice(0, 10);
  const lote = JSON.stringify(cambian.map((x) => ({ ...x.nueva, id: x.antes.id, version: x.antes.version })));
  return [
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM json_each(?) j JOIN activos a ON a.id = j.value ->> 'id'
         WHERE a.version <> j.value ->> 'version')`,
      lote,
    ),
    db
      .prepare(
        `UPDATE activos SET ${COLUMNAS_ACTIVO.map((k) => `${k} = j.value ->> '${k}'`).join(', ')}, version = activos.version + 1
         FROM json_each(?) j WHERE activos.id = j.value ->> 'id'`,
      )
      .bind(lote),
    ...cambian.flatMap((x) => [
      ...x.eventos.map((e) => sentenciaEvento(c, x.antes.id, { ...e, fecha, motivo })),
      auditar(c, {
        ...{ accion: 'activo.cambio', objeto: `activo:${String(x.antes.id)}`, motivo, cambios: x.cambios },
        detalle: x.eventos.map((e) => `${e.tipo}: ${e.antes || '—'} → ${e.despues || '—'}`).join('. '),
      }),
    ]),
  ];
}
