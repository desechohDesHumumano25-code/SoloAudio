# Investigación técnica — 15 de diciembre de 2026

Objetivo: YouTube normal en Brave; reproducción musical con mínimo consumo, sin programa externo. Se prioriza preservar el reproductor nativo, con activación voluntaria por pestaña. No se han medido recursos de SoloAudio.

## Fuentes consultadas y conclusiones
- https://github.com/nevzatius/Only-audio — referencia MIT; sus mediciones en Brave reportan 112→33 KB/s, 1809→0 cuadros y 17→4% CPU del renderizador para VOD visible, dos corridas de 60 s. Memoria variable; no extrapolar a juegos ni pestañas ocultas. En directos, su fallback baja tráfico pero no necesariamente CPU.
- https://github.com/nevzatius/Only-audio/blob/main/docs/recon.md — SABR mezcla pistas en respuestas UMP; no se puede distinguir siempre por URL. Hook audio_only probado por autores; riesgo de Object.prototype e incompatibilidad con directos.
- https://github.com/nevzatius/Only-audio/blob/main/docs/results.md — metodología de mediciones de terceros.
- https://github.com/adipascu/audio-only-mode-for-youtube — 144p + rango de calidad, reaplicar en evento de cambio; no equivale a audio puro.
- https://github.com/Ashish-Bansal/audio-only-youtube — extrae URL de audio y descifra firma; más frágil frente a cambios, no soporta directos según README.
- https://github.com/Ashish-Bansal/audio-only-youtube/issues/119 — fallo reportado en Brave y Firefox en 2025.
- https://github.com/yt-dlp/yt-dlp/issues/12482 — cambios SABR eliminan URL directa de formatos en cliente web; razón para evitar depender de extracción.
- https://github.com/yt-dlp/yt-dlp/issues/17666 — cambios de disponibilidad en otros clientes en 2026.
- https://github.com/craftwar/youtube-audio — antecedente de reproducción separada.
- https://github.com/code-charity/youtube/issues/566 — petición de audio solo y conflictos con velocidad de reproducción.
- https://github.com/nvbangg/youtube-nonstop-audio-only — enfoque de reproducción continua y ocultación de imagen.
- https://stackoverflow.com/questions/8690255/how-to-play-only-the-audio-of-a-youtube-video-using-html-5/45375023 — antecedente del iframe oculto; no demuestra ahorro de tráfico.
- https://webapps.stackexchange.com/questions/15603/disable-videos-in-youtube-listen-to-the-audio-only — distinción entre ocultar y no transferir imagen.
- https://www.reddit.com/r/youtube/comments/1vehwjd/is_there_any_way_on_pc_to_only_load_audio/ — incompatibilidades reportadas con cambios de interfaz; evidencia anecdótica.
- https://www.reddit.com/r/brave_browser/comments/1lsg2ty/this_extension_saved_me_against_performance/ — discusiones sobre códecs y carga del equipo; no implica que forzar un códec sea universalmente mejor.
- https://developer.chrome.com/blog/chrome-61-media-updates — Chromium puede suspender pistas de video MSE en segundo plano; beneficios de audio solo no necesariamente iguales a los de una pestaña visible.
- https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts — MAIN y document_start.
- https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest — reglas limitadas a propiedades de petición/respuesta, no demultiplexan cuerpo SABR.
- https://developers.google.com/youtube/iframe_api_reference — calidad no garantizada por API pública de iframe; métodos de reproductor interno son experimentales.

## Decisiones v0.2
Mantener arquitectura pequeña MV3; no interceptar tráfico SABR, no bloquear segmentos, no instalar yt-dlp, no agregar servidor, evitar temporizadores permanentes. Preferir audio_only experimental y fallback de calidad mínima. La detección usa avance temporal + dimensiones + fotogramas; no certifica los bytes recibidos. La activación es por pestaña y desactivada por defecto; comentarios y sugerencias se ocultan opcionalmente. No se garantiza compatibilidad en Premium, directos, anuncios, cambios SPA ni futuras versiones.

## Pendiente
Validación empírica en Brave real en Windows; prueba de anuncios/listas/cambio SPA, estabilidad prolongada, consumo en juego y verificación de bytes. La navegación del Chromium disponible está bloqueada por política; las pruebas de JS son simulaciones. No se ha realizado benchmark propio.

## Cierre v0.3.0
Referencia adicional: https://github.com/ganeshkumar269/audio-only-for-youtube (README consultado; técnica audio_only, mediciones externas, octubre 2026). Se mantiene una implementación propia basada en el mismo principio, no se incorporó código de terceros. La página del proyecto Only-audio también advierte que en directos su modo mínimo puede aumentar ligeramente CPU y heap; no extrapolar ahorro. La nueva versión almacena la configuración en memoria al iniciar, no en cada llamada del getter. Se limita la recuperación automática a una recarga por selección; el fallback persiste en la pestaña hasta reintento. Sin extracción de URLs, bloqueo de segmentos ni modificación de credenciales. El método sigue siendo experimental y global a los objetos del documento habilitado. Pruebas de lógica ampliadas; navegación local de Chromium rechazada por administrador. No hay medición propia ni validación de audio real.
