<p align="center">
  <img src="client/public/icons/icon.svg" width="88" height="88" alt="">
</p>

<h1 align="center">TrophyCase</h1>

<p align="center">
  Tu diario de los juegos que te has pasado: por año y por consola, con tu nota,<br>
  tu opinión, tus trofeos, tus platinos y tus horas.
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FDrakarai%2FTrophyCase&env=TURSO_DATABASE_URL%2CTURSO_AUTH_TOKEN&envDescription=La%20URL%20%28libsql%3A%2F%2F%E2%80%A6%29%20y%20el%20token%20de%20tu%20base%20de%20datos%20de%20Turso&envLink=https%3A%2F%2Fgithub.com%2FDrakarai%2FTrophyCase%231-la-base-de-datos-turso&project-name=trophycase&repository-name=trophycase"><img src="https://vercel.com/button" alt="Deploy with Vercel"></a>
</p>

![El inicio de TrophyCase en el ordenador](docs/capturas/inicio.png)

![TrophyCase en el móvil: inicio, estantería y ficha de un juego](docs/capturas/movil.png)

<details>
<summary><b>Más capturas</b></summary>

![La estantería, en tema oscuro](docs/capturas/estanteria.png)

![La ficha de un juego](docs/capturas/ficha.png)

![La vitrina de platinos](docs/capturas/vitrina.png)

*Las carátulas de las capturas son de prueba; en tu app salen las de verdad, de SteamGridDB.*

</details>

## Cada uno tiene la suya

TrophyCase no es un servicio con cuentas en el que te registras: es una app que
**montas tú** en tu propia cuenta gratuita de Vercel, con tu propia base de
datos. Eso quiere decir que:

- **tus datos y tus claves sólo están en tu base de datos.** Nadie más los ve,
  tampoco quien hizo la app;
- **no pagas nada:** los planes gratuitos de Vercel y Turso sobran para una
  biblioteca personal;
- **es tuya:** funciona como app instalable en el móvil y en el ordenador (es una
  PWA), con la misma biblioteca en los dos y también sin conexión.

Se monta en unos quince minutos y sin escribir comandos: los pasos están en
**[Tener la tuya](#tener-la-tuya)**.

## Qué hace

- **Inicio.** Lo que estás jugando (con su banner y su progreso), tus cifras
  del año, el objetivo, los últimos trofeos que has conseguido y los juegos a
  los que les falta poco para completarse. Cada pantalla tiene su dirección
  (`/estanteria`, `/pendientes`, `/vitrina`) y cada juego la suya
  (`/juego/hollow-knight-3f2a91bc`), así que el botón de atrás funciona y se
  pueden guardar en favoritos.
- **Vitrina de platinos.** Tus platinos de PlayStation y los juegos que has
  completado al 100 % (Steam) o dominado (RetroAchievements), del más reciente
  al más antiguo, con la fecha y lo raro que es cada platino. Cada sitio se
  cuenta con su nombre, sin mezclarlos. En *Tus números* además salen tus
  trofeos de PlayStation por tipo: platino, oro, plata y bronce.
- **Horas jugadas.** Steam y PlayStation las dan solas al sincronizar (Sony
  sólo cuenta PS4 y PS5); para el resto, o si prefieres tu cuenta, se apuntan a
  mano en la ficha, y lo apuntado a mano no lo pisa la sincronización.
- **Estantería en carátulas o en lista.** La lista es una tabla con consola,
  año, nota, trofeos y horas que se ordena pulsando cada columna: con muchos
  juegos se recorre mucho antes.
- **Buscador con reconocimiento automático.** Escribes el nombre y TrophyCase lo
  busca en SteamGridDB: se trae carátula, banner, logo e icono sin que tengas que
  hacer nada. Si no te gusta la portada, puedes cambiarla entre todas las que
  haya.
- **Año y subgrupo de consola.** Cada juego entra en el año en que te lo pasaste
  y, dentro, en el apartado de su consola. Si el juego salió en varias, al
  añadirlo sale un menú con todas para que elijas en cuál te lo pasaste. También
  puedes darle la vuelta y ver la estantería agrupada por consola.
- **El ciclo entero: pendiente → jugando → pasado.**
  - **Pendientes** tiene su propio apartado, separado de la estantería, con el
    número en la pestaña. Metes ahí lo que quieras jugar y, cuando lo empiezas,
    un toque lo pasa a «Ahora jugando».
  - **Ahora jugando** sale arriba de la estantería, con la barra de trofeos a la
    vista. Al terminarlo, un toque lo archiva en su año y ya le pones nota y
    reseña.

  Junto al botón de **sincronizar trofeos**, que relee de una vez el progreso de
  todos los juegos enganchados, es lo que hace que la app tenga sentido abrirla
  a diario y no sólo el día que te pasas algo.
- **Año «Desconocido».** Si te pasaste un juego pero no recuerdas cuándo, se
  deja el año en blanco y va a un apartado propio al final de la estantería, con
  la misma división por consolas que los demás años. Si algún día te acuerdas,
  se lo pones desde su ficha.
- **Rejugadas.** Si te vuelves a pasar un juego, se apunta como otra vez más y
  aparece en el año de cada partida, sin duplicar el registro. De cada vez
  guardas el año, opcionalmente el día exacto, o «desconocido» si no te
  acuerdas; y puedes corregirla o borrarla después. La lista va ordenada por
  fecha, no por el orden en que la apuntaste, así que meter una partida
  anterior recoloca las demás. Una vez sin año cuenta como la más antigua: si no
  te acuerdas de cuándo fue, es que hace tiempo. Las baldosas indican de cuál se trata
  («2.ª vez»).
- **Cada vez, su propia página.** Cada vez que te pasas un juego puede tener
  su nombre y sus imágenes, y sale así en la estantería y en su página (con su
  propia dirección). Pensado para los recopilatorios: dentro de «Sonic X Shadow
  Generations», la primera vez puede ser «Sonic Generations» y la segunda
  «Shadow Generations», cada una con su carátula de SteamGridDB. Se cambia en la
  ficha, en **Nombre e imágenes → Sólo esta vez**; la nota, la opinión y los
  trofeos siguen siendo los del juego.
- **Rejugadas en curso.** Si estás rejugando algo ahora mismo, se marca y sale
  en «Ahora jugando» con su distintivo — **sin perder su sitio en la
  estantería**: ya te lo pasaste en su año y eso sigue siendo verdad. Se elige
  en qué plataforma, así que sus logros de esa versión se pueden ir
  sincronizando mientras juegas. Al apuntar que te lo has vuelto a pasar, la
  partida se guarda ahí y la rejugada se da por cerrada sola.
- **Objetivo del año.** Te propones cuántos juegos quieres pasarte y sale una
  barra arriba de la estantería, con una marca de por dónde tocaría ir a estas
  alturas del año. Se pone (o se quita) en Ajustes.
- **Nota de 0 a 5 estrellas, con medias.** Pulsa la mitad izquierda de una
  estrella para media, la derecha para entera. Volver a pulsar la misma nota la
  quita.
- **Tu opinión, opcional.** Campo de texto libre que se guarda solo. Y, aparte,
  **cada vez que te lo pasas puede llevar su propia nota**: la reseña es del
  juego entero, la nota es de esa partida («en difícil», «con el amigo»).
- **Un juego, varias plataformas.** Si te pasaste Mega Man 11 en PS4 y luego lo
  rejugaste en Steam, no son dos fichas: es el mismo juego con **dos
  versiones**, cada una con su lista de logros y su propio progreso. En la
  estantería sale en los dos años y en las dos consolas («1.ª vez» en PS4,
  «2.ª vez» en PC), y en su ficha hay una pestaña por plataforma. Volver a
  pasártelo en una de ellas sigue actualizando la suya, sin tocar la otra.
- **Cada plataforma pregunta a quien le corresponde.** PS3, PS4, PS5 y Vita van
  a PlayStation; PC, Mac y Linux a Steam; todo lo demás a RetroAchievements. Es
  el servicio que se ofrece primero y destacado, pero los otros dos siguen a un
  toque por si un juego está donde no toca.
- **Trofeos por juego, con sus imágenes:**
  - **Steam** — los logros oficiales, con su icono, su descripción y el
    porcentaje de jugadores que los tiene. Si das tu SteamID, marca solo los que
    ya tienes.
  - **RetroAchievements** — los no oficiales de consolas retro, con sus insignias
    y sus puntos. También sincroniza tu progreso.
  - **PlayStation** — tus trofeos de PS3, PS4, PS5 y Vita, con su icono, su
    rango (bronce, plata, oro, platino), el porcentaje de gente que los tiene y
    la fecha en que los sacaste. Enlazar un juego es elegirlo de tu propia lista
    de PSN, no buscarlo a ciegas en un catálogo.
  - **A mano** — para juegos que no están en ninguno de los tres.

  La lista es de marcar y desmarcar: pinchas un trofeo y cambia de estado, y
  cada plataforma lleva la suya.
- **Cazador de platinos.** Una pantalla con lo que te falta para completar cada
  juego, ordenado por lo cerca que estás, y dentro de cada uno los trofeos que
  más gente tiene arriba —que suelen ser los más fáciles de rematar—. Se filtra
  por «a uno», «a tres o menos» o todo. Es la respuesta a «¿qué puedo terminar
  hoy?» sin abrir fichas de una en una.
- **Estadísticas y resumen del año.** El balance general, y eligiendo un año
  concreto, su resumen: mosaico con las carátulas de todo lo que te pasaste,
  cuántos, nota media, el mejor con su reseña y el reparto por consola.
- **Pensada para el móvil.** Es donde más se usa, así que:
  - la barra de arriba se queda fija y de una sola fila, con la lupa al lado
    del tema;
  - al entrar sólo se abre el año más reciente y el resto quedan plegados: lo
    primero que ves es un índice corto de años, y tocas el que buscas;
  - la cabecera del año se queda pegada mientras bajas, para saber siempre
    dónde estás, y aparece un botón de volver arriba cuando hace falta;
  - los paneles se cierran tirando de ellos hacia abajo (o con el gesto de
    volver de Android), y llevan un asa arriba que lo recuerda;
  - **dejando el dedo sobre una baldosa** sale un menú rápido para marcar
    favorito, mover entre pendientes / jugando / pasado o abrir la ficha, sin
    entrar en ella. En el ordenador, el mismo menú con el botón derecho.
- **Sin conexión**: en el móvil puedes mirar tu estantería aunque no tengas
  cobertura. Para añadir o cambiar cosas sí hace falta red.
- **Copia de seguridad**: exportar e importar toda la biblioteca en un JSON.

El diseño es el de una biblioteca moderna y sobria: fondos neutros para que el
color lo pongan las carátulas, un único acento índigo y la tipografía Inter. En
el ordenador la navegación va en una **barra lateral**; en el móvil y la
tableta, en **pestañas abajo**, al alcance del pulgar. Tiene **tema claro y
oscuro** (o el que use tu sistema), y se elige en Ajustes → Apariencia.

Por dentro sigue unas pocas reglas para que todo se vea de una pieza: un solo
color de acento (el dorado queda para favoritos, platinos y 100 %), el color de
cada consola sólo como un punto, radios pequeños y constantes, e iconos de
trazo ([Lucide](https://lucide.dev)) en vez de emojis. La tipografía va dentro
de la app, así que se ve igual sin conexión. Todo está en
`client/src/styles/theme.css`.

En el ordenador hay atajos de teclado: <kbd>Ctrl</kbd>+<kbd>K</kbd> abre una
paleta para saltar a cualquier juego, pantalla o acción escribiendo;
<kbd>/</kbd> lleva al buscador, <kbd>N</kbd> añade un juego y las flechas se
mueven por las carátulas.

---

## Tener la tuya

Todo se hace **desde el navegador, sin escribir un solo comando**, y tarda unos
quince minutos (la mayor parte, esperar a que compile). Necesitas:

- una cuenta de **GitHub** (con ella entras también en los otros dos);
- **Turso**, que guarda tus datos, y **Vercel**, que aloja la app. Los dos son
  gratis y no piden tarjeta;
- una clave de **SteamGridDB**, también gratis, para buscar juegos y traer sus
  carátulas.

### 1. La base de datos (Turso)

1. Entra en [turso.tech](https://turso.tech) y crea una cuenta con GitHub.
2. Crea una base de datos nueva. Llámala `trophycase` y deja el plan gratuito.
3. En la página de esa base de datos necesitas **dos datos**. Cópialos a un bloc
   de notas, que los pegarás en el paso siguiente:
   - **La URL de conexión.** Empieza por `libsql://` y acaba en `.turso.io`.
   - **Un token de acceso.** Busca el botón de crear o generar token (*Create
     Token*). Es una cadena muy larga y **normalmente sólo se enseña una vez**:
     cópiala entera en cuanto salga.

No hay que crear ninguna tabla ni ejecutar nada: la app monta el esquema sola la
primera vez que arranca.

> Si pierdes el token no pasa nada: genera otro y cambia la variable en Vercel.

### 2. Desplegar (Vercel)

Hay dos formas. Elige una.

**Opción A: el botón (la más fácil).**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FDrakarai%2FTrophyCase&env=TURSO_DATABASE_URL%2CTURSO_AUTH_TOKEN&envDescription=La%20URL%20%28libsql%3A%2F%2F%E2%80%A6%29%20y%20el%20token%20de%20tu%20base%20de%20datos%20de%20Turso&envLink=https%3A%2F%2Fgithub.com%2FDrakarai%2FTrophyCase%231-la-base-de-datos-turso&project-name=trophycase&repository-name=trophycase)

1. Pulsa el botón y entra en Vercel con **Continue with GitHub**.
2. Vercel crea una copia del código en tu GitHub (ponle el nombre que quieras)
   y te pide dos valores: pega ahí la **URL** y el **token** de Turso del paso 1.
3. **Deploy**, y espera el minuto y pico que tarda en compilar.

Tu copia queda independiente de este repositorio: funciona igual, pero no
recibirás mis mejoras con un clic (más abajo se explica cómo traerlas).

**Opción B: con un *fork* (para recibir las mejoras con un clic).**

1. Arriba en esta página de GitHub, **Fork → Create fork**. Es una copia en tu
   cuenta que sigue enlazada a esta.
2. Entra en [vercel.com](https://vercel.com) con **Continue with GitHub**.
3. **Add New → Project**, busca tu fork de `TrophyCase` y dale a **Import**.
4. No toques nada de la compilación: ya viene resuelto en `vercel.json`.
5. Abre **Environment Variables** y añade estas dos, una a una (el nombre a la
   izquierda, el valor a la derecha):

   | Name | Value |
   |---|---|
   | `TURSO_DATABASE_URL` | la URL `libsql://…` del paso 1 |
   | `TURSO_AUTH_TOKEN` | el token largo del paso 1 |

   Son las únicas que hacen falta aquí. Las claves de API van dentro de la app.
6. **Deploy**, y espera a que compile.

Con cualquiera de las dos tendrás una dirección tipo `trophycase-xxxx.vercel.app`,
y a partir de ahí **cada cambio que entre en tu copia se despliega solo**.

### 3. Primer arranque

Abre esa dirección. Te pedirá crear una contraseña: **hazlo enseguida**, porque
hasta ese momento la app está en internet sin dueño y la pondría la primera
persona que entrase.

Ya dentro, ve a **Ajustes** y pega la clave de SteamGridDB, que es la que
busca los juegos y trae las carátulas:

1. Entra en [steamgriddb.com](https://www.steamgriddb.com) y crea cuenta (vale
   la de Steam).
2. Ve a [Preferences → API](https://www.steamgriddb.com/profile/preferences/api)
   y genera una clave.
3. Pégala en Ajustes y dale a **Probar conexión** para confirmar que funciona.
4. Guarda.

Las demás claves (Steam, PlayStation, RetroAchievements, IGDB) son opcionales y se meten en
esa misma pantalla cuando quieras. Están explicadas más abajo.

### 4. Instalarla como app

- **Android (Chrome):** abre la dirección → menú de los tres puntos → *Instalar
  aplicación* (o *Añadir a pantalla de inicio*). Queda con su icono, sin barra de
  navegador.
- **PC (Chrome o Edge):** abre la dirección → icono de instalar en la barra de
  direcciones (a la derecha del todo), o menú → *Instalar TrophyCase*.

### 5. Si algo no sale

- **«No such table» o error de base de datos** al entrar: casi siempre es que la
  URL o el token están mal copiados. Revísalos en Vercel, en
  *Settings → Environment Variables*, y vuelve a desplegar desde
  *Deployments → … → Redeploy*.
- **La app carga pero no encuentra juegos al buscar**: falta la clave de
  SteamGridDB o está mal. Compruébala en Ajustes, que tiene un botón de
  *Probar conexión*.
- **Se te olvidó la contraseña**: no hay forma de recuperarla. Borra la fila de
  la tabla `users` desde el panel de Turso y la app te dejará crearla otra vez.
  Tus juegos no se tocan.

### Recibir las mejoras

Tu app no se actualiza sola cuando yo cambio algo aquí: es tu copia.

- **Si la montaste con un fork (opción B):** entra en tu fork en GitHub y pulsa
  **Sync fork → Update branch**. Vercel lo despliega solo en un par de minutos.
- **Si la montaste con el botón (opción A):** haz un fork de este repositorio e
  impórtalo en Vercel como un proyecto nuevo **con las mismas dos variables de
  Turso**. Al ser la misma base de datos, entras con tu contraseña de siempre y
  está todo. Luego puedes borrar el proyecto viejo de Vercel.

La base de datos se pone al día sola al arrancar la versión nueva y tus juegos
no se tocan. Aun así, antes de actualizar no está de más descargar una copia de
seguridad desde **Ajustes → Copia de seguridad → Exportar**.

### Traerte una biblioteca que ya tuvieras

Si venías de la versión que guardaba en `data/library.json`: en la app, **Ajustes → Copia de seguridad → Importar**, y le das ese fichero. También hay un script
(`npm run migrate:json`) si prefieres la terminal.

---

## Claves de API

Cada uno usa las suyas, y sólo se guardan en tu base de datos. Se meten desde
**Ajustes** dentro de la app (hay un botón «Probar conexión» en
cada una) o como variables de entorno.

| Servicio | ¿Hace falta? | Para qué | Dónde se saca |
|---|---|---|---|
| **SteamGridDB** | **Sí** | Buscar juegos y traer todas las imágenes | [Preferences → API](https://www.steamgriddb.com/profile/preferences/api) |
| **Steam Web API** | Opcional | Logros oficiales de juegos de Steam | [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) |
| **SteamID64** | Opcional | Marcar solos los logros que ya tienes | [steamid.io](https://steamid.io) |
| **RetroAchievements** | Opcional | Logros de consolas retro (usuario + Web API Key) | [Settings → Keys](https://retroachievements.org/settings) |
| **PlayStation (NPSSO)** | Opcional | Tus trofeos de PS3/PS4/PS5/Vita y su progreso | [ca.account.sony.com/api/v1/ssocookie](https://ca.account.sony.com/api/v1/ssocookie) |
| **IGDB (Twitch)** | Opcional | Saber en qué consolas salió cada juego | [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) |

Sin la de SteamGridDB no se pueden añadir juegos. El resto sólo apagan funciones
concretas, y la app te lo dice en su sitio en vez de fallar sin más.

**A quién se le piden los logros:** a cada plataforma le toca uno —PlayStation
para PS3/PS4/PS5/Vita, Steam para PC/Mac/Linux, RetroAchievements para el
resto—, y es el que sale destacado en la ficha. La PS1 y la PS2 cuentan como
«el resto», porque los trofeos de PSN empiezan en PS3. Las consolas modernas de
Nintendo y Xbox no tienen logros en ningún servicio al que preguntar: ahí lo
que vale es apuntarlos a mano, que también se puede.

**Sobre IGDB:** es la única fuente que sabe de verdad en qué consolas salió un
juego. Lo que SteamGridDB llama «plataformas» son tiendas (Steam, GOG, Epic…),
así que sin IGDB casi todo se deduce como «PC». Configurarla es gratis y lleva
cinco minutos.

En cualquier caso nunca te bloquea: al elegir consola están **todas** a la vista,
agrupadas por familia y con buscador, con las detectadas destacadas arriba y las
que más usas a mano.

**Sobre RetroAchievements:** su API no tiene búsqueda global por título, sólo
consola por consola. Por eso al enlazar un juego se busca únicamente en la
consola que le hayas asignado; el catálogo de esa consola se descarga una vez y
se cachea un día.

> **Antes de usar PlayStation, lee esto.**
>
> - Sony **no tiene una API pública** de trofeos. TrophyCase usa la misma que
>   su app móvil, como PSNProfiles y compañía. Es la forma habitual de hacerlo,
>   pero no está permitida oficialmente, Sony la puede cambiar o cortar cuando
>   quiera, y la usas bajo tu responsabilidad.
> - El **NPSSO no es una clave de API: es tu sesión de PlayStation**. Quien lo
>   tenga puede entrar en tu cuenta como si fueras tú hasta que caduque. Pégalo
>   **sólo en tu propia copia** de TrophyCase, nunca en la de otra persona: el
>   dueño de una copia puede leer lo que se guarda en su base de datos.
> - Si crees que se ha filtrado, cierra la sesión en todos los dispositivos
>   desde la configuración de seguridad de tu cuenta de PlayStation y deja de
>   valer.
>
> Todo lo demás de la app funciona igual sin PlayStation.

**Sobre PlayStation:** Sony **no tiene una API pública** de trofeos. Esto usa los
mismos endpoints que su aplicación móvil, que es lo que hacen también PSNProfiles
y compañía. En la práctica eso significa dos cosas:

1. En vez de una clave de API se pega el **NPSSO**, que es el identificador de tu
   sesión. Se saca así: entras en playstation.com con tu cuenta y, en la misma
   pestaña, abres `https://ca.account.sony.com/api/v1/ssocookie`; sale algo como
   `{"npsso":"abc123..."}` y se copia lo de dentro de las comillas.
2. **Caduca cada dos meses más o menos.** Cuando lo haga, la app te lo dirá con
   ese mismo texto y sólo hay que repetir los tres pasos. No hay forma de
   renovarlo solo, porque no existe un usuario y clave que dar.

Sólo se lee: la app pide tus trofeos y nada más. El NPSSO se guarda como las
demás credenciales y nunca se devuelve en claro por la API.

**Miniaturas de las carátulas:** la estantería pinta las carátulas a unos
140 px de ancho, así que se guarda también la miniatura de cada una y es la que
se descarga ahí; la grande se deja para la ficha. En el móvil se nota mucho al
desplazar. Los juegos añadidos antes de esto siguen usando la grande: en
Ajustes hay un botón que les busca la suya, y se puede repetir si quedan.

**Sobre los logros de Steam:** para que Steam deje leer cuáles tienes
desbloqueados, tu perfil debe tener «Detalles del juego» en público.

---

## Probarlo en tu ordenador

**Esto es opcional** y es para quien quiera trastear con el código. Si sólo
quieres usar la app, sigue [Tener la tuya](#tener-la-tuya), que no necesita
terminal.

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

## Cómo está montado

```
api/server.js           punto de entrada en Vercel (monta la misma app Express)
server/
  app.js                fábrica de la aplicación, compartida por local y nube
  index.js              arranque local, con los estáticos servidos por Express
  db.js                 SQLite: fichero en local, Turso en la nube
  store.js              acceso a datos
  auth.js               contraseña (PBKDF2) y cookie de sesión firmada
  model.js              validación de todo lo que entra
  platforms.js          catálogo de consolas y traducción desde cada proveedor
  http.js               fetch con tiempo límite, reintentos y caché
  providers/            steamgriddb · steam · retroachievements · playstation · igdb
  routes/               auth · library · discover · settings · imagenes (intermediario de imágenes)
client/
  public/               manifiesto de la PWA, service worker e iconos
  src/components/       inicio, estantería, ficha, trofeos, vitrina, ajustes…
  src/styles/theme.css  los temas claro y oscuro como variables CSS
scripts/                generación de iconos e importación de la versión antigua
```

Las claves de API nunca llegan al navegador: la interfaz habla siempre con tu
servidor, y es él quien llama a cada servicio.

### Seguridad

- Una sola contraseña, guardada como PBKDF2-SHA512 con sal. No hay forma de
  recuperarla: apúntala en tu gestor de contraseñas.
- El secreto que firma las sesiones se genera solo y vive en la base de datos.
  Puedes fijarlo tú con `AUTH_SECRET` si quieres rotarlo.
- Sesión en cookie `HttpOnly` firmada con HMAC, válida 60 días.
- Ocho intentos fallidos bloquean el acceso 15 minutos.
- Todo `/api` salvo entrar y comprobar estado exige sesión.

---

## Licencia y avisos

El código es libre bajo la [licencia MIT](LICENSE): puedes usarlo, cambiarlo y
compartirlo.

TrophyCase es un proyecto personal sin relación con Sony Interactive
Entertainment, Valve, Nintendo, Microsoft, SteamGridDB, RetroAchievements,
Twitch ni IGDB. Sus nombres y marcas son de sus dueños. Las imágenes de los
juegos vienen de SteamGridDB y son de quienes las subieron; la app sólo enlaza a
ellas.
