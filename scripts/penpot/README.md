# Prototipo en Penpot

El diseño de la app vive en Penpot (instancia local: http://penpot.localhost:9001/). **Cada feature o cambio de UI/UX se
refleja en el prototipo en el mismo trabajo**, no después.

## Qué hay en el archivo de Penpot

| Página | Contenido |
|---|---|
| Mapa de la app | Tarjetas de cada pantalla (pestañas, detalle, hojas) y los flujos de usuario, como diagrama |
| Pantallas iPhone | Cada pantalla en un marco de iPhone Pro Max, con su nombre y ruta |
| Prototipo | Un tablero por pantalla (440×956) con zonas clickeables `Zona → <destino>` y cinco flujos: «Recorrido completo» (Inicio), «Ver lo cocinado» (Cocinadas por fecha), «Entrar y administrar personas» (Landing), «Primer ingreso de una persona» (Crea tu contraseña) y «Cuenta de una persona» (Ajustes — persona) |
| Diseño — Cuentas | La propuesta de cuentas y sesiones aprobada antes de implementarla, con sus decisiones. Referencia: lo vigente está en las otras páginas |
| Diseño — Fuentes | La propuesta de recetas de Instagram, TikTok, YouTube y otros sitios (la red reconocida al pegar, la fuente enlazada en la receta), aprobada antes de implementarla. Referencia: lo vigente está en las otras páginas |

## Convenciones

- iPhone Pro Max: pantalla de 440×956 pt. La captura mide 440×868 y va en y = 54: arriba queda la barra de estado
  (9:41, señal, batería, Dynamic Island) y abajo una franja blanca de 34 con el indicador de inicio.
- En las hojas, el fondo de la barra de estado toma el tono oscurecido de la captura (#7F7F7F, o #151515 con íconos blancos
  si la parte de arriba es oscura).
- Zonas: rectángulos con relleno de opacidad 0 llamados `Zona → <tablero destino>`, en `y + 54` de lo que mide `zonas.mjs`.
- Transiciones: avanzar = slide in desde la derecha; volver = slide out a la derecha; abrir una hoja = slide in hacia arriba;
  cambiar de pestaña = dissolve 150 ms.
- Las capturas usan la biblioteca de demostración (`scripts/demo.ts`), nunca datos reales ni contenido de Instagram.
- Los textos del mapa y los nombres de los tableros van en español, igual que la app.

## Cómo actualizarlo

1. Node 24 (el proyecto lo exige). Playwright sin tocar `package.json`:
   `npm i --no-save playwright && npx playwright install chromium`
2. Biblioteca de demostración en una carpeta aparte y la app en el puerto 3299:
   ```
   npm run build
   RECETAS_DATOS=/tmp/recetas-demo node scripts/demo.ts
   RECETAS_DATOS=/tmp/recetas-demo RECETAS_PUERTO=3299 RECETAS_ADMIN_USUARIO=demo RECETAS_ADMIN_CONTRASENA=demo-recetas node src/servidor/index.ts
   ```
   Con esa cuenta de demostración (`sesion.mjs`) los scripts entran como admin y crean a «Ana», con contraseña temporal,
   para capturar Personas y «Crea tu contraseña».
3. Si la pantalla o la hoja es nueva, agregarla en `capturar.mjs` y sus zonas en `zonas.mjs`.
4. `node scripts/penpot/capturar.mjs <salida>/png` y luego `node scripts/penpot/zonas.mjs <salida>`.
5. Con el plugin Penpot MCP conectado al archivo: reemplazar el relleno de la captura que cambió en «Pantallas iPhone» y en
   «Prototipo», crear el tablero si es una pantalla nueva, rehacer sus zonas desde `zonas.json`, y agregar o ajustar la
   tarjeta y los flujos en «Mapa de la app».
6. Exportar los tableros tocados para revisar que todo calce.
