/**
 * Catalogo de campos de la ficha (SPEC 6.1 punto 2, SPEC 7). Es DATO declarativo: cambiar una
 * regla de campo es tocar este archivo, no migrar la base (R-06). La tabla de pruebas
 * `tests/fixtures/matriz-spec7.json` transcribe la matriz del SPEC de forma independiente y
 * `tests/unit/campos.test.ts` verifica que ambas coincidan. La reunion con el area (2026-10-29) cambio
 * varias reglas: la matriz las recoge y los comentarios de cada campo dicen por que.
 *
 * Dominio PURO: no importa de `db`, `server` ni Next.
 */

import { CLAVE_PREGUNTAS, ESTADOS_PREGUNTAS } from './preguntas';

export const TIPOS_PRODUCTO = ['INSUMO', 'REPUESTO', 'EQUIPO', 'ACCESORIO', 'MONTURA'] as const;
export type TipoProducto = (typeof TIPOS_PRODUCTO)[number];

export const ETIQUETA_TIPO: Record<TipoProducto, string> = {
  INSUMO: 'Insumo',
  REPUESTO: 'Repuesto',
  EQUIPO: 'Equipo/Máquina',
  ACCESORIO: 'Accesorio',
  MONTURA: 'Montura',
};

export const SECCIONES = ['producto', 'detalle', 'especificaciones'] as const;
export type Seccion = (typeof SECCIONES)[number];

export const ETIQUETA_SECCION: Record<Seccion, string> = {
  producto: 'Producto',
  detalle: 'Detalle',
  especificaciones: 'Especificaciones',
};

/** C = cliente (escriben solicitante/admin) · A = aduana (escriben aduana/admin) · S = sistema. */
export type Grupo = 'C' | 'A' | 'S';

/** O = obligatorio para verde · P = opcional (visible) · - = oculto. */
export type Obligatoriedad = 'O' | 'P' | '-';

export type TipoDato =
  | 'codigo'
  | 'texto'
  | 'texto_largo'
  | 'lista'
  | 'tipo_producto'
  | 'area'
  | 'pais'
  | 'marca'
  | 'proveedor'
  | 'valor_unitario'
  | 'cantidad'
  | 'fecha'
  | 'fecha_fabricacion'
  | 'partida'
  | 'clasificador'
  | 'si_no'
  | 'respuesta'
  | 'calculado'
  | 'adjuntos';

export interface CampoDef {
  clave: string;
  etiqueta: string;
  seccion: Seccion;
  /** Subbloque "Complementos de la aduana" (D-08): se pinta en la zona de la aduana, no en la seccion. */
  subbloque: 'complementos_aduana' | null;
  grupo: Grupo;
  /** Numero de fila en la matriz del SPEC 7 (30 en adelante: campos de la reunion con el area). */
  fila: number;
  /** F = respaldado por fuente · S = supuesto o decision del arquitecto. */
  confianza: 'F' | 'S';
  tipoDato: TipoDato;
  reglas: Record<TipoProducto, Obligatoriedad>;
  /** Maximo de caracteres para campos de texto. */
  maximo?: number;
  /** Catalogo administrable que alimenta la lista (se valida en el servidor). */
  catalogo?: 'unidad_medida' | 'aspecto_fisico' | 'area';
  /** Admite la marca «No aplica» (`{ no_aplica: true }`), que cuenta como diligenciado. Es el texto de la casilla. */
  noAplica?: string;
  /** Opciones fijas de una lista (sin catalogo administrable). Se valida en el servidor. */
  opciones?: readonly string[];
  /** Solo se pide si otro campo tiene ese valor (o uno de estos): el contenido, solo si el empaque es bidon o paquete. */
  soloSi?: { clave: string; valor: unknown };
  ayuda: string;
  ayudaPorTipo?: Partial<Record<TipoProducto, string>>;
  /** Se puede escribir con `guardarCampo`. Los calculados y las fotos tienen su propia via. */
  escribible: boolean;
}

/** Reglas por tipo. La montura sigue al accesorio salvo que se diga otra cosa (reunion con el area). */
const r = (
  insumo: Obligatoriedad,
  repuesto: Obligatoriedad,
  equipo: Obligatoriedad,
  accesorio: Obligatoriedad,
  montura: Obligatoriedad = accesorio,
): Record<TipoProducto, Obligatoriedad> => ({ INSUMO: insumo, REPUESTO: repuesto, EQUIPO: equipo, ACCESORIO: accesorio, MONTURA: montura });

const TODOS_O = r('O', 'O', 'O', 'O');
const TODOS_P = r('P', 'P', 'P', 'P');
const NINGUNO = r('-', '-', '-', '-');

export const TEXTO_NO_APLICA = 'No aplica';

/** Respuestas de «Reembolsable» (reunion 2026-11-09). */
export const REEMBOLSABLE = ['Sí', 'No', 'No aplica'] as const;

/** Tipos de empaque (reunion 2026-11): siempre hay uno; si no viene en empaque, es «Unidad». */
export const EMPAQUES = ['Bidón', 'Paquete', 'Unidad'] as const;
/** Con estos empaques se pide ademas «por cuanto» viene (litros/kilos por bidon, unidades por paquete). */
export const EMPAQUES_CON_CONTENIDO: readonly string[] = ['Bidón', 'Paquete'];

/** Opciones de la lista «Arancel» y «IVA» que la aduana elige despues de la partida (reunion 2026-11-10). */
export const ARANCELES = ['0%', '5%', '10%', '15%'] as const;
export const IVAS = ['0%', '19%'] as const;

function def(c: Omit<CampoDef, 'subbloque' | 'escribible' | 'ayuda'> & Partial<Pick<CampoDef, 'subbloque' | 'escribible' | 'ayuda'>>): CampoDef {
  return { subbloque: null, escribible: true, ayuda: '', ...c };
}

/**
 * En el orden de la pantalla. Reunion 2026-11-10: PRODUCTO es la identificacion y la compra (referencia, descripcion segun
 * factura, tipo, area, pais, unidad, proveedor, reembolsable); DETALLE es lo que se sabe del producto (nombre comercial, uso,
 * maquina de destino, funcion de la maquina, fabricante, y lo demas de siempre). ESPECIFICACIONES no cambia, salvo que la
 * aduana agrega Arancel e IVA despues de la partida.
 */
export const CAMPOS: readonly CampoDef[] = [
  // ---- Producto
  def({
    clave: 'codigo', etiqueta: 'Código de referencia', seccion: 'producto', grupo: 'C', fila: 1, confianza: 'F',
    tipoDato: 'codigo', reglas: TODOS_O, maximo: 80, escribible: false,
    ayuda: 'Ej.: 1GA0612A00',
  }),
  // Reunion 2026-11-09: la etiqueta de `nombre_producto` es «Descripción según factura» (titulo de la referencia en toda la
  // app) y la de `descripcion_factura` es «Nombre comercial». Las claves guardadas no cambian.
  def({
    clave: 'nombre_producto', etiqueta: 'Descripción según factura', seccion: 'producto', grupo: 'C', fila: 2, confianza: 'F',
    tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 500, ayuda: 'Ej.: FILTRO ABSOLUTO -AIRE NUEVO',
  }),
  def({
    clave: 'tipo_producto', etiqueta: 'Tipo de producto', seccion: 'producto', grupo: 'C', fila: 5, confianza: 'F',
    tipoDato: 'tipo_producto', reglas: TODOS_O,
  }),
  // Area duena de la referencia (catalogo `area`, lo crece el administrador): sus cuentas la ven en «Para mí» y reciben las solicitudes de
  // la aduana. No se deriva del tipo. Obligatoria: se elige al crear y cuenta en «faltan» si queda vacia.
  def({
    clave: 'area_responsable', etiqueta: 'Área responsable', seccion: 'producto', grupo: 'C', fila: 33, confianza: 'F',
    tipoDato: 'area', catalogo: 'area', reglas: TODOS_O,
    ayuda: 'El área a la que le pertenece la referencia. Sus personas la verán en «Para mí».',
  }),
  def({
    clave: 'pais_origen', etiqueta: 'País de origen', seccion: 'producto', grupo: 'C', fila: 13, confianza: 'F',
    tipoDato: 'pais', reglas: TODOS_O, ayuda: 'Ej.: Francia',
  }),
  def({
    clave: 'unidad_medida', etiqueta: 'Unidad de medida según factura', seccion: 'producto', grupo: 'C', fila: 9, confianza: 'F',
    tipoDato: 'lista', catalogo: 'unidad_medida', reglas: TODOS_O, maximo: 100,
    ayuda: 'Ej.: Kilogramos, Unidades, Paquete',
  }),
  // Texto, o `{ mismo_fabricante: true }` (casilla «El proveedor es el mismo fabricante»): vinculado, no copiado.
  def({
    clave: 'proveedor', etiqueta: 'Proveedor', seccion: 'producto', grupo: 'C', fila: 15, confianza: 'F',
    tipoDato: 'proveedor', reglas: TODOS_O, maximo: 200, ayuda: 'Ej.: Essilor International',
  }),
  // Reunion 2026-11-09: si la compra se reembolsa. Lista fija, obligatoria en todos los tipos; «No aplica» es una
  // respuesta valida (cuenta como diligenciado).
  def({
    clave: 'reembolsable', etiqueta: 'Reembolsable', seccion: 'producto', grupo: 'C', fila: 35, confianza: 'S',
    tipoDato: 'lista', opciones: REEMBOLSABLE, reglas: TODOS_O, maximo: 100,
    ayuda: 'Elige Sí, No o No aplica.',
  }),
  // Reunion con la aduana (2026-12-03): las referencias se perdian entre importaciones. El area la sabe desde el inicio y la escribe
  // aqui: es el asunto (subject) del pre-alerta, texto libre. Opcional: no cambia el color de ninguna seccion.
  def({
    clave: 'numero_importacion', etiqueta: 'Número de importación', seccion: 'producto', grupo: 'C', fila: 38, confianza: 'F',
    tipoDato: 'texto', reglas: TODOS_P, maximo: 200,
    ayuda: 'Escribe el asunto (subject) del pre-alerta de la importación a la que corresponde.',
  }),
  def({
    clave: 'fecha_solicitud', etiqueta: 'Fecha de solicitud', seccion: 'producto', grupo: 'S', fila: 3, confianza: 'F',
    tipoDato: 'fecha', reglas: TODOS_P,
  }),
  def({
    clave: 'dias_gestion', etiqueta: 'Días en gestión', seccion: 'producto', grupo: 'S', fila: 4, confianza: 'F',
    tipoDato: 'calculado', reglas: TODOS_P, escribible: false,
  }),
  // ---- Detalle
  def({
    clave: 'descripcion_factura', etiqueta: 'Nombre comercial', seccion: 'detalle', grupo: 'C', fila: 6,
    confianza: 'F', tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 500, ayuda: 'Ej.: NSR E1',
  }),
  // Uso y funcion especifica del producto: obligatorio en todos los tipos (reunion con el area).
  def({
    clave: 'uso', etiqueta: 'Uso/Función específica del producto', seccion: 'detalle', grupo: 'C', fila: 7, confianza: 'F',
    tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 2000,
    ayuda: 'Ej.: preparación de las superficies del lente oftálmico para la aplicación de recubrimientos',
    ayudaPorTipo: {
      REPUESTO: 'Ej.: aspirado de polvo',
      ACCESORIO: 'Ej.: sujetar plantilla de marcado',
      EQUIPO: 'Ej.: aspirado de polvo',
      MONTURA: 'Ej.: montura oftálmica para exhibir en tienda',
    },
  }),
  // Obligatoria donde aplica hoy (repuesto y accesorio); a la montura no le aplica.
  def({
    clave: 'maquina_destino', etiqueta: 'Máquina de destino', seccion: 'detalle', grupo: 'C', fila: 17,
    confianza: 'S', tipoDato: 'texto_largo', reglas: r('-', 'O', '-', 'O', '-'), maximo: 500,
    ayuda: 'Ej.: Aspiradora MEI',
  }),
  def({
    clave: 'funciones', etiqueta: 'Función de la máquina', seccion: 'detalle', grupo: 'C', fila: 8, confianza: 'F',
    tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 2000,
    ayuda: 'Ej.: Sujetar, fijar el eje Z',
  }),
  def({
    clave: 'fabricante', etiqueta: 'Fabricante', seccion: 'detalle', grupo: 'C', fila: 14, confianza: 'F',
    tipoDato: 'texto', reglas: TODOS_O, maximo: 200, ayuda: 'Ej.: NAGA',
  }),
  def({
    clave: 'materia_constitutiva', etiqueta: 'Materia constitutiva', seccion: 'detalle', grupo: 'C',
    fila: 10, confianza: 'S', tipoDato: 'texto_largo', reglas: r('O', 'O', 'P', 'O'), maximo: 2000,
    ayuda: 'Ej.: Tensioactivos aniónicos (3 %), Alcohol etoxilado (85 %), Agua',
  }),
  def({
    clave: 'aspecto_fisico', etiqueta: 'Aspecto físico', seccion: 'detalle', grupo: 'C', fila: 11, confianza: 'F',
    tipoDato: 'lista', catalogo: 'aspecto_fisico', reglas: TODOS_O, maximo: 100, noAplica: TEXTO_NO_APLICA,
  }),
  def({
    clave: 'marca', etiqueta: 'Marca', seccion: 'detalle', grupo: 'C', fila: 12, confianza: 'F', tipoDato: 'marca',
    reglas: TODOS_O, maximo: 200, ayuda: 'Ej.: NAGA',
  }),
  def({
    clave: 'tipo_empaque', etiqueta: 'Tipo de empaque', seccion: 'detalle', grupo: 'C', fila: 16, confianza: 'F',
    tipoDato: 'lista', opciones: EMPAQUES, reglas: TODOS_O, maximo: 100,
    ayuda: 'Siempre aplica: si no viene en bidón ni en paquete, elige «Unidad».',
  }),
  // «Por cuanto»: aparece solo con bidon o paquete. Ej.: 20 litros, 10 kilos, 10 unidades.
  def({
    clave: 'cantidad_empaque', etiqueta: 'Contenido por empaque', seccion: 'detalle', grupo: 'C', fila: 34, confianza: 'F',
    tipoDato: 'texto', reglas: TODOS_O, maximo: 60, soloSi: { clave: 'tipo_empaque', valor: EMPAQUES_CON_CONTENIDO.join('|') },
    ayuda: 'Bidón: litros o kilos por bidón (ej.: 20 litros). Paquete: unidades por paquete (ej.: 10 unidades).',
  }),
  // Solo para equipos/instrumentos y «si aplica» (reunion 2026-11): opcional, con calendario.
  def({
    clave: 'fecha_fabricacion', etiqueta: 'Fecha de fabricación', seccion: 'detalle', grupo: 'C', fila: 20,
    confianza: 'F', tipoDato: 'fecha_fabricacion', reglas: r('-', '-', 'P', '-'),
    ayuda: 'Si aplica (instrumentos y equipos de medición). Elige la fecha en el calendario.',
  }),
  // ---- Especificaciones
  // Lo sabe el agente aduanero al clasificar (reunion 2026-11); si requiere RIM, Comercio Exterior sigue por fuera.
  def({
    clave: 'requiere_rim', etiqueta: '¿Requiere registro de importación (RIM)?', seccion: 'especificaciones', grupo: 'A',
    fila: 30, confianza: 'F', tipoDato: 'si_no', reglas: TODOS_O,
    ayuda: 'Lo responde la aduana al clasificar. Si es Sí, Comercio Exterior gestiona el registro por fuera de la plataforma.',
  }),
  def({
    clave: 'adjuntos', etiqueta: 'Foto', seccion: 'especificaciones', grupo: 'C', fila: 21, confianza: 'F',
    tipoDato: 'adjuntos', reglas: TODOS_P, escribible: false,
  }),
  def({
    clave: 'partida_arancelaria', etiqueta: 'Partida arancelaria', seccion: 'especificaciones', grupo: 'A', fila: 23,
    confianza: 'F', tipoDato: 'partida', reglas: TODOS_O, ayuda: 'Ej.: 8501.31.20.00',
  }),
  // Reunion 2026-11-10: despues de la partida, la aduana elige el arancel y el IVA de la lista.
  def({
    clave: 'arancel', etiqueta: 'Arancel', seccion: 'especificaciones', grupo: 'A', fila: 36, confianza: 'F',
    tipoDato: 'lista', opciones: ARANCELES, reglas: TODOS_O, maximo: 10,
    ayuda: 'Porcentaje de arancel de la partida: 0 %, 5 %, 10 % o 15 %.',
  }),
  def({
    clave: 'iva', etiqueta: 'IVA', seccion: 'especificaciones', grupo: 'A', fila: 37, confianza: 'F',
    tipoDato: 'lista', opciones: IVAS, reglas: TODOS_O, maximo: 10,
    ayuda: 'IVA de la partida: 0 % o 19 %.',
  }),
  // Lo que a la aduana le falta saber del producto. Si escribe una solicitud, el area la contesta en `respuesta_area`;
  // si no le falta nada, marca «No es necesario por ahora / no aplica».
  def({
    clave: 'descripciones_minimas', etiqueta: 'Descripciones mínimas adicionales', seccion: 'especificaciones', grupo: 'A',
    fila: 24, confianza: 'F', tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 5000,
    noAplica: 'No es necesario por ahora / no aplica',
    ayuda: 'Ej.: ¿El motor es de corriente alterna (AC) o continua (DC)? ¿Cuál es su amperaje?',
  }),
  def({
    clave: 'informacion_adicional', etiqueta: 'Información adicional', seccion: 'especificaciones', grupo: 'C', fila: 22,
    confianza: 'F', tipoDato: 'texto_largo', reglas: TODOS_P, maximo: 2000,
    ayuda: 'Información relevante que el área quiera añadir.',
  }),
  // Reunion con el area (2026-12-03): las preguntas que otra area debe contestar. NO es un dato del producto sino el estado de ese
  // pedido (Pendientes -> Resueltas -> Aprobadas, ver `preguntas.ts`); lo cambian los botones del final de la seccion, no un cuadro de
  // texto. Opcional: solo tiñe el semáforo cuando hay preguntas sin aprobar.
  def({
    clave: CLAVE_PREGUNTAS, etiqueta: 'Preguntas de Especificaciones', seccion: 'especificaciones', grupo: 'C', fila: 39, confianza: 'F',
    tipoDato: 'lista', opciones: ESTADOS_PREGUNTAS, reglas: TODOS_P, maximo: 20,
    ayuda: 'Pendientes: se dejaron preguntas para otra área. Resueltas: ya las contestó. Aprobadas: la supervisora las revisó.',
  }),
  def({
    clave: 'restricciones', etiqueta: 'Restricciones', seccion: 'especificaciones', grupo: 'A', fila: 25, confianza: 'F',
    tipoDato: 'texto_largo', reglas: TODOS_O, maximo: 5000, noAplica: TEXTO_NO_APLICA,
  }),
  def({
    clave: 'clasificacion_finalizada', etiqueta: 'Clasificación finalizada', seccion: 'especificaciones', grupo: 'A',
    fila: 29, confianza: 'F', tipoDato: 'si_no', reglas: TODOS_O,
  }),
  // ---- Complementos de la aduana (D-08): se pintan en la zona de la aduana.
  def({
    clave: 'observaciones_aduana', etiqueta: 'Observaciones de la aduana', seccion: 'especificaciones',
    subbloque: 'complementos_aduana', grupo: 'A', fila: 26, confianza: 'F', tipoDato: 'texto_largo', reglas: TODOS_O,
    maximo: 2000, noAplica: TEXTO_NO_APLICA,
  }),
  // Respuesta del area a la solicitud de la aduana: se exige solo mientras haya una solicitud sin contestar (regla
  // propia en `completitud.ts`, no por `reglas`); por eso es `P` y no entra al contador del area.
  def({
    clave: 'respuesta_area', etiqueta: 'Respuesta del área', seccion: 'especificaciones', subbloque: 'complementos_aduana',
    grupo: 'C', fila: 32, confianza: 'F', tipoDato: 'respuesta', reglas: TODOS_P, maximo: 5000,
  }),
];

/**
 * Campos RETIRADOS (reunion con el area): no se muestran, no se escriben ni cuentan, pero su historial es inmutable y
 * se sigue leyendo con su etiqueta. No van en `CAMPOS`.
 */
export const CAMPOS_RETIRADOS: readonly CampoDef[] = [
  // La cantidad del RIM se gestiona por fuera de la plataforma (reunion 2026-11).
  def({
    clave: 'cantidad_rim', etiqueta: 'Cantidad', seccion: 'especificaciones', grupo: 'C', fila: 31, confianza: 'F',
    tipoDato: 'cantidad', reglas: NINGUNO, escribible: false,
  }),
  def({
    clave: 'valor_unitario', etiqueta: 'Valor unitario (USD)', seccion: 'especificaciones', grupo: 'C', fila: 18,
    confianza: 'F', tipoDato: 'valor_unitario', reglas: NINGUNO, escribible: false,
  }),
  def({
    clave: 'cantidad_a_radicar', etiqueta: 'Cantidad a radicar', seccion: 'especificaciones', grupo: 'C',
    fila: 19, confianza: 'F', tipoDato: 'cantidad', reglas: NINGUNO, escribible: false,
  }),
  def({
    clave: 'primer_clasificador', etiqueta: 'Primer clasificador', seccion: 'especificaciones',
    subbloque: 'complementos_aduana', grupo: 'A', fila: 27, confianza: 'S', tipoDato: 'clasificador', reglas: NINGUNO,
    escribible: false,
  }),
  def({
    clave: 'segundo_clasificador', etiqueta: 'Segundo clasificador', seccion: 'especificaciones',
    subbloque: 'complementos_aduana', grupo: 'A', fila: 28, confianza: 'S', tipoDato: 'clasificador', reglas: NINGUNO,
    escribible: false,
  }),
];

const POR_CLAVE = new Map([...CAMPOS, ...CAMPOS_RETIRADOS].map((c) => [c.clave, c]));

export function getCampo(clave: string): CampoDef | undefined {
  return POR_CLAVE.get(clave);
}

export function esVisible(campo: CampoDef, tipo: TipoProducto): boolean {
  return campo.reglas[tipo] !== '-';
}

/** El campo se pide en esta ficha: visible para el tipo y, si depende de otro, con el valor que lo activa. */
export function aplicaEnFicha(campo: CampoDef, tipo: TipoProducto, valores: Record<string, unknown>): boolean {
  if (!esVisible(campo, tipo)) return false;
  if (!campo.soloSi) return true;
  const actual = valores[campo.soloSi.clave];
  const validos = typeof campo.soloSi.valor === 'string' ? campo.soloSi.valor.split('|') : [campo.soloSi.valor];
  return validos.includes(actual as string);
}

export function obligatoriedadPara(campo: CampoDef, tipo: TipoProducto): Obligatoriedad {
  return campo.reglas[tipo];
}

export function ayudaPara(campo: CampoDef, tipo: TipoProducto): string {
  return campo.ayudaPorTipo?.[tipo] ?? campo.ayuda;
}

/** Campos visibles para un tipo, en el orden de la pantalla. */
export function camposPantalla(tipo: TipoProducto): CampoDef[] {
  return CAMPOS.filter((c) => esVisible(c, tipo));
}

/**
 * Los `O` del grupo cliente: lo que el area debe llenar para ver la seccion en verde (D-26). Con `valores`, solo los
 * que aplican en esa ficha (el contenido por empaque cuenta solo con bidon o paquete).
 */
export function camposObligatoriosCliente(tipo: TipoProducto, seccion?: Seccion, valores?: Record<string, unknown>): CampoDef[] {
  return CAMPOS.filter(
    (c) =>
      c.grupo === 'C' &&
      c.reglas[tipo] === 'O' &&
      c.tipoDato !== 'calculado' &&
      c.tipoDato !== 'adjuntos' &&
      (seccion === undefined || c.seccion === seccion) &&
      (valores === undefined || aplicaEnFicha(c, tipo, valores)),
  );
}

/**
 * Los `O` del grupo aduana: se cuentan aparte (contador "De la aduana"). Partida, descripciones minimas adicionales,
 * restricciones, observaciones y clasificacion finalizada.
 */
export function camposObligatoriosAduana(tipo: TipoProducto): CampoDef[] {
  return CAMPOS.filter((c) => c.grupo === 'A' && c.reglas[tipo] === 'O');
}

/** Columnas promovidas de `referencia` que `aplicarEscritura` mantiene (6.4). */
export const COLUMNA_PROMOVIDA: Readonly<Record<string, 'codigo' | 'nombre_producto' | 'tipo_producto' | 'partida' | 'fecha_solicitud'>> = {
  codigo: 'codigo',
  nombre_producto: 'nombre_producto',
  tipo_producto: 'tipo_producto',
  partida_arancelaria: 'partida',
  fecha_solicitud: 'fecha_solicitud',
};
