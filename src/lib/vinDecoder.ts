export interface LocalVinInfo {
  vin: string;
  marca?: string;
  ano?: string;
  regiao?: string;
  isValid: boolean;
}

// ISO 3779 World Manufacturer Identifier (WMI) map focusing on vehicles sold in Brazil & EVs
const WMI_BRAND_MAP: Record<string, string> = {
  // BYD (China / Global / Brazil)
  LGX: 'BYD',
  LC0: 'BYD',
  LPE: 'BYD',
  LJD: 'BYD',
  '98R': 'BYD',
  // GWM / Haval / Ora
  LGW: 'GWM',
  // Chery / Caoa Chery
  LVV: 'Caoa Chery',
  LVT: 'Caoa Chery',
  '98E': 'Caoa Chery',
  // Fiat / Stellantis Brazil & Mercosur
  '9BD': 'Fiat',
  ZFA: 'Fiat',
  '988': 'Jeep',
  '98P': 'RAM',
  // Volkswagen
  '9BW': 'Volkswagen',
  WVW: 'Volkswagen',
  '8AW': 'Volkswagen',
  '3VW': 'Volkswagen',
  // Chevrolet / GM
  '9BG': 'Chevrolet',
  '8AG': 'Chevrolet',
  '1G1': 'Chevrolet',
  KL1: 'Chevrolet',
  // Ford
  '9BF': 'Ford',
  '8AF': 'Ford',
  '1FA': 'Ford',
  WF0: 'Ford',
  // Hyundai
  '9BH': 'Hyundai',
  KMH: 'Hyundai',
  KMF: 'Hyundai',
  // Toyota
  '9BR': 'Toyota',
  '8AJ': 'Toyota',
  JTD: 'Toyota',
  JTE: 'Toyota',
  JTM: 'Toyota',
  // Honda
  '93H': 'Honda',
  JHM: 'Honda',
  '1HG': 'Honda',
  // Renault
  '93Y': 'Renault',
  VF1: 'Renault',
  // Nissan
  '94D': 'Nissan',
  JN1: 'Nissan',
  '3N1': 'Nissan',
  // Peugeot / Citroën
  '936': 'Peugeot',
  VF3: 'Peugeot',
  '935': 'Citroën',
  VF7: 'Citroën',
  // Mitsubishi / Suzuki / Kia / Subaru
  '93X': 'Mitsubishi',
  JMB: 'Mitsubishi',
  KNA: 'Kia',
  KND: 'Kia',
  '93V': 'Suzuki',
  JF1: 'Subaru',
  // Premium & EVs
  '98M': 'BMW',
  WBA: 'BMW',
  WBS: 'BMW',
  WBY: 'BMW',
  WDB: 'Mercedes-Benz',
  WDC: 'Mercedes-Benz',
  WDD: 'Mercedes-Benz',
  W1K: 'Mercedes-Benz',
  W1N: 'Mercedes-Benz',
  WAU: 'Audi',
  '93U': 'Audi',
  YV1: 'Volvo',
  YV4: 'Volvo',
  WP0: 'Porsche',
  WP1: 'Porsche',
  '5YJ': 'Tesla',
  '7SA': 'Tesla',
  LRW: 'Tesla',
  LVS: 'JAC Motors',
  LJ1: 'JAC Motors',
  LNB: 'BAIC',
  L6T: 'Geely',
  LSJ: 'MG',
  SAL: 'Land Rover',
  SAD: 'Jaguar',
};

// ISO 3779 10th character model year mapping (2001–2030 prioritized)
const YEAR_CODE_MAP: Record<string, string> = {
  '1': '2001',
  '2': '2002',
  '3': '2003',
  '4': '2004',
  '5': '2005',
  '6': '2006',
  '7': '2007',
  '8': '2008',
  '9': '2009',
  A: '2010',
  B: '2011',
  C: '2012',
  D: '2013',
  E: '2014',
  F: '2015',
  G: '2016',
  H: '2017',
  J: '2018',
  K: '2019',
  L: '2020',
  M: '2021',
  N: '2022',
  P: '2023',
  R: '2024',
  S: '2025',
  T: '2026',
  V: '2027',
  W: '2028',
  X: '2029',
  Y: '2030',
};

function getRegionFromFirstChar(ch: string): string | undefined {
  if ('12345'.includes(ch)) return 'América do Norte';
  if ('67'.includes(ch)) return 'Oceania';
  if ('89'.includes(ch)) return 'América do Sul';
  if ('ABCDEFGH'.includes(ch)) return 'África';
  if ('JKLMNPR'.includes(ch)) return 'Ásia';
  if ('STUVWXYZ'.includes(ch)) return 'Europa';
  return undefined;
}

export function isValidVin(raw: string): boolean {
  const cleaned = raw.trim().toUpperCase();
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(cleaned);
}

export function decodeVinLocally(raw: string): LocalVinInfo {
  const vin = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!isValidVin(vin)) {
    return { vin, isValid: false };
  }
  const wmi = vin.slice(0, 3);
  const yearChar = vin[9];
  return {
    vin,
    marca: WMI_BRAND_MAP[wmi],
    ano: YEAR_CODE_MAP[yearChar],
    regiao: getRegionFromFirstChar(vin[0]),
    isValid: true,
  };
}
