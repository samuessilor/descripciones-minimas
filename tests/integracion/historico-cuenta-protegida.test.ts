/**
 * La cuenta «Histórico importado» es del sistema (2026-11-26): el historico se reconoce por ella, asi que ni el administrador ni la
 * supervisora pueden eliminarla, reactivarla, moverla, cambiarle el rol o los datos ni darle contrasena. Si pudieran, las
 * referencias anteriores a la plataforma volverian de golpe al Resumen (o lo que se cerrara con ella quedaria escondido).
 */
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { usuario } from '@/db/esquema';
import { CORREO_HISTORICO } from '@/dominio/historico-importado';
import { COLUMNAS_HISTORICO, type Celda } from '@/dominio/plantilla-historico';
import { eliminarOrganizacion } from '@/server/acciones/organizaciones';
import { ErrorAccion } from '@/server/acciones/resultado';
import { cambiarOrganizacion, cambiarRol, crearCuenta, desactivarUsuario, eliminarCuenta, reactivarUsuario, restablecerClave, verClaveEntrega } from '@/server/acciones/usuarios';
import { editarUsuario } from '@/server/acciones/usuarios-admin';
import { aplicarImportacion, planificarImportacion } from '@/server/importar/historico';
import { leerLibro } from '@/server/importar/leer-libro';
import { tableroDe } from '@/server/politicas/tablero';
import { nuevoEscenario, type Escenario } from './ayudas';

const AHORA = new Date('2026-11-26T15:00:00Z');
let e: Escenario;
let cuenta: typeof usuario.$inferSelect;

beforeAll(async () => {
  e = await nuevoEscenario();
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Referencias');
  hoja.addRow(COLUMNAS_HISTORICO.map((c) => c.encabezado));
  const fila: Record<string, Celda> = { codigo: 'HIST-001', nombre_producto: 'Motor antiguo', tipo_producto: 'Repuesto', fecha_solicitud: '10/01/2025' };
  hoja.addRow(COLUMNAS_HISTORICO.map((c) => fila[c.clave] ?? null));
  const lectura = await leerLibro(Buffer.from(await libro.xlsx.writeBuffer()));
  await aplicarImportacion(e.db, await planificarImportacion(e.db, lectura.filas, AHORA), { archivo: 'historico.xlsx', ahora: AHORA });
  [cuenta] = (await e.db.select().from(usuario).where(eq(usuario.email, CORREO_HISTORICO))) as [typeof usuario.$inferSelect];
});
afterAll(async () => {
  await e.c.cerrar();
});

async function rechazo(p: Promise<unknown>): Promise<ErrorAccion> {
  try {
    await p;
  } catch (err) {
    if (err instanceof ErrorAccion) return err;
    throw err;
  }
  throw new Error('la accion se permitio y debia rechazarse');
}

describe('la cuenta del historico no se toca', () => {
  const intentos: Array<[string, () => Promise<unknown>]> = [
    ['eliminar', () => eliminarCuenta(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id })],
    ['desactivar', () => desactivarUsuario(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id })],
    ['reactivar', () => reactivarUsuario(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id })],
    ['cambiar el rol', () => cambiarRol(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id, rol: 'admin' })],
    ['mover de organizacion', () => cambiarOrganizacion(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id, organizacionId: e.orgInterna })],
    ['editar', () => editarUsuario(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id, nombre: 'Otro nombre', area: 'Mantenimiento' })],
    ['restablecer la contrasena', () => restablecerClave(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id })],
    ['ver la clave', () => verClaveEntrega(e.ctx(e.admin, AHORA), { usuarioId: cuenta.id })],
  ];

  it.each(intentos)('el administrador no puede %s', async (_nombre, intento) => {
    const err = await rechazo(intento());
    expect(err.codigo).toBe('VALIDACION');
    expect(err.message).toContain('Histórico importado');
  });

  it('tampoco se borra borrando su organizacion', async () => {
    expect((await rechazo(eliminarOrganizacion(e.ctx(e.admin, AHORA), { organizacionId: cuenta.organizacionId }))).codigo).toBe('VALIDACION');
  });

  it('despues de todos los intentos la cuenta sigue igual y el historico sigue fuera del Resumen', async () => {
    const [ahora] = await e.db.select().from(usuario).where(eq(usuario.id, cuenta.id));
    expect(ahora).toMatchObject({ email: CORREO_HISTORICO, nombre: cuenta.nombre, rol: 'lector', activo: false, organizacionId: cuenta.organizacionId, eliminadoEn: null });
    expect((await tableroDe(e.db, e.admin, AHORA)).resumen.total).toBe(0);
  });

  it('nadie puede crear una cuenta con el usuario reservado del historico, ni siquiera antes de la primera carga', async () => {
    const limpio = await nuevoEscenario();
    try {
      const err = await rechazo(
        crearCuenta(limpio.ctx(limpio.admin, AHORA), { nombre: 'Persona', usuario: 'historico-importado', organizacionId: limpio.orgInterna, rol: 'lector' }),
      );
      expect(err.codigo).toBe('VALIDACION');
      expect(err.message).toContain('reservado');
    } finally {
      await limpio.c.cerrar();
    }
  });

  it('una cuenta normal se sigue gestionando igual', async () => {
    await expect(eliminarCuenta(e.ctx(e.admin, AHORA), { usuarioId: e.lector.usuarioId })).resolves.toMatchObject({ ok: true });
  });
});
