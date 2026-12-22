import { Vector3 } from 'three';
import { Simulation, type SimFeature } from '#kernel/index.ts';
import { MORNING_SUN } from '#world/layout.ts';
import { loadTerrain } from '#world/terrain.ts';
import { Assets } from '#view/assets.ts';
import type { ViewFeature, ViewPart } from '#view/feature.ts';
import { QUALITY } from '#view/quality.ts';
import { Stage } from '#view/stage.ts';

const sims = import.meta.glob<{ default: SimFeature }>('../features/*/sim.ts', { eager: true });
const views = import.meta.glob<{ default: ViewFeature }>('../features/*/view.ts', { eager: true });

const boot = async (): Promise<void> => {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const query = new URLSearchParams(location.search);
  const assets = new Assets();
  const terrain = await loadTerrain((n) => assets.bytes(n));
  const quality = QUALITY[(query.get('quality') ?? 'high') as keyof typeof QUALITY];
  const stage = new Stage(canvas, terrain, quality);
  const { heading, elevation } = MORNING_SUN;
  stage.setSun(
    new Vector3(
      Math.sin(heading) * Math.cos(elevation),
      Math.sin(elevation),
      -Math.cos(heading) * Math.cos(elevation),
    ),
  );
  const sim = await Simulation.create({
    features: Object.values(sims).map((m) => m.default),
    env: { asset: (n) => assets.bytes(n) },
  });
  const parts: ViewPart[] = [];
  for (const v of Object.values(views)
    .map((m) => m.default)
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50)))
    parts.push(await v.create({ stage, assets, sim }));

  let time = 0;
  const draw = (dt: number): void => {
    time += dt;
    stage.fit();
    for (const p of parts) p.frame?.({ dt, time, alpha: 1, world: sim.world });
    stage.draw(time);
  };
  Object.assign(window, { lift: { stage, sim, draw, terrain } });
  document.body.dataset.ready = 'yes';
};

void boot();
