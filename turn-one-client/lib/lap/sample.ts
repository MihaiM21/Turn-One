import { SAMPLE_RECORDING } from "./recording";
import { viewLap } from "./view";

/** The stretch each of its corners takes up, metres, up to the braking for the next one. The slowest point comes
    from the recording. */
const STRETCHES: [from: number, to: number][] = [
  [540, 1010],
  [1200, 1480],
  [1480, 1760],
  [3880, 4200],
  [4300, 4680],
  [4680, 5020],
  [5180, 5440],
  [5440, 5842],
];

const { stepM, channels } = SAMPLE_RECORDING;
const spans = STRETCHES.map(([fromM, toM]) => {
  const speed = channels.speed.slice(fromM / stepM, Math.floor(toM / stepM) + 1);
  return { fromM, toM, apexM: fromM + speed.indexOf(Math.min(...speed)) * stepM };
});

/** The lap every public page drives and opens: a real one, recorded with Turn One Link. */
export const LAP = viewLap(SAMPLE_RECORDING, spans);

/** Where in it the 3D car starts, seconds. */
export const START_S = LAP.time[45];
