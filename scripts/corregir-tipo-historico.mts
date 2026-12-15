/**
 * `npm run corregir:tipo-historico -- <codigos.txt> --tipo INSUMO [--aplicar]`
 *
 * Cambia el tipo de producto de referencias YA cargadas del historico (un codigo por linea en el .txt). Solo toca las que siguen
 * siendo del historico; lo que alguien reabrio o cerro de nuevo no se pisa. Sin --aplicar es una prueba en seco (no escribe nada).
 * Usa `DATABASE_URL_UNPOOLED` o `DATABASE_URL`; sin ninguna, la PGlite local (con el servidor DETENIDO).
 * El archivo de codigos lleva datos de la empresa: debe quedar FUERA del repositorio.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { crearConexion } from '../src/db/conexion';
import { TIPOS_PRODUCTO, type TipoProducto } from '../src/dominio/campos';
import { cargarConfig } from '../src/server/config';
import { corregirTipoDelHistorico } from '../src/server/importar/correcciones';

const args = process.argv.slice(2);
const valorDe = (b: string): string | undefined => {
  const i = args.indexOf(b);
  return i >= 0 ? args[i + 1] : undefined;
};
const aplicar = args.includes('--aplicar');
const tipo = (valorDe('--tipo') ?? '').toUpperCase() as TipoProducto;
const archivo = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--tipo');
if (!archivo || !TIPOS_PRODUCTO.includes(tipo)) {
  console.error(`Uso: npm run corregir:tipo-historico -- C:\\ruta\\codigos.txt --tipo ${TIPOS_PRODUCTO.join('|')} [--aplicar]`);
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

const codigos = readFileSync(ruta, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);
const c = cargarConfig();
const url = c.DATABASE_URL_UNPOOLED ?? c.DATABASE_URL;
const conexion = crearConexion({ url, pgliteDir: c.PGLITE_DIR });
try {
  console.log(`Base: ${url ? `${conexion.tipo} · ${new URL(url).host}` : `PGlite local (${c.PGLITE_DIR})`}`);
  console.log(`${codigos.length} código(s) en ${ruta} → tipo ${tipo}${aplicar ? ' (REAL)' : ' (prueba en seco)'}`);
  const r = await corregirTipoDelHistorico(conexion.db, codigos, tipo, { aplicar });
  console.log(`${aplicar ? '✔ Cambiadas' : 'Cambiaría'}: ${r.cambiadas} · ya tenían el tipo: ${r.yaTenian} · no están en la plataforma: ${r.noEncontradas.length} · ya no son del histórico (no se tocan): ${r.noSonDelHistorico.length}`);
  if (r.noEncontradas.length > 0) console.log(`  No encontradas: ${r.noEncontradas.slice(0, 20).join(', ')}${r.noEncontradas.length > 20 ? '…' : ''}`);
  if (r.noSonDelHistorico.length > 0) console.log(`  Ya no del histórico: ${r.noSonDelHistorico.slice(0, 20).join(', ')}${r.noSonDelHistorico.length > 20 ? '…' : ''}`);
  if (!aplicar) console.log('Prueba en seco: no se escribió nada. Para cambiar, vuelve a correrlo con --aplicar.');
} finally {
  await conexion.cerrar();
}
