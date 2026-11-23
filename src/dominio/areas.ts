/**
 * Areas de la empresa (reunion con el area, 2026-10-29): es a la vez el «Área responsable» de una referencia y el area de
 * cada usuario interno (Administracion > Usuarios). Una referencia le pertenece al area que la tiene como responsable; no se
 * deriva del tipo de producto (un repuesto puede ser de Consumibles).
 *
 * Desde 2026-11-23 la lista VIVE EN LA BASE (catalogo `area`) y el administrador crea areas nuevas desde «Crear cuenta». `AREAS`
 * son solo las 4 de origen (semilla y cuentas de demostracion); lo que vale en cada momento lo da `server/areas.ts`.
 *
 * Se guarda el nombre tal cual (`'Mantenimiento'`), asi se lee igual en la ficha, en el historial y en el Excel.
 * Dominio PURO.
 */
import { normalizarTexto } from './normalizacion';

export const AREAS = ['Consumibles', 'Mantenimiento', 'Instrumentos', 'Marketing'] as const;
export type Area = string;

/** Largo maximo del nombre de un area (sin el prefijo «Área »). */
export const MAXIMO_AREA = 40;

/** Forma valida de un area (texto no vacio y no largo). Que exista en el catalogo lo comprueba el servidor. */
export function esArea(v: unknown): v is Area {
  return typeof v === 'string' && v.trim() !== '' && v.length <= MAXIMO_AREA + 20;
}

/**
 * Nombre limpio de un area nueva: sin espacios de mas y sin el prefijo «Área » (la interfaz lo agrega: «Área Insumos»).
 * `null` si queda vacio o muy corto/largo.
 */
export function nombreLimpioDeArea(texto: string): string | null {
  const t = texto.replace(/\s+/g, ' ').trim().replace(/^[AÁaá]rea\s+/u, '').trim();
  if ([...t].length < 2 || [...t].length > MAXIMO_AREA) return null;
  return t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
}

/**
 * Lleva un texto libre de area a la lista dada (sin tildes ni mayusculas, con o sin «Área »); `null` si no corresponde a
 * ninguna. Sin lista usa las 4 de origen.
 */
export function normalizarArea(texto: string | null | undefined, lista: readonly string[] = AREAS): Area | null {
  if (!texto) return null;
  const t = normalizarTexto(texto.replace(/^[AÁaá]rea\s+/u, ''));
  return lista.find((a) => normalizarTexto(a) === t) ?? null;
}

/** Como se nombra al area cuando es la responsable: «Área Mantenimiento». */
export function nombreDeArea(area: string): string {
  return `Área ${area}`;
}

/**
 * Toda cuenta interna con rol «solicitante» (la de un area o la de una persona del area) pertenece a UN area: de ahi salen
 * «Para mi», lo que se le envia y a quien le toca cada referencia. Administrador, supervisora general, lector y aduana pueden no tener area.
 */
export function exigeArea(rol: string, tipoOrganizacion: string): boolean {
  return rol === 'solicitante' && tipoOrganizacion === 'interna';
}

export const MENSAJE_AREA_OBLIGATORIA = 'Elige el área o crea una nueva: una cuenta de solicitante siempre es de un área.';
