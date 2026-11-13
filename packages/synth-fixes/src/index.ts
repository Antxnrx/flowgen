export {
  generate,
  schedule,
  DEFAULT_START_MS,
  type AccuracyConvention,
  type GenerateOptions,
  type NoiseModel,
  type SigmaSchedule,
  type SyntheticRun,
  type TruthSample,
} from './generate.ts';
export {
  standStill,
  straightApproach,
  tangentialPass,
  boundaryLoiter,
  walkAwayAndReturn,
  WALK_MPS,
  PATTERNS,
  type StandStillOptions,
  type ApproachOptions,
  type PassOptions,
  type LoiterOptions,
  type AwayAndReturnOptions,
} from './patterns.ts';
export {
  truthAt,
  durationS,
  PATTERN_IDS,
  type Leg,
  type Path,
  type PatternId,
  type TruthPoint,
  polar,
} from './path.ts';
// The projection is attach-core's, re-exported for convenience; this package has no copy.
export { fromLocal, toLocal, type LatLon, type Local } from '@flowgen/attach-core';
export {
  FIX_COLUMNS,
  SESSION_COLUMNS,
  SESSION_UNWRITTEN,
  violation,
  type FixRow,
  type FixSource,
  type SessionRow,
} from './rows.ts';
export { toSql } from './sql.ts';
export { mulberry32, gaussian, substream } from './rng.ts';
