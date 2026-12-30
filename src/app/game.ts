import { Simulation, TICK, type SaveData, type SimFeature } from '#kernel/index.ts';
import type { AudioHost } from '#audio/host.ts';
import type { ControlFeature, ControlPart } from '#input/feature.ts';
import type { Input } from '#input/input.ts';
import { loadTerrain } from '#world/terrain.ts';
import type { UiHost } from '#ui/host.ts';
import { measured } from '#ui/measured.ts';
import { clockStopped, inMenu, screen } from '#ui/screens.ts';
import { settings } from '#ui/settings.ts';
import { Assets } from '#view/assets.ts';
import type { Frame, ViewFeature, ViewPart } from '#view/feature.ts';
import type { Quality } from '#view/quality.ts';
import { Stage } from '#view/stage.ts';
import type { Slot } from './games.ts';
import { Governor } from './governor.ts';
import type { Saves } from './saves.ts';

/** The longest gap between frames that is still played in full. Past this the game slows down and does not jump. */
const LONGEST = 0.25;

export interface GameParts {
  readonly canvas: HTMLCanvasElement;
  readonly quality: Quality;
  readonly input: Input;
  readonly saves: Saves;
  readonly sims: readonly SimFeature[];
  readonly views: readonly ViewFeature[];
  readonly controls: readonly ControlFeature[];
  /** 0 to 1 while loading. */
  readonly progress: (share: number) => void;
}

/** Runs everything: one simulation, one picture, one set of controls, and the clock that drives them. */
export class Game {
  readonly assets = new Assets();
  readonly input: Input;
  readonly saves: Saves;
  stage!: Stage;
  sim!: Simulation;
  governor!: Governor;
  /** Seconds the pictures have been running. Goes on while the game is paused. */
  time = 0;
  /** Set to let tests and tools step the game by hand. */
  held = false;
  /** Where this one is saved. */
  slot: Slot = 'auto';
  /** Set by tools to put the camera anywhere, after the camera feature has had its say. */
  pose: ((camera: Stage['camera']) => void) | undefined;
  ui: UiHost | undefined;
  audio: AudioHost | undefined;

  readonly #parts: GameParts;
  #views: ViewPart[] = [];
  #controls: ControlPart[] = [];
  #owed = 0;
  #last = 0;
  #saveSoon = 0;
  #saving = false;
  #sinceMeasured = 0;

  constructor(parts: GameParts) {
    this.#parts = parts;
    this.input = parts.input;
    this.saves = parts.saves;
  }

  readonly #asset = (name: string): Promise<ArrayBuffer> => this.assets.bytes(name);

  async load(save?: SaveData): Promise<void> {
    const { canvas, quality, views, controls, progress } = this.#parts;
    const terrain = await loadTerrain(this.#asset);
    progress(0.2);
    this.stage = new Stage(canvas, terrain, quality);
    this.governor = new Governor(this.stage.renderer);
    this.sim = await this.#simulate(save);
    progress(0.35);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const game = this;
    const ctx = {
      stage: this.stage,
      assets: this.assets,
      input: this.input,
      get sim() {
        return game.sim;
      },
    };
    const sorted = [...views].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
    for (const [i, v] of sorted.entries()) {
      this.#views.push(await v.create(ctx));
      progress(0.35 + (0.55 * (i + 1)) / sorted.length);
    }
    this.#controls = [...controls].sort((a, b) => (a.order ?? 50) - (b.order ?? 50)).map((c) => c.create());
  }

  /** Throws away what is being played and starts from a save, or from the beginning. */
  async restart(save?: SaveData): Promise<void> {
    this.sim = await this.#simulate(save);
    this.#owed = 0;
    for (const p of [...this.#views, ...this.#controls]) p.reset?.();
    this.ui?.reset();
    this.audio?.reset();
  }

  /** One frame, `ms` milliseconds after the last. */
  frame(ms: number): void {
    const { input, sim, stage } = this;
    const dt = Math.min(ms / 1000, LONGEST);
    this.time += dt;
    input.menu = inMenu.value;
    input.poll(dt);
    this.ui?.input(input);

    const running = screen.value === 'title' || (screen.value === 'play' && !clockStopped.value);
    if (running) {
      if (screen.value === 'play' && !inMenu.value)
        for (const c of this.#controls) c.frame?.({ dt, input, sim, world: sim.world });
      this.#owed += dt;
      while (this.#owed >= TICK) {
        sim.tick();
        this.#owed -= TICK;
      }
    }

    const f: Frame = { dt: running ? dt : 0, time: this.time, alpha: this.#owed / TICK, world: sim.world };
    stage.fit();
    for (const p of this.#views) p.frame?.(f);
    if (this.pose) {
      this.pose(stage.camera);
      // Whoever puts the camera somewhere by hand is not flying there.
      stage.shutter = 0;
      stage.subject.w = 0;
    }
    this.governor.begin();
    stage.draw(this.time, f.dt);
    this.governor.end();
    this.ui?.frame(f);
    this.audio?.frame(f);
    input.settle();

    this.#saveSoon -= dt;
    if (this.#saveSoon < 0 && this.#saveSoon + dt >= 0) void this.save();
  }

  /** Draws and steps for as long as the page is open. */
  run(): void {
    const next = (now: number): void => {
      requestAnimationFrame(next);
      if (this.held) return;
      const ms = this.#last === 0 ? 16 : now - this.#last;
      this.#last = now;
      this.frame(ms);
      // While hours go by a picture costs more than usual. That is over before fewer pixels would help.
      if (!this.stage.hurry) this.stage.scale = this.governor.update(ms, this.stage.scale);
      this.#measure(ms);
    };
    requestAnimationFrame(next);
    // A hidden page gets no frames. Do not try to catch up when it comes back.
    document.addEventListener('visibilitychange', () => {
      this.#last = 0;
      if (document.hidden) void this.save();
    });
  }

  /** For the line of numbers a player can switch on. Twice a second, or nobody could read it. */
  #measure(ms: number): void {
    this.#sinceMeasured += ms;
    if (!settings.meter.value || this.#sinceMeasured < 500) return;
    this.#sinceMeasured = 0;
    const { governor, stage } = this;
    measured.value = {
      fps: 1000 / governor.frame,
      gpu: governor.gpu,
      width: stage.size.x,
      height: stage.size.y,
      quality: stage.quality.id,
      driver: stage.driver,
    };
  }

  async save(): Promise<void> {
    if (this.#saving || screen.value !== 'play') return;
    this.#saving = true;
    const about = this.ui?.about(this.sim.world) ?? [];
    await this.saves.write(this.slot, { data: this.sim.save(), about });
    this.#saving = false;
  }

  async #simulate(save?: SaveData): Promise<Simulation> {
    const sim = await Simulation.create({
      features: this.#parts.sims,
      env: { asset: this.#asset },
      ...(save ? { save } : { seed: (Math.random() * 2 ** 31) | 0 }),
    });
    sim.listen((e) => {
      if (this.sim !== sim) return;
      for (const p of this.#views) p.event?.(e);
      for (const c of this.#controls) c.event?.(e, this.input, sim.world);
      this.ui?.event(e);
      this.audio?.event(e);
      // A moment later, so everything that follows from it is in the save too.
      if (sim.milestones.has(e.type) && this.#saveSoon <= 0) this.#saveSoon = 1.5;
    });
    return sim;
  }
}
