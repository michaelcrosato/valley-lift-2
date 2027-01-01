import { playerCraft } from '#features/flight/api.ts';
import { defineUi } from '#ui/feature.ts';
import { Hold } from './api.ts';
import { panes } from './ui/panes.tsx';
import { pot } from './ui/pot.tsx';
import './ui.css';

/** What is aboard and needs an eye on it: soup that slops, glass that breaks. */
export default defineUi({
  id: 'cargo',
  create() {
    const gauges = [pot(), panes()];
    return {
      slots: {
        aid: () => (
          <>
            {gauges.map(({ View }, i) => (
              <View key={i} />
            ))}
          </>
        ),
      },
      frame({ dt, world }) {
        const p = playerCraft(world);
        const crates = (p && world.get(p.entity, Hold)?.crates) ?? [];
        for (const g of gauges) g.frame(dt, world, crates);
      },
      reset() {
        for (const g of gauges) g.reset();
      },
    };
  },
});
