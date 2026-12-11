import { AchievementConfig, ArenaConfig, FighterConfig, OutfitConfig } from '../types/game';
import botirPortrait from '../assets/images/botir_kurash_portrait_1796979936709.jpg';
import polatPortrait from '../assets/images/polat_kurash_portrait_1796979936939.jpg';
import gayratPortrait from '../assets/images/gayrat_kurash_portrait_1796979939352.jpg';
import bekzodPortrait from '../assets/images/bekzod_kurash_portrait_1796979937951.jpg';
import alpomishPortrait from '../assets/images/alpomish_kurash_portrait_1796979938135.jpg';
import davronPortrait from '../assets/images/davron_kurash_portrait_1796979938243.jpg';

export const FIGHTERS: FighterConfig[] = [
  {
    id: 'nuras',
    name: 'BOTIR',
    title: 'Samarqand Sheri',
    origin: 'Samarqand',
    portraitUrl: botirPortrait,
    stats: { kush: 85, tezlik: 72, chidamliq: 80, texnika: 78 },
    chapanColor: '#1d4ed8', // 1. Qirollik ko‘k
    trimColor: '#eab349',
    beltColor: '#c81e1e',
    skinTone: '#d6a47e',
    hairColor: '#1b1615',
    scale: 1.0,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'bolat',
    name: 'PO‘LAT',
    title: 'Boysun Polvoni',
    origin: 'Boysun',
    portraitUrl: polatPortrait,
    stats: { kush: 92, tezlik: 65, chidamliq: 88, texnika: 70 },
    chapanColor: '#15803d', // 2. Zumrad yashil
    trimColor: '#fde047',
    beltColor: '#dc2626',
    skinTone: '#c9936d',
    hairColor: '#171413',
    scale: 1.07,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'qayrat',
    name: 'G‘AYRAT',
    title: 'Farg‘ona Lochini',
    origin: 'Farg‘ona',
    portraitUrl: gayratPortrait,
    stats: { kush: 74, tezlik: 90, chidamliq: 72, texnika: 88 },
    chapanColor: '#dc2626', // 3. Alvon qizil
    trimColor: '#fef08a',
    beltColor: '#1d4ed8',
    skinTone: '#dcad89',
    hairColor: '#1f1916',
    scale: 0.96,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'berdax',
    name: 'BEKZOD',
    title: 'Ustoz Texnik',
    origin: 'Buxoro',
    portraitUrl: bekzodPortrait,
    stats: { kush: 78, tezlik: 82, chidamliq: 76, texnika: 91 },
    chapanColor: '#6d28d9', // 4. Shohona binafsha
    trimColor: '#f3c458',
    beltColor: '#eab308',
    skinTone: '#cf9d78',
    hairColor: '#241e1b',
    scale: 0.99,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'alpamis',
    name: 'ALPOMISH',
    title: 'Ulug‘ Polvon',
    origin: 'Surxondaryo',
    portraitUrl: alpomishPortrait,
    stats: { kush: 96, tezlik: 62, chidamliq: 95, texnika: 75 },
    chapanColor: '#22252e', // 5. Qora baxmal
    trimColor: '#f59e0b',
    beltColor: '#dc2626',
    skinTone: '#c28b67',
    hairColor: '#111111',
    scale: 1.11,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'dawran',
    name: 'DAVRON',
    title: 'Xorazm Qoploni',
    origin: 'Xorazm',
    portraitUrl: davronPortrait,
    stats: { kush: 72, tezlik: 89, chidamliq: 74, texnika: 85 },
    chapanColor: '#0891b2', // 6. Moviy feruza
    trimColor: '#fbbf24',
    beltColor: '#e11d48',
    skinTone: '#d9a782',
    hairColor: '#191412',
    scale: 0.95,
    unlockCostCoins: 0,
    unlockCostGems: 0,
  },
  {
    id: 'erbol',
    name: 'JASUR',
    title: 'Zarafshon Burguti',
    origin: 'Navoiy',
    stats: { kush: 84, tezlik: 79, chidamliq: 86, texnika: 82 },
    chapanColor: '#ea580c', // 7. Olovli zarg‘aldoq
    trimColor: '#fde68a',
    beltColor: '#1e3a8a',
    skinTone: '#c9916a',
    hairColor: '#161312',
    scale: 1.02,
    unlockCostCoins: 1500,
    unlockCostGems: 0,
  },
  {
    id: 'sultan',
    name: 'SULTON',
    title: 'Oq Ipak Ustasi',
    origin: 'Toshkent',
    stats: { kush: 82, tezlik: 86, chidamliq: 84, texnika: 93 },
    chapanColor: '#e2e8f0', // 8. Oq ipak
    trimColor: '#d97706',
    beltColor: '#1d4ed8',
    skinTone: '#d49f79',
    hairColor: '#1c1816',
    scale: 1.0,
    unlockCostCoins: 2500,
    unlockCostGems: 0,
  },
  {
    id: 'timur',
    name: 'TEMUR',
    title: 'Oltin Belbog‘',
    origin: 'Shahrisabz',
    stats: { kush: 94, tezlik: 83, chidamliq: 92, texnika: 94 },
    chapanColor: '#ca8a04', // 9. Oltin sariq
    trimColor: '#fef08a',
    beltColor: '#991b1b',
    skinTone: '#cc9771',
    hairColor: '#121010',
    scale: 1.05,
    unlockCostCoins: 4000,
    unlockCostGems: 80,
  },
];

export const ARENAS: ArenaConfig[] = [
  {
    id: 'sport_zali',
    name: 'Sport saroyi',
    subtitle: 'Markaziy Kurash Saroyi',
    description: 'Muxlislar bilan to‘lgan hashamatli arena, milliy ravoqlar va yorqin projektor nuri.',
    skyTop: '#0d1526',
    skyBottom: '#1c2a44',
    accentColor: '#3b82f6',
  },
  {
    id: 'aqsham_maydani',
    name: 'Oqshom maydoni',
    subtitle: 'Shafaq Dashti va O‘tov',
    description: 'Shafaq quyoshi ostidagi maydon, naqshli oq o‘tov va olovli mash’alalar.',
    skyTop: '#24142b',
    skyBottom: '#c25b32',
    accentColor: '#f59e0b',
  },
  {
    id: 'kegeyli_arenasi',
    name: 'Registon maydoni',
    subtitle: 'Samarqand Darvozasi',
    description: 'Moviy koshinli peshtoq, minoralar va quyoshli qadimiy shahar maydoni.',
    skyTop: '#1e3a5f',
    skyBottom: '#d4a36a',
    accentColor: '#eab349',
  },
];

export const OUTFITS: OutfitConfig[] = [
  {
    id: 'milliy_kok',
    name: 'Milliy kiyim',
    subtitle: 'Ko‘k ipak naqshli chopon',
    chapanColor: '#1e40af',
    trimColor: '#facc15',
    beltColor: '#dc2626',
    priceCoins: 3000,
    priceGems: 0,
    bonusText: '+5% Oltin mukofot',
  },
  {
    id: 'altin_batir',
    name: 'Oltin Botir',
    subtitle: 'Qora-oltin bayram choponi',
    chapanColor: '#111827',
    trimColor: '#fbbf24',
    beltColor: '#b91c1c',
    priceCoins: 4500,
    priceGems: 40,
    bonusText: 'Hashamatli oltin naqsh',
  },
  {
    id: 'jasil_shonqar',
    name: 'Yashil Shunqor',
    subtitle: 'Zumrad rangli usta chopon',
    chapanColor: '#065f46',
    trimColor: '#fde047',
    beltColor: '#ea580c',
    priceCoins: 2200,
    priceGems: 0,
    bonusText: 'Farg‘ona uslubi',
  },
  {
    id: 'qizil_qaplan',
    name: 'Qizil Qoplon',
    subtitle: 'Alvon mardlik choponi',
    chapanColor: '#991b1b',
    trimColor: '#fef08a',
    beltColor: '#1e3a8a',
    priceCoins: 2800,
    priceGems: 0,
    bonusText: 'Musobaqa uslubi',
  },
];

export const ACHIEVEMENTS: AchievementConfig[] = [
  {
    id: 'first_win',
    title: 'Ilk G‘alaba',
    description: 'Birinchi marta raqibni yengish',
    target: 1,
    rewardCoins: 500,
    rewardGems: 15,
    metric: 'wins',
  },
  {
    id: 'five_wins',
    title: 'Maydon Qahramoni',
    description: '5 marta g‘alabaga erishish',
    target: 5,
    rewardCoins: 1200,
    rewardGems: 35,
    metric: 'wins',
  },
  {
    id: 'ten_throws',
    title: 'Halol Usul Ustasi',
    description: '10 marta «Usul» tashlashini bajarish',
    target: 10,
    rewardCoins: 1000,
    rewardGems: 25,
    metric: 'throws',
  },
  {
    id: 'fifty_strikes',
    title: 'Temir Bilak',
    description: '50 marta aniq zarba berish',
    target: 50,
    rewardCoins: 900,
    rewardGems: 20,
    metric: 'strikes',
  },
  {
    id: 'tourney_champ',
    title: 'Turnir G‘olibi',
    description: '8 polvonli turnirda Oltin Kubok yutish',
    target: 1,
    rewardCoins: 3000,
    rewardGems: 80,
    metric: 'tournaments',
  },
];

export function getFighterById(id: string): FighterConfig {
  return FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
}

export function getArenaById(id: string): ArenaConfig {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

export function getOutfitById(id: string | null): OutfitConfig | null {
  if (!id) return null;
  return OUTFITS.find((o) => o.id === id) ?? null;
}
