import type { RaceWeekend, SessionName } from "./calendar";

/**
 * The 2027 season: 24 races, 10 of them with a sprint, and the test before it. From the timetables on formula1.com,
 * read on 27 December 2026, and checked against the start times it published on 9 December. Times are UTC. When one
 * changes, change it here and raise `CHECKED_ON`: the site, the app and the calendar file all read this.
 */
export const SEASON = 2027;
export const CHECKED_ON = "2026-12-27";

/** How long each session is planned for, in minutes. A race may take longer. */
const MINUTES: Record<SessionName, number> = {
  "Day 1": 480,
  "Day 2": 480,
  "Day 3": 480,
  "Day 4": 480,
  "Practice 1": 60,
  "Practice 2": 60,
  "Practice 3": 60,
  "Sprint Qualifying": 44,
  Sprint: 60,
  Qualifying: 60,
  Race: 120,
};

const TESTING = ["Day 1", "Day 2", "Day 3", "Day 4"] as const;
const NORMAL = ["Practice 1", "Practice 2", "Practice 3", "Qualifying", "Race"] as const;
const SPRINT = ["Practice 1", "Sprint Qualifying", "Sprint", "Qualifying", "Race"] as const;

function weekend(round: number | null, [grandPrix, circuit, place, country, timeZone]: [string, string, string, string, string], names: readonly SessionName[], starts: string[]): RaceWeekend {
  return {
    raceId: round === null ? `${SEASON}-testing` : `${SEASON}-R${round}`,
    round,
    grandPrix,
    circuit,
    place,
    country,
    timeZone,
    hasSprint: names === SPRINT,
    sessions: starts.map((start, i) => {
      const startTime = new Date(`${SEASON}-${start}:00Z`);
      return { name: names[i], startTime, endTime: new Date(startTime.getTime() + MINUTES[names[i]] * 60_000) };
    }),
  };
}

export const SEASON_2027: RaceWeekend[] = [
  weekend(null, ["Pre-season testing", "Bahrain International Circuit", "Sakhir", "Bahrain", "Asia/Bahrain"], TESTING, ["02-24T04:00", "02-25T04:00", "02-26T04:00", "02-27T04:00"]),
  weekend(1, ["Bahrain Grand Prix", "Bahrain International Circuit", "Sakhir", "Bahrain", "Asia/Bahrain"], SPRINT, ["03-12T11:30", "03-12T15:30", "03-13T12:00", "03-13T16:00", "03-14T15:00"]),
  weekend(2, ["Saudi Arabian Grand Prix", "Jeddah Corniche Circuit", "Jeddah", "Saudi Arabia", "Asia/Riyadh"], NORMAL, ["03-19T13:30", "03-19T17:00", "03-20T13:30", "03-20T17:00", "03-21T18:00"]),
  weekend(3, ["Australian Grand Prix", "Albert Park Circuit", "Melbourne", "Australia", "Australia/Melbourne"], SPRINT, ["04-02T01:30", "04-02T05:30", "04-03T01:00", "04-03T05:00", "04-04T05:00"]),
  weekend(4, ["Japanese Grand Prix", "Suzuka Circuit", "Suzuka", "Japan", "Asia/Tokyo"], SPRINT, ["04-09T02:30", "04-09T06:30", "04-10T02:00", "04-10T06:00", "04-11T06:00"]),
  weekend(5, ["Chinese Grand Prix", "Shanghai International Circuit", "Shanghai", "China", "Asia/Shanghai"], NORMAL, ["04-16T05:30", "04-16T09:00", "04-17T04:30", "04-17T08:00", "04-18T07:00"]),
  weekend(6, ["Miami Grand Prix", "Miami International Autodrome", "Miami Gardens", "United States", "America/New_York"], NORMAL, ["04-30T17:30", "04-30T21:00", "05-01T16:30", "05-01T20:00", "05-02T20:00"]),
  weekend(7, ["Canadian Grand Prix", "Circuit Gilles Villeneuve", "Montréal", "Canada", "America/Toronto"], SPRINT, ["05-21T16:30", "05-21T20:30", "05-22T16:00", "05-22T20:00", "05-23T19:00"]),
  weekend(8, ["Monaco Grand Prix", "Circuit de Monaco", "Monte Carlo", "Monaco", "Europe/Monaco"], SPRINT, ["06-04T10:30", "06-04T14:30", "06-05T10:00", "06-05T14:00", "06-06T13:00"]),
  weekend(9, ["Portuguese Grand Prix", "Algarve International Circuit", "Portimão", "Portugal", "Europe/Lisbon"], NORMAL, ["06-18T12:30", "06-18T16:00", "06-19T11:30", "06-19T15:00", "06-20T14:00"]),
  weekend(10, ["British Grand Prix", "Silverstone Circuit", "Silverstone", "Great Britain", "Europe/London"], SPRINT, ["07-02T11:30", "07-02T15:30", "07-03T11:00", "07-03T15:00", "07-04T14:00"]),
  weekend(11, ["Austrian Grand Prix", "Red Bull Ring", "Spielberg", "Austria", "Europe/Vienna"], NORMAL, ["07-09T11:30", "07-09T15:00", "07-10T10:30", "07-10T14:00", "07-11T13:00"]),
  weekend(12, ["Belgian Grand Prix", "Circuit de Spa-Francorchamps", "Spa-Francorchamps", "Belgium", "Europe/Brussels"], NORMAL, ["07-23T11:30", "07-23T15:00", "07-24T10:30", "07-24T14:00", "07-25T13:00"]),
  weekend(13, ["Hungarian Grand Prix", "Hungaroring", "Budapest", "Hungary", "Europe/Budapest"], NORMAL, ["07-30T11:30", "07-30T15:00", "07-31T10:30", "07-31T14:00", "08-01T13:00"]),
  weekend(14, ["Italian Grand Prix", "Autodromo Nazionale Monza", "Monza", "Italy", "Europe/Rome"], SPRINT, ["09-03T10:30", "09-03T14:30", "09-04T10:00", "09-04T14:00", "09-05T13:00"]),
  weekend(15, ["Spanish Grand Prix", "Madring", "Madrid", "Spain", "Europe/Madrid"], NORMAL, ["09-10T11:30", "09-10T15:00", "09-11T10:30", "09-11T14:00", "09-12T13:00"]),
  weekend(16, ["Azerbaijan Grand Prix", "Baku City Circuit", "Baku", "Azerbaijan", "Asia/Baku"], NORMAL, ["09-24T08:30", "09-24T12:00", "09-25T08:30", "09-25T12:00", "09-26T11:00"]),
  weekend(17, ["Turkish Grand Prix", "Istanbul Park", "Istanbul", "Türkiye", "Europe/Istanbul"], NORMAL, ["10-01T10:30", "10-01T14:00", "10-02T09:30", "10-02T13:00", "10-03T12:00"]),
  weekend(18, ["Singapore Grand Prix", "Marina Bay Street Circuit", "Marina Bay", "Singapore", "Asia/Singapore"], NORMAL, ["10-08T09:30", "10-08T13:00", "10-09T09:30", "10-09T13:00", "10-10T12:00"]),
  weekend(19, ["United States Grand Prix", "Circuit of the Americas", "Austin", "United States", "America/Chicago"], NORMAL, ["10-22T17:30", "10-22T21:00", "10-23T17:30", "10-23T21:00", "10-24T20:00"]),
  weekend(20, ["Mexico City Grand Prix", "Autódromo Hermanos Rodríguez", "Mexico City", "Mexico", "America/Mexico_City"], NORMAL, ["10-29T17:30", "10-29T21:00", "10-30T17:30", "10-30T21:00", "10-31T20:00"]),
  weekend(21, ["São Paulo Grand Prix", "Interlagos", "São Paulo", "Brazil", "America/Sao_Paulo"], SPRINT, ["11-05T14:30", "11-05T18:30", "11-06T14:00", "11-06T18:00", "11-07T17:00"]),
  weekend(22, ["Las Vegas Grand Prix", "Las Vegas Strip Circuit", "Las Vegas", "United States", "America/Los_Angeles"], NORMAL, ["11-19T00:30", "11-19T04:00", "11-20T00:30", "11-20T04:00", "11-21T04:00"]),
  weekend(23, ["Qatar Grand Prix", "Lusail International Circuit", "Lusail", "Qatar", "Asia/Qatar"], SPRINT, ["12-03T13:30", "12-03T17:30", "12-04T14:00", "12-04T18:00", "12-05T16:00"]),
  weekend(24, ["Abu Dhabi Grand Prix", "Yas Marina Circuit", "Yas Marina", "United Arab Emirates", "Asia/Dubai"], SPRINT, ["12-10T09:30", "12-10T13:30", "12-11T10:00", "12-11T14:00", "12-12T13:00"]),
];
