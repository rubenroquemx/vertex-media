import type { NodoTipTap } from "./notas/documento";

/**
 * Texto inicial de las páginas institucionales y legales (SPEC 14.1 y 14.2). Es un borrador para editar en el
 * panel: lo que falta decidir va marcado con [FALTA: …] y la página no se puede publicar mientras quede uno.
 * Pendiente: que un abogado revise el aviso de privacidad y los términos (SPEC 14.2, 16).
 */

type Bloque = string | { h: string };

function doc(bloques: Bloque[]): NodoTipTap {
  return {
    type: "doc",
    content: bloques.map((b) =>
      typeof b === "string"
        ? { type: "paragraph", content: [{ type: "text", text: b }] }
        : { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: b.h }] },
    ),
  };
}

export const PAGINAS_FIJAS: Array<{ slug: string; titulo: string; cuerpo: NodoTipTap }> = [
  {
    slug: "quienes-somos",
    titulo: "Quiénes somos",
    cuerpo: doc([
      "Vertex es un medio digital de noticias de política nacional y de Tabasco. Contamos qué pasó, por qué importa y qué sigue, con datos verificables y fuentes a la vista.",
      { h: "Nuestra misión" },
      "Explicar la política para que cualquier persona entienda cómo le afecta: el Congreso, los gobiernos, las elecciones de 2027 y lo que pasa en los 17 municipios de Tabasco.",
      { h: "Quién está detrás" },
      "Vertex pertenece a [FALTA: razón social o persona física responsable], con domicilio en [FALTA: domicilio fiscal].",
      "Dirección editorial: [FALTA: nombre, foto y bio corta del responsable editorial].",
      "Año de fundación: 2026.",
      { h: "Cobertura" },
      "Nacional y Tabasco. Cada nota lleva su etiqueta de cobertura (● Nacional o ◆ Tabasco) y su tipo: información, análisis, opinión o verificación.",
    ]),
  },
  {
    slug: "contacto",
    titulo: "Contacto",
    cuerpo: doc([
      "Escríbenos para reportar un error, enviar información o pedir una verificación. Leemos todos los mensajes.",
      "Correo de la redacción: [FALTA: correo de la redacción].",
      "Teléfono o WhatsApp: [FALTA: teléfono o WhatsApp].",
      "Domicilio: [FALTA: domicilio].",
      "Publicidad: [FALTA: correo de publicidad] (ver la página de Publicidad).",
    ]),
  },
  {
    slug: "politica-editorial",
    titulo: "Política editorial",
    cuerpo: doc([
      { h: "Independencia" },
      "La redacción de Vertex es independiente de los servicios de datos y consultoría de la marca Vertex. Los estudios y encuestas de clientes no se publican en este portal ni influyen en lo que publicamos.",
      { h: "Información y opinión, separadas" },
      "Cada nota dice su tipo. Las notas de información no llevan adjetivos valorativos sobre personas o partidos. La opinión va en su propia sección, con otro fondo y la firma de su autor.",
      { h: "Fuentes" },
      "Cada dato lleva su fuente. Al pie de cada nota mostramos los medios y documentos que usamos y explicamos cómo hicimos la nota.",
      { h: "Uso de inteligencia artificial" },
      "Usamos inteligencia artificial como apoyo para redactar a partir de hechos verificados. Ninguna nota se publica sin la revisión de una persona del equipo, y cada nota en la que se usó lo dice al pie.",
      { h: "Correcciones" },
      "Cuando nos equivocamos, lo corregimos en la nota y lo registramos en la página de Correcciones.",
      { h: "Contenido patrocinado" },
      "El contenido pagado se marca como “Contenido patrocinado”, con otro fondo, y nunca aparece en Lo último ni en Lo esencial.",
    ]),
  },
  {
    slug: "como-verificamos",
    titulo: "Cómo verificamos",
    cuerpo: doc([
      { h: "Método" },
      "Elegimos declaraciones públicas de actores políticos que se puedan comprobar con datos. Buscamos la fuente original, documentos oficiales y datos públicos, y pedimos su postura a la persona aludida.",
      { h: "Escala de veredictos" },
      "✓ Verdadero: la declaración coincide con los datos disponibles.",
      "! Engañoso: tiene parte de verdad, pero omite contexto o mezcla datos de forma que confunde.",
      "✕ Falso: los datos disponibles la contradicen.",
      { h: "Pide una verificación" },
      "Si quieres que revisemos una declaración, escríbenos desde la página de Contacto con el enlace o el video donde se dijo.",
    ]),
  },
  {
    slug: "como-medimos",
    titulo: "Cómo medimos la cobertura",
    cuerpo: doc([
      "En “La lectura de Vertex” mostramos cómo cuentan los medios un mismo hecho: cuántas notas lo presentan de forma favorable, neutral o crítica hacia el actor principal (un gobierno, un partido o una persona).",
      { h: "Qué medimos y qué no" },
      "Medimos el enfoque de la cobertura de ese hecho, no la ideología de cada medio ni la del portal. Nunca etiquetamos a un medio como “de izquierda” o “de derecha”.",
      { h: "Cómo se clasifica" },
      "Cada fuente se clasifica con una justificación de una línea, que un editor revisa y puede corregir antes de publicar. La barra solo aparece cuando hay al menos tres fuentes clasificadas.",
      { h: "El mismo criterio para todos" },
      "Aplicamos el mismo criterio a todos los actores y partidos, y revisamos cada mes cuántas notas salieron favorables, neutrales o críticas por actor para vigilar nuestros propios sesgos.",
      { h: "Impacto en Tabasco y nacional" },
      "El nivel de impacto (1 a 5) es una valoración editorial de cuánto afecta el hecho a la vida diaria de las personas, en Tabasco y en el país.",
    ]),
  },
  {
    slug: "aviso-de-privacidad",
    titulo: "Aviso de privacidad",
    cuerpo: doc([
      "Última actualización: [FALTA: fecha de la versión revisada por el abogado].",
      { h: "Responsable" },
      "[FALTA: nombre o razón social del responsable], con domicilio en [FALTA: domicilio], es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (DOF, 20 de marzo de 2025).",
      { h: "Datos que recabamos" },
      "Tu correo electrónico si te suscribes al boletín; tu nombre, correo y mensaje si nos escribes desde el formulario de contacto; y los datos de las cuentas de quienes trabajan en el panel del medio.",
      { h: "Para qué los usamos" },
      "Finalidades primarias: enviarte el boletín que pediste y responder tus mensajes. Finalidad secundaria: estadísticas internas de uso sin datos personales. Puedes negarte a las secundarias escribiendo a [FALTA: correo para derechos ARCO].",
      { h: "Transferencias" },
      "Usamos un proveedor de correo para enviar el boletín ([FALTA: nombre del proveedor]) y un proveedor de servidor para alojar el sitio ([FALTA: proveedor de servidor]). No vendemos ni compartimos tus datos con nadie más.",
      { h: "Derechos ARCO y revocación" },
      "Puedes acceder, rectificar, cancelar u oponerte al uso de tus datos, o revocar tu consentimiento, escribiendo a [FALTA: correo para derechos ARCO]. Respondemos en un plazo de [FALTA: plazo de respuesta].",
      "Para dejar de recibir el boletín, usa el enlace de baja de cualquier correo: tu dirección se borra de inmediato.",
      { h: "Cookies y tecnologías similares" },
      "No usamos cookies de terceros ni de publicidad. Tu navegador guarda tus preferencias de lectura (tamaño de letra, notas guardadas, edición elegida) solo en tu dispositivo. Más detalle en la Política de cookies.",
      { h: "Cambios a este aviso" },
      "Publicaremos cualquier cambio en esta página con su nueva fecha de actualización.",
    ]),
  },
  {
    slug: "terminos-y-condiciones",
    titulo: "Términos y condiciones",
    cuerpo: doc([
      "Última actualización: [FALTA: fecha de la versión revisada por el abogado].",
      { h: "Uso del sitio" },
      "Puedes leer y compartir los contenidos de Vertex para uso personal. Al usar el sitio aceptas estos términos.",
      { h: "Propiedad intelectual" },
      "Los textos, gráficos y fotos propias son de [FALTA: titular de los derechos]. Puedes citar fragmentos breves con el nombre del medio y un enlace a la nota original.",
      { h: "Enlaces a terceros" },
      "Enlazamos a fuentes y otros sitios para que puedas comprobar la información; no somos responsables de su contenido.",
      { h: "Limitación de responsabilidad" },
      "Hacemos lo posible por publicar información exacta y la corregimos cuando hay errores. El contenido es informativo.",
      { h: "Opinión" },
      "Las columnas de opinión son responsabilidad de quien las firma.",
      { h: "Ley aplicable" },
      "Estos términos se rigen por las leyes de México. Cualquier controversia se resolverá ante los tribunales de Villahermosa, Tabasco.",
    ]),
  },
  {
    slug: "cookies",
    titulo: "Política de cookies",
    cuerpo: doc([
      "Vertex no usa cookies de terceros ni de publicidad, y la medición de lecturas no usa cookies.",
      { h: "Qué se guarda en tu navegador" },
      "Tus preferencias de lectura (tamaño de letra y modo limpio), las notas que guardas, la edición que eliges (Nacional, Tabasco o ambas) y las historias que ya viste. Se guardan solo en tu dispositivo y puedes borrarlas desde la configuración de tu navegador.",
      { h: "Si en el futuro hay anuncios de Google" },
      "Si activamos anuncios de Google AdSense, te lo avisaremos con un aviso breve y podrás rechazar los anuncios personalizados. Esta página se actualizará antes.",
    ]),
  },
  {
    slug: "publicidad",
    titulo: "Publicidad",
    cuerpo: doc([
      "Para anunciarte en Vertex escribe a [FALTA: correo de publicidad].",
      { h: "Reglas" },
      "Los anuncios siempre llevan la etiqueta “Publicidad” y nunca aparecen dentro de La lectura de Vertex, entre los bloques de datos, en las historias ni en las páginas legales.",
      "El contenido pagado con forma de nota se marca como “Contenido patrocinado”.",
      "Durante el proceso electoral 2027, la publicidad de partidos, candidatos o gobiernos indica quién la pagó.",
    ]),
  },
];
