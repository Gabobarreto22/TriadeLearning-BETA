# Project memory

## Product intent & audience

- Sistema interno de gestión de personal/capacitaciones (HR), en español.
- Módulos actuales: Notificaciones, Reportes, Perfil de empleado (Configuración fue ocultado del UI).
- Seguimiento de cursos por empleado, incluyendo cursos realizados e intentos fallidos.

## Brand personality & voice

- Interfaz y mensajes en español.
- Tono profesional, conciso, orientado a uso interno administrativo.

## Visual design & UX direction

- Stack: Vite + React + JSX, Tailwind CSS, Lucide React para iconos; alias `@/` → `src/`.
- Estilos custom usan variables CSS existentes (p. ej. `--muted`, `--surface-2`); verificar nombres reales antes de usar.
- Componente de botones segmentados en estilos globales.
- Layout: menú lateral + panel de inicio con accesos a módulos.
- Tarjetas resumen de reportes: valor, nombre del indicador y explicación breve debajo; acentos sobrios, tamaños de texto aptos para impresión multipágina.
- **Módulo Perfil:** encabezado con foto (solo lectura), cargo y antigüedad en el cargo; 8 tarjetas de estadísticas (cursos completados/en curso, tasa de aprobación, puntaje promedio, exámenes aprobados/reprobados, tiempo promedio por examen, días promedio por curso); lista de cursos con barras comparativas de aprobados/reprobados con leyenda; historial de cargos con tarjetas resumen + línea de tiempo.

## Decisions, constraints & rationale

- **Notificaciones:** destinatario por "Persona" o "Cargo"; al elegir "Cargo" se envía a todas las personas con ese cargo y el formulario muestra el total de receptores.
- **Configuración:** removida de menú, panel de inicio y documentación; la tabla en BD sigue existiendo pero sin exposición en UI.
- **Reportes:** exportación a PDF vía diálogo de impresión del navegador, sin dependencias adicionales. Incluye resumen + cursos e intentos fallidos del empleado seleccionado. Las 7 variantes de reporte incluyen contexto específico por indicador, sin cambiar datos ni impresión.
- **Perfil — seguridad:** el usuario solo edita nombre, cédula, teléfono y dirección; foto y contraseña solo las puede cambiar un administrador (el flujo de cambio de contraseña y subida/quita de foto se quitó por completo). Email en solo lectura. Cámara de foto no editable en UI.
- Se definió un tipo propio para la relación persona–curso en lugar del tipo dañado existente.
- **Build/type-check:** `tsc` y build pasan tras los cambios.
- **Sin dependencias extra:** no instalar paquetes UI/iconos salvo necesidad justificada o petición explícita.

## Open questions & assumptions

- Pantallas sin verificar en el navegador tras los últimos cambios (perfil incluido); conviene revisar al abrir.
- La tabla de configuraciones puede reactivarse en UI a futuro si se requiere.
- Las explicaciones breves de las cartas son inferidas; pueden requerir validación de terminología con el usuario.
- Pendiente confirmar el flujo administrativo para cambio de foto y contraseña (no existe aún en UI visible).