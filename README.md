# 🏆 TrophyCase

Un diario personal de los juegos que te has pasado: por año, por consola, con tu
nota, tu opinión y su lista de trofeos.

Funciona como **app instalable en PC y en Android** (es una PWA) contra un
servidor propio en la nube, así que la misma biblioteca la tienes en los dos
sitios. También se puede ejecutar entera en tu ordenador si prefieres.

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
- **Sin conexión**: en el móvil puedes mirar tu estantería aunque no tengas
  cobertura. Para añadir o cambiar cosas sí hace falta red.
- **Copia de seguridad**: exportar e importar toda la biblioteca en un JSON.

---

## Probarlo en tu ordenador

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run build     # compila la interfaz
npm start         # arranca en http://localhost:5178
```

La primera vez te pide crear una contraseña. Los datos van a un fichero SQLite
en `data/trophycase.db`.

Para desarrollar, con recarga en caliente:

```bash
npm run dev       # API en :5178, interfaz en http://localhost:5173
```

---

## Ponerlo en la nube (gratis)

Dos servicios, los dos con plan gratuito y sin tarjeta: **Vercel** aloja la app y
la API, **Turso** guarda los datos.

### 1. La base de datos (Turso)

```bash
npm install -g @tursodatabase/cli   # o: brew install tursodatabase/tap/turso
turso auth signup
turso db create trophycase
turso db show trophycase --url      # -> TURSO_DATABASE_URL
turso db tokens create trophycase   # -> TURSO_AUTH_TOKEN
```

No hace falta crear ninguna tabla: la app se encarga la primera vez que arranca.

### 2. El secreto de las sesiones

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Guárdalo: es lo que firma tu cookie de sesión.

### 3. Desplegar (Vercel)

1. Entra en [vercel.com](https://vercel.com) con tu cuenta de GitHub.
2. **Add New → Project** y elige este repositorio. La configuración de compilación
   ya viene en `vercel.json`, no toques nada.
3. En **Environment Variables** mete, como mínimo:

   | Variable | Valor |
   |---|---|
   | `TURSO_DATABASE_URL` | lo que dio `turso db show` |
   | `TURSO_AUTH_TOKEN` | lo que dio `turso db tokens create` |
   | `AUTH_SECRET` | el secreto del paso 2 |
   | `STEAMGRIDDB_API_KEY` | tu clave de SteamGridDB |

   Las demás claves de API puedes meterlas luego desde Ajustes dentro de la app.
4. **Deploy**. Al terminar tendrás una URL tipo `trophycase-xxx.vercel.app`.

A partir de ahí, **cada `git push` a esta rama despliega solo**.

Al entrar por primera vez te pedirá crear la contraseña. Hazlo tú enseguida: es
lo único que separa tu biblioteca del resto de internet.

### 4. Instalarla como app

- **Android (Chrome):** abre la URL → menú de los tres puntos → *Instalar
  aplicación* (o *Añadir a pantalla de inicio*). Queda con su icono y sin barra
  de navegador.
- **PC (Chrome/Edge):** abre la URL → icono de instalar en la barra de
  direcciones, o menú → *Instalar TrophyCase*.

### 5. Traerte lo que ya tenías

Si venías de la versión que guardaba en `data/library.json`:

```bash
TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... npm run migrate:json
```

O, desde la app: **Ajustes → Importar biblioteca** con el JSON que exportaste.

---

## Claves de API

Se meten desde **⚙ Ajustes** dentro de la app (hay un botón «Probar conexión» en
cada una) o como variables de entorno.

| Servicio | ¿Hace falta? | Para qué | Dónde se saca |
|---|---|---|---|
| **SteamGridDB** | **Sí** | Buscar juegos y traer todas las imágenes | [Preferences → API](https://www.steamgriddb.com/profile/preferences/api) |
| **Steam Web API** | Opcional | Logros oficiales de juegos de Steam | [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) |
| **SteamID64** | Opcional | Marcar solos los logros que ya tienes | [steamid.io](https://steamid.io) |
| **RetroAchievements** | Opcional | Logros de consolas retro (usuario + Web API Key) | [Settings → Keys](https://retroachievements.org/settings) |
| **IGDB (Twitch)** | Opcional | Saber en qué consolas salió cada juego | [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) |

Sin la de SteamGridDB no se pueden añadir juegos. El resto sólo apagan funciones
concretas, y la app te lo dice en su sitio en vez de fallar sin más.

**Sobre IGDB:** es quien mejor contesta a «¿en qué consolas salió este juego?».
Sin ella, TrophyCase deduce las plataformas de SteamGridDB (que sólo distingue
tiendas de PC) y tú eliges cualquier consola a mano.

**Sobre RetroAchievements:** su API no tiene búsqueda global por título, sólo
consola por consola. Por eso al enlazar un juego se busca únicamente en la
consola que le hayas asignado; el catálogo de esa consola se descarga una vez y
se cachea un día.

**Sobre los logros de Steam:** para que Steam deje leer cuáles tienes
desbloqueados, tu perfil debe tener «Detalles del juego» en público.

---

## Cómo está montado

```
api/[...path].js        punto de entrada en Vercel (monta la misma app Express)
server/
  app.js                fábrica de la aplicación, compartida por local y nube
  index.js              arranque local, con los estáticos servidos por Express
  db.js                 SQLite: fichero en local, Turso en la nube
  store.js              acceso a datos
  auth.js               contraseña (PBKDF2) y cookie de sesión firmada
  model.js              validación de todo lo que entra
  platforms.js          catálogo de consolas y traducción desde cada proveedor
  http.js               fetch con tiempo límite, reintentos y caché
  providers/            steamgriddb · steam · retroachievements · igdb
  routes/               auth · library · discover · settings
client/
  public/               manifiesto de la PWA, service worker e iconos
  src/components/       canal, estrellas, asistente, ficha, trofeos, ajustes
  src/styles/theme.css  los dos temas (Wii y Steam) como variables CSS
scripts/                generación de iconos e importación de la versión antigua
```

Las claves de API nunca llegan al navegador: la interfaz habla siempre con tu
servidor, y es él quien llama a cada servicio.

### Seguridad

- Una sola contraseña, guardada como PBKDF2-SHA512 con sal. No hay forma de
  recuperarla: apúntala en tu gestor de contraseñas.
- Sesión en cookie `HttpOnly` firmada con HMAC, válida 60 días.
- Ocho intentos fallidos bloquean el acceso 15 minutos.
- Todo `/api` salvo entrar y comprobar estado exige sesión.
