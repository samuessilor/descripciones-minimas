/**
 * `npm run corregir:campos-historico -- <corregido.xlsx> --campos uso,materia_constitutiva,marca [--solo-si-vacio marca] [--aplicar]`
 *
 * Corrige campos de referencias YA cargadas del historico con un Excel corregido (la misma plantilla del importador). Solo toca
 * lo que sigue siendo del historico y que todavia puso la cuenta del sistema; un campo que el Excel ya no trae se vacia.
 * Con --sin-vaciar nunca borra un valor. Sin --aplicar es una prueba en seco. Usa `DATABASE_URL_UNPOOLED` o `DATABASE_URL`; sin ninguna, la PGlite local.
 * El Excel lleva datos de la empresa: debe quedar FUERA del repositorio.
 */
import { existsSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { crearConexion } from '../src/db/conexion';
import { cargarConfig } from '../src/server/config';
import { corregirCamposDelHistorico } from '../src/server/importar/correcciones';
import { leerLibro } from '../src/server/importar/leer-libro';

const args = process.argv.slice(2);
const valorDe = (b: string): string | undefined => {
  const i = args.indexOf(b);
  return i >= 0 ? args[i + 1] : undefined;
};
const aplicar = args.includes('--aplicar');
const sinVaciar = args.includes('--sin-vaciar');
const campos = (valorDe('--campos') ?? '').split(',').map((c) => c.trim()).filter(Boolean);
const soloSiVacio = (valorDe('--solo-si-vacio') ?? '').split(',').map((c) => c.trim()).filter(Boolean);
const archivo = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--campos' && args[i - 1] !== '--solo-si-vacio');
if (!archivo || campos.length === 0) {
  console.error('Uso: npm run corregir:campos-historico -- C:\\ruta\\corregido.xlsx --campos uso,materia_constitutiva,marca [--solo-si-vacio marca] [--aplicar]');
  process.exit(1);
}
const ruta = resolve(archivo);
if (!existsSync(ruta)) {
  console.error(`No encuentro el archivo ${ruta}.`);
  process.exit(1);
}
const rel = relative(resolve(import.meta.dirname, '..'), ruta);
if (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`)) {
  console.error(`${ruta} quedaría dentro del repositorio. Usa una ruta fuera de él: lleva datos de la empresa.`);
  process.exit(1);
}

const c = cargarConfig();
const url = c.DATABASE_URL_UNPOOLED ?? c.DATABASE_URL;
const conexion = crearConexion({ url, pgliteDir: c.PGLITE_DIR });
try {
  console.log(`Base: ${url ? `${conexion.tipo} · ${new URL(url).host}` : `PGlite local (${c.PGLITE_DIR})`}`);
  const lectura = await leerLibro(ruta);
  console.log(`${lectura.filas.length} fila(s) en ${ruta} → campos ${campos.join(', ')}${aplicar ? ' (REAL)' : ' (prueba en seco)'}`);
  const r = await corregirCamposDelHistorico(conexion.db, lectura.filas, campos, { aplicar, soloSiVacio, sinVaciar });
  const por = Object.entries(r.porCampo).map(([k, n]) => `${k}: ${n}`).join(' · ');
  console.log(`${aplicar ? '✔ Cambios' : 'Cambiaría'}: ${r.cambios} en ${r.referenciasTocadas} referencia(s) (${por || 'ninguno'})`);
  console.log(`No están en la plataforma: ${r.noEncontradas.length} · ya no son del histórico: ${r.noSonDelHistorico.length} · filas con errores: ${r.conErrores}`);
  if (!aplicar) console.log('Prueba en seco: no se escribió nada. Para cambiar, vuelve a correrlo con --aplicar.');
} finally {
  await conexion.cerrar();
}
