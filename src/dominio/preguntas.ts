/**
 * Preguntas de Especificaciones (reunion con el area, 2026-12-03). Quien deja preguntas para otra area las marca
 * «Pendientes»; el area que contesta las marca «Resueltas»; la supervisora general (o el administrador) las revisa y las
 * «Aprueba». Mientras no esten aprobadas, Especificaciones se ve AMARILLA: la ficha no puede parecer completa si falta
 * una respuesta. Dominio PURO, sin base ni Next.
 *
 * El estado es un campo mas de la ficha (`preguntas_estado`): queda en el historial y no necesita migracion.
 */

/** Administrador y supervisora general (igual que `esGestor` de `permisos.ts`, que no se importa aqui para no cerrar un ciclo con `campos.ts`). */
const esGestor = (rol: string): boolean => rol === 'admin' || rol === 'supervisor';

export const CLAVE_PREGUNTAS = 'preguntas_estado';

export const ESTADOS_PREGUNTAS = ['Pendientes', 'Resueltas', 'Aprobadas'] as const;
export type EstadoPreguntas = (typeof ESTADOS_PREGUNTAS)[number];

/** El estado vigente, o `null` si no hay preguntas (o el valor no es uno de los tres). */
export function estadoPreguntas(valor: unknown): EstadoPreguntas | null {
  return (ESTADOS_PREGUNTAS as readonly unknown[]).includes(valor) ? (valor as EstadoPreguntas) : null;
}

/** Con este estado Especificaciones sigue amarilla y cuenta como un pendiente del area. */
export function preguntasSinAprobar(valor: unknown): boolean {
  const e = estadoPreguntas(valor);
  return e === 'Pendientes' || e === 'Resueltas';
}

/** Lo que dice la seccion mientras tanto. */
export function textoPreguntas(e: EstadoPreguntas): string {
  return e === 'Pendientes' ? 'Preguntas pendientes' : e === 'Resueltas' ? 'Preguntas resueltas: falta aprobar' : 'Preguntas aprobadas';
}

export type RechazoPreguntas = { codigo: 'SIN_PERMISO' | 'VALIDACION'; mensaje: string };

/**
 * ¿Se puede pasar de `actual` a `nuevo`? Devuelve el rechazo o `null`.
 *  - «Pendientes»: cualquiera que edite la ficha, desde cualquier estado (tambien para devolver unas preguntas mal contestadas).
 *  - «Resueltas»: solo si estaban pendientes.
 *  - «Aprobadas»: solo la supervisora general o el administrador, y solo si estaban resueltas.
 *  - Quitar la marca (un error): cualquiera si estan pendientes; si ya estan resueltas o aprobadas, solo la supervisora o el administrador.
 */
export function validarCambioDePreguntas(actual: unknown, nuevo: unknown, rol: string): RechazoPreguntas | null {
  const a = estadoPreguntas(actual);
  const n = estadoPreguntas(nuevo);
  if (n === null) {
    return a === null || a === 'Pendientes' || esGestor(rol)
      ? null
      : { codigo: 'SIN_PERMISO', mensaje: 'Solo la supervisora general o el administrador pueden quitar unas preguntas ya resueltas.' };
  }
  if (n === 'Pendientes') return null;
  if (n === 'Resueltas') {
    return a === 'Pendientes' ? null : { codigo: 'VALIDACION', mensaje: 'Solo se pueden marcar como resueltas unas preguntas que están pendientes.' };
  }
  if (!esGestor(rol)) {
    return { codigo: 'SIN_PERMISO', mensaje: 'Solo la supervisora general o el administrador aprueban las preguntas.' };
  }
  return a === 'Resueltas' ? null : { codigo: 'VALIDACION', mensaje: 'Las preguntas aún no están marcadas como resueltas.' };
}
