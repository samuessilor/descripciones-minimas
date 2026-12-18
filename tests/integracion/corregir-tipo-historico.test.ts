/**
 * Correccion en bloque del tipo de producto de referencias del historico (p. ej. cargadas como «Repuesto» y en realidad «Insumo»):
 *  - cambia la columna, el dato vigente y deja un hecho en el historial (version siguiente), sin tocar nada mas;
 *  - solo toca lo que sigue siendo del historico: una referencia que alguien reabrio o cambio NO se pisa;
 *  - es idempotente, avisa de los codigos que no existen y no hace nada en la prueba en seco.
 */
import ExcelJS from 'exceljs';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { campoHistorial, referencia, usuario } from '@/db/esquema';
import { CORREO_HISTORICO } from '@/dominio/historico-importado';
import { COLUMNAS_HISTORICO, type Celda } from '@/dominio/plantilla-historico';
import { reabrir } from '@/server/acciones/cierre';
import { NombresUsuarios } from '@/server/exportar/filas';
import { cargarHistorial } from '@/server/exportar/historial';
import { corregirCamposDelHistorico, corregirTipoDelHistorico } from '@/server/importar/correcciones';
import { aplicarImportacion, asegurarCuentaHistorico, planificarImportacion } from '@/server/importar/historico';
import { leerLibro } from '@/server/importar/leer-libro';
import { nuevoEscenario, type Escenario } from './ayudas';

let e: Escenario;
beforeAll(async () => {
  e = await nuevoEscenario();
});
afterAll(async () => {
  await e.c.cerrar();
});

async function libroCon(filas: Array<Record<string, Celda>>): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Referencias');
  hoja.addRow(COLUMNAS_HISTORICO.map((c) => c.encabezado));
  for (const f of filas) hoja.addRow(COLUMNAS_HISTORICO.map((c) => f[c.clave] ?? null));
  return Buffer.from(await libro.xlsx.writeBuffer());
}
const fila = (codigo: string): Record<string, Celda> => ({
  codigo,
  nombre_producto: `PRODUCTO ${codigo}`,
  tipo_producto: 'Repuesto',
  area_responsable: 'Consumibles',
  fecha_solicitud: '2025-01-10',
  partida_arancelaria: '8421390000',
});

const tipoDe = async (codigo: string) => (await e.db.select().from(referencia).where(eq(referencia.codigo, codigo)))[0]!;

describe('corregirTipoDelHistorico', () => {
  beforeAll(async () => {
    const lectura = await leerLibro(await libroCon([fila('TIP-001'), fila('TIP-002'), fila('TIP-003')]));
    const plan = await planificarImportacion(e.db, lectura.filas, new Date('2026-12-01T15:00:00Z'));
    await aplicarImportacion(e.db, plan, { archivo: 'prueba.xlsx' });
  });

  it('en seco cuenta lo que cambiaria y no escribe nada', async () => {
    const r = await corregirTipoDelHistorico(e.db, ['tip-001', 'TIP 002', 'NOEXISTE-9'], 'INSUMO', { aplicar: false });
    expect(r).toMatchObject({ cambiadas: 2, yaTenian: 0, noEncontradas: ['NOEXISTE-9'], noSonDelHistorico: [] });
    expect((await tipoDe('TIP-001')).tipoProducto).toBe('REPUESTO');
  });

  it('cambia columna, dato vigente e historial; es idempotente', async () => {
    const r = await corregirTipoDelHistorico(e.db, ['TIP-001', 'TIP-002'], 'INSUMO', { aplicar: true });
    expect(r.cambiadas).toBe(2);
    const f = await tipoDe('TIP-001');
    expect(f.tipoProducto).toBe('INSUMO');
    expect(f.datos?.tipo_producto).toMatchObject({ v: 'INSUMO', n: 2 });
    expect(f.estado).toBe('CLASIFICADA'); // sigue cerrada, con su fecha de cierre
    expect(f.clasificadaEn).not.toBeNull();
    const h = await e.db.select().from(campoHistorial).where(and(eq(campoHistorial.referenciaId, f.id), eq(campoHistorial.campo, 'tipo_producto')));
    expect(h.map((x) => [x.versionCampo, x.valor, x.origen]).sort()).toEqual([[1, 'REPUESTO', 'sistema'], [2, 'INSUMO', 'sistema']]);

    const otra = await corregirTipoDelHistorico(e.db, ['TIP-001', 'TIP-002'], 'INSUMO', { aplicar: true });
    expect(otra).toMatchObject({ cambiadas: 0, yaTenian: 2 });
    expect((await tipoDe('TIP-003')).tipoProducto).toBe('REPUESTO'); // la que no se pidio, intacta
  });

  it('no pisa una referencia que ya no es del historico (reabierta por alguien)', async () => {
    const f = await tipoDe('TIP-003');
    await reabrir(e.ctx(e.admin), { referenciaId: f.id });
    const r = await corregirTipoDelHistorico(e.db, ['TIP-003'], 'INSUMO', { aplicar: true });
    expect(r).toMatchObject({ cambiadas: 0, noSonDelHistorico: ['TIP-003'] });
    expect((await tipoDe('TIP-003')).tipoProducto).toBe('REPUESTO');
    await asegurarCuentaHistorico(e.db);
  });
});

describe('corregirCamposDelHistorico', () => {
  const con = (codigo: string, extra: Record<string, Celda>): Record<string, Celda> => ({ ...fila(codigo), ...extra });
  const usoDe = async (codigo: string) => (await tipoDe(codigo)).datos?.uso;

  beforeAll(async () => {
    const lectura = await leerLibro(
      await libroCon([
        con('CAM-001', { uso: 'OPTIMAL OPTIC', materia_constitutiva: 'DE AIRE', marca: 'SIN DATO' }),
        con('CAM-002', { uso: 'CAUCHO', materia_constitutiva: 'Caucho' }),
        con('CAM-003', { uso: 'ESCRITO A MANO' }),
        con('CAM-004', { uso: 'IGUAL' }),
      ]),
    );
    await aplicarImportacion(e.db, await planificarImportacion(e.db, lectura.filas, new Date('2026-12-01T15:00:00Z')), { archivo: 'campos.xlsx' });
  });

  it('en seco cuenta y no escribe; al aplicar cambia, vacia lo que ya no tiene valor y deja historial', async () => {
    const lectura = await leerLibro(
      await libroCon([
        con('CAM-001', { uso: 'Filtrar el aire', materia_constitutiva: 'Aluminio', marca: 'NAGA' }),
        con('CAM-002', { materia_constitutiva: 'Caucho' }), // sin uso: se vacia el uso equivocado
        con('CAM-003', { uso: 'NUEVO' }),
        con('CAM-004', { uso: 'IGUAL' }),
        con('CAM-999', { uso: 'NO EXISTE' }),
      ]),
    );
    // CAM-003 la corrigio una persona: no se pisa.
    const f3 = await tipoDe('CAM-003');
    await reabrir(e.ctx(e.admin), { referenciaId: f3.id });
    await e.db.update(referencia).set({ clasificadaPor: e.admin.usuarioId, estado: 'CLASIFICADA', clasificadaEn: new Date() }).where(eq(referencia.id, f3.id));

    const seco = await corregirCamposDelHistorico(e.db, lectura.filas, ['uso', 'materia_constitutiva', 'marca'], { aplicar: false });
    expect(seco).toMatchObject({ cambios: 4, noEncontradas: ['CAM-999'], noSonDelHistorico: ['CAM-003'] });
    expect((await usoDe('CAM-001'))?.v).toBe('OPTIMAL OPTIC');

    const r = await corregirCamposDelHistorico(e.db, lectura.filas, ['uso', 'materia_constitutiva', 'marca'], { aplicar: true });
    expect(r.cambios).toBe(4); // CAM-001: uso, materia y marca; CAM-002: uso vaciado
    const f1 = await tipoDe('CAM-001');
    expect(f1.datos?.uso).toMatchObject({ v: 'Filtrar el aire', n: 2 });
    expect(f1.datos?.materia_constitutiva?.v).toBe('Aluminio');
    expect(f1.textoBusqueda).toContain('naga'); // la marca esta en la busqueda
    expect((await usoDe('CAM-002'))).toMatchObject({ v: null, n: 2 });
    const h2 = await e.db.select().from(campoHistorial).where(and(eq(campoHistorial.referenciaId, (await tipoDe('CAM-002')).id), eq(campoHistorial.campo, 'uso')));
    expect(h2.every((x) => x.tipoEvento === 'fijar' && x.origen === 'sistema')).toBe(true); // vaciado tambien queda fuera de la hoja Historial
    expect((await usoDe('CAM-004'))?.n).toBe(1); // igual: intacto
    const h = await e.db.select().from(campoHistorial).where(and(eq(campoHistorial.referenciaId, f1.id), eq(campoHistorial.campo, 'uso')));
    expect(h.map((x) => [x.versionCampo, x.tipoEvento, x.origen]).sort()).toEqual([[1, 'fijar', 'sistema'], [2, 'fijar', 'sistema']]);

    expect((await corregirCamposDelHistorico(e.db, lectura.filas, ['uso', 'materia_constitutiva', 'marca'], { aplicar: true })).cambios).toBe(0); // idempotente
  });

  it('con soloSiVacio no pisa un valor que ya hay', async () => {
    const lectura = await leerLibro(await libroCon([con('CAM-004', { uso: 'IGUAL', marca: 'OTRA' })]));
    const a = await corregirCamposDelHistorico(e.db, lectura.filas, ['marca'], { aplicar: true, soloSiVacio: ['marca'] });
    expect(a.cambios).toBe(1); // CAM-004 no tenia marca: se llena
    const lectura2 = await leerLibro(await libroCon([con('CAM-004', { uso: 'IGUAL', marca: 'TERCERA' })]));
    expect((await corregirCamposDelHistorico(e.db, lectura2.filas, ['marca'], { aplicar: true, soloSiVacio: ['marca'] })).cambios).toBe(0);
  });

  it('lo que escribe la cuenta del sistema (aunque sea un «vaciar» de una carga anterior) no sale en la hoja Historial', async () => {
    const f = await tipoDe('CAM-004');
    const [h] = await e.db.select().from(usuario).where(eq(usuario.email, CORREO_HISTORICO));
    await e.db.insert(campoHistorial).values({ referenciaId: f.id, campo: 'marca', versionCampo: 9, tipoEvento: 'vaciar', valor: null, autorId: h!.id, rol: 'lector', organizacionId: h!.organizacionId, origen: 'sistema', creadoEn: new Date() });
    const hist = await cargarHistorial({ ej: e.db, actor: e.admin, nombres: new NombresUsuarios(e.admin) }, undefined);
    expect(hist.filas.filter((x) => x.valores.codigo === 'CAM-004')).toHaveLength(0);
  });
});

describe('corregirCamposDelHistorico: campos con columna propia', () => {
  const con = (codigo: string, extra: Record<string, Celda>): Record<string, Celda> => ({ ...fila(codigo), ...extra });
  const campos = ['nombre_producto', 'partida_arancelaria', 'fecha_solicitud', 'fecha_clasificacion'];
  const nuevo = () =>
    libroCon([con('COL-001', { nombre_producto: 'DESCRIPCION BUENA', partida_arancelaria: '9033000000', fecha_solicitud: '2024-02-15', fecha_clasificacion: '2024-02-20' })]).then(leerLibro);

  beforeAll(async () => {
    const lectura = await leerLibro(await libroCon([con('COL-001', { uso: 'SE QUEDA' }), con('COL-002', { uso: 'NO SE VACIA' })]));
    await aplicarImportacion(e.db, await planificarImportacion(e.db, lectura.filas, new Date('2026-12-01T15:00:00Z')), { archivo: 'columnas.xlsx' });
  });

  it('cambia la columna y el dato vigente, y es idempotente', async () => {
    const r = await corregirCamposDelHistorico(e.db, (await nuevo()).filas, campos, { aplicar: true });
    expect(r.porCampo).toEqual({ nombre_producto: 1, partida_arancelaria: 1, fecha_solicitud: 1, fecha_clasificacion: 1 });
    const f = await tipoDe('COL-001');
    expect(f.nombreProducto).toBe('DESCRIPCION BUENA');
    expect(f.partida).toBe('9033.00.00.00');
    expect(f.datos?.partida_arancelaria?.v).toBe('9033.00.00.00');
    expect(f.fechaSolicitud).toBe('2024-02-15');
    expect(f.clasificadaEn?.toISOString().slice(0, 10)).toBe('2024-02-20');
    expect(f.textoBusqueda).toContain('descripcion buena');
    expect(f.estado).toBe('CLASIFICADA');
    expect((await corregirCamposDelHistorico(e.db, (await nuevo()).filas, campos, { aplicar: true })).cambios).toBe(0);
  });

  it('corregir un solo campo no reescribe las columnas de partida, descripcion ni fecha', async () => {
    const f = await tipoDe('COL-001');
    await e.db.update(referencia).set({ partida: null }).where(eq(referencia.id, f.id)); // columna distinta del dato vigente a proposito
    const lectura = await leerLibro(await libroCon([con('COL-001', { nombre_producto: 'DESCRIPCION BUENA', partida_arancelaria: '9033000000', fecha_solicitud: '2024-02-15', fecha_clasificacion: '2024-02-20', uso: 'SOLO ESTE CAMBIA' })]));
    const r = await corregirCamposDelHistorico(e.db, lectura.filas, ['uso'], { aplicar: true });
    expect(r.porCampo).toEqual({ uso: 1 });
    const g = await tipoDe('COL-001');
    expect(g.partida).toBeNull();
    expect(g.nombreProducto).toBe('DESCRIPCION BUENA');
    expect(g.datos?.uso?.v).toBe('SOLO ESTE CAMBIA');
  });

  it('con sinVaciar no borra un valor que el archivo no trae', async () => {
    const lectura = await leerLibro(await libroCon([con('COL-002', {})]));
    const r = await corregirCamposDelHistorico(e.db, lectura.filas, ['uso'], { aplicar: true, sinVaciar: true });
    expect(r.cambios).toBe(0);
    expect((await tipoDe('COL-002')).datos?.uso?.v).toBe('NO SE VACIA');
  });
});
