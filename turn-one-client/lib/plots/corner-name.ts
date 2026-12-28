/** "T9", or how far into the lap it is when the API can't say which corner of the circuit that was. */
export const cornerName = ({ number, apex_distance_m }: { number: number | null; apex_distance_m: number }) =>
  number === null ? `${(apex_distance_m / 1000).toFixed(1)} km` : `T${number}`
