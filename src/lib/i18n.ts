import { cookies } from "next/headers";

export type Lang = "en" | "es";
export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
];

const dict = {
  en: {
    nav_home: "Home",
    nav_games: "Games",
    nav_wallet: "Wallet",
    nav_help: "Help",
    nav_admin: "Console",
    nav_login: "Sign in",
    nav_register: "Register",
    nav_logout: "Sign out",
    balance: "Balance",
    home_kicker: "Parlamentum gold • House tables",
    home_title: "The Gilded Reels",
    home_lede: "Five reels. Five paylines. Gold on the line. Every outcome is drawn on the server and committed before the spin.",
    spin: "Spin",
    spin_again: "Spin again",
    rebet: "Rebet",
    bet: "Bet",
    bet_amount: "Bet amount",
    max_bet: "Max bet",
    win: "Win",
    no_win: "No win",
    total_win: "Total win",
    paytable: "Payout table",
    rtp: "Theoretical RTP",
    house_edge: "House edge",
    provably_fair: "Provably fair",
    server_seed_hash: "Server seed hash",
    client_seed: "Client seed",
    nonce: "Nonce",
    signin_title: "Return to the table",
    register_title: "Take your seat",
    username: "Parlamentum username",
    password: "Password",
    confirm_password: "Confirm password",
    deposit: "Deposit",
    withdraw: "Withdraw",
    deposit_request: "New deposit request",
    withdraw_request: "New withdrawal request",
    reference: "Reference code",
    amount: "Amount",
    status: "Status",
    history: "History",
    date: "Date",
    type: "Type",
    games: "Games",
    all_games: "All games",
    feature_slot: "Five-reel slot",
    feature_slot_body: "Five paylines, eight icons, live payout table.",
    feature_wheel: "Fortune wheel",
    feature_wheel_body: "Weighted segments shaped by the house — and published.",
    feature_coin: "Let it ride",
    feature_coin_body: "Double or cash out. Every flip is yours to stop.",
    play: "Play",
    welcome_18: "18+ only. Play with in-game gold only.",
    disclaimer:
      "Crown & Coin is an independent player-run casino and is not affiliated with, endorsed by, or operated by Parlamentum.",
    language: "Language",
  },
  es: {
    nav_home: "Inicio",
    nav_games: "Juegos",
    nav_wallet: "Cartera",
    nav_help: "Ayuda",
    nav_admin: "Consola",
    nav_login: "Entrar",
    nav_register: "Registrarse",
    nav_logout: "Salir",
    balance: "Saldo",
    home_kicker: "Oro de Parlamentum • Mesas de la casa",
    home_title: "Los Carretes Dorados",
    home_lede: "Cinco carretes. Cinco líneas. Oro en juego. Cada resultado se genera en el servidor y se compromete antes del giro.",
    spin: "Girar",
    spin_again: "Girar de nuevo",
    rebet: "Repetir",
    bet: "Apuesta",
    bet_amount: "Importe",
    max_bet: "Apuesta máxima",
    win: "Ganancia",
    no_win: "Sin premio",
    total_win: "Premio total",
    paytable: "Tabla de pagos",
    rtp: "RTP teórico",
    house_edge: "Ventaja de la casa",
    provably_fair: "Juego verificable",
    server_seed_hash: "Hash de semilla",
    client_seed: "Semilla del cliente",
    nonce: "Nonce",
    signin_title: "Vuelve a la mesa",
    register_title: "Toma asiento",
    username: "Usuario de Parlamentum",
    password: "Contraseña",
    confirm_password: "Repetir contraseña",
    deposit: "Depositar",
    withdraw: "Retirar",
    deposit_request: "Nueva solicitud de depósito",
    withdraw_request: "Nueva solicitud de retiro",
    reference: "Código de referencia",
    amount: "Importe",
    status: "Estado",
    history: "Historial",
    date: "Fecha",
    type: "Tipo",
    games: "Juegos",
    all_games: "Todos los juegos",
    feature_slot: "Tragaperras de cinco carretes",
    feature_slot_body: "Cinco líneas, ocho iconos y tabla de pagos pública.",
    feature_wheel: "Ruleta de la fortuna",
    feature_wheel_body: "Segmentos ponderados por la casa — y publicados.",
    feature_coin: "Déjalo correr",
    feature_coin_body: "Dobla o retira. Cada tirada es tuya para parar.",
    play: "Jugar",
    welcome_18: "Solo mayores de 18. Juega únicamente con oro del juego.",
    disclaimer:
      "Crown & Coin es un casino independiente gestionado por jugadores y no está afiliado ni respaldado por Parlamentum.",
    language: "Idioma",
  },
} as const;

export type TKey = keyof (typeof dict)["en"];

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return store.get("cc_lang")?.value === "es" ? "es" : "en";
}

export function t(lang: Lang, key: TKey): string {
  return dict[lang][key] ?? dict.en[key];
}

export async function translator(): Promise<{ lang: Lang; t: (k: TKey) => string }> {
  const lang = await getLang();
  return { lang, t: (k: TKey) => t(lang, k) };
}
