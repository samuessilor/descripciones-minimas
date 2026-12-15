/**
 * Correcciones en bloque de lo que ya se cargo del historico (`importar/historico.ts`), sin volver a importar.
 *
 * Hoy: cambiar el TIPO de producto de referencias del historico (se cargaron como «Repuesto» y son «Insumo»). Reglas:
 *  - solo toca referencias que SIGUEN siendo del historico (las cierra todavia la cuenta «Histórico importado»): si alguien la reabrio,
 *    la corrigio o la volvio a cerrar, ya es trabajo de una persona y esto no la pisa;
 *  - cambia la columna, el dato vigente y deja un hecho nuevo en el historial (version siguiente, `fijar` + origen `sistema`, igual
 *    que lo importado: no sale en la hoja Historial del Excel); la fecha de cierre y los dias en gestion no cambian;
 *  - es idempotente y, con `aplicar: false`, solo cuenta lo que haria.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { campoHistorial, referencia, usuario } from '@/db/esquema';
import type { Datos } from '@/db/esquema/nucleo';
import type { Db } from '@/db/tipos';
import type { TipoProducto } from '@/dominio/campos';
import { construirTextoBusqueda } from '@/dominio/busqueda';
import { fechaBogota } from '@/dominio/dias-gestion';
import { CORREO_HISTORICO } from '@/dominio/historico-importado';
import { normalizarCodigo } from '@/dominio/normalizacion';
import { interpretarFila } from '@/dominio/plantilla-historico';
import { estaVacio, valoresIguales } from '@/dominio/valores';
import { auditar } from '../auditoria';
import { listasDeCatalogos } from './historico';
import type { FilaLeida } from './leer-libro';

export interface ResultadoCorreccionTipo {
  /** Las que cambiaron (o cambiarian, en seco). */
  cambiadas: number;
  /** Ya tenian ese tipo: nada que hacer. */
  yaTenian: number;
  /** Codigos que no existen en la plataforma (como se pidieron). */
  noEncontradas: string[];
  /** Existen pero ya no son del historico (alguien las reabrio o las cerro): no se tocan. */
  noSonDelHistorico: string[];
}

const LOTE = 200;

export async function corregirTipoDelHistorico(
  db: Db,
  codigos: readonly string[],
  tipo: TipoProducto,
  opciones: { aplicar: boolean; ahora?: Date; motivo?: string },
): Promise<ResultadoCorreccionTipo> {
  const ahora = opciones.ahora ?? new Date();
  const motivo = opciones.motivo ?? 'Corrección del tipo de producto del histórico.';
  const [h] = await db.select().from(usuario).where(eq(usuario.email, CORREO_HISTORICO)).limit(1);

  // Un codigo pedido, tal como llego, por su forma normalizada (la unica que identifica a la referencia).
  const pedidos = new Map<string, string>();
  for (const c of codigos) {
    const norm = normalizarCodigo(c);
    if (norm && !pedidos.has(norm)) pedidos.set(norm, c.trim());
  }

  const r: ResultadoCorreccionTipo = { cambiadas: 0, yaTenian: 0, noEncontradas: [], noSonDelHistorico: [] };
  const normalizados = [...pedidos.keys()];
  const encontrados = new Set<string>();

  for (let i = 0; i < normalizados.length; i += LOTE) {
    const trozo = normalizados.slice(i, i + LOTE);
    await db.transaction(async (tx) => {
      const filas = await tx.select().from(referencia).where(inArray(referencia.codigoNorm, trozo)).for('update');
      for (const f of filas) {
        encontrados.add(f.codigoNorm);
        if (!h || f.clasificadaPor !== h.id || f.estado !== 'CLASIFICADA') {
          r.noSonDelHistorico.push(f.codigo);
        } else if (f.tipoProducto === tipo) {
          r.yaTenian++;
        } else {
          r.cambiadas++;
          if (!opciones.aplicar) continue;
          const datos: Datos = f.datos ?? {};
          const n = (datos.tipo_producto?.n ?? 0) + 1;
          await tx.insert(campoHistorial).values({
            referenciaId: f.id,
            campo: 'tipo_producto',
            versionCampo: n,
            tipoEvento: 'fijar',
            valor: tipo,
            baseVersion: n - 1,
            motivo,
            autorId: h.id,
            rol: 'lector',
            organizacionId: h.organizacionId,
            origen: 'sistema',
            creadoEn: ahora,
          });
          await tx
            .update(referencia)
            .set({
              tipoProducto: tipo,
              datos: { ...datos, tipo_producto: { v: tipo, n, a: h.id, o: h.organizacionId, t: ahora.toISOString() } },
              version: sql`${referencia.version} + 1`,
            })
            .where(and(eq(referencia.id, f.id), eq(referencia.clasificadaPor, h.id)));
        }
      }
      if (opciones.aplicar && h) {
        await auditar(tx, {
          usuarioId: h.id,
          accion: 'corregir_tipo_historico',
          entidad: 'importacion',
          entidadId: `tipo:${tipo}`,
          detalle: { tipo, lote: Math.floor(i / LOTE) + 1, pedidas: trozo.length },
          creadoEn: ahora,
        });
      }
    });
  }
  for (const [norm, original] of pedidos) if (!encontrados.has(norm)) r.noEncontradas.push(original);
  return r;
}

export interface ResultadoCorreccionCampos {
  /** Valores que cambiaron (o cambiarian, en seco), contados por campo y referencia. */
  cambios: number;
  porCampo: Record<string, number>;
  referenciasTocadas: number;
  noEncontradas: string[];
  noSonDelHistorico: string[];
  /** Filas del archivo que no se pudieron interpretar. */
  conErrores: number;
}

/**
 * Corrige campos de referencias ya cargadas del historico con lo que dice un Excel corregido (la misma plantilla del importador).
 * Cada valor se interpreta igual que al importar. Solo cambia un campo si la referencia sigue siendo del historico Y ese campo lo
 * puso todavia la cuenta del sistema (lo que una persona escribio no se pisa). Un campo que el Excel ya no trae se vacia (era un dato
 * equivocado); con `soloSiVacio` un campo solo se llena cuando esta vacio. Deja un hecho nuevo en el historial por cada cambio.
 */
export async function corregirCamposDelHistorico(
  db: Db,
  filas: readonly FilaLeida[],
  campos: readonly string[],
  opciones: { aplicar: boolean; ahora?: Date; soloSiVacio?: readonly string[]; motivo?: string },
): Promise<ResultadoCorreccionCampos> {
  const ahora = opciones.ahora ?? new Date();
  const motivo = opciones.motivo ?? 'Corrección de datos del histórico.';
  const [h] = await db.select().from(usuario).where(eq(usuario.email, CORREO_HISTORICO)).limit(1);
  const catalogos = await listasDeCatalogos(db);
  const hoy = fechaBogota(ahora);

  const r: ResultadoCorreccionCampos = { cambios: 0, porCampo: {}, referenciasTocadas: 0, noEncontradas: [], noSonDelHistorico: [], conErrores: 0 };
  const nuevos = new Map<string, { codigo: string; valores: Map<string, unknown> }>();
  for (const leida of filas) {
    const res = interpretarFila(leida.fila, leida.celdas, { hoy, catalogos });
    if (!res.ok) {
      r.conErrores++;
      continue;
    }
    if (!nuevos.has(res.fila.codigoNorm)) nuevos.set(res.fila.codigoNorm, { codigo: res.fila.codigo, valores: new Map(res.fila.valores) });
  }

  const normas = [...nuevos.keys()];
  const encontrados = new Set<string>();
  for (let i = 0; i < normas.length; i += LOTE) {
    const trozo = normas.slice(i, i + LOTE);
    await db.transaction(async (tx) => {
      const existentes = await tx.select().from(referencia).where(inArray(referencia.codigoNorm, trozo)).for('update');
      let tocadasLote = 0;
      for (const f of existentes) {
        encontrados.add(f.codigoNorm);
        if (!h || f.clasificadaPor !== h.id || f.estado !== 'CLASIFICADA') {
          r.noSonDelHistorico.push(f.codigo);
          continue;
        }
        const nuevo = nuevos.get(f.codigoNorm)!;
        const datos: Datos = { ...(f.datos ?? {}) };
        let hubo = false;
        for (const campo of campos) {
          const actual = datos[campo];
          const valor = nuevo.valores.has(campo) && !estaVacio(nuevo.valores.get(campo)) ? nuevo.valores.get(campo) : null;
          if (actual && actual.a !== h.id) continue; // lo toco una persona
          const habia = !!actual && !estaVacio(actual.v);
          if (habia && opciones.soloSiVacio?.includes(campo)) continue;
          if ((!habia && valor === null) || (habia && valor !== null && valoresIguales(actual!.v, valor))) continue;
          r.cambios++;
          r.porCampo[campo] = (r.porCampo[campo] ?? 0) + 1;
          hubo = true;
          if (!opciones.aplicar) continue;
          const n = (actual?.n ?? 0) + 1;
          await tx.insert(campoHistorial).values({
            referenciaId: f.id,
            campo,
            versionCampo: n,
            // Siempre `fijar` (aunque el valor quede vacio): asi sigue siendo un hecho del importador y no entra a la hoja Historial del Excel.
            tipoEvento: 'fijar',
            valor,
            baseVersion: n - 1,
            motivo,
            autorId: h.id,
            rol: 'lector',
            organizacionId: h.organizacionId,
            origen: 'sistema',
            creadoEn: ahora,
          });
          datos[campo] = { v: valor, n, a: h.id, o: h.organizacionId, t: ahora.toISOString() };
        }
        if (!hubo) continue;
        r.referenciasTocadas++;
        tocadasLote++;
        if (opciones.aplicar) {
          const plano = Object.fromEntries(Object.entries(datos).map(([k, e]) => [k, e.v]));
          await tx
            .update(referencia)
            .set({
              datos,
              version: sql`${referencia.version} + 1`,
              textoBusqueda: construirTextoBusqueda({ codigo: f.codigo, nombreProducto: f.nombreProducto, partida: f.partida, valores: plano }),
            })
            .where(and(eq(referencia.id, f.id), eq(referencia.clasificadaPor, h.id)));
        }
      }
      if (opciones.aplicar && h && tocadasLote > 0) {
        await auditar(tx, {
          usuarioId: h.id,
          accion: 'corregir_campos_historico',
          entidad: 'importacion',
          entidadId: `campos:${campos.join(',')}`.slice(0, 200),
          detalle: { campos: [...campos], lote: Math.floor(i / LOTE) + 1, referencias: tocadasLote },
          creadoEn: ahora,
        });
      }
    });
  }
  for (const [norm, n] of nuevos) if (!encontrados.has(norm)) r.noEncontradas.push(n.codigo);
  return r;
}
