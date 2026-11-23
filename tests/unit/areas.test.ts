import { describe, expect, it } from 'vitest';
import { AREAS, esArea, nombreDeArea, nombreLimpioDeArea, normalizarArea } from '@/dominio/areas';
import { getCampo } from '@/dominio/campos';
import { normalizarValor } from '@/dominio/valores';

describe('areas (P4, C2): catalogo que crece', () => {
  it('las cuatro de origen, en ese orden', () => {
    expect(AREAS).toEqual(['Consumibles', 'Mantenimiento', 'Instrumentos', 'Marketing']);
    expect(esArea('Mantenimiento')).toBe(true);
    expect(esArea('Insumos')).toBe(true); // la forma vale; que exista en el catalogo lo comprueba el servidor
    expect(esArea('')).toBe(false);
    expect(esArea(null)).toBe(false);
    expect(nombreDeArea('Marketing')).toBe('Área Marketing');
  });

  it('el nombre de un area nueva se limpia: sin «Área », con mayuscula inicial, de 2 a 40 letras', () => {
    expect(nombreLimpioDeArea('  insumos ')).toBe('Insumos');
    expect(nombreLimpioDeArea('Área planeación   insumos')).toBe('Planeación insumos');
    expect(nombreLimpioDeArea('area Insumos')).toBe('Insumos');
    expect(nombreLimpioDeArea('a')).toBeNull();
    expect(nombreLimpioDeArea('   ')).toBeNull();
    expect(nombreLimpioDeArea('x'.repeat(41))).toBeNull();
  });

  it('el texto libre se lleva a la lista dada (sin tildes ni mayusculas); lo desconocido no es area', () => {
    expect(normalizarArea('  MANTENIMIENTO ')).toBe('Mantenimiento');
    expect(normalizarArea('instrumentos')).toBe('Instrumentos');
    expect(normalizarArea('Área Marketing')).toBe('Marketing');
    expect(normalizarArea('Insumos')).toBeNull();
    expect(normalizarArea('Insumos', [...AREAS, 'Insumos'])).toBe('Insumos');
    expect(normalizarArea('Logística')).toBeNull();
    expect(normalizarArea(null)).toBeNull();
  });

  it('el campo «Área responsable» es de Producto, del area y obligatorio; su lista es el catalogo', () => {
    const c = getCampo('area_responsable');
    expect(c).toMatchObject({ seccion: 'producto', grupo: 'C', tipoDato: 'area', catalogo: 'area', etiqueta: 'Área responsable' });
    const hoy = { hoy: '2026-10-29' };
    expect(normalizarValor('area_responsable', 'Consumibles', hoy)).toEqual({ ok: true, valor: 'Consumibles' });
    expect(normalizarValor('area_responsable', '', hoy)).toEqual({ ok: true, valor: null });
    expect(normalizarValor('area_responsable', { no_aplica: true }, hoy).ok).toBe(false);
  });
});
