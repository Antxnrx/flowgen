/**
 * The harness page: DOM, canvas, input. **Drawing only.** Every value shown comes from
 * `../model.ts`, which takes it off a `@flowgen/sim` frame; nothing here computes a
 * containment, a state or an earcon decision.
 *
 * Typechecked by `apps/harness/tsconfig.json` (lib `dom`), not the root config, so the
 * packages are never checked with browser globals in scope.
 */
import { P_ATTACH, P_DETACH, toLocal } from '@flowgen/attach-core';
import type { State } from '@flowgen/attach-state';
import { checkV1, serializeWalk, type Overrides } from '@flowgen/sim';
import {
  advance,
  clampIndex,
  DEFAULT_SYNTH,
  frameView,
  KNOBS,
  loadSynthetic,
  loadWalkText,
  markers,
  nearestIndex,
  nextMarker,
  originOf,
  overridesFrom,
  pExitSeries,
  pSeries,
  simulate,
  spans,
  stateSeries,
  STILL_NOTES,
  stillSeries,
  SUPPRESSION_NOTES,
  SYNTH_PATTERNS,
  tOfX,
  xOfT,
  type FrameView,
  type Loaded,
  type Marker,
  type Simulation,
  type SynthPattern,
  type SynthSpec,
} from '../model.ts';

// --- dom ----------------------------------------------------------------------------------

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};
const css = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const STATE_COLOR = (s: State): string => css(`--${s}`);

const boxCanvas = $<HTMLCanvasElement>('box');
const timeCanvas = $<HTMLCanvasElement>('timeline');

// --- app state ----------------------------------------------------------------------------

let loaded: Loaded;
let base: Simulation; // recorded setup, no overrides — for "was → now" counts
let sim: Simulation;
let ms: Marker[] = [];
let ts: number[] = [];
let pS: (number | null)[] = [];
let pX: (number | null)[] = [];
let idx = 0;
let playing = false;
let playheadT = 0;
let lastRaf = 0;
let extentM = 20;
const edits: Record<string, number> = {};
let exitedIgnored: boolean | undefined;

// --- load and run -------------------------------------------------------------------------

function setLoaded(l: Loaded, keepIndex = false): void {
  loaded = l;
  for (const k of Object.keys(edits)) delete edits[k];
  exitedIgnored = undefined;
  base = simulate(l, {}, () => performance.now());
  extentM = fitExtent(base);
  $('origin').textContent = l.origin;
  const v1 = checkV1(l.walk).find((v) => v.session === l.sessionId);
  const badge = $('v1');
  badge.className = `badge ${v1?.ok === false ? 'bad' : v1?.ok ? 'ok' : ''}`;
  badge.textContent =
    v1 === undefined || v1.ok === null ? 'V1 no live record' : v1.ok ? `V1 ok · ${v1.recorded} transitions reproduce` : `V1 FAIL at #${v1.firstMismatch?.index}`;
  buildKnobs();
  rerun(keepIndex ? idx : 0);
}

function rerun(keep: number): void {
  const o: Overrides = overridesFrom(base.setup, base.setup.agents[0]!.id, edits, exitedIgnored);
  sim = Object.keys(o).length === 0 ? base : simulate(loaded, o, () => performance.now());
  ms = markers(sim.result);
  ts = sim.result.frames.map((f) => f.t);
  pS = pSeries(sim.result);
  pX = pExitSeries(sim);
  idx = clampIndex(keep, ts.length);
  playheadT = ts[idx] ?? 0;
  renderKnobState(o);
  renderEvents();
  draw();
}

/** Metres from the anchor the box shows: the walk's extent, or the exit ring, whichever is larger. */
function fitExtent(s: Simulation): number {
  const ds: number[] = [];
  for (let i = 0; i < s.result.frames.length; i++) {
    const v = frameView(s, i);
    ds.push(Math.hypot(v.raw.x, v.raw.y));
  }
  ds.sort((a, b) => a - b);
  const p98 = ds[Math.floor(ds.length * 0.98)] ?? 0;
  const a = s.setup.agents[0]!;
  return Math.max(a.radiusM * a.tunables.exitRatio * 1.3, p98 * 1.08, 5);
}

// --- controls -----------------------------------------------------------------------------

function synthSpec(): SynthSpec {
  return {
    pattern: $<HTMLSelectElement>('pattern').value as SynthPattern,
    seed: Number($<HTMLInputElement>('seed').value),
    sigmaM: Number($<HTMLInputElement>('sigma').value),
    radiusM: Number($<HTMLInputElement>('radius').value),
  };
}

function loadSynth(): void {
  try {
    const spec = synthSpec();
    setLoaded(loadSynthetic(spec));
    $('loadErr').textContent = '';
    writeHash();
  } catch (e) {
    $('loadErr').textContent = String((e as Error).message);
  }
}

let walkText: { text: string; name: string } | null = null;
function loadFile(text: string, name: string, session?: string): void {
  try {
    const l = loadWalkText(text, name, session);
    walkText = { text, name };
    const sel = $<HTMLSelectElement>('session');
    sel.replaceChildren(
      ...l.walk.sessions.map((s) => new Option(`${s.label ?? s.id} · ${s.source} · ${s.fixes.length} fixes`, s.id, false, s.id === l.sessionId)),
    );
    tab('file');
    setLoaded(l);
    $('loadErr').textContent = '';
  } catch (e) {
    $('loadErr').textContent = `${name}: ${(e as Error).message}`;
  }
}

function tab(which: 'synth' | 'file'): void {
  $('tabSynth').setAttribute('aria-pressed', String(which === 'synth'));
  $('tabFile').setAttribute('aria-pressed', String(which === 'file'));
  $('srcSynth').hidden = which !== 'synth';
  $('srcFile').hidden = which !== 'file';
}

function buildKnobs(): void {
  const host = $('knobs');
  host.replaceChildren();
  const id = base.setup.agents[0]!.id;
  let group = '';
  for (const k of KNOBS) {
    if (k.group !== group) {
      group = k.group;
      const h = document.createElement('h2');
      h.textContent = group === 'agent' ? `agent_bubble · ${id}` : group === 'pipeline' ? 'fix-pipeline (G0, G1)' : 'earcon ladder (doc 06)';
      host.append(h);
    }
    const row = document.createElement('div');
    row.className = 'knob';
    row.dataset.knob = k.id;
    const lab = document.createElement('label');
    lab.className = 'k';
    lab.htmlFor = `knob-${k.id}`;
    lab.innerHTML = `${k.label}<small>${k.unit}</small>`;
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `knob-${k.id}`;
    input.step = String(k.step);
    input.min = String(k.min);
    input.value = String(k.read(base.setup, id));
    input.addEventListener('input', () => {
      const v = Number(input.value);
      if (input.value === '' || !Number.isFinite(v) || v < k.min) return;
      edits[k.id] = v;
      scheduleRerun();
    });
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = k.note;
    row.append(lab, input, note);
    host.append(row);
  }
  $<HTMLInputElement>('exitedIgnored').checked = base.setup.exitedCountsAsIgnored;
}

let pending = 0;
function scheduleRerun(): void {
  clearTimeout(pending);
  pending = window.setTimeout(() => rerun(idx), 120);
}

function renderKnobState(o: Overrides): void {
  const id = base.setup.agents[0]!.id;
  for (const k of KNOBS) {
    const row = document.querySelector<HTMLElement>(`[data-knob="${k.id}"]`);
    row?.classList.toggle('changed', k.read(sim.setup, id) !== k.read(base.setup, id));
  }
  const r = sim.result;
  const b = base.result;
  const count = (x: typeof r, f: (e: (typeof r.transitions)[number]) => boolean): number => x.transitions.filter(f).length;
  const line = (name: string, was: number, now: number): string => `${name.padEnd(12)}${String(now).padStart(5)}${was !== now ? `   was ${was}` : ''}`;
  const chimes = (x: typeof r): number => x.earconEvents.filter((e) => e.suppressedBy === null).length;
  const supp = (x: typeof r): number => x.earconEvents.filter((e) => e.suppressedBy !== null).length;
  const rej = (x: typeof r): number => x.frames.filter((f) => f.rejected).length;
  const frozen = (x: typeof r): number => x.frames.filter((f) => f.estimate?.still === 'frozen').length;
  $('runinfo').textContent = [
    Object.keys(o).length ? `overrides ${JSON.stringify(o)}` : 'overrides none — the recorded setup',
    `ran ${sim.result.frames.length} fixes in ${sim.ms.toFixed(0)} ms`,
    '',
    line('transitions', b.transitions.length, r.transitions.length),
    line('attaches', count(b, (e) => e.toState === 'attached' && e.fromState === 'pulling'), count(r, (e) => e.toState === 'attached' && e.fromState === 'pulling')),
    line('stretches', count(b, (e) => e.toState === 'stretching'), count(r, (e) => e.toState === 'stretching')),
    line('detaches', count(b, (e) => e.toState === 'cooldown'), count(r, (e) => e.toState === 'cooldown')),
    line('chimes', chimes(b), chimes(r)),
    line('suppressed', supp(b), supp(r)),
    line('G0 rejected', rej(b), rej(r)),
    line('G1 frozen', frozen(b), frozen(r)),
    ...r.warnings.map((w) => `\nwarning: ${w}`),
  ].join('\n');
}

// --- events list --------------------------------------------------------------------------

function renderEvents(): void {
  const t0 = ts[0] ?? 0;
  const list = $('evlist');
  list.replaceChildren(
    ...ms.map((m) => {
      const row = document.createElement('div');
      row.className = `ev ${m.kind}`;
      row.dataset.i = String(m.i);
      row.innerHTML = `<span class="t">${((m.t - t0) / 1000).toFixed(0)} s</span><span class="d"></span>`;
      row.querySelector('.d')!.textContent = m.detail;
      row.addEventListener('click', () => seek(m.i));
      return row;
    }),
  );
  if (ms.length === 0) list.innerHTML = '<div class="ev"><span></span><span class="d note">no transitions, chimes or rejections</span></div>';
}

function highlightEvents(): void {
  let cur: HTMLElement | null = null;
  for (const el of $('evlist').children as HTMLCollectionOf<HTMLElement>) {
    const on = el.dataset.i !== undefined && Number(el.dataset.i) === idx;
    el.classList.toggle('cur', on);
    if (on && !cur) cur = el;
  }
  cur?.scrollIntoView({ block: 'nearest' });
}

// --- readout ------------------------------------------------------------------------------

const n2 = (x: number | null | undefined, d = 2): string => (x === null || x === undefined || !Number.isFinite(x) ? '–' : x.toFixed(d));

function renderReadout(v: FrameView): void {
  const a = v.agents[0]!;
  const st = $('state');
  st.textContent = a.stateName;
  st.style.color = STATE_COLOR(a.state);
  $('stateSub').textContent = `${a.id} · ${n2(a.inStateS, 0)} s in state · mode ${a.mode ?? '– (no tick)'}`;

  const test = (name: string, b: boolean): string => `<span class="${b ? 'pass' : 'fail'}">${name} ${b ? '✓' : '✗'}</span>`;
  const rows: Array<[string, string]> = [];
  rows.push([
    'p inside R',
    a.p === null
      ? '– (fix rejected)'
      : `<span class="big">${a.p.toFixed(3)}</span><br>${test(`attach ≥ ${P_ATTACH}`, a.p >= P_ATTACH)} · ${test(`pull ≥ ${a.notifyThreshold}`, a.p >= a.notifyThreshold)}`,
  ]);
  rows.push([
    'p inside exit',
    a.pExit === null ? '–' : `<span class="big">${a.pExit.toFixed(3)}</span><br>${test(`detach ≤ ${P_DETACH}`, a.pExit <= P_DETACH)} · ring ${a.exitRatio}R`,
  ]);
  rows.push(['d', `${n2(a.dM)} m   R ${n2(a.radiusM, 1)} · exit ${n2(a.exitRadiusM, 1)} m`]);
  if (v.estimate) {
    rows.push(['σ (1σ)', `${n2(v.estimate.sigmaM)} m · ${v.estimate.sigmaSource}${v.estimate.sigmaSource === 'scatter' ? ` n=${v.estimate.nScatter}` : ''}`]);
    rows.push(['G1', STILL_NOTES[v.estimate.still]]);
    rows.push(['speed', `${n2(v.estimate.speedMps)} m/s · steps ${v.estimate.stepsKnown ? v.estimate.steps : 'no pedometer'}`]);
  } else {
    rows.push(['σ (1σ)', '– no estimate: G0 discarded this fix']);
  }
  if (a.hold) {
    rows.push([
      `${a.hold.gate} hold`,
      `${n2(a.hold.heldS, 1)} of ${n2(a.hold.needS, 1)} s${a.hold.needSteps !== null ? ` · ${a.hold.steps} of ${a.hold.needSteps} steps` : ''}`,
    ]);
  }
  if (a.edges) rows.push(['edges at σ', `attach ≤ ${n2(a.edges.attachM, 1)} · pull ≤ ${n2(a.edges.earconM, 1)} · detach ≥ ${n2(a.edges.detachM, 1)} m`]);
  if (v.truth) rows.push(['truth', `d ${n2(Math.hypot(v.truth.x, v.truth.y))} m · σ ${n2(v.truth.sigmaM)} m · ${n2(v.truth.speedMps)} m/s`]);
  rows.push(['raw fix', `accuracy ${n2(v.raw.accuracyM)} m (${v.raw.convention})`]);
  $('nums').innerHTML = rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('');

  const lines: string[] = [];
  if (v.rejected) lines.push(`<div style="color:var(--bad)">G0 rejected · ${v.rejected.reason} · ${n2(v.rejected.vMps)} m/s</div>`);
  if (a.transition) lines.push(`<div>${a.transition.gate}: ${a.transition.fromState} → <b style="color:${STATE_COLOR(a.transition.toState)}">${a.transition.toState}</b></div>`);
  const d = v.earcon.decision;
  if (d.kind === 'chime') lines.push(`<div style="color:var(--pulling)">♪ earcon chime · ${d.agentId} · p ${n2(d.p)}</div>`);
  if (d.kind === 'suppressed') lines.push(`<div style="color:#d6b25e">earcon suppressed: ${d.suppressedBy} — ${SUPPRESSION_NOTES[d.suppressedBy]}</div>`);
  for (const o of v.earcon.outcomes) lines.push(`<div class="note">earlier chime for ${o.agentId} resolved: ${o.outcome}</div>`);
  $('thisfix').innerHTML = lines.join('');
}

// --- the box ------------------------------------------------------------------------------

function sized(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(c.clientWidth * dpr));
  const h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string, dash: number[] = [], width = 1.5): void {
  if (!(r > 0) || !Number.isFinite(r)) return;
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left'): void {
  ctx.font = '12px ui-monospace,SFMono-Regular,Menlo,monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width;
  const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  ctx.fillStyle = '#0a0b0dd0';
  ctx.fillRect(x0 - 3, y - 8, w + 6, 16);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawBox(v: FrameView): void {
  const ctx = sized(boxCanvas);
  const W = boxCanvas.clientWidth;
  const H = boxCanvas.clientHeight;
  ctx.fillStyle = css('--bg');
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2;
  const s = (Math.min(W, H) / 2 - 24) / extentM; // px per metre
  const X = (x: number): number => cx + x * s;
  const Y = (y: number): number => cy - y * s;

  // grid, 5 m or 10 m
  const g = extentM > 40 ? 10 : 5;
  ctx.strokeStyle = '#171a1f';
  ctx.lineWidth = 1;
  for (let m = -Math.ceil(extentM * 2 / g) * g; m <= extentM * 2; m += g) {
    ctx.beginPath();
    ctx.moveTo(X(m), 0);
    ctx.lineTo(X(m), H);
    ctx.moveTo(0, Y(m));
    ctx.lineTo(W, Y(m));
    ctx.stroke();
  }
  // scale bar
  ctx.strokeStyle = css('--dim');
  ctx.beginPath();
  ctx.moveTo(14, H - 16);
  ctx.lineTo(14 + g * s, H - 16);
  ctx.stroke();
  label(ctx, `${g} m · grid`, 14 + g * s + 6, H - 16, css('--dim'));
  label(ctx, 'N ↑', W - 14, 16, css('--dim'), 'right');

  // trails: last 60 s of raw fixes and estimates, and truth
  const from = Math.max(0, v.i - 60);
  const frames = sim.result.frames;
  ctx.fillStyle = '#6b728088';
  for (let k = from; k <= v.i; k++) {
    const fv = frames[k]!;
    const p = localOf(fv.fix);
    ctx.fillRect(X(p.x) - 1.5, Y(p.y) - 1.5, 3, 3);
  }
  if (loaded.truth) {
    ctx.strokeStyle = '#f9fafb44';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = from; k <= v.i; k++) {
      const t = loaded.truth[k]!;
      if (k === from) ctx.moveTo(X(t.x), Y(t.y));
      else ctx.lineTo(X(t.x), Y(t.y));
    }
    ctx.stroke();
  }
  ctx.strokeStyle = '#eef0f388';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let started = false;
  for (let k = from; k <= v.i; k++) {
    const e = frames[k]!.estimate;
    if (!e) continue;
    const p = localOf(e);
    if (!started) ctx.moveTo(X(p.x), Y(p.y));
    else ctx.lineTo(X(p.x), Y(p.y));
    started = true;
  }
  ctx.stroke();

  // agents: R, exit ring, and the three gate edges at this fix's σ
  for (const [n, a] of v.agents.entries()) {
    const ax = X(a.at.x);
    const ay = Y(a.at.y);
    const col = STATE_COLOR(a.state);
    ctx.beginPath();
    ctx.arc(ax, ay, a.radiusM * s, 0, Math.PI * 2);
    ctx.fillStyle = `${col}1f`;
    ctx.fill();
    ring(ctx, ax, ay, a.radiusM * s, col, [], n === 0 ? 2.5 : 1.5);
    ring(ctx, ax, ay, a.exitRadiusM * s, css('--exit'), [8, 6], 1.5);
    if (n === 0 && a.edges) {
      ring(ctx, ax, ay, a.edges.attachM * s, css('--attached'), [2, 4], 1.25);
      ring(ctx, ax, ay, Math.min(a.edges.earconM, extentM * 3) * s, css('--pulling'), [2, 4], 1.25);
      ring(ctx, ax, ay, a.edges.detachM * s, css('--exit'), [2, 4], 1.25);
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    ctx.fill();
    // labels down the 45° south-east ray, so they do not sit on the walk (which runs N–S by default)
    const lab = (r: number, text: string, color: string, dy = 0): void => {
      if (!(r > 0) || !Number.isFinite(r)) return;
      label(ctx, text, ax + r * s * Math.SQRT1_2 + 6, ay + r * s * Math.SQRT1_2 + dy, color);
    };
    lab(a.radiusM, `R ${a.radiusM.toFixed(1)} m`, col);
    lab(a.exitRadiusM, `exit ${a.exitRatio}R ${a.exitRadiusM.toFixed(1)} m`, css('--exit'));
    if (n === 0 && a.edges) {
      const left = (r: number, text: string, color: string): void => {
        if (!(r > 0) || !Number.isFinite(r) || r > extentM * 1.5) return;
        label(ctx, text, ax - r * s * Math.SQRT1_2 - 6, ay + r * s * Math.SQRT1_2, color, 'right');
      };
      left(a.edges.attachM, `p≥${P_ATTACH} attach`, css('--attached'));
      left(a.edges.earconM, `p≥${a.notifyThreshold} pull`, css('--pulling'));
      left(a.edges.detachM, `p_exit≤${P_DETACH} detach`, css('--exit'));
    }
  }

  // the raw fix, and the line G1 draws from it to the estimate. A G0 spike is usually far
  // outside the box, so an off-canvas fix is pinned to the edge and says how far it really is.
  const off = Math.max(Math.abs(X(v.raw.x) - cx) / (W / 2 - 16), Math.abs(Y(v.raw.y) - cy) / (H / 2 - 16));
  const rx = off > 1 ? cx + (X(v.raw.x) - cx) / off : X(v.raw.x);
  const ry = off > 1 ? cy + (Y(v.raw.y) - cy) / off : Y(v.raw.y);
  if (off > 1) {
    label(ctx, `raw fix off-box: ${Math.hypot(v.raw.x, v.raw.y).toFixed(0)} m from anchor`, rx - 12, ry + 18, '#d1d5db', 'right');
  }
  // the estimate's own label wins a collision; the legend still names the unlabelled marks
  const farFromEstimate = (x: number, y: number): boolean =>
    !v.estimate || Math.hypot(x - X(v.estimate.x), y - Y(v.estimate.y)) > 48;
  if (v.estimate) {
    const ex = X(v.estimate.x);
    const ey = Y(v.estimate.y);
    ctx.strokeStyle = '#a1a7b2aa';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (v.rejected) {
    ctx.strokeStyle = css('--bad');
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rx - 7, ry - 7);
    ctx.lineTo(rx + 7, ry + 7);
    ctx.moveTo(rx + 7, ry - 7);
    ctx.lineTo(rx - 7, ry + 7);
    ctx.stroke();
    label(ctx, `G0 rejected: ${v.rejected.reason}`, rx + 12, ry, css('--bad'));
  } else {
    ring(ctx, rx, ry, 5, '#d1d5db', [], 1.5);
    if (farFromEstimate(rx, ry)) label(ctx, 'raw fix', rx - 9, ry + 12, '#d1d5db', 'right');
  }

  // truth
  if (v.truth) {
    const tx = X(v.truth.x);
    const ty = Y(v.truth.y);
    ctx.fillStyle = css('--truth');
    ctx.beginPath();
    ctx.moveTo(tx, ty - 6);
    ctx.lineTo(tx + 6, ty);
    ctx.lineTo(tx, ty + 6);
    ctx.lineTo(tx - 6, ty);
    ctx.closePath();
    ctx.fill();
    if (farFromEstimate(tx, ty)) label(ctx, 'truth', tx - 10, ty, css('--truth'), 'right');
  }

  // the estimate, with σ drawn — the bubble is the uncertainty (doc 02 G1)
  if (v.estimate) {
    const a0 = v.agents[0]!;
    const col = STATE_COLOR(a0.state);
    const ex = X(v.estimate.x);
    const ey = Y(v.estimate.y);
    const sg = v.estimate.sigmaM * s;
    ctx.beginPath();
    ctx.arc(ex, ey, sg, 0, Math.PI * 2);
    ctx.fillStyle = `${col}33`;
    ctx.fill();
    ring(ctx, ex, ey, sg, col, [], 2);
    // 2.146σ holds 90% of fixes for a 2-D Gaussian (Rayleigh) — the same 90% the attach gate asks
    ring(ctx, ex, ey, 2.146 * sg, col, [4, 4], 1);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(ex, ey, 5, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, `estimate · 1σ ${v.estimate.sigmaM.toFixed(2)} m (${v.estimate.sigmaSource})`, ex + sg + 8, ey - 8, col);
    label(ctx, `dashed: 2.15σ, 90% of fixes`, ex + sg + 8, ey + 9, '#a1a7b2');
    if (v.estimate.still === 'frozen') label(ctx, 'G1 frozen', ex, ey + Math.max(sg, 10) + 14, css('--attached'), 'center');
    // d to the anchor
    ctx.strokeStyle = `${col}88`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(X(a0.at.x), Y(a0.at.y));
    ctx.stroke();
  }

  // legend
  const L = [
    ['solid ring', 'agent radius R, coloured by state'],
    ['long dash', 'exit ring, exitRatio·R'],
    ['dotted', 'where each gate flips at this σ'],
    ['filled disc', 'estimate 1σ; grey dots: raw fixes'],
  ];
  L.forEach(([k, t], j) => label(ctx, `${k}: ${t}`, 14, 16 + j * 17, css('--dim')));
}

/** Trail points: the same projection, about the same origin, as `frameView`'s. */
const localOf = (p: { lat: number; lon: number }): { x: number; y: number } => toLocal(originOf(sim), p);

// --- the timeline -------------------------------------------------------------------------

const PAD_L = 74;
const PAD_R = 14;

function drawTimeline(): void {
  const ctx = sized(timeCanvas);
  const W = timeCanvas.clientWidth;
  const H = timeCanvas.clientHeight;
  ctx.fillStyle = css('--bg');
  ctx.fillRect(0, 0, W, H);
  if (ts.length === 0) return;
  const t0 = ts[0]!;
  const t1 = ts.at(-1)!;
  const w = W - PAD_L - PAD_R;
  const X = (i: number): number => PAD_L + xOfT(ts[i]!, t0, t1, w);
  const Xr = (i: number): number => (i + 1 < ts.length ? X(i + 1) : PAD_L + w);
  const rowLabel = (text: string, y: number): void => {
    ctx.font = '12px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = css('--dim');
    ctx.fillText(text, PAD_L - 8, y);
  };

  // state band
  const yS = 6;
  const hS = 20;
  for (const sp of spans(stateSeries(sim.result))) {
    const x0 = X(sp.from);
    const x1 = Xr(sp.to);
    ctx.fillStyle = STATE_COLOR(sp.value);
    ctx.fillRect(x0, yS, Math.max(1, x1 - x0), hS);
    const name = sp.value[0]!.toUpperCase() + sp.value.slice(1);
    ctx.font = '600 12px system-ui';
    if (ctx.measureText(name).width + 8 < x1 - x0) {
      ctx.fillStyle = '#0a0b0d';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, x0 + 4, yS + hS / 2);
    }
  }
  rowLabel('state', yS + hS / 2);

  // G1 band
  const yG = yS + hS + 4;
  const hG = 12;
  for (const sp of spans(stillSeries(sim.result))) {
    ctx.fillStyle = sp.value === 'frozen' ? '#2dd4bf' : sp.value === 'settling' ? '#1f5e57' : sp.value === 'unknown' ? '#6b7280' : '#262a31';
    ctx.fillRect(X(sp.from), yG, Math.max(1, Xr(sp.to) - X(sp.from)), hG);
  }
  rowLabel('G1 still', yG + hG / 2);

  // p chart, legend on its own line above it so it never sits on a curve
  ctx.font = '12px ui-monospace,SFMono-Regular,Menlo,monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const yLeg = yG + hG + 10;
  ctx.fillStyle = '#eef0f3';
  ctx.fillRect(PAD_L, yLeg - 1, 14, 2);
  ctx.fillText('p = containment(d, R, σ)', PAD_L + 20, yLeg);
  ctx.fillStyle = css('--exit');
  ctx.fillRect(PAD_L + 230, yLeg - 1, 14, 2);
  ctx.fillText('p_exit = containment(d, exitRatio·R, σ), G5', PAD_L + 250, yLeg);
  const yP = yLeg + 10;
  const markersH = 34;
  const hP = Math.max(40, H - yP - markersH - 22);
  const Yp = (p: number): number => yP + (1 - p) * hP;
  ctx.strokeStyle = '#1b1e24';
  ctx.strokeRect(PAD_L, yP, w, hP);
  const thr = (p: number, color: string, text: string): void => {
    ctx.strokeStyle = color;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_L, Yp(p));
    ctx.lineTo(PAD_L + w, Yp(p));
    ctx.stroke();
    ctx.setLineDash([]);
    rowLabel(text, Yp(p));
  };
  const a0 = sim.setup.agents[0]!;
  thr(P_ATTACH, css('--attached'), `${P_ATTACH} att`);
  thr(a0.tunables.notifyThreshold, css('--pulling'), `${a0.tunables.notifyThreshold} pull`);
  thr(P_DETACH, css('--exit'), `${P_DETACH} det`);
  const series = (vals: (number | null)[], color: string, width: number): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let pen = false;
    vals.forEach((p, i) => {
      if (p === null) {
        pen = false;
        return;
      }
      if (!pen) ctx.moveTo(X(i), Yp(p));
      else ctx.lineTo(X(i), Yp(p));
      pen = true;
    });
    ctx.stroke();
  };
  series(pX, '#c4b5fdaa', 1.25);
  series(pS, '#eef0f3', 1.5);

  // markers
  const yM = yP + hP + 6;
  rowLabel('events', yM + 12);
  let freeX = -Infinity; // a suppression reason is written only where the last one has ended
  for (const m of ms) {
    const x = X(m.i);
    if (m.kind === 'transition') {
      const ev = sim.result.frames[m.i]!.agents.find((a) => a.agentId === m.agentId)!.transitions[0]!;
      ctx.fillStyle = STATE_COLOR(ev.toState);
      ctx.fillRect(x - 1, yM, 2, 14);
      ctx.strokeStyle = `${STATE_COLOR(ev.toState)}55`;
      ctx.beginPath();
      ctx.moveTo(x, yS);
      ctx.lineTo(x, yM);
      ctx.stroke();
    } else if (m.kind === 'chime') {
      ctx.fillStyle = css('--pulling');
      ctx.beginPath();
      ctx.arc(x, yM + 22, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (m.kind === 'suppressed') {
      ctx.strokeStyle = css('--pulling');
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, yM + 22, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '12px ui-monospace,SFMono-Regular,Menlo,monospace';
      if (x + 8 > freeX) {
        ctx.fillStyle = '#d6b25e';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label, x + 8, yM + 22);
        freeX = x + 8 + ctx.measureText(m.label).width + 6;
      }
    } else {
      ctx.strokeStyle = css('--bad');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, yM + 3);
      ctx.lineTo(x + 4, yM + 11);
      ctx.moveTo(x + 4, yM + 3);
      ctx.lineTo(x - 4, yM + 11);
      ctx.stroke();
    }
  }

  // time axis
  ctx.font = '12px ui-monospace,SFMono-Regular,Menlo,monospace';
  ctx.fillStyle = css('--dim');
  ctx.textBaseline = 'bottom';
  const span = (t1 - t0) / 1000;
  const step = [10, 30, 60, 120, 300, 600].find((k) => span / k <= 10) ?? 1200;
  for (let s = 0; s <= span; s += step) {
    const x = PAD_L + xOfT(t0 + s * 1000, t0, t1, w);
    ctx.textAlign = 'center';
    ctx.fillText(`${s}s`, x, H - 2);
  }

  // playhead
  const x = X(idx);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, 2);
  ctx.lineTo(x, H - 16);
  ctx.stroke();
}

function timelineIndexAt(clientX: number): number {
  const r = timeCanvas.getBoundingClientRect();
  const w = r.width - PAD_L - PAD_R;
  const t = tOfX(clientX - r.left - PAD_L, ts[0]!, ts.at(-1)!, w);
  return nearestIndex(ts, t);
}

// --- draw, seek, play ---------------------------------------------------------------------

function draw(): void {
  if (!sim) return;
  const v = frameView(sim, idx);
  drawBox(v);
  drawTimeline();
  renderReadout(v);
  highlightEvents();
  const t0 = ts[0] ?? 0;
  $('clock').textContent = `t ${((ts[idx]! - t0) / 1000).toFixed(1)} s · fix ${idx + 1} / ${ts.length}`;
  $('play').textContent = playing ? '❚❚ pause' : '▶ play';
}

function seek(i: number): void {
  idx = clampIndex(i, ts.length);
  playheadT = ts[idx]!;
  draw();
  writeHash();
}

function play(on: boolean): void {
  playing = on && idx < ts.length - 1;
  if (playing) {
    playheadT = ts[idx]!;
    lastRaf = performance.now();
    requestAnimationFrame(tick);
  }
  draw();
}

function tick(now: number): void {
  if (!playing) return;
  const r = advance(ts, playheadT, now - lastRaf, Number($<HTMLSelectElement>('speed').value));
  lastRaf = now;
  playheadT = r.playheadT;
  if (r.i !== idx) {
    idx = r.i;
    draw();
  }
  if (r.done) {
    playing = false;
    draw();
    writeHash();
    return;
  }
  requestAnimationFrame(tick);
}

// --- url: the synthetic spec and the frame, so a view can be linked -----------------------

function writeHash(): void {
  if (!$('srcFile').hidden) return;
  const s = synthSpec();
  history.replaceState(null, '', `#pattern=${s.pattern}&seed=${s.seed}&sigma=${s.sigmaM}&R=${s.radiusM}&i=${idx}`);
}

function readHash(): { spec: SynthSpec; i: number } {
  const q = new URLSearchParams(location.hash.slice(1));
  const num = (k: string, d: number): number => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
  const pat = q.get('pattern');
  return {
    spec: {
      pattern: pat && (SYNTH_PATTERNS as readonly string[]).includes(pat) ? (pat as SynthPattern) : DEFAULT_SYNTH.pattern,
      seed: num('seed', DEFAULT_SYNTH.seed),
      sigmaM: num('sigma', DEFAULT_SYNTH.sigmaM),
      radiusM: num('R', DEFAULT_SYNTH.radiusM),
    },
    i: num('i', 0),
  };
}

// --- wiring -------------------------------------------------------------------------------

function init(): void {
  const sel = $<HTMLSelectElement>('pattern');
  sel.replaceChildren(...SYNTH_PATTERNS.map((p) => new Option(p, p)));
  const h = readHash();
  sel.value = h.spec.pattern;
  $<HTMLInputElement>('seed').value = String(h.spec.seed);
  $<HTMLInputElement>('sigma').value = String(h.spec.sigmaM);
  $<HTMLInputElement>('radius').value = String(h.spec.radiusM);

  $('gen').addEventListener('click', loadSynth);
  for (const id of ['pattern', 'seed', 'sigma', 'radius']) $(id).addEventListener('change', loadSynth);
  $('tabSynth').addEventListener('click', () => {
    tab('synth');
    loadSynth();
  });
  $('tabFile').addEventListener('click', () => tab('file'));
  $<HTMLInputElement>('file').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) loadFile(await f.text(), f.name);
  });
  $<HTMLSelectElement>('session').addEventListener('change', (e) => {
    if (walkText) loadFile(walkText.text, walkText.name, (e.target as HTMLSelectElement).value);
  });
  $('export').addEventListener('click', () => {
    const blob = new Blob([serializeWalk(loaded.walk)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(loaded.walk.sessions.find((s) => s.id === loaded.sessionId)?.label ?? 'walk').replaceAll('/', '_')}.walk.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('reset').addEventListener('click', () => {
    for (const k of Object.keys(edits)) delete edits[k];
    exitedIgnored = undefined;
    buildKnobs();
    rerun(idx);
  });
  $<HTMLInputElement>('exitedIgnored').addEventListener('change', (e) => {
    exitedIgnored = (e.target as HTMLInputElement).checked;
    scheduleRerun();
  });

  // drag-and-drop a walk file anywhere
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    document.body.classList.add('dragging');
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) document.body.classList.remove('dragging');
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    document.body.classList.remove('dragging');
    const f = e.dataTransfer?.files[0];
    if (f) loadFile(await f.text(), f.name);
  });

  // transport
  $('first').addEventListener('click', () => seek(0));
  $('last').addEventListener('click', () => seek(ts.length - 1));
  $('back').addEventListener('click', () => seek(idx - 1));
  $('fwd').addEventListener('click', () => seek(idx + 1));
  $('play').addEventListener('click', () => play(!playing));
  $('prevEv').addEventListener('click', () => jump(-1));
  $('nextEv').addEventListener('click', () => jump(1));

  let dragging = false;
  timeCanvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    timeCanvas.setPointerCapture(e.pointerId);
    play(false);
    seek(timelineIndexAt(e.clientX));
  });
  timeCanvas.addEventListener('pointermove', (e) => {
    if (dragging) seek(timelineIndexAt(e.clientX));
  });
  timeCanvas.addEventListener('pointerup', () => (dragging = false));

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const n = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft') seek(idx - n);
    else if (e.key === 'ArrowRight') seek(idx + n);
    else if (e.key === ' ') play(!playing);
    else if (e.key === 'Home') seek(0);
    else if (e.key === 'End') seek(ts.length - 1);
    else if (e.key === '[') jump(-1);
    else if (e.key === ']') jump(1);
    else return;
    e.preventDefault();
  });

  new ResizeObserver(() => draw()).observe(document.body);
  // replaceState fires no hashchange, so this is only a hand-edited or pasted link
  window.addEventListener('hashchange', () => {
    const n = readHash();
    sel.value = n.spec.pattern;
    $<HTMLInputElement>('seed').value = String(n.spec.seed);
    $<HTMLInputElement>('sigma').value = String(n.spec.sigmaM);
    $<HTMLInputElement>('radius').value = String(n.spec.radiusM);
    tab('synth');
    setLoaded(loadSynthetic(n.spec));
    seek(n.i);
  });

  setLoaded(loadSynthetic(h.spec));
  seek(h.i);
}

function jump(dir: 1 | -1): void {
  const i = nextMarker(ms, idx, dir);
  if (i !== null) seek(i);
}

try {
  init();
} catch (e) {
  $('loadErr').textContent = String((e as Error).stack ?? e);
  throw e;
}
