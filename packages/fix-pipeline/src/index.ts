export { ingest, initial, tickFor, DEFAULT_CONFIG } from './pipeline.ts';
export { plausible, plausibleAsWritten, type G0Verdict } from './g0.ts';
export { accuracyDivisor, sigmaFromAccuracy } from './sigma.ts';
export type {
  AccuracyConvention,
  AgentTick,
  Anchor,
  Estimate,
  IngestResult,
  PipelineConfig,
  PipelineState,
  RawFix,
  Rejection,
  Scatter,
  SigmaSource,
  StillState,
} from './types.ts';
