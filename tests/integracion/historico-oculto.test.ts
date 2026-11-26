/**
 * El historico importado no satura la vista (2026-11-26): las referencias cargadas del Excel anterior a la plataforma, mientras
 * nadie las reabra, NO cuentan en el Resumen ni en Inicio ni en «Todas»; se ven en Referencias › Clasificadas, aparecen al
 * buscar y salen en «Toda la base» del Excel. Si se reabren vuelven a ser una referencia normal.
 */
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { referencia } from '@/db/esquema';
import { COLUMNAS_HISTORICO, type Celda } from '@/dominio/plantilla-historico';
import { buscar } from '@/server/acciones/buscar';
import { reabrir } from '@/server/acciones/cierre';
import { contarExportable } from '@/server/exportar';
import { aplicarImportacion, planificarImportacion } from '@/server/importar/historico';
import { leerLibro } from '@/server/importar/leer-libro';
import { recientesDe, resumenInicioDe } from '@/server/politicas/colaboracion';
import { FILTROS_VACIOS, filtrosDesdeParametros, listarPagina, parametrosDeFiltros, type FiltrosListado } from '@/server/politicas/listado';
import { tableroDe } from '@/server/politicas/tablero';
import { nuevaFicha, nuevoEscenario, type Escenario } from './ayudas';

const AHORA = new Date('2026-11-26T15:00:00Z');
let e: Escenario;
let abierta: string;
let cerrada: string;
let importadas: Record<string, string>;

async function libroCon(filas: Array<Record<string, Celda>>): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Referencias');
  hoja.addRow(COLUMNAS_HISTORICO.map((c) => c.encabezado));
  for (const f of filas) hoja.addRow(COLUMNAS_HISTORICO.map((c) => f[c.clave] ?? null));
  return Buffer.from(await libro.xlsx.writeBuffer());
}

const fila = (codigo: string, nombre: string): Record<string, Celda> => ({
  codigo,
  nombre_producto: nombre,
  tipo_producto: 'Repuesto',
  fecha_solicitud: '10/01/2025',
  partida_arancelaria: '8421.39.00.00',
});

beforeAll(async () => {
  e = await nuevoEscenario();
  abierta = await nuevaFicha(e, { codigo: 'VIVA-ABIERTA', nombre: 'Referencia abierta de la plataforma' });
  cerrada = await nuevaFicha(e, { codigo: 'VIVA-CERRADA', nombre: 'Referencia cerrada en la plataforma' });
  await e.db
    .update(referencia)
    .set({ estado: 'CLASIFICADA', clasificadaEn: AHORA, clasificadaPor: e.admin.usuarioId, actualizadaEn: AHORA })
    .where(eq(referencia.id, cerrada));
  const lectura = await leerLibro(await libroCon([fila('HIST-001', 'Motor antiguo'), fila('HIST-002', 'Filtro antiguo')]));
  const plan = await planificarImportacion(e.db, lectura.filas, AHORA);
  await aplicarImportacion(e.db, plan, { archivo: 'historico.xlsx', ahora: AHORA });
  const todas = await e.db.select({ id: referencia.id, codigo: referencia.codigo }).from(referencia);
  importadas = Object.fromEntries(todas.map((r) => [r.codigo, r.id]));
});
afterAll(async () => {
  await e.c.cerrar();
});

const lista = (f: Partial<FiltrosListado> = {}) => listarPagina(e.db, e.admin, { ...FILTROS_VACIOS, ...f }, AHORA);
const codigos = (r: { filas: Array<{ codigo: string }> }) => r.filas.map((f) => f.codigo).sort();

describe('el historico importado no satura la vista', () => {
  it('el Resumen no lo cuenta ni lo muestra en Cerradas', async () => {
    const t = await tableroDe(e.db, e.admin, AHORA);
    expect(t.resumen).toMatchObject({ total: 2, clasificadas: 1, abiertas: 1 });
    expect(t.cerradas.map((f) => f.id)).toEqual([cerrada]);
    expect(t.abiertas.map((f) => f.id)).toEqual([abierta]);
  });

  it('Inicio no lo cuenta como clasificadas ni lo pone en Recientes', async () => {
    expect((await resumenInicioDe(e.db, e.admin, AHORA)).listas).toBe(1);
    expect((await recientesDe(e.db, e.admin, AHORA, 8)).map((f) => f.codigo).sort()).toEqual(['VIVA-ABIERTA', 'VIVA-CERRADA']);
  });

  it('«Todas» y «Pendientes» no lo incluyen, ni en las filas ni en los contadores', async () => {
    const todas = await lista();
    expect(codigos(todas)).toEqual(['VIVA-ABIERTA', 'VIVA-CERRADA']);
    expect(todas.total).toBe(2);
    expect(todas.contadores).toEqual({ amarillas: 1, verdes: 1 });
    expect(todas.historico).toBe(0);
    expect(codigos(await lista({ estado: 'amarillas' }))).toEqual(['VIVA-ABIERTA']);
    expect(codigos(await lista({ tipo: 'REPUESTO' }))).toEqual([]);
  });

  it('en «Clasificadas» si se ve, despues de lo cerrado en la plataforma, y la pantalla sabe cuantas son', async () => {
    const r = await lista({ estado: 'verdes' });
    expect(r.filas[0]!.codigo).toBe('VIVA-CERRADA');
    expect(codigos(r)).toEqual(['HIST-001', 'HIST-002', 'VIVA-CERRADA']);
    expect(r.total).toBe(3);
    expect(r.historico).toBe(2);
    expect(r.contadores).toEqual({ amarillas: 1, verdes: 1 });
  });

  it('al buscar por texto o partida aparece (en la lista y en el buscador)', async () => {
    const porTexto = await lista({ q: 'antiguo' });
    expect(codigos(porTexto)).toEqual(['HIST-001', 'HIST-002']);
    expect(porTexto.contadores.verdes).toBe(2);
    expect(codigos(await lista({ partida: '8421' }))).toEqual(['HIST-001', 'HIST-002']);
    const b = await buscar(e.ctx(e.admin, AHORA), { q: 'HIST-001' });
    expect(b.resultados.map((x) => x.codigo)).toContain('HIST-001');
  });

  it('el Excel «Toda la base» lo trae; «Lo que veo en la lista» sigue a la lista', async () => {
    const ctx = e.ctx(e.admin, AHORA);
    expect(await contarExportable(ctx, undefined)).toEqual({ filtrado: 2, toda: 4 });
    expect(await contarExportable(ctx, { estado: 'verdes' })).toEqual({ filtrado: 3, toda: 4 });
    expect(await contarExportable(ctx, { q: 'antiguo' })).toEqual({ filtrado: 2, toda: 4 });
  });

  it('«Ver toda la base» (opcion apagada por defecto) lo muestra en «Todas» y lo suma en los contadores', async () => {
    const r = await lista({ conHistorico: true });
    expect(codigos(r)).toEqual(['HIST-001', 'HIST-002', 'VIVA-ABIERTA', 'VIVA-CERRADA']);
    expect(r.total).toBe(4);
    expect(r.contadores).toEqual({ amarillas: 1, verdes: 3 });
    expect(r.historico).toBe(2);
    const verdes = await lista({ conHistorico: true, estado: 'verdes' });
    expect([verdes.total, verdes.contadores.verdes, verdes.historico]).toEqual([3, 3, 2]);
    const pendientes = await lista({ conHistorico: true, estado: 'amarillas' });
    expect([codigos(pendientes), pendientes.historico]).toEqual([['VIVA-ABIERTA'], 0]);
  });

  it('la opcion viaja en la direccion y solo la usan las cuentas internas', async () => {
    expect(FILTROS_VACIOS.conHistorico).toBe(false);
    expect(filtrosDesdeParametros({}).conHistorico).toBe(false);
    expect(filtrosDesdeParametros({ historico: '1' }).conHistorico).toBe(true);
    expect(parametrosDeFiltros({ conHistorico: true }).toString()).toBe('historico=1');
    expect(parametrosDeFiltros({ conHistorico: false }).toString()).toBe('');
    const agencia = await listarPagina(e.db, e.brian, { ...FILTROS_VACIOS, conHistorico: true }, AHORA);
    expect([agencia.total, agencia.historico]).toEqual([0, 0]);
  });

  it('«Lo que veo en la lista» tambien lo trae cuando la opcion esta encendida', async () => {
    const ctx = e.ctx(e.admin, AHORA);
    expect(await contarExportable(ctx, { conHistorico: true })).toEqual({ filtrado: 4, toda: 4 });
    expect(await contarExportable(e.ctx(e.brian, AHORA), { conHistorico: true })).toEqual({ filtrado: 0, toda: 4 });
  });

  it('si se reabre vuelve a verse en todas partes', async () => {
    await reabrir(e.ctx(e.admin, AHORA), { referenciaId: importadas['HIST-001']!, motivo: 'Hay que corregir un dato' });
    const t = await tableroDe(e.db, e.admin, AHORA);
    expect(t.resumen).toMatchObject({ total: 3, clasificadas: 1, abiertas: 2 });
    expect(codigos(await lista())).toEqual(['HIST-001', 'VIVA-ABIERTA', 'VIVA-CERRADA']);
    expect((await lista({ estado: 'verdes' })).historico).toBe(1);
  });
});
