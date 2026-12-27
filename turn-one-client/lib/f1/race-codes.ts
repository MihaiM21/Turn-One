/** Three letters for a race, as on a timing screen. By the event's name: two races can share a country. */
const CODES: Record<string, string> = {
  "Australian Grand Prix": "AUS",
  "Chinese Grand Prix": "CHN",
  "Japanese Grand Prix": "JPN",
  "Bahrain Grand Prix": "BRN",
  "Saudi Arabian Grand Prix": "KSA",
  "Miami Grand Prix": "MIA",
  "Emilia Romagna Grand Prix": "EMI",
  "Canadian Grand Prix": "CAN",
  "Monaco Grand Prix": "MON",
  "Barcelona Grand Prix": "BCN",
  "Spanish Grand Prix": "ESP",
  "Austrian Grand Prix": "AUT",
  "British Grand Prix": "GBR",
  "Belgian Grand Prix": "BEL",
  "Hungarian Grand Prix": "HUN",
  "Dutch Grand Prix": "NED",
  "Italian Grand Prix": "ITA",
  "Azerbaijan Grand Prix": "AZE",
  "Singapore Grand Prix": "SGP",
  "United States Grand Prix": "USA",
  "Mexico City Grand Prix": "MEX",
  "Mexican Grand Prix": "MEX",
  "Portuguese Grand Prix": "POR",
  "Turkish Grand Prix": "TUR",
  "São Paulo Grand Prix": "SAO",
  "Las Vegas Grand Prix": "LAS",
  "Qatar Grand Prix": "QAT",
  "Abu Dhabi Grand Prix": "ABU",
}

export const raceCode = (event: string): string =>
  CODES[event] ??
  event
    .normalize("NFD")
    .replace(/[^a-z]/gi, "")
    .slice(0, 3)
    .toUpperCase()
