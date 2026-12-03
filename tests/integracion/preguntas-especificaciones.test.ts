/**
 * Reunion 2026-12-03 (Especificaciones): quien deja preguntas para otra area las marca «Pendientes»; el area que contesta las marca
 * «Resueltas»; la supervisora (o el administrador) las «Aprueba» y recien ahi la seccion queda verde. Mientras tanto sigue amarilla.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { guardarCampo } from '@/server/acciones/guardar-campo';
import { asignarAAduana, crearSupervisora, nuevaFicha, nuevoEscenario, rechazaCon, versionDe, type Escenario } from './ayudas';
import { vistaFicha } from '@/server/politicas/referencias';

const AHORA = new Date('2026-12-03T20:00:00Z');
let e: Escenario;
let supervisora: Awaited<ReturnType<typeof crearSupervisora>>;

beforeAll(async () => {
  e = await nuevoEscenario();
  supervisora = await crearSupervisora(e);
});
afterAll(async () => {
  await e.c.cerrar();
});

async function poner(actor: typeof e.edward, id: string, valor: unknown) {
  return guardarCampo(e.ctx(actor, AHORA), { referenciaId: id, campo: 'preguntas_estado', valor, versionEsperada: await versionDe(e.db, id, 'preguntas_estado') });
}

describe('preguntas de Especificaciones', () => {
  it('el flujo completo: pendientes (area) -> resueltas (otra area) -> aprobadas (supervisora)', async () => {
    const f = await nuevaFicha(e);
    expect(await poner(e.edward, f, 'Pendientes')).toMatchObject({ escrito: true, valor: 'Pendientes' });
    // Otra cuenta del area contesta: reemplaza un valor ajeno SIN pedir motivo (es un estado, no un texto).
    expect(await poner(e.charles, f, 'Resueltas')).toMatchObject({ escrito: true, valor: 'Resueltas' });
    expect(await poner(supervisora, f, 'Aprobadas')).toMatchObject({ escrito: true, valor: 'Aprobadas' });
  });

  it('solo la supervisora o el administrador aprueban, y solo lo que ya esta resuelto', async () => {
    const f = await nuevaFicha(e);
    await poner(e.edward, f, 'Pendientes');
    await rechazaCon(poner(supervisora, f, 'Aprobadas'), /resuel/i); // aun no estan resueltas
    await poner(e.charles, f, 'Resueltas');
    await rechazaCon(poner(e.edward, f, 'Aprobadas'), /aprueban/i); // un solicitante no aprueba
    await poner(e.admin, f, 'Aprobadas');
  });

  it('no se puede resolver lo que no esta pendiente', async () => {
    const f = await nuevaFicha(e);
    await rechazaCon(poner(e.edward, f, 'Resueltas'), /pendiente/i);
  });

  it('quien dejo las preguntas puede quitarlas si fue un error, y la supervisora puede devolverlas a pendientes', async () => {
    const f = await nuevaFicha(e);
    await poner(e.edward, f, 'Pendientes');
    expect(await poner(e.edward, f, null)).toMatchObject({ escrito: true, valor: null });
    await poner(e.edward, f, 'Pendientes');
    await poner(e.charles, f, 'Resueltas');
    expect(await poner(supervisora, f, 'Pendientes')).toMatchObject({ valor: 'Pendientes' });
  });

  it('una referencia aprobada puede volver a tener preguntas', async () => {
    const f = await nuevaFicha(e);
    await poner(e.edward, f, 'Pendientes');
    await poner(e.charles, f, 'Resueltas');
    await poner(supervisora, f, 'Aprobadas');
    expect(await poner(e.edward, f, 'Pendientes')).toMatchObject({ valor: 'Pendientes' });
  });

  it('solo valen los tres estados, y la agencia ni el lector escriben', async () => {
    const f = await nuevaFicha(e);
    await rechazaCon(poner(e.edward, f, 'Cualquiera'), /opci/i);
    await asignarAAduana(e, f, e.brian);
    await rechazaCon(poner(e.brian, f, 'Pendientes'), /permiso/i);
    await rechazaCon(poner(e.lector, f, 'Pendientes'), /permiso/i);
  });

  it('la ficha lo muestra en el semaforo de Especificaciones y la deja sin cerrar limpia', async () => {
    const f = await nuevaFicha(e);
    await poner(e.edward, f, 'Pendientes');
    const vista = await vistaFicha(e.db, e.admin, f, new Date());
    expect(vista.completitud.secciones.especificaciones).toMatchObject({ estado: 'amarillo', texto: 'Preguntas pendientes' });
    expect(vista.completitud.secciones.especificaciones.faltantes).toContain('preguntas_estado');
  });
});
