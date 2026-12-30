# Project memory

## Product intent & audience

- Sistema interno de gestión de personal/capacitaciones (HR), en español.
- Módulos actuales: Notificaciones, Reportes, Perfil de empleado (Configuración fue ocultado del UI).
- Seguimiento de cursos por empleado, incluyendo cursos realizados e intentos fallidos.
- Existe documentación del sistema (español e inglés) con capturas de ejemplo que debe mantenerse sincronizada con el diseño actual.

## Brand personality & voice

- Interfaz y mensajes en español; documentación en español e inglés.
- Tono profesional, conciso, orientado a uso interno administrativo.

## Visual design & UX direction

- Stack: Vite + React + JSX, Tailwind CSS, Lucide React para iconos; alias `@/` → `src/`.
- Estilos custom usan variables CSS existentes (p. ej. `--muted`, `--surface-2`); verificar nombres reales antes de usar.
- Componente de botones segmentados en estilos globales.
- Layout: menú lateral + panel de inicio con accesos a módulos.
- Tarjetas resumen de reportes: valor, nombre del indicador y explicación breve debajo; acentos sobrios, tamaños de texto aptos para impresión multipágina.
- **Módulo Perfil:** encabezado con foto (solo lectura), cargo y antigüedad; 8 tarjetas de estadísticas; lista de cursos con barras comparativas aprobados/reprobados con leyenda.
- **Historial de cargos (nuevo diseño):** tarjetas estilo perfil de empleado (no línea de tiempo); resumen de tres cifras (cargos registrados, cargo actual, cargo vigente) y tarjetas por cargo con fechas, duración y motivo.

## Decisions, constraints & rationale

- **Notificaciones:** destinatario por "Persona" o "Cargo"; al elegir "Cargo" se envía a todas las personas con ese cargo y el formulario muestra el total de receptores.
- **Configuración:** removida de menú, panel de inicio y documentación; la tabla en BD sigue existiendo sin exposición en UI.
- **Reportes:** exportación a PDF vía diálogo de impresión del navegador, sin dependencias adicionales. Las 7 variantes de reporte incluyen contexto específico por indicador.
- **Perfil — seguridad:** el usuario solo edita nombre, cédula, teléfono y dirección; foto y contraseña solo las puede cambiar un administrador (flujo de cambio de contraseña y foto quitado del UI). Email en solo lectura.
- Tipo propio para la relación persona–curso en lugar del tipo dañado existente.
- **Documentación:** la pestaña de historial de cargos fue actualizada al diseño de tarjetas (imágenes de ejemplo y descripciones ES/EN); mantener la documentación alineada con la UI en cambios futuros.
- **Build/type-check:** `tsc` y build pasan tras los cambios.
- **Sin dependencias extra:** no instalar paquetes UI/iconos salvo necesidad justificada.

## Open questions & assumptions

- Pantallas sin verificar en el navegador tras los últimos cambios; conviene revisar al abrir.
- La tabla de configuraciones puede reactivarse en UI a futuro.
- Las explicaciones breves de las cartas son inferidas; pueden requerir validación de terminología con el usuario.
- Pendiente confirmar el flujo administrativo para cambio de foto y contraseña (no existe aún en UI visible).