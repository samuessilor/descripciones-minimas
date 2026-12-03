/**
 * Reunion con la aduana (2026-12-03): las referencias se perdian entre importaciones. Cada ficha lleva el «Número de importación»
 * (el asunto del pre-alerta), que se llena desde Producto, es opcional y sale como columna en el Resumen, el listado y el Excel,
 * tambien para las agencias que ven la referencia.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { limiteTasa } from '@/db/esquema';
import { guardarCampo } from '@/server/acciones/guardar-campo';
import { COLUMNAS_BASE, COLUMNAS_RESUMEN } from '@/server/exportar/columnas';
import { exportarBase } from '@/server/exportar';
import { FILTROS_VACIOS, listarPagina } from '@/server/politicas/listado';
import { tableroDe } from '@/server/politicas/tablero';
import { asignarAAduana, nuevaFicha, nuevoEscenario, rechazaCon, type Escenario } from './ayudas';
import { abrirLibro } from './ayudas-aduana';

const AHORA = new Date('2026-12-03T20:00:00Z');
const NUMERO = 'Pre-alerta OC 4500123 · Línea 2';

let e: Escenario;
let con: string;
let sin: string;
let codigoCon: string;
let codigoSin: string;

beforeAll(async () => {
  e = await nuevoEscenario();
  con = await nuevaFicha(e, { codigo: 'IMP-CON', nombre: 'Con importacion' });
  sin = await nuevaFicha(e, { codigo: 'IMP-SIN', nombre: 'Sin importacion' });
  codigoCon = 'IMP-CON';
  codigoSin = 'IMP-SIN';
  await guardarCampo(e.ctx(e.edward, AHORA), { referenciaId: con, campo: 'numero_importacion', valor: `  ${NUMERO}  `, versionEsperada: 0 });
  await asignarAAduana(e, con, e.brian);
  await asignarAAduana(e, sin, e.brian);
});
afterAll(async () => {
  await e.c.cerrar();
});

describe('numero de importacion', () => {
  it('se guarda sin espacios sobrantes y tiene un limite de largo', async () => {
    const f = await nuevaFicha(e);
    const r = await guardarCampo(e.ctx(e.edward, AHORA), { referenciaId: f, campo: 'numero_importacion', valor: '  PA-77  ', versionEsperada: 0 });
    expect(r).toMatchObject({ escrito: true, valor: 'PA-77' });
    await rechazaCon(guardarCampo(e.ctx(e.edward, AHORA), { referenciaId: f, campo: 'numero_importacion', valor: 'x'.repeat(201), versionEsperada: 1 }), /200|largo|caracteres/i);
  });

  it('sale en el listado y se puede buscar por el', async () => {
    const todas = await listarPagina(e.db, e.admin, FILTROS_VACIOS, AHORA);
    expect(todas.filas.find((f) => f.codigo === codigoCon)?.numeroImportacion).toBe(NUMERO);
    expect(todas.filas.find((f) => f.codigo === codigoSin)?.numeroImportacion).toBeNull();
    const buscada = await listarPagina(e.db, e.admin, { ...FILTROS_VACIOS, q: '4500123' }, AHORA);
    expect(buscada.filas.map((f) => f.codigo)).toEqual([codigoCon]);
  });

  it('la agencia que ve la referencia tambien lo ve', async () => {
    const r = await listarPagina(e.db, e.brian, FILTROS_VACIOS, AHORA);
    expect(r.filas.find((f) => f.codigo === codigoCon)?.numeroImportacion).toBe(NUMERO);
  });

  it('sale en el Resumen', async () => {
    const t = await tableroDe(e.db, e.admin, AHORA);
    expect(t.abiertas.find((f) => f.codigo === codigoCon)?.numeroImportacion).toBe(NUMERO);
    expect(t.abiertas.find((f) => f.codigo === codigoSin)?.numeroImportacion).toBeNull();
  });

  it('sale en el Excel, en la hoja Base y en el Resumen de estado, para el administrador y para la agencia', async () => {
    for (const [actor, entrada] of [
      [e.admin, { alcance: 'toda' as const }],
      [e.brian, { alcance: 'filtrado' as const }],
    ] as const) {
      await e.db.delete(limiteTasa);
      const libro = await abrirLibro((await exportarBase(e.ctx(actor, AHORA), entrada)).flujo);
      for (const [hoja, columnas] of [['Base', COLUMNAS_BASE], ['Resumen de estado', COLUMNAS_RESUMEN]] as const) {
        const ws = libro.getWorksheet(hoja)!;
        const c = columnas.findIndex((x) => x.clave === 'numero_importacion') + 1;
        expect(c, `${hoja}: falta la columna`).toBeGreaterThan(0);
        expect(ws.getRow(1).getCell(c).text).toBe('Número de importación');
        const fila = (codigo: string) => {
          let hallada: string | null = null;
          ws.eachRow((row, n) => {
            if (n > 1 && row.getCell(1).text === codigo) hallada = row.getCell(c).text;
          });
          return hallada;
        };
        expect(fila(codigoCon), `${hoja} / ${actor.nombre}`).toBe(NUMERO);
        expect(fila(codigoSin), `${hoja} / ${actor.nombre}`).toBe('');
      }
    }
  });
});
