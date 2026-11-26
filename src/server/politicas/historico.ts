/**
 * El historico importado no satura la vista (2026-11-26). Una referencia cargada del Excel anterior a la plataforma y que
 * nadie ha reabierto (la sigue «clasificando» la cuenta del historico) es archivo de consulta:
 *  - NO cuenta ni sale en el Resumen, en Inicio ni en «Todas»;
 *  - SI se ve en Referencias › Clasificadas, SI aparece al buscar (para no crear dos veces lo mismo) y SI sale en
 *    «Toda la base» del Excel.
 * Al reabrirla deja de estar clasificada por esa cuenta y vuelve a ser una referencia como cualquier otra.
 */
import { sql, type SQL } from 'drizzle-orm';
import { referencia, usuario } from '@/db/esquema';
import { CORREO_HISTORICO } from '@/dominio/historico-importado';

/** Verdadero para una referencia del historico que nadie ha reabierto. Nunca es `null`. */
export function esHistorico(): SQL {
  return sql`coalesce(${referencia.clasificadaPor} = (select h.id from ${usuario} h where h.email = ${CORREO_HISTORICO}), false)`;
}

/** Condicion para las vistas del dia a dia: deja fuera el historico. */
export function sinHistorico(): SQL {
  return sql`not ${esHistorico()}`;
}
