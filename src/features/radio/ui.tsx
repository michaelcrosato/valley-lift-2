import { signal } from '@preact/signals';
import { createRef, type JSX } from 'preact';
import { clamp01 } from '#kernel/index.ts';
import { say, t } from '#text/text.ts';
import { speaker, talking } from '#ui/aside.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { Item } from '#ui/menu.tsx';
import { openDialog } from '#ui/screens.ts';
import { Radio, SPEAKERS, type Question } from './api.ts';
import { logScreen } from './ui/log.tsx';
import { air } from './ui/shared.ts';
import './ui.css';

const BUTTONS = ['first', 'second'] as const;
const LOG = 'said';

/** What is said on the radio, written out, and what you can say back. */
export default defineUi({
  id: 'radio',
  create(ctx) {
    const question = signal<Question | null>(null);
    const clock = createRef<HTMLElement>();

    const Answers = ({ of }: { of: Question }): JSX.Element => (
      <>
        <div class="answers">
          {of.answers.map((a, i) => (
            <button
              type="button"
              class="answer"
              key={a.id}
              onClick={() => ctx.sim.send('radio:answer', { answer: a.id })}
            >
              <Glyph name={BUTTONS[i] ?? 'second'} />
              {say(a.text, of.params)}
            </button>
          ))}
        </div>
        <div class="hurry" aria-hidden="true">
          <i ref={clock} />
        </div>
      </>
    );

    const Line = (): JSX.Element | null => {
      const spoken = air.now.value;
      const line = spoken ?? air.open.value;
      if (!line) return null;
      const { name, role } = ctx.sim.world.define(SPEAKERS, line.who);
      return (
        <div class={spoken ? 'radio-line' : 'radio-line quiet'} key={line.key} role="status">
          <div class="wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <header>
            <b>{say(name)}</b>
            {say(typeof role === 'string' ? role : role(ctx.sim.world))}
          </header>
          <p>{line.text}</p>
          {question.value && <Answers of={question.value} />}
        </div>
      );
    };
    const Again = (): JSX.Element | null =>
      air.heard.value.length > 0 ? <Item onPick={() => openDialog(LOG, true)}>{t('radio.log')}</Item> : null;

    return {
      slots: { radio: Line },
      dialogs: { [LOG]: logScreen(ctx, LOG) },
      pause: Again,
      reset: () => air.clear(),
      frame({ dt, world }) {
        const q = world.state(Radio).question;
        question.value = q;
        air.hold(q ?? undefined);
        if (q && clock.current)
          clock.current.style.transform = `scaleX(${clamp01((q.until - world.time) / (q.until - q.asked)).toFixed(3)})`;
        air.frame(dt);
        talking.value = air.busy;
        speaker.value = air.now.value?.who;
      },
      event(e) {
        if (e.type === 'radio:say') air.say(e.data);
        else if (e.type === 'radio:hush') air.hush();
        else if (e.type === 'radio:answered') {
          const q = question.peek();
          const given = q?.id === e.data.id ? q.answers.find((a) => a.id === e.data.answer) : undefined;
          if (q && given) air.reply(given.text, q);
        }
      },
    };
  },
});
