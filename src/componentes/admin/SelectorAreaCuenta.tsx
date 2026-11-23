'use client';

import { useState } from 'react';
import { CampoFormulario } from '@/componentes/ui/campo-formulario';
import { Campo, Seleccion } from '@/componentes/ui/input';
import { nombreDeArea } from '@/dominio/areas';
import { useEstadoFormulario } from './campos';

const NUEVA = '__nueva__';

/**
 * Area de una cuenta interna: se elige de la lista o, si es el administrador, se crea una nueva en el mismo paso («Crear un
 * área nueva…»). Va dentro de `FormularioAccion`: manda `area` (la elegida) o `areaNueva` (el nombre que se escribio); nunca las dos.
 */
export function SelectorAreaCuenta({
  areas,
  inicial = '',
  obligatoria,
  puedeCrear,
  ayuda = 'La cuenta es del área: ve en «Para mí» lo de esa área y recibe lo que le envíen.',
}: {
  areas: readonly string[];
  inicial?: string;
  obligatoria: boolean;
  /** Solo el administrador crea areas (el servidor lo exige igual). */
  puedeCrear: boolean;
  ayuda?: string;
}) {
  const estado = useEstadoFormulario();
  const [valor, setValor] = useState(inicial);
  const creando = valor === NUEVA;
  // El area que la cuenta ya tiene se sigue mostrando aunque se haya desactivado del catalogo.
  const lista = inicial && !areas.includes(inicial) ? [inicial, ...areas] : areas;
  return (
    <>
      <CampoFormulario etiqueta="Área" ayuda={ayuda} opcional={!obligatoria} error={estado.errores?.area}>
        {(p) => (
          <Seleccion
            {...p}
            {...(creando ? {} : { name: 'area' })}
            value={valor}
            required={obligatoria && !creando}
            onChange={(e) => setValor(e.target.value)}
          >
            <option value="">{obligatoria ? 'Elige el área…' : 'Sin área'}</option>
            {lista.map((a) => (
              <option key={a} value={a}>
                {nombreDeArea(a)}
              </option>
            ))}
            {puedeCrear ? <option value={NUEVA}>＋ Crear un área nueva…</option> : null}
          </Seleccion>
        )}
      </CampoFormulario>
      {creando ? (
        <CampoFormulario
          etiqueta="Nombre del área nueva"
          ayuda="Ej.: Insumos. Queda como «Área Insumos» y se ofrece desde ya en las cuentas y en las referencias."
          error={estado.errores?.areaNueva}
        >
          {(p) => <Campo {...p} name="areaNueva" autoComplete="off" required maxLength={40} autoFocus />}
        </CampoFormulario>
      ) : null}
    </>
  );
}
