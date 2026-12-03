'use client';

import { CircleCheck, MessageCircleQuestion } from 'lucide-react';
import { useState } from 'react';
import { Boton } from '@/componentes/ui/button';
import { CLAVE_PREGUNTAS, estadoPreguntas, type EstadoPreguntas } from '@/dominio/preguntas';
import { cn } from '@/lib/utils';
import { guardarCampoApi } from './api-cliente';
import type { GuardadoCampo } from './guardado-local';

/**
 * Cierre de Especificaciones (reunion 2026-12-03): si se dejaron preguntas para otra area, la seccion no puede verse completa hasta
 * que se contesten y se aprueben. Tres estados, que cambian con botones y no con un cuadro de texto:
 *   Pendientes (quien las deja) -> Resueltas (quien las contesta) -> Aprobadas (supervisora general o administrador).
 * Mientras no esten aprobadas, la seccion se ve amarilla. Las reglas de quien puede que las impone el servidor (`preguntas.ts`).
 */
export function PreguntasEspecificaciones({
  referenciaId,
  valor,
  version,
  puedeEditar,
  puedeAprobar,
  alGuardar,
}: {
  referenciaId: string;
  /** Valor vigente de `preguntas_estado` (o `null`). */
  valor: unknown;
  /** Version vigente del campo (0 si nunca se escribio). */
  version: number;
  /** Puede escribir los campos del area en esta ficha (no esta cerrada ni es de solo lectura). */
  puedeEditar: boolean;
  /** Supervisora general o administrador: son quienes aprueban. */
  puedeAprobar: boolean;
  alGuardar: (guardado?: GuardadoCampo) => void;
}) {
  const estado = estadoPreguntas(valor);
  const [cargando, setCargando] = useState<EstadoPreguntas | 'quitar' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sin preguntas y sin poder dejarlas (agencia, lector, ficha cerrada): no hay nada que mostrar.
  if (estado === null && !puedeEditar) return null;

  async function cambiar(nuevo: EstadoPreguntas | null) {
    setError(null);
    setCargando(nuevo ?? 'quitar');
    try {
      const r = await guardarCampoApi(referenciaId, { campo: CLAVE_PREGUNTAS, valor: nuevo, versionEsperada: version });
      if (r.ok) {
        alGuardar({ campo: CLAVE_PREGUNTAS, ...r.data });
        return;
      }
      setError(r.codigo === 'CONFLICTO' ? 'Otra persona acaba de cambiar esto. Ya lo actualizamos: revisa y vuelve a intentar.' : r.mensaje);
      if (r.codigo === 'CONFLICTO' || r.codigo === 'FICHA_CERRADA') alGuardar();
    } catch {
      setError('No se guardó. Revisa tu conexión y vuelve a intentar.');
    } finally {
      setCargando(null);
    }
  }

  const ocupado = cargando !== null;
  const pendientes = estado === 'Pendientes';
  const resueltas = estado === 'Resueltas';

  return (
    <div
      data-campo={CLAVE_PREGUNTAS}
      data-estado-preguntas={estado ?? 'ninguno'}
      className={cn(
        'mt-7 rounded-lg border p-4',
        pendientes || resueltas ? 'border-amarillo-borde bg-amarillo-fondo' : estado === 'Aprobadas' ? 'border-verde-solido/40 bg-verde-fondo' : 'border-borde-suave bg-superficie',
      )}
    >
      <p className="flex items-start gap-2 text-base font-semibold text-tinta">
        {estado === 'Aprobadas' ? (
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-verde-solido" />
        ) : (
          <MessageCircleQuestion aria-hidden className="mt-0.5 size-5 shrink-0 text-tinta-suave" />
        )}
        <span>
          {estado === null ? 'Preguntas para otra área' : null}
          {pendientes ? 'Preguntas pendientes' : null}
          {resueltas ? 'Preguntas resueltas: falta aprobar' : null}
          {estado === 'Aprobadas' ? 'Preguntas aprobadas' : null}
        </span>
      </p>
      <p className="mt-1.5 text-sm text-tinta-suave" aria-live="polite">
        {puedeEditar && (estado === null || estado === 'Aprobadas'
          ? 'Si dejaste preguntas para otra área, márcalas como pendientes: esta sección sigue en amarillo hasta que las contesten y se aprueben.'
          : null)}
        {puedeEditar && pendientes ? 'Quien las contesta las escribe arriba y pulsa «Preguntas resueltas». Mientras tanto la sección sigue en amarillo.' : null}
        {puedeEditar && resueltas
          ? puedeAprobar
            ? 'Revisa las respuestas: si están bien, apruébalas y la sección queda en verde.'
            : 'Ya las contestaron. La supervisora general las revisa y las aprueba; mientras tanto la sección sigue en amarillo.'
          : null}
      </p>

      {puedeEditar ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {estado === null || estado === 'Aprobadas' ? (
            <Boton variante="secundario" tamano="sm" disabled={ocupado} cargando={cargando === 'Pendientes'} onClick={() => void cambiar('Pendientes')}>
              Dejar preguntas pendientes
            </Boton>
          ) : null}
          {pendientes ? (
            <>
              <Boton tamano="sm" disabled={ocupado} cargando={cargando === 'Resueltas'} onClick={() => void cambiar('Resueltas')}>
                Preguntas resueltas
              </Boton>
              <Boton variante="terciario" tamano="sm" disabled={ocupado} cargando={cargando === 'quitar'} onClick={() => void cambiar(null)}>
                Quitar la marca
              </Boton>
            </>
          ) : null}
          {resueltas ? (
            <>
              {puedeAprobar ? (
                <Boton tamano="sm" disabled={ocupado} cargando={cargando === 'Aprobadas'} onClick={() => void cambiar('Aprobadas')}>
                  Aprobar
                </Boton>
              ) : null}
              <Boton variante="secundario" tamano="sm" disabled={ocupado} cargando={cargando === 'Pendientes'} onClick={() => void cambiar('Pendientes')}>
                Faltan respuestas
              </Boton>
            </>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
