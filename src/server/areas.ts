/**
 * Catalogo de areas (2026-11-23). Una area es un valor del catalogo `area` (tabla `catalogo_item`): es el «Área responsable»
 * de una referencia y el area de cada cuenta interna. Las 4 de origen se siembran; el administrador crea las nuevas desde
 * «Crear cuenta». Un area NO se renombra ni se borra (las fichas guardaron su nombre); se puede desactivar en Catalogos.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import { catalogoItem } from '@/db/esquema';
import type { Ejecutor, Tx } from '@/db/tipos';
import { nombreLimpioDeArea } from '@/dominio/areas';
import { normalizarTexto } from '@/dominio/normalizacion';
import { auditar } from './auditoria';
import { ErrorAccion } from './acciones/resultado';
import { ahoraDe, type Contexto } from './politicas/actor';
import { exigir } from './politicas/exigir';

/** Areas que hoy se ofrecen (activas), en el orden del catalogo. */
export async function listarAreas(ej: Ejecutor): Promise<string[]> {
  const filas = await ej
    .select({ valor: catalogoItem.valor })
    .from(catalogoItem)
    .where(and(eq(catalogoItem.catalogo, 'area'), eq(catalogoItem.activo, true)))
    .orderBy(asc(catalogoItem.orden), asc(catalogoItem.valor));
  return filas.map((f) => f.valor);
}

function problemaArea(ruta: string, mensaje: string): ErrorAccion {
  return new ErrorAccion('VALIDACION', 'Revisa los datos marcados.', { problemas: [{ ruta, mensaje }] });
}

/**
 * Nombre exacto del area del catalogo que corresponde al texto (sin importar mayusculas ni tildes). Falla si no existe o esta
 * inactiva, salvo que sea `conservar` (el area que la cuenta ya tiene: no se le quita por haberla desactivado).
 */
export async function exigirAreaDelCatalogo(ej: Ejecutor, texto: string, opciones: { ruta?: string; conservar?: string | null } = {}): Promise<string> {
  const ruta = opciones.ruta ?? 'area';
  const t = normalizarTexto(texto);
  const filas = await ej.select({ valor: catalogoItem.valor, activo: catalogoItem.activo }).from(catalogoItem).where(eq(catalogoItem.catalogo, 'area'));
  const f = filas.find((x) => normalizarTexto(x.valor) === t);
  if (!f || (!f.activo && f.valor !== opciones.conservar)) throw problemaArea(ruta, 'Elige un área de la lista o crea una nueva.');
  return f.valor;
}

/** Variante para quien valida fuera de una accion de formulario (importador, API): `null` si no existe. */
export async function buscarAreaDelCatalogo(ej: Ejecutor, texto: string): Promise<string | null> {
  try {
    return await exigirAreaDelCatalogo(ej, texto);
  } catch (e) {
    if (e instanceof ErrorAccion) return null;
    throw e;
  }
}

/**
 * Crea un area en el catalogo (solo el administrador). Si ya existe, la devuelve (y la reactiva si estaba inactiva): crear
 * «Insumos» dos veces, o «área insumos», no duplica nada. Dentro de la transaccion de quien llama.
 */
export async function crearAreaEnCatalogo(ctx: Contexto, tx: Tx, nombre: string, ruta = 'areaNueva'): Promise<{ nombre: string; creada: boolean }> {
  exigir(ctx.actor, 'administrar');
  const limpio = nombreLimpioDeArea(nombre);
  if (!limpio) throw problemaArea(ruta, 'Escribe el nombre del área (entre 2 y 40 letras).');
  const ahora = ahoraDe(ctx);
  // Serializa dos altas simultaneas del mismo nombre: la unicidad (catalogo, valor) distingue mayusculas, la comparacion no.
  await tx.execute(sql`select pg_advisory_xact_lock(7301002)`);
  const existentes = await tx.select().from(catalogoItem).where(eq(catalogoItem.catalogo, 'area'));
  const igual = existentes.find((x) => normalizarTexto(x.valor) === normalizarTexto(limpio));
  if (igual) {
    if (!igual.activo) {
      await tx.update(catalogoItem).set({ activo: true }).where(eq(catalogoItem.id, igual.id));
      await auditar(tx, {
        usuarioId: ctx.actor.usuarioId,
        accion: 'guardar_catalogo',
        entidad: 'catalogo_item',
        entidadId: igual.id,
        detalle: { catalogo: 'area', valor: igual.valor, activo: true },
        ip: ctx.ip,
        creadoEn: ahora,
      });
    }
    return { nombre: igual.valor, creada: false };
  }
  const orden = existentes.reduce((m, x) => Math.max(m, x.orden), -1) + 1;
  const [n] = await tx.insert(catalogoItem).values({ catalogo: 'area', valor: limpio, orden, activo: true }).returning({ id: catalogoItem.id });
  if (!n) throw new ErrorAccion('ERROR_INTERNO', 'No se pudo crear el área.');
  await auditar(tx, {
    usuarioId: ctx.actor.usuarioId,
    accion: 'guardar_catalogo',
    entidad: 'catalogo_item',
    entidadId: n.id,
    detalle: { catalogo: 'area', valor: limpio, creado: true },
    ip: ctx.ip,
    creadoEn: ahora,
  });
  return { nombre: limpio, creada: true };
}

/**
 * El area que queda en una cuenta: la nueva que escribio el administrador (se crea aqui) o la elegida de la lista (debe existir).
 * `null` si no eligio ninguna. Va dentro de la transaccion, junto con el alta o la edicion de la cuenta.
 */
export async function resolverAreaDeCuenta(
  ctx: Contexto,
  tx: Tx,
  e: { area?: string | null | undefined; areaNueva?: string | null | undefined },
  conservar?: string | null,
): Promise<string | null> {
  if (e.areaNueva && e.areaNueva.trim() !== '') return (await crearAreaEnCatalogo(ctx, tx, e.areaNueva)).nombre;
  if (e.area) return exigirAreaDelCatalogo(tx, e.area, { conservar: conservar ?? null });
  return null;
}
