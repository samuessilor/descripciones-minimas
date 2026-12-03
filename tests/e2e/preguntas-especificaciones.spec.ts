/**
 * E2E de la reunion del 2026-12-03 (Especificaciones): las preguntas que otra area debe contestar. El area las deja «Pendientes», la
 * seccion se ve amarilla, otra cuenta del area las marca «Resueltas» (sigue amarilla) y solo la supervisora o el administrador las
 * «Aprueban», y entonces la seccion queda verde.
 */
import { expect as esperar, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { abrirSeccion, contextoAutenticado, vigilarErrores } from './ayudas';

const expect = esperar.configure({ timeout: 60_000 });
test.describe.configure({ mode: 'serial', timeout: 300_000 });
test.use({ navigationTimeout: 120_000, actionTimeout: 60_000 });

const SUFIJO = Date.now().toString(36).toUpperCase();

let area: { contexto: BrowserContext; page: Page };
let supervisora: { contexto: BrowserContext; page: Page };
let aduana: { contexto: BrowserContext; page: Page };
let id = '';

test.beforeAll(async ({ browser, request, baseURL }) => {
  const r = await request.post('/api/dev/reset?ejemplos=0', { maxRetries: 3 });
  expect(r.ok(), 'POST /api/dev/reset (solo desarrollo)').toBe(true);
  area = await contextoAutenticado(browser as Browser, request, 'solicitante@desarrollo.invalid');
  supervisora = await contextoAutenticado(browser as Browser, request, 'supervisor@desarrollo.invalid');
  aduana = await contextoAutenticado(browser as Browser, request, 'aduana-a@desarrollo.invalid');
  const p = await request.post('/api/dev/aduana-preparar', { headers: { origin: baseURL as string }, data: { codigo: `TEST-PRG-${SUFIJO}` }, maxRetries: 3 });
  expect(p.ok(), await p.text()).toBe(true);
  id = ((await p.json()) as { id: string }).id;
});
test.afterAll(async () => {
  for (const c of [area, supervisora, aduana]) await c?.contexto.close();
});

const seccion = (p: Page) => p.locator('#especificaciones');
const bloque = (p: Page) => p.locator('[data-campo="preguntas_estado"]');

async function abrir(p: Page) {
  await p.goto(`/referencias/${id}`);
  await p.locator('[data-barra-ficha]').waitFor({ state: 'visible', timeout: 60_000 });
  await abrirSeccion(p, 'especificaciones');
}

test('el area deja las preguntas pendientes y Especificaciones se ve amarilla', async () => {
  const errores = vigilarErrores(area.page);
  await abrir(area.page);
  await expect(seccion(area.page)).toContainText('Completa');
  await expect(bloque(area.page)).toHaveAttribute('data-estado-preguntas', 'ninguno');
  await area.page.getByRole('button', { name: 'Dejar preguntas pendientes' }).click();
  await expect(bloque(area.page)).toHaveAttribute('data-estado-preguntas', 'Pendientes');
  await expect(seccion(area.page)).toContainText('Preguntas pendientes');
  await expect(seccion(area.page)).not.toContainText('Completa');
  expect(errores.filter((e) => !e.includes('/api/dev/'))).toEqual([]);
});

test('el area las marca resueltas; sigue amarilla y quien las contesta no puede aprobar', async () => {
  await abrir(supervisora.page); // la supervisora aun no aprueba: primero las contesta el area
  await abrir(area.page);
  await area.page.getByRole('button', { name: 'Preguntas resueltas', exact: true }).click();
  await expect(bloque(area.page)).toHaveAttribute('data-estado-preguntas', 'Resueltas');
  await expect(seccion(area.page)).toContainText('Preguntas resueltas: falta aprobar');
  await expect(area.page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0);
});

test('la agencia de aduana ve el estado pero no tiene botones', async () => {
  const p = aduana.page;
  await p.goto(`/aduana-dev/${id}`);
  await expect(p.getByRole('heading', { name: 'Zona de la aduana' })).toBeVisible({ timeout: 60_000 });
  await expect(p.getByRole('button', { name: /Dejar preguntas pendientes|Aprobar|Preguntas resueltas/ })).toHaveCount(0);
});

test('la supervisora aprueba y la seccion queda verde', async () => {
  await abrir(supervisora.page);
  await expect(bloque(supervisora.page)).toHaveAttribute('data-estado-preguntas', 'Resueltas');
  await supervisora.page.getByRole('button', { name: 'Aprobar', exact: true }).click();
  await expect(bloque(supervisora.page)).toHaveAttribute('data-estado-preguntas', 'Aprobadas');
  await expect(seccion(supervisora.page)).toContainText('Completa');
  await expect(seccion(supervisora.page)).not.toContainText('Preguntas resueltas');
});
