import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ContenedorLectura, EncabezadoPagina } from '@/componentes/ui/pagina';
import { exigirActor } from '@/server/sesion';

export const metadata: Metadata = { title: 'Ayuda · Descripciones mínimas' };

function Paso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-borde-suave bg-superficie p-5 shadow-suave">
      <h2 className="mb-2 font-display text-lg font-extrabold text-tinta">{titulo}</h2>
      <div className="space-y-2 text-base text-tinta [&_li]:ml-5 [&_ul_li]:list-disc [&_ol_li]:list-decimal">{children}</div>
    </section>
  );
}

/** Manual básico: una pantalla, sin imágenes. Mismo contenido que `docs/MANUAL-BASICO.md`. */
export default async function Ayuda() {
  await exigirActor({ claveInicial: true });
  return (
    <ContenedorLectura>
      <EncabezadoPagina titulo="Ayuda" descripcion="Cómo se usa, paso a paso. Una referencia es una hoja de vida que se llena entre varias personas." />
      <div className="space-y-4" data-testid="ayuda">
        <Paso titulo="Cómo entro">
          <ul>
            <li>
              Entras con un <b>usuario</b> y una <b>contraseña</b> que te entrega el administrador (por ejemplo, el usuario <b>consumibles.essilorluxottica</b>). La cuenta es del área, no de una persona.
              No hay registro ni correo: si no tienes cuenta o olvidaste la contraseña, consulta con quien administra.
            </li>
            <li>
              Si quieres, puedes cambiar la contraseña en <b>Mi cuenta</b> (menú de arriba a la derecha); debe tener al menos 7 caracteres. Si es una cuenta
              de área que usan varias personas, avisen al cambiarla.
            </li>
            <li>La sesión se cierra sola tras 8 horas sin usarla. «Cerrar sesión» está en el mismo menú.</li>
          </ul>
        </Paso>
        <Paso titulo="1. Los dos colores">
          <ul>
            <li>
              <b>Verde</b>: completo o clasificado.
            </li>
            <li>
              <b>Amarillo</b>: falta algo, y siempre dice qué falta y de quién está pendiente.
            </li>
            <li>
              El recuadro de fondo amarillo muy pálido con la etiqueta <b>«Lo llena la aduana»</b> es lo que completa la agencia: partida, descripciones
              mínimas adicionales, restricciones y observaciones. Todo lo demás lo llena el área.
            </li>
          </ul>
        </Paso>
        <Paso titulo="2. Crear una referencia">
          <ol>
            <li>Pulsa «Nueva referencia».</li>
            <li>Escribe el código, la descripción según factura y el tipo (Insumo, Repuesto, Equipo/Máquina, Accesorio o Montura).</li>
            <li>
              Elige el <b>área responsable</b> (Consumibles, Mantenimiento, Instrumentos o Marketing): la referencia es de esa área, aunque la crees desde
              otra. No depende del tipo: un repuesto puede ser de Consumibles.
            </li>
            <li>Se abre la ficha. Empieza de cero: no se importa nada del pasado.</li>
          </ol>
        </Paso>
        <Paso titulo="3. Llenar la ficha">
          <ul>
            <li>Tres secciones: Producto, Detalle y Especificaciones, más el bloque de la aduana.</li>
            <li>Se guarda solo al salir de cada campo. Al terminar, pulsa «Guardar y volver al listado».</li>
            <li>Si no tienes un dato, déjalo vacío y sigue: la sección queda en amarillo y otra persona lo puede completar.</li>
            <li>
              Si un dato no aplica al producto, márcalo: «No aplica» en aspecto físico o tipo de empaque, «No tiene marca», «El proveedor es el mismo
              fabricante». «Reembolsable» se responde Sí, No o No aplica, y siempre hay que elegir una. Cuenta como lleno. Si lo desmarcas o borras un valor, vuelve a quedar pendiente.
            </li>
            <li>
              «¿Requiere registro de importación (RIM)?»: si eliges «Sí», aparece «Cantidad» y hay que llenarla; con «No» no se pide.
            </li>
            <li>
              «Número de importación» (en Producto) es opcional: escribe el asunto del pre-alerta de la importación a la que corresponde la referencia, para que nadie la pierda de vista.
              Sale como columna en el Resumen, en Referencias y en el Excel.
            </li>
            <li>«Información adicional» es opcional: lo que el área quiera añadir.</li>
            <li>
              Si dejas <b>preguntas para otra área</b> (por ejemplo, las que mandó la aduana), en Especificaciones pulsa <b>«Dejar preguntas pendientes»</b>: la sección queda
              en amarillo aunque todo lo demás esté lleno. Quien las contesta pulsa <b>«Preguntas resueltas»</b> (sigue amarilla), y la supervisora general o el
              administrador las revisan y pulsan <b>«Aprobar»</b>: recién ahí queda en verde. «Quitar la marca» corrige un error y «Faltan respuestas» las devuelve a pendientes.
            </li>
            <li>Nadie puede borrar lo que escribió otra persona: cada campo guarda su historial y se puede restaurar un valor anterior con su motivo.</li>
            <li>La foto es opcional.</li>
          </ul>
        </Paso>
        <Paso titulo="4. Dejar pendiente a otra persona">
          <p>Ejemplo: quien supervisa llena lo básico; Detalle le toca a una persona y Especificaciones a otra.</p>
          <ol>
            <li>En la sección amarilla pulsa «Dejar pendiente a…» (o «Enviar a…» arriba).</li>
            <li>Elige a la persona y marca qué parte le dejas: Producto, Detalle o Especificaciones.</li>
            <li>Si quieres, escribe un mensaje corto y pulsa «Enviar».</li>
            <li>A esa persona le aparece en la campana y en «Para mí», con el enlace directo a la ficha. No hay que escribir ningún correo.</li>
            <li>Repite con la otra persona y la otra parte. Cada sección amarilla dice «Pendiente de … · desde hace N días».</li>
          </ol>
          <p>
            Si nadie la tiene asignada, la sección es del área responsable: dice «Pendiente del área …» y la ven en «Para mí» todas las personas de esa
            área. Si la ficha no tiene área, dice «Sin responsable»: déjasela a quien deba llenarla.
          </p>
        </Paso>
        <Paso titulo="5. Cuando termino mi parte">
          <ul>
            <li>
              Cuando las tres secciones quedan completas y nadie de la aduana la tiene, debajo de las secciones aparece un aviso grande:{' '}
              <b>«Designar la agencia aduanera responsable»</b>. Abre «Enviar a» con las agencias de aduana primero (las áreas de EssilorLuxottica no se
              eligen para esta parte).
            </li>
            <li>«Listo por mi parte» avisa a quien te la envió.</li>
            <li>O pásala a la siguiente persona con «Enviar a…», por ejemplo a la agencia de aduana.</li>
            <li>El panel «Siguiente paso», al final de la ficha, te dice qué sigue en cada caso.</li>
          </ul>
        </Paso>
        <Paso titulo="6. Resumen (vista general)">
          <ul>
            <li>Las cifras: clasificadas, abiertas, sin responsable y detenidas (5 o más días sin moverse).</li>
            <li>«Asignadas y sin resolver»: quién tiene referencias a su cargo sin resolver, cuántas son y hace cuánto se le asignó la más antigua.</li>
            <li>
              Cada referencia abierta con sus cuatro partes y la columna «Quién falta», por ejemplo «Esperando a Edward (Detalle)». Lo urgente va primero.
            </li>
            <li>Las cerradas, con producto, partida y fecha. «Descargar Excel» baja toda la base.</li>
            <li>Las referencias anteriores a la plataforma no salen aquí: están en «Referencias» › «Clasificadas», o en «Todas» si marcas «Ver toda la base».</li>
          </ul>
        </Paso>
        <Paso titulo="7. Para la agencia de aduana">
          <ul>
            <li>En pantalla solo ves las referencias que te enviaron.</li>
            <li>«Descargar Excel» › «Toda la base» baja todas las referencias de la plataforma, con su historial. Por seguridad te puede pedir que entres de nuevo.</li>
            <li>
              Completa el bloque «Lo llena la aduana»: <b>partida arancelaria</b> (los 10 dígitos; los puntos los pone la plataforma; si la partida tiene
              una restricción en el catálogo, se copia sola), el <b>arancel</b> (0, 5, 10 o 15 %) y el <b>IVA</b> (0 o 19 %), que se eligen de una lista, <b>restricciones</b> y <b>observaciones</b>. Las dos últimas admiten «No aplica».
            </li>
            <li>
              En <b>descripciones mínimas adicionales</b> escribe lo que te falta saber del producto (por ejemplo «¿el motor es AC o DC? ¿amperaje?») o
              marca «No es necesario por ahora / no aplica». Si escribes algo, al área responsable le llega un pendiente «Responder» en la campana y en «Para mí», y te
              contesta en «Respuesta del área», debajo de tu solicitud. Mientras no responda, esa parte sigue en amarillo; si cambias la solicitud,
              vuelve a quedar pendiente.
            </li>
            <li>Si al área le llega una solicitud de la aduana, la responde en la zona de la aduana de la ficha, en «Respuesta del área».</li>
            <li>Cierra con «Clasificación finalizada = Sí»: la referencia pasa a verde y queda con su fecha.</li>
          </ul>
        </Paso>
        <Paso titulo="8. Cuentas: una por área y una por empresa de aduana">
          <ul>
            <li>
              Cada área (Consumibles, Mantenimiento, Instrumentos, Marketing) tiene una cuenta general que entra con su usuario y contraseña. Ve en
              «Para mí» las referencias de su área que tienen algo pendiente, aunque nadie se las haya enviado, y recibe las solicitudes de la aduana sobre
              ellas. A esa cuenta se le puede enviar trabajo con «Enviar a…», igual que a una persona. El área se compromete a revisar «Para mí» y la
              campana a diario.
            </li>
            <li>
              Las cuentas se crean en Administración › Usuarios › «Crear cuenta»: nombre, usuario, organización, rol y área. La plataforma genera
              una <b>contraseña temporal</b>. Si la cuenta la crea el administrador, se muestra al crearla. Si la crea la supervisora general, ella no
              la ve: a los administradores les llega un aviso y el administrador abre la cuenta, ve el <b>usuario</b> y la <b>contraseña</b> («Ver
              contraseña») y se la entrega. Esa contraseña se puede volver a ver siempre (también la que la persona elija al cambiarla); si la cuenta es
              anterior a esta función, se genera una con «Restablecer contraseña» (que también cierra sus sesiones).
            </li>
            <li>
              Cada empresa de aduana es una organización de tipo agencia con una cuenta general, sin datos personales. Para una empresa nueva:
              Administración › Organizaciones › «Nueva agencia de aduana», en un solo paso (crea la empresa y su cuenta general; si la crea la
              supervisora, el administrador ve el usuario y la contraseña en la ficha de la cuenta y se la entrega).
            </li>
            <li>
              Si cambian de proveedor de aduana: en Administración › Usuarios abre la cuenta de la agencia vieja y desactívala; antes de hacerlo te pide a
              quién pasar sus pendientes. Después desactiva la organización: el historial conserva lo que escribió.
            </li>
            <li>
              <b>Eliminar</b> quita la cuenta o la agencia de la plataforma: una cuenta con «Eliminar cuenta» en su ficha y una agencia con «Borrar
              organización» en la suya (la agencia se va con sus cuentas, y si se elimina su única cuenta se elimina también la agencia). Si ya
              <b>trabajó</b> (escribió un campo, comentó, subió una foto o creó o cerró una referencia), no se pierde quién hizo cada cosa: el historial
              y las referencias cerradas siguen diciendo, por ejemplo, «Agencia X (eliminada)». Si solo quieres que no entre, desactívala.
            </li>
            <li>
              Una <b>referencia</b>, cerrada o pendiente, la elimina el administrador o la supervisora general con el botón rojo «Eliminar» arriba a la
              derecha de la ficha. Se borra con todo lo suyo (historial, comentarios, pendientes) y el código queda libre. Queda constancia en la auditoría.
              Si solo quieres sacarla del listado, es mejor archivarla.
            </li>
          </ul>
        </Paso>
        <Paso titulo="¿Por qué no llega un correo?">
          <p>
            Esta plataforma no envía correos: los avisos viven dentro de la aplicación, en la campana y en «Para mí». Si algo es urgente, usa «Recordar»
            o escríbele por el medio de siempre; el enlace de la ficha sirve para eso.
          </p>
        </Paso>
      </div>
    </ContenedorLectura>
  );
}
