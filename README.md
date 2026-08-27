# 🏆 TrophyCase

Un diario personal de los juegos que te has pasado: por año, por consola, con tu
nota, tu opinión y su lista de trofeos.

La estética mezcla el **Menú de Wii** (cristal, plata, canales redondeados, el
botón azul del dock) con la **estantería de Steam** (carátulas verticales, filas
de logros, azul `#66c0f4`). Trae los dos temas y se cambia con el botón de la
esquina.

---

## Qué hace

- **Buscador con reconocimiento automático.** Escribes el nombre y TrophyCase lo
  busca en SteamGridDB: se trae carátula, banner, logo e icono sin que tengas que
  hacer nada. Si no te gusta la portada, puedes cambiarla entre todas las que
  haya.
- **Año y subgrupo de consola.** Cada juego entra en el año en que te lo pasaste
  y, dentro, en el apartado de su consola. Si el juego salió en varias, al
  añadirlo sale un menú con todas para que elijas en cuál te lo pasaste. También
  puedes darle la vuelta y ver la estantería agrupada por consola.
- **Nota de 0 a 5 estrellas, con medias.** Pulsa la mitad izquierda de una
  estrella para media, la derecha para entera. Volver a pulsar la misma nota la
  quita.
- **Tu opinión, opcional.** Campo de texto libre que se guarda solo.
- **Trofeos por juego, con sus imágenes:**
  - **Steam** — los logros oficiales, con su icono, su descripción y el
    porcentaje de jugadores que los tiene. Si das tu SteamID, marca solo los que
    ya tienes.
  - **RetroAchievements** — los no oficiales de consolas retro, con sus insignias
    y sus puntos. También sincroniza tu progreso.
  - **A mano** — para juegos que no están en ninguno de los dos.

  La lista es de marcar y desmarcar: pinchas un trofeo y cambia de estado.
- **Estadísticas**: juegos por año, por consola, nota media y trofeos logrados.
- **Copia de seguridad**: exportar e importar toda la biblioteca en un JSON.

Todo se guarda en `data/library.json`, en tu ordenador. No hay servidor externo
ni cuenta que crear.

---

## Puesta en marcha

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run build     # compila la interfaz
npm start         # arranca en http://localhost:5178
```

Para desarrollar, con recarga en caliente:

```bash
npm run dev       # API en :5178, interfaz en http://localhost:5173
```

---

## Claves de API

Se meten desde **⚙ Ajustes** dentro de la propia app (hay un botón «Probar
conexión» en cada una) o, si lo prefieres, copiando `.env.example` a `.env`.

| Servicio | ¿Hace falta? | Para qué | Dónde se saca |
|---|---|---|---|
| **SteamGridDB** | **Sí** | Buscar juegos y traer todas las imágenes | [Preferences → API](https://www.steamgriddb.com/profile/preferences/api) |
| **Steam Web API** | Opcional | Logros oficiales de juegos de Steam | [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) |
| **SteamID64** | Opcional | Marcar solos los logros que ya tienes | [steamid.io](https://steamid.io) |
| **RetroAchievements** | Opcional | Logros de consolas retro (usuario + Web API Key) | [Settings → Keys](https://retroachievements.org/settings) |
| **IGDB (Twitch)** | Opcional | Saber en qué consolas salió cada juego | [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) |

Sin la de SteamGridDB no se pueden añadir juegos. El resto sólo apagan funciones
concretas, y la app te lo dice en su sitio en vez de fallar sin más.

**Nota sobre IGDB:** es quien mejor contesta a «¿en qué consolas salió este
juego?». Sin ella, TrophyCase deduce las plataformas de SteamGridDB (que sólo
distingue tiendas de PC) y de RetroAchievements (que cubre lo retro), y tú
siempre puedes elegir cualquier consola a mano.

**Nota sobre RetroAchievements:** su API no tiene búsqueda global por título, así
que la primera vez que busques ahí se descarga su catálogo de juegos con logros y
se guarda en `data/cache/`. Esa primera búsqueda tarda unos segundos; las
siguientes son instantáneas. La caché se refresca sola cada día.

**Nota sobre los logros de Steam:** para que Steam deje leer cuáles tienes
desbloqueados, tu perfil debe tener «Detalles del juego» en público.

---

## Cómo está montado

```
server/                 API en Node + Express, sin base de datos
  index.js              arranque y manejo de errores
  store.js              persistencia en JSON con escritura atómica
  model.js              validación de todo lo que entra
  platforms.js          catálogo de consolas y traducción desde cada proveedor
  http.js               fetch con tiempo límite, reintentos y caché en disco
  providers/            steamgriddb · steam · retroachievements · igdb
  routes/               library · discover · settings
client/src/             interfaz en React + TypeScript
  components/           canal, estrellas, asistente, ficha, trofeos, ajustes
  styles/theme.css      los dos temas (Wii y Steam) como variables CSS
data/                   tus datos (ignorado por git)
```

Las claves nunca llegan al navegador: la interfaz habla siempre con el servidor
local, y es él quien llama a cada servicio.
