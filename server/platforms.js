/**
 * Catálogo canónico de plataformas.
 *
 * Cada juego de la biblioteca se archiva en exactamente UNA plataforma (el
 * subgrupo dentro del año). El resto de plataformas en las que salió el juego
 * se guardan aparte, sólo como información.
 *
 * `slug` es lo que se persiste en disco: no lo cambies sin migrar los datos.
 */

/** @typedef {{slug: string, name: string, short: string, family: string, year: number, accent: string}} Platform */

/** @type {Platform[]} */
export const PLATFORMS = [
  // --- Nintendo -----------------------------------------------------------
  { slug: 'nes', name: 'NES', short: 'NES', family: 'Nintendo', year: 1983, accent: '#c0392b' },
  { slug: 'snes', name: 'Super Nintendo', short: 'SNES', family: 'Nintendo', year: 1990, accent: '#6d4aa8' },
  { slug: 'n64', name: 'Nintendo 64', short: 'N64', family: 'Nintendo', year: 1996, accent: '#1f8a45' },
  { slug: 'gamecube', name: 'GameCube', short: 'GCN', family: 'Nintendo', year: 2001, accent: '#5b4bbd' },
  { slug: 'wii', name: 'Wii', short: 'Wii', family: 'Nintendo', year: 2006, accent: '#0aa5e8' },
  { slug: 'wiiu', name: 'Wii U', short: 'Wii U', family: 'Nintendo', year: 2012, accent: '#12b5d6' },
  { slug: 'switch', name: 'Nintendo Switch', short: 'Switch', family: 'Nintendo', year: 2017, accent: '#e4404a' },
  { slug: 'switch2', name: 'Nintendo Switch 2', short: 'Switch 2', family: 'Nintendo', year: 2025, accent: '#e4404a' },
  { slug: 'gameboy', name: 'Game Boy', short: 'GB', family: 'Nintendo', year: 1989, accent: '#7a8b3a' },
  { slug: 'gbc', name: 'Game Boy Color', short: 'GBC', family: 'Nintendo', year: 1998, accent: '#c94f9c' },
  { slug: 'gba', name: 'Game Boy Advance', short: 'GBA', family: 'Nintendo', year: 2001, accent: '#4a5fd0' },
  { slug: 'nds', name: 'Nintendo DS', short: 'DS', family: 'Nintendo', year: 2004, accent: '#8e9aa8' },
  { slug: '3ds', name: 'Nintendo 3DS', short: '3DS', family: 'Nintendo', year: 2011, accent: '#d43b3b' },
  { slug: 'virtualboy', name: 'Virtual Boy', short: 'VB', family: 'Nintendo', year: 1995, accent: '#b3231f' },

  // --- Sony ---------------------------------------------------------------
  { slug: 'ps1', name: 'PlayStation', short: 'PS1', family: 'PlayStation', year: 1994, accent: '#8d9199' },
  { slug: 'ps2', name: 'PlayStation 2', short: 'PS2', family: 'PlayStation', year: 2000, accent: '#2b3a8f' },
  { slug: 'ps3', name: 'PlayStation 3', short: 'PS3', family: 'PlayStation', year: 2006, accent: '#1f6fd0' },
  { slug: 'ps4', name: 'PlayStation 4', short: 'PS4', family: 'PlayStation', year: 2013, accent: '#0d6ec4' },
  { slug: 'ps5', name: 'PlayStation 5', short: 'PS5', family: 'PlayStation', year: 2020, accent: '#1b74e4' },
  { slug: 'psp', name: 'PSP', short: 'PSP', family: 'PlayStation', year: 2004, accent: '#4b5563' },
  { slug: 'psvita', name: 'PS Vita', short: 'Vita', family: 'PlayStation', year: 2011, accent: '#2f7ac9' },

  // --- Microsoft ----------------------------------------------------------
  { slug: 'xbox', name: 'Xbox', short: 'Xbox', family: 'Xbox', year: 2001, accent: '#107c10' },
  { slug: 'x360', name: 'Xbox 360', short: '360', family: 'Xbox', year: 2005, accent: '#5dc21e' },
  { slug: 'xone', name: 'Xbox One', short: 'One', family: 'Xbox', year: 2013, accent: '#107c10' },
  { slug: 'xseries', name: 'Xbox Series X|S', short: 'Series', family: 'Xbox', year: 2020, accent: '#0e8a0e' },

  // --- Sega ---------------------------------------------------------------
  { slug: 'sms', name: 'Master System', short: 'SMS', family: 'Sega', year: 1985, accent: '#1f6fd0' },
  { slug: 'megadrive', name: 'Mega Drive / Genesis', short: 'MD', family: 'Sega', year: 1988, accent: '#1a56b0' },
  { slug: 'segacd', name: 'Sega CD', short: 'SCD', family: 'Sega', year: 1991, accent: '#2a5fa8' },
  { slug: 'sega32x', name: 'Sega 32X', short: '32X', family: 'Sega', year: 1994, accent: '#c0392b' },
  { slug: 'saturn', name: 'Sega Saturn', short: 'Saturn', family: 'Sega', year: 1994, accent: '#3b4a6b' },
  { slug: 'dreamcast', name: 'Dreamcast', short: 'DC', family: 'Sega', year: 1998, accent: '#e07b39' },
  { slug: 'gamegear', name: 'Game Gear', short: 'GG', family: 'Sega', year: 1990, accent: '#2f3640' },

  // --- Ordenador ----------------------------------------------------------
  { slug: 'pc', name: 'PC', short: 'PC', family: 'PC', year: 1980, accent: '#66c0f4' },
  { slug: 'mac', name: 'Mac', short: 'Mac', family: 'PC', year: 1984, accent: '#8e9aa8' },
  { slug: 'linux', name: 'Linux', short: 'Linux', family: 'PC', year: 1993, accent: '#e0a63b' },
  { slug: 'amiga', name: 'Amiga', short: 'Amiga', family: 'PC', year: 1985, accent: '#b0473a' },
  { slug: 'dos', name: 'MS-DOS', short: 'DOS', family: 'PC', year: 1981, accent: '#4b5563' },
  { slug: 'msx', name: 'MSX', short: 'MSX', family: 'PC', year: 1983, accent: '#c0392b' },

  // --- Atari --------------------------------------------------------------
  { slug: 'atari2600', name: 'Atari 2600', short: '2600', family: 'Atari', year: 1977, accent: '#8a6d3b' },
  { slug: 'atari7800', name: 'Atari 7800', short: '7800', family: 'Atari', year: 1986, accent: '#a0522d' },
  { slug: 'lynx', name: 'Atari Lynx', short: 'Lynx', family: 'Atari', year: 1989, accent: '#d4a017' },
  { slug: 'jaguar', name: 'Atari Jaguar', short: 'Jaguar', family: 'Atari', year: 1993, accent: '#b8860b' },

  // --- Otras --------------------------------------------------------------
  { slug: 'pcengine', name: 'PC Engine / TurboGrafx-16', short: 'PCE', family: 'Otras', year: 1987, accent: '#e07b39' },
  { slug: 'neogeo', name: 'Neo Geo', short: 'Neo Geo', family: 'Otras', year: 1990, accent: '#c0392b' },
  { slug: '3do', name: '3DO', short: '3DO', family: 'Otras', year: 1993, accent: '#4b5563' },
  { slug: 'wonderswan', name: 'WonderSwan', short: 'WS', family: 'Otras', year: 1999, accent: '#5b7a8a' },
  { slug: 'colecovision', name: 'ColecoVision', short: 'Coleco', family: 'Otras', year: 1982, accent: '#8a6d3b' },
  { slug: 'intellivision', name: 'Intellivision', short: 'INTV', family: 'Otras', year: 1979, accent: '#8a6d3b' },
  { slug: 'arcade', name: 'Arcade', short: 'Arcade', family: 'Otras', year: 1975, accent: '#e4404a' },
  { slug: 'android', name: 'Android', short: 'Android', family: 'Móvil', year: 2008, accent: '#3ddc84' },
  { slug: 'ios', name: 'iOS', short: 'iOS', family: 'Móvil', year: 2008, accent: '#8e9aa8' },
  { slug: 'browser', name: 'Navegador', short: 'Web', family: 'Otras', year: 1995, accent: '#66c0f4' },
  { slug: 'other', name: 'Otra plataforma', short: 'Otra', family: 'Otras', year: 9999, accent: '#8e9aa8' },
];

/** Orden en el que se muestran las familias en el selector. */
export const FAMILY_ORDER = ['Nintendo', 'PlayStation', 'Xbox', 'Sega', 'PC', 'Atari', 'Móvil', 'Otras'];

const BY_SLUG = new Map(PLATFORMS.map((p) => [p.slug, p]));

/** @param {string} slug */
export function getPlatform(slug) {
  return BY_SLUG.get(slug) ?? null;
}

/** @param {string} slug */
export function isPlatform(slug) {
  return BY_SLUG.has(slug);
}

/** Nombre bonito, con reserva por si llega un slug desconocido. @param {string} slug */
export function platformName(slug) {
  return BY_SLUG.get(slug)?.name ?? slug;
}

/**
 * Mantiene sólo slugs válidos, sin duplicados, en el orden del catálogo.
 * @param {unknown} slugs
 * @returns {string[]}
 */
/**
 * Qué servicio de logros le toca a cada plataforma.
 *
 * No es una restricción, es a quién se le pregunta primero: PSN sólo tiene
 * trofeos de PS3 en adelante, Steam sólo del ordenador, y para todo lo demás
 * —incluidas la PS1 y la PS2— el único sitio donde hay logros es
 * RetroAchievements. Las consolas modernas de Nintendo y Xbox no tienen logros
 * en ningún servicio al que se pueda preguntar, así que ahí lo que vale es
 * apuntarlos a mano; se sugiere RetroAchievements igualmente porque no hay
 * nada mejor que ofrecer y los tres siguen estando a un toque.
 */
const FUENTE_POR_PLATAFORMA = {
  playstation: ['ps3', 'ps4', 'ps5', 'psvita'],
  steam: ['pc', 'mac', 'linux'],
};

/**
 * @param {string} slug
 * @returns {'playstation'|'steam'|'retroachievements'}
 */
export function trophySourceFor(slug) {
  for (const [fuente, plataformas] of Object.entries(FUENTE_POR_PLATAFORMA)) {
    if (plataformas.includes(slug)) return /** @type {any} */ (fuente);
  }
  return 'retroachievements';
}

export function normalisePlatforms(slugs) {
  if (!Array.isArray(slugs)) return [];
  const seen = new Set();
  for (const slug of slugs) {
    if (typeof slug === 'string' && BY_SLUG.has(slug)) seen.add(slug);
  }
  return PLATFORMS.filter((p) => seen.has(p.slug)).map((p) => p.slug);
}

// ---------------------------------------------------------------------------
// Traducción desde proveedores externos
// ---------------------------------------------------------------------------

/**
 * IGDB platform id -> slug canónico.
 * https://api-docs.igdb.com/#platform
 */
export const IGDB_PLATFORM_MAP = {
  3: 'linux', 4: 'n64', 5: 'wii', 6: 'pc', 7: 'ps1', 8: 'ps2', 9: 'ps3', 11: 'xbox',
  12: 'x360', 13: 'dos', 14: 'mac', 15: 'pc', 16: 'other', 18: 'nes', 19: 'sms',
  20: 'nds', 21: 'gamecube', 22: 'gbc', 23: 'dreamcast', 24: 'gba', 25: 'other',
  26: 'other', 27: 'msx', 29: 'megadrive', 30: 'sega32x', 32: 'saturn', 33: 'gameboy',
  34: 'android', 35: 'gamegear', 37: '3ds', 38: 'psp', 39: 'ios', 41: 'wiiu',
  46: 'psvita', 48: 'ps4', 49: 'xone', 50: '3do', 52: 'arcade', 57: 'wonderswan',
  58: 'snes', 59: 'atari2600', 60: 'atari7800', 61: 'lynx', 62: 'jaguar',
  63: 'other', 64: 'sms', 65: 'other', 66: 'other', 67: 'intellivision',
  68: 'colecovision', 69: 'other', 70: 'other', 72: 'other', 78: 'segacd',
  80: 'neogeo', 82: 'browser', 86: 'pcengine', 87: 'virtualboy', 88: 'other',
  99: 'other', 114: 'amiga', 130: 'switch', 137: '3ds', 159: 'nds', 167: 'ps5',
  169: 'xseries', 274: 'other', 306: 'other', 339: 'sms', 341: 'megadrive',
  508: 'switch2',
};

/**
 * Traduce el nombre de consola que devuelve RetroAchievements. Es más fiable
 * que el ID numérico porque RA añade consolas nuevas cada poco.
 * @param {string} consoleName
 * @returns {string|null}
 */
export function platformFromRaConsoleName(consoleName) {
  if (!consoleName) return null;
  const n = consoleName.toLowerCase().trim();
  /** @type {[RegExp, string][]} */
  const rules = [
    [/^nintendo 64/, 'n64'],
    [/^nintendo ds/, 'nds'],
    [/^nintendo dsi/, 'nds'],
    [/^nintendo 3ds/, '3ds'],
    [/game ?boy advance/, 'gba'],
    [/game ?boy color/, 'gbc'],
    [/game ?boy/, 'gameboy'],
    [/virtual ?boy/, 'virtualboy'],
    [/game ?cube/, 'gamecube'],
    [/wii ?u/, 'wiiu'],
    [/\bwii\b/, 'wii'],
    [/super nintendo|\bsnes\b|super famicom/, 'snes'],
    [/\bnes\b|famicom|nintendo entertainment/, 'nes'],
    [/playstation 5|\bps5\b/, 'ps5'],
    [/playstation 4|\bps4\b/, 'ps4'],
    [/playstation 3|\bps3\b/, 'ps3'],
    [/playstation 2|\bps2\b/, 'ps2'],
    [/portable|\bpsp\b/, 'psp'],
    [/vita/, 'psvita'],
    [/playstation/, 'ps1'],
    [/mega drive|genesis/, 'megadrive'],
    [/sega cd|mega[- ]cd/, 'segacd'],
    [/32x/, 'sega32x'],
    [/master system/, 'sms'],
    [/game gear/, 'gamegear'],
    [/saturn/, 'saturn'],
    [/dreamcast/, 'dreamcast'],
    [/sg-?1000/, 'other'],
    [/pc engine|turbografx|pc-?fx/, 'pcengine'],
    [/neo ?geo/, 'neogeo'],
    [/atari 2600/, 'atari2600'],
    [/atari 7800/, 'atari7800'],
    [/lynx/, 'lynx'],
    [/jaguar/, 'jaguar'],
    [/3do/, '3do'],
    [/colecovision/, 'colecovision'],
    [/intellivision/, 'intellivision'],
    [/wonderswan/, 'wonderswan'],
    [/msx/, 'msx'],
    [/amiga/, 'amiga'],
    [/arcade|arcadia|fbneo/, 'arcade'],
    [/ms-?dos|pc-?8|pc-?9/, 'dos'],
    [/windows|\bpc\b/, 'pc'],
  ];
  for (const [re, slug] of rules) {
    if (re.test(n)) return slug;
  }
  return null;
}

/**
 * Las "plataformas" de SteamGridDB son tiendas, no consolas, así que dicen muy
 * poco: casi todas implican simplemente PC. La única que apunta a una consola
 * es la eShop de Nintendo, y aun así sin decir cuál —Switch, Wii U o 3DS—, por
 * lo que se sugiere la más probable a día de hoy.
 *
 * Para saber de verdad en qué consolas salió un juego hace falta IGDB.
 *
 * @param {unknown} types
 * @returns {string[]}
 */
export function platformsFromSgdbTypes(types) {
  if (!Array.isArray(types)) return [];
  const tiendas = new Set(types.map((t) => String(t)));
  const pcStores = ['steam', 'gog', 'egs', 'origin', 'bnet', 'uplay', 'flashpoint'];
  /** @type {string[]} */
  const slugs = [];
  if (pcStores.some((tienda) => tiendas.has(tienda))) slugs.push('pc');
  if (tiendas.has('eshop')) slugs.push('switch');
  return slugs;
}
