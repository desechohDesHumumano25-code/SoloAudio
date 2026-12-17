# Protocolo de aceptación — Windows / Brave

No requiere ser realizado por el usuario ahora. Es la prueba necesaria antes de certificar el rendimiento de esta versión.

## Preparación
- Mantener fijos versión de Brave, perfil, sesión, Shields, aceleración gráfica, volumen, tamaño de ventana, vídeo, velocidad 1× y dispositivo de audio. No desactivar protecciones para hacer funcionar la extensión.
- Desactivar versiones anteriores y otras extensiones que alteren calidad de YouTube durante la comparación. No cambiar la configuración global del navegador.
- Hacer tres repeticiones por modalidad en orden alternado, con 30 s de calentamiento y 60 s de medición, mismo segmento. Registrar por separado anuncios e interrupciones; no mezclarlos con el tramo musical.
- Modalidades: normal automático, normal a la mínima resolución elegible, SoloAudio compatible, SoloAudio experimental. Cada una visible y en segundo plano. Confirmar el modo efectivo en popup antes de cerrar el popup.

## Mediciones
- Administrador de tareas de Brave (Shift+Esc): CPU del proceso de pestaña/renderizador, memoria, tráfico si disponible; proceso GPU por separado. No sumar valores de CPU que compartan procesos. Usar el mismo método de muestreo y registrar picos y mediana.
- Administrador de tareas de Windows: CPU/GPU del navegador completo y memoria, en las mismas condiciones. Comparar durante un juego solo después de aislar la medición sin juego; medir FPS/frametime del mismo escenario repetible.
- brave://media-internals: identificar pista y decodificador de audio/video si el navegador expone esos datos.
- DevTools Network: en una ronda separada, medir bytes transferidos por solicitudes de streaming googlevideo; una respuesta SABR puede contener ambas pistas. Cerrar DevTools antes de medir CPU. Registrar el total y no inferir ausencia de video solamente por cero fotogramas.
- Verificar que el audio sea audible y continuo, que el tiempo avance y que no haya cambios no solicitados de velocidad o volumen. Verificar dimensiones y delta de fotogramas de la misma instancia HTMLMediaElement al inicio y final. Cero fotogramas en segundo plano no es prueba suficiente: Chromium puede suspender la decodificación nativamente.

## Casos funcionales
1. Música VOD, listas de reproducción (al menos 10 transiciones), autoplay y avance manual.
2. Pausa/reanudación, búsqueda temporal, cambios de modo, recarga, dos pestañas independientes.
3. Anuncios cuando ocurran naturalmente, directos, contenido con sesión iniciada y sin sesión; registrar fallos sin eludir anuncios ni restricciones de acceso.
4. 60 min de reproducción en segundo plano; observar errores, interrupciones, recargas automáticas, crecimiento de memoria.
5. Volver a Normal; comprobar que el hook de la extensión no existe y que se puede reproducir imagen y seleccionar calidad normal.

## Criterio de aceptación
- Sin bucles de recarga, bloqueos persistentes, errores reproducibles de reproducción ni pérdida de funciones de lista/controles en pruebas ordinarias. Si el modo experimental falla, degradación a compatible o retorno manual a normal sin afectar otras pestañas.
- Para afirmar ahorro real: caída reproducible de tráfico de streaming frente al control normal a igual contenido, sin degradación audible, y mejora de CPU/GPU o consumo al menos no superior en el escenario de segundo plano. Reportar valores absolutos y variabilidad. Si no hay beneficio frente a Brave normal en segundo plano, no anunciar ahorro en juegos.
- Sin cifras de ahorro hasta completar esta prueba. No confundir tamaño de ZIP, cero temporizadores en estado estable ni resultados externos con consumo real.

| Modo | Visible/oculto | CPU pestaña | CPU total | GPU | RAM | KB/s | Δ frames | Audio/interrupciones |
|---|---|---|---|---|---|---|---|---|
| Normal auto | | | | | | | | |
| Normal mínimo | | | | | | | | |
| Compatible | | | | | | | | |
| Experimental | | | | | | | | |
