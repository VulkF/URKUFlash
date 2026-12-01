# URKUFlash — Desarrollo integral de aplicación Android

## 1. Rol y objetivo principal

Actúa como un ingeniero de software senior especializado en desarrollo móvil, React Native, Expo, TypeScript, PostgreSQL, Supabase, seguridad, arquitectura de software y diseño UI/UX.

Vamos a desarrollar URKUFlash, una startup ecuatoriana que nace como proyecto final de Advanced Programming en Yachay Tech University.

El objetivo es construir una aplicación Android completamente funcional dentro del alcance del MVP, conectada a una base de datos real en Internet y distribuible mediante un APK autónomo que pueda instalarse en diferentes teléfonos Android.

Tenemos una restricción de tiempo considerable. El objetivo es obtener una primera versión funcional dentro de las próximas 4 a 6 horas, priorizando el funcionamiento sobre características secundarias.

No quiero únicamente explicaciones, ejemplos o fragmentos de código. Quiero que trabajes directamente sobre los archivos del proyecto, ejecutes comandos, instales dependencias necesarias, realices pruebas, resuelvas errores y generes la aplicación.

Directorio de trabajo (ruta de ejemplo sin datos personales):

C:\proyectos\URKUFlash

Entorno disponible:

- Windows.
- Visual Studio Code.
- Android Studio.
- Android SDK.
- Node.js y npm.
- Git.
- Java JDK 17 y Java 26.
- Codex.
- Supabase como servicio backend.

Comprueba las herramientas antes de utilizarlas.

## 2. Concepto del negocio

URKUFlash es una plataforma que conecta restaurantes y establecimientos comerciales con repartidores independientes.

No es una aplicación como Uber Eats o PedidosYa en el sentido tradicional.

No vendemos alimentos al consumidor final. No gestionamos catálogos de comida ni pedidos de clientes.

El restaurante ya tiene un pedido que necesita entregar y utiliza nuestra aplicación para encontrar a un repartidor disponible.

La propuesta de valor consiste en facilitar la conexión directa entre establecimientos comerciales y trabajadores independientes de delivery.

El mercado inicial será Urcuquí, Imbabura, Ecuador, incluyendo sectores cercanos y la comunidad universitaria de Yachay Tech.

El sistema debe ser escalable posteriormente hacia otras ciudades.

## 3. Flujo principal de la aplicación

1. Un restaurante verificado inicia sesión.
2. Publica una solicitud de delivery.
3. Los repartidores disponibles visualizan la solicitud.
4. Los repartidores interesados se postulan.
5. El restaurante consulta los perfiles de los postulantes.
6. El restaurante selecciona al repartidor que considere adecuado.
7. Los demás postulantes quedan descartados.
8. El repartidor seleccionado recibe la asignación.
9. El repartidor recoge el pedido.
10. El repartidor inicia el recorrido.
11. El repartidor confirma la entrega.
12. Ambos usuarios visualizan el registro en su historial.

No implementar asignación automática al primer repartidor que se postule.

La decisión final siempre corresponde al restaurante.

## 4. Stack tecnológico

Utilizar preferentemente:

- React Native.
- Expo.
- TypeScript.
- Expo Router o navegación equivalente.
- Supabase Authentication.
- PostgreSQL.
- Supabase REST API.
- PostgreSQL RPC.
- Supabase Realtime.
- Android SDK.
- Gradle.
- Git.

Seleccionar versiones estables y compatibles.

Comprobar las versiones instaladas antes de tomar decisiones.

No utilizar Firebase simultáneamente con Supabase.

No crear un servidor Node.js independiente si Supabase permite resolver adecuadamente las necesidades de autenticación, datos y lógica de negocio.

Utilizar programación modular, separación de responsabilidades, encapsulación y componentes reutilizables.

Evitar dependencias innecesarias y arquitecturas excesivamente complejas.

El código fuente debe permanecer bajo nuestro control.

## 5. Identidad visual

Nombre comercial: URKUFlash.

Eslogan provisional: Conectamos negocios. Movemos entregas.

Concepto visual: moderno, urbano, cálido, dinámico y profesional.

La aplicación debe transmitir rapidez, confianza y facilidad de uso.

Paleta de colores Urban Tomato:

- Rojo principal: #BC332B.
- Tomate secundario: #E65B40.
- Amarillo ámbar: #E9AC45.
- Fondo crema: #FFF8F1.
- Superficies blancas: #FFFFFF.
- Texto carbón: #242321.
- Verde de éxito: #258760.
- Rojo de error: #B42318.

Evitar una estética similar a McDonald's. El amarillo debe utilizarse como acento y no como color dominante.

Utilizar:

- Tarjetas modernas.
- Bordes redondeados.
- Iconografía profesional.
- Tipografía limpia.
- Botones grandes.
- Espaciado consistente.
- Navegación inferior.
- Indicadores de estado.
- Pantallas de carga.
- Mensajes de error comprensibles.
- Estados vacíos.
- Animaciones ligeras cuando no comprometan la estabilidad.

Crear un sistema de diseño centralizado que pueda reutilizarse en ambas interfaces.

Crear un icono provisional para la aplicación basado en el concepto de velocidad, conexión y un rayo estilizado.

No utilizar emojis como sustitutos de iconos profesionales.

Toda la interfaz debe estar en español.

Los nombres de clases, funciones, variables y estructuras del código deben estar en inglés.

La moneda utilizada será USD.

## 6. Tipos de usuarios

Existirán dos roles operativos:

- RESTAURANT.
- COURIER.

Ambos utilizarán el mismo APK.

Dependiendo del rol autenticado, la aplicación cargará automáticamente la interfaz correspondiente.

El rol se selecciona durante el registro y no puede modificarse libremente después.

No crear dos proyectos Android independientes.

Para la administración de restaurantes utilizaremos inicialmente el dashboard de Supabase.

No permitir que un usuario pueda convertirse en administrador desde la aplicación.

## 7. Pantallas iniciales y autenticación

Implementar:

- Splash screen.
- Pantalla de bienvenida.
- Inicio de sesión.
- Selección de tipo de cuenta.
- Registro de restaurantes.
- Registro de repartidores.
- Confirmación de correo electrónico.
- Reenvío de confirmación.
- Recuperación de contraseña.
- Persistencia de sesión.
- Cierre de sesión.

La pantalla de bienvenida debe explicar brevemente qué es URKUFlash.

La autenticación debe ser real mediante Supabase Auth.

No implementar usuarios ficticios como sustitución de la autenticación.

No almacenar contraseñas manualmente.

Configurar correctamente la confirmación de correo y la recuperación de contraseña en Android.

Si se necesitan enlaces profundos, configurar el esquema urkuflash:// y documentar las URLs autorizadas en Supabase.

Si el proveedor de correo predeterminado de Supabase impide realizar pruebas con usuarios externos, identificar el problema y proporcionar las instrucciones mínimas para configurar SMTP.

No desactivar la confirmación de correo para ocultar problemas.

## 8. Registro y verificación de restaurantes

Solicitar:

- Nombre comercial.
- Nombre del responsable.
- Correo electrónico.
- Contraseña.
- Teléfono.
- Dirección del establecimiento.
- RUC, cuando corresponda.
- Descripción breve opcional.

Implementar dos niveles de verificación:

Nivel 1: confirmación real del correo electrónico.

Nivel 2: aprobación administrativa del establecimiento.

Estados administrativos:

- PENDING.
- APPROVED.
- REJECTED.

Todos los restaurantes nuevos deben registrarse como PENDING.

Solo un administrador autorizado podrá modificar el estado de aprobación.

La verificación del correo no implica que el establecimiento esté aprobado.

Un restaurante pendiente puede iniciar sesión, consultar su perfil y verificar el estado de su solicitud de aprobación.

Sin embargo, no podrá publicar solicitudes de delivery.

Esta restricción debe aplicarse también en la base de datos y en la API.

La aprobación inicial se realizará manualmente mediante Supabase Dashboard.

Mostrar mensajes apropiados para establecimientos pendientes, aprobados y rechazados.

## 9. Registro de repartidores

Solicitar:

- Nombres y apellidos.
- Correo electrónico.
- Contraseña.
- Teléfono.
- Tipo de transporte.
- Sector habitual de operación.

Tipos de transporte:

- Bicicleta.
- Motocicleta.
- Automóvil.
- A pie.

Implementar un control de disponibilidad:

- AVAILABLE.
- UNAVAILABLE.

Solo repartidores con correo confirmado y disponibilidad activa podrán postularse a nuevas solicitudes.

No solicitar documentos de identidad ni fotografías personales durante el MVP.

## 10. Interfaz del restaurante

Crear una navegación inferior con cuatro secciones:

- Inicio.
- Solicitudes.
- Historial.
- Perfil.

### Dashboard principal

Mostrar:

- Saludo personalizado.
- Nombre del establecimiento.
- Estado de verificación.
- Número de solicitudes activas.
- Número de entregas completadas.
- Solicitudes recientes.
- Botón principal: Solicitar delivery.

### Nueva solicitud

Crear un formulario que permita ingresar:

- Título o referencia del pedido.
- Dirección de recogida.
- Sector de destino.
- Dirección exacta de entrega.
- Referencias adicionales.
- Descripción breve.
- Tarifa ofrecida en USD.
- Hora estimada de recogida, cuando corresponda.

Validar que los campos obligatorios estén completos.

La tarifa debe ser positiva.

La dirección exacta del destinatario debe mantenerse privada hasta que exista un repartidor seleccionado.

### Gestión de solicitudes

Permitir:

- Visualizar solicitudes activas.
- Consultar postulantes.
- Consultar perfiles operativos de repartidores.
- Visualizar su tipo de transporte.
- Seleccionar un único repartidor.
- Consultar el estado de entrega.
- Cancelar una solicitud antes de la recogida.
- Consultar el historial de estados.

La selección del repartidor debe requerir confirmación.

### Historial

Mostrar entregas completadas y canceladas, incluyendo:

- Fecha.
- Referencia.
- Repartidor asignado.
- Tarifa.
- Estado final.

No permitir eliminar permanentemente los registros.

### Perfil

Mostrar y permitir editar los campos autorizados del establecimiento.

La modificación de datos críticos de identificación comercial debe requerir nueva aprobación cuando corresponda.

## 11. Interfaz del repartidor

Crear una navegación inferior con cuatro secciones:

- Inicio.
- Actividad.
- Historial.
- Perfil.

### Dashboard principal

Mostrar:

- Saludo personalizado.
- Indicador de disponibilidad.
- Solicitudes disponibles.
- Restaurante solicitante.
- Sector de recogida.
- Sector de destino.
- Tarifa ofrecida.
- Estado de sus postulaciones.

Implementar un botón claro para activar o desactivar la disponibilidad.

### Detalle de solicitud

Mostrar la información pública necesaria para decidir si postularse.

Incluir el botón Postularme.

Impedir postulaciones duplicadas.

Permitir retirar una postulación antes de ser seleccionado.

Mostrar claramente si una postulación está pendiente, aceptada, rechazada o cancelada.

### Entrega activa

Una vez seleccionado, mostrar:

- Nombre del restaurante.
- Dirección de recogida.
- Dirección de entrega.
- Información de contacto autorizada.
- Referencias.
- Tarifa.
- Estado actual.

Incluir botones para:

- Confirmar recogida.
- Iniciar recorrido.
- Confirmar entrega.

Cada botón debe aparecer únicamente cuando corresponda según el estado actual.

### Historial

Mostrar:

- Entregas completadas.
- Fecha.
- Restaurante.
- Tarifa.
- Estado final.

Mostrar el total acumulado de tarifas de entregas completadas como estimación de ingresos, no como saldo disponible ni pago confirmado.

### Perfil

Permitir actualizar:

- Teléfono.
- Tipo de transporte.
- Sector de operación.
- Disponibilidad.

## 12. Máquina de estados

Estados de una solicitud:

- OPEN.
- ASSIGNED.
- PICKED_UP.
- IN_TRANSIT.
- DELIVERED.
- CANCELLED.

Flujo válido:

OPEN → ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED.

OPEN o ASSIGNED podrán cambiar a CANCELLED únicamente mediante el restaurante propietario y antes de la recogida.

DELIVERED y CANCELLED son estados terminales.

Estados de postulaciones:

- PENDING.
- ACCEPTED.
- REJECTED.
- WITHDRAWN.
- CANCELLED.

Cuando un repartidor es seleccionado, su postulación cambia a ACCEPTED y las demás postulaciones pendientes cambian a REJECTED.

Cuando una solicitud se cancela, debe desaparecer de las oportunidades disponibles y actualizar las postulaciones correspondientes.

Para simplificar el MVP, un repartidor no podrá tener más de una entrega activa asignada simultáneamente.

Implementar estas reglas también en el backend.

## 13. Base de datos

Diseñar un modelo relacional normalizado y sencillo.

Tablas mínimas:

- profiles.
- restaurant_profiles.
- courier_profiles.
- delivery_requests.
- delivery_private_details.
- delivery_applications.
- delivery_status_history.

Utilizar:

- UUID.
- Claves primarias.
- Claves foráneas.
- Restricciones de integridad.
- Timestamps.
- Índices.
- Migraciones SQL versionadas.

Guardar las tarifas mediante centavos enteros o tipos decimales apropiados.

No utilizar operaciones monetarias imprecisas de punto flotante.

Separar los datos públicos de las solicitudes de los datos privados del destinatario.

Preparar todos los scripts SQL necesarios para configurar Supabase.

Generar un diagrama entidad-relación en Mermaid.

## 14. Seguridad y validaciones

Implementar Row Level Security en todas las tablas expuestas.

Configurar permisos apropiados para las funciones RPC.

Garantizar que:

- Cada restaurante solo pueda administrar sus propias solicitudes.
- Solo restaurantes aprobados puedan publicar.
- Solo repartidores disponibles y autenticados puedan postularse.
- Cada repartidor solo pueda modificar sus propias postulaciones.
- Los roles no puedan modificarse desde el cliente.
- Los restaurantes no puedan aprobarse a sí mismos.
- Las direcciones privadas solo puedan consultarse por el restaurante propietario y el repartidor seleccionado mientras sean necesarias para la entrega.
- Únicamente el repartidor seleccionado pueda avanzar el estado operativo.
- Los usuarios no puedan modificar arbitrariamente los registros del historial.
- No puedan producirse transiciones inválidas.
- No puedan seleccionarse simultáneamente dos repartidores.
- No puedan asignarse simultáneamente dos entregas activas a un mismo repartidor.
- Las entregas completadas no puedan cancelarse.

Implementar la selección del repartidor mediante una función transaccional PostgreSQL que compruebe todas las condiciones antes de asignar.

Utilizar bloqueos y restricciones apropiados para prevenir condiciones de carrera.

Las funciones SECURITY DEFINER, cuando sean necesarias, deben utilizar un search_path seguro, permisos de ejecución restrictivos y comprobaciones explícitas de identidad.

No utilizar claves service_role en la aplicación.

No publicar credenciales privadas en Git.

No desactivar RLS para solucionar rápidamente errores de acceso.

No confiar exclusivamente en validaciones del frontend.

## 15. Estructura del proyecto

Organizar el código separando:

- Navegación.
- Pantallas.
- Componentes reutilizables.
- Modelos TypeScript.
- Servicios.
- Contexto de autenticación.
- Repositorios o acceso a datos.
- Reglas de negocio.
- Sistema de diseño.
- Validaciones.
- Migraciones SQL.
- Pruebas.
- Documentación.

Evitar archivos monolíticos.

Utilizar componentes reutilizables para formularios, botones, tarjetas, indicadores y mensajes.

Mantener la arquitectura suficientemente sencilla para que un estudiante pueda comprenderla y explicarla durante una presentación universitaria.

## 16. Exclusiones y prioridades

No implementar durante esta versión:

- Interfaz para consumidores finales.
- Catálogos de comida.
- Carritos de compra.
- Procesamiento de pagos.
- Pasarelas bancarias.
- Suscripciones.
- Comisiones automáticas.
- GPS en tiempo real.
- Mapas interactivos.
- Chat interno.
- Inteligencia artificial.
- Asignación automática.
- Notificaciones push avanzadas.
- Aplicación iOS.
- Publicación en Google Play.

Las tarifas son informativas y los pagos se realizan externamente.

La prioridad absoluta es completar el flujo restaurante → solicitud → postulación → selección → recogida → entrega → historial.

Si existen limitaciones de tiempo, priorizar este flujo antes que cualquier elemento decorativo o funcionalidad secundaria.

## 17. Plan obligatorio de ejecución

### Fase 0: Inspección y configuración

Inspeccionar:

- Directorio actual.
- Archivos existentes.
- Node.js.
- npm.
- Git.
- Java y JDK.
- Android SDK.
- ADB.
- Variables de entorno.
- Espacio disponible.

En Windows, utilizar npm.cmd y npx.cmd cuando sea necesario para evitar errores de políticas de ejecución de PowerShell.

Comprobar la compatibilidad de Java con Gradle.

Preferir JDK 17 cuando sea compatible con las versiones seleccionadas.

Crear el proyecto Expo y realizar una comprobación inicial de compilación Android lo antes posible.

Si existe un proyecto anterior, conservar sus archivos y evitar operaciones destructivas.

### Fase 1: Backend

Crear:

- Modelo de datos.
- Migraciones SQL.
- Restricciones.
- Políticas RLS.
- Funciones RPC.
- Configuración de Supabase.

Generar .env.example.

Utilizar las variables:

EXPO_PUBLIC_SUPABASE_URL

EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

Si mi proyecto utiliza una clave anon pública compatible, documentar esa alternativa.

Solicitar mi intervención únicamente para obtener los valores públicos del proyecto y ejecutar operaciones que requieran acceso manual a Supabase.

No solicitar contraseñas administrativas.

Proporcionar instrucciones exactas para el dashboard de Supabase.

### Fase 2: Autenticación y diseño base

Implementar:

- Tema visual.
- Componentes reutilizables.
- Navegación.
- Registro.
- Inicio de sesión.
- Confirmación de correo.
- Persistencia de sesión.
- Redirección por roles.
- Aprobación administrativa.

### Fase 3: Restaurante

Implementar todas las funciones principales del restaurante.

Comprobar la creación y consulta real de solicitudes mediante Supabase.

### Fase 4: Repartidor

Implementar solicitudes disponibles, postulaciones, asignaciones y gestión de entregas.

### Fase 5: Integración

Conectar ambos roles.

Implementar Supabase Realtime cuando sea viable.

Si Realtime provoca problemas, utilizar temporalmente un mecanismo fiable de actualización manual o automática de las consultas.

Probar el flujo completo entre dos usuarios independientes.

### Fase 6: Pruebas y compilación

Ejecutar:

- TypeScript type checking.
- Lint.
- Pruebas automatizadas disponibles.
- Pruebas de seguridad.
- Comprobación de compilación.
- Generación del APK.

Resolver errores críticos.

Generar un APK autónomo que incluya el bundle JavaScript y no dependa de Expo Go, Metro o de mantener mi computadora encendida.

Utilizar una compilación release local o EAS Build con un perfil de distribución interna que produzca APK.

No contratar servicios de pago sin mi autorización.

Nombre final:

URKUFlash-v1.0.apk

Guardar el archivo en una carpeta fácilmente identificable, preferiblemente:

dist/URKUFlash-v1.0.apk

Indicar la ruta absoluta del APK generado.

## 18. Pruebas de aceptación

Comprobar como mínimo:

1. Registro real de restaurante.
2. Confirmación real del correo.
3. Bloqueo de publicación para restaurantes pendientes.
4. Aprobación administrativa.
5. Publicación por un restaurante aprobado.
6. Visualización de la solicitud por otro usuario.
7. Postulación de dos repartidores.
8. Selección exclusiva de uno.
9. Rechazo automático de los demás postulantes pendientes.
10. Confirmación de recogida.
11. Inicio del recorrido.
12. Confirmación de entrega.
13. Visualización del historial en ambos roles.
14. Cancelación antes de la recogida.
15. Desaparición de solicitudes canceladas de las oportunidades disponibles.
16. Bloqueo de cancelación después de la entrega.
17. Protección de información privada.
18. Prevención de postulaciones duplicadas.
19. Prevención de doble asignación mediante operaciones simultáneas.
20. Persistencia de sesión.
21. Funcionamiento del APK sin servidor de desarrollo.
22. Comunicación entre dos dispositivos mediante la base de datos central.

No inventar resultados de pruebas.

Distinguir claramente las pruebas ejecutadas, aprobadas, fallidas y pendientes.

## 19. Documentación y entregables universitarios

El proyecto debe cumplir con los requisitos académicos de Advanced Programming.

Crear progresivamente:

- README.md.
- AGENTS.md.
- PROGRESS.md.
- docs/BUSINESS_MODEL_CANVAS.md.
- docs/TECH_STACK.md.
- docs/ARCHITECTURE.md.
- docs/DATA_MODEL.md.
- docs/DATA_PIPELINE.md.
- docs/TESTING.md.
- docs/SUPABASE_SETUP.md.
- docs/USER_TESTING.md.
- docs/KNOWN_LIMITATIONS.md.

Incluir diagramas Mermaid para:

- Arquitectura del sistema.
- Modelo entidad-relación.
- Flujo principal.
- Máquina de estados.
- Pipeline de datos.

Preparar una plantilla de validación con cinco usuarios reales para registrar:

- Identificador anónimo.
- Tipo de usuario.
- Tareas realizadas.
- Dificultades encontradas.
- Retroalimentación.
- Cambios derivados de las pruebas.

No inventar usuarios, resultados, testimonios ni métricas.

Priorizar la aplicación funcional antes de completar documentación extensa.

## 20. Instrucciones de trabajo y autonomía

Trabaja directamente sobre el proyecto.

No te limites a explicar qué debería hacer yo.

Ejecuta las acciones técnicas que puedas realizar dentro del entorno autorizado.

No solicites confirmación para decisiones menores relacionadas con nombres de archivos, componentes, estilos o dependencias compatibles.

Solicita mi intervención únicamente cuando sea indispensable:

- Inicio de sesión en servicios externos.
- Configuración manual de Supabase.
- Acceso a credenciales necesarias.
- Permisos del sistema operativo.
- Conexión física de un dispositivo.
- Operaciones potencialmente destructivas.
- Gastos económicos.

Mientras esperas una configuración externa, avanza con las tareas que no dependan de ella.

Después de cada fase:

- Actualiza PROGRESS.md.
- Registra los archivos modificados.
- Ejecuta las comprobaciones disponibles.
- Documenta errores pendientes.
- Genera un commit local cuando corresponda.

Mantén AGENTS.md actualizado con las instrucciones permanentes del proyecto para que otras sesiones de Codex puedan continuar el desarrollo sin perder contexto.

Si una tarea falla, analiza el error y corrige su causa antes de repetir comandos.

No reemplaces funcionalidades reales por simulaciones silenciosamente.

No destruyas trabajo existente.

No declares terminada la aplicación si el flujo principal no funciona.

No declares generado un APK si el archivo no existe.

## 21. Orden de inicio inmediato

Comienza ahora con la Fase 0.

Inspecciona el entorno local y confirma que estás trabajando dentro de URKUFlash.

Crea la estructura del proyecto y establece una compilación Android inicial.

Genera AGENTS.md y PROGRESS.md para conservar todas las decisiones de este prompt.

Avanza secuencialmente por las fases sin detenerte innecesariamente.

Si necesitas que realice una acción manual, proporciona instrucciones concretas, breves y paso a paso.

La meta es entregar una aplicación Android real, funcional, visualmente profesional, segura dentro del alcance del MVP y conectada a Supabase.

No queremos un mockup.

No queremos solamente código de ejemplo.

Queremos construir URKUFlash.

Comienza inmediatamente.