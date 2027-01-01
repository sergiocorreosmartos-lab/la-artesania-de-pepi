# La artesanía de Pepi

Web dedicada a las manualidades, arte, recetas y poemas de **Josefa Fernández Hidalgo («Pepi»)**:
- **Bolillos** (y ganchillo artesanal)
- **Macramé**
- **Bordados**
- **Costura**
- **Pintura**
- **Reciclaje**
- **Recetas de la tierra**
- **Poemas** (con lectura en voz alta y postal ilustrada)

Además incluye:
- **Series ilustradas** (*Ojitos y el velo de Nochebuena*, *Ojitos y el mantel de flores*, *La Virgen bordada* + felicitaciones de Año Nuevo).
- **Las cuatro cartas de tarot de Pepi** con tirada interactiva *«Sacar una carta de la ilusión»*.
- **Libro para colorear** con 8 láminas descargables e imprimibles en A4.
- **Libro de visitas** y **«Me gusta» ❤️** sin registro (respaldados por Cloudflare D1).
- **Botones de compartir en WhatsApp / Facebook** y **código QR** descargable e imprimible.

## Cómo añadir nuevos trabajos de Pepi

1. Guarda la nueva foto, vídeo o audio dentro de `public/media/` (en `fotos/`, `videos/`, `poema/`, `colorear/`, etc.).
2. Añade una nueva entrada en `public/data/catalogo.json` indicando `id`, `tipo`, `titulo`, `categoria` (`bolillos`, `macrame`, `bordados`, `costura`, `pintura`, `reciclaje`, `recetas` o `poemas`), `descripcion`, `fecha` e `imagen`.
3. Sube los cambios a GitHub o despliega en Cloudflare: la web se actualizará automáticamente.
