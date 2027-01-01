import { signal } from '@preact/signals';
import { createRef, Fragment, type JSX } from 'preact';
import { Vector3 } from 'three';
import { clamp } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { placeAt, PLACES } from '#features/places/api.ts';
import type { MessageId } from '#text/messages.ts';
import { aside, besides, inHand } from '#ui/aside.ts';
import { device } from '#ui/device.ts';
import { number, say, t } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { Item } from '#ui/menu.tsx';
import { isFree } from '#ui/free.ts';
import { narrow, room, tallAs } from '#ui/room.ts';
import { closeDialog } from '#ui/screens.ts';
import { distance } from '#ui/units.ts';
import { heard, waypoint } from '#ui/waypoint.ts';
import { clientName, Jobs, objective, type Job, type Objective, type Slip } from './api.ts';
import { paper } from './ui/card.ts';
import './ui.css';

/** Closer than this the pad speaks for itself. */
const CLOSE = 70;
/**
 * A phone on its side is not tall enough for a whole sheet, and nor is any screen in a wordy language. Then the facts go
 * beside the words, and if that is not enough it is a smaller sheet: the buttons at the bottom have to be on the screen.
 * The picture moves out from under it. A narrow window has the height, but the radio is below the sheet.
 */
const fit = (el: HTMLElement | null, aloft = false): void => {
  if (el) {
    const phone = device.value === 'touch';
    // Somebody may be flying while they read. Speed and height stay in view.
    const dials = aloft && !phone ? document.querySelector('.slot.instruments') : null;
    // Not the paper's own rectangle: it is still sliding in.
    const from = (el.offsetParent?.getBoundingClientRect().top ?? 0) + el.offsetTop;
    const floor = dials ? dials.getBoundingClientRect().top : innerHeight * (narrow.value ? 0.74 : 1);
    const most = floor - from - 8;
    if (!narrow.value && (phone || el.offsetHeight > most)) el.classList.add('wide');
    if (el.offsetHeight > most) el.style.zoom = String(most / el.offsetHeight);
  }
  aside.value = el ? besides(el) : 0;
};
const onDesk = (el: HTMLElement | null): void => fit(el);
const onKnee = (el: HTMLElement | null): void => fit(el, true);

/** Seconds the pay slip stays up by itself once you are flying. */
const LINGER = 6;

export default defineUi({
  id: 'jobs',
  create(ctx) {
    const { input, stage } = ctx;
    const offer = signal<Job | null>(null);
    const active = signal<Job | null>(null);
    const slip = signal<Slip | null>(null);
    const goal = signal<Objective | undefined>(undefined);
    const away = signal('');
    const pin = createRef<HTMLDivElement>();
    const bar = createRef<HTMLElement>();
    const tracker = tallAs('--tracker');
    const at = new Vector3();
    let seen = '';
    let aloft = 0;

    const Choice = ({ of, name }: { of: 'confirm' | 'back'; name: MessageId }): JSX.Element => (
      <button type="button" class="choice" onClick={() => input.tap(of, false)}>
        <Glyph name={of} />
        {t(name)}
      </button>
    );

    const JobPaper = ({ job, offered }: { job: Job; offered: boolean }): JSX.Element => (
      <div class="paper job" key={`job ${job.id}`} ref={offered ? onDesk : onKnee}>
        <h3>{say(job.title, job.params)}</h3>
        <div class="for">{t('jobs.for', { client: job.asks })}</div>
        <p>{say(job.brief, job.params)}</p>
        <dl>
          {job.facts.map((f) => (
            <Fragment key={f.label}>
              <dt>{say(f.label)}</dt>
              {f.lines.map((l, i) => (
                <dd key={i}>{say(l.text, l.params)}</dd>
              ))}
            </Fragment>
          ))}
        </dl>
        <div class="deal">
          <div class="sum">
            {job.pay > 0 ? (
              <>
                {t('jobs.pay')} {t('outfit.money', { amount: job.pay })}
              </>
            ) : (
              t('jobs.unpaid')
            )}
          </div>
          {job.terms ? (
            <div class="more">{say(job.terms.text, job.terms.params)}</div>
          ) : (
            job.bonus > 0 && <div class="more">{t('jobs.bonus', { amount: job.bonus })}</div>
          )}
          <div class="choices">
            {offered ? (
              <>
                <Choice of="confirm" name="jobs.take" />
                <Choice of="back" name="jobs.later" />
              </>
            ) : (
              <Choice of="back" name="ui.back" />
            )}
          </div>
        </div>
      </div>
    );
    const signed = (n: number): string => number(n, { signDisplay: 'exceptZero' });
    const SlipPaper = ({ of }: { of: Slip }): JSX.Element => (
      <div class="paper" key={`slip ${of.job.id}`} ref={onDesk}>
        <h3>{say(of.job.title, of.job.params)}</h3>
        <div class="for">{t('jobs.for', { client: of.job.asks })}</div>
        <div class="stamp">{t('jobs.slip')}</div>
        <table>
          <tbody>
            {of.lines.map((l) => (
              <tr key={l.text}>
                <td>{say(l.text, l.params)}</td>
                <td>{signed(l.amount)}</td>
              </tr>
            ))}
            <tr class="total">
              <td>{t('jobs.slip.total')}</td>
              <td>{t('outfit.money', { amount: of.total })}</td>
            </tr>
          </tbody>
        </table>
        {of.standing > 0.0005 && (
          <p>{t('jobs.slip.thanks', { client: clientName(ctx.sim.world, of.job.client) })}</p>
        )}
        <div class="choices">
          <Choice of="confirm" name="jobs.slip.close" />
        </div>
      </div>
    );

    const Corner = (): JSX.Element | null => {
      const g = goal.value;
      const job = active.value;
      const up = paper.value;
      if (up === 'slip' && slip.value) return <SlipPaper of={slip.value} />;
      if (up === 'offer' && offer.value) return <JobPaper job={offer.value} offered />;
      return (
        <>
          {(job ?? g) && (
            <div class="tracker" ref={tracker}>
              {job && <h3>{say(job.title, job.params)}</h3>}
              {g && <p>{say(g.text, g.params)}</p>}
              {g?.progress !== undefined && (
                <div class="steps">
                  <i ref={bar} />
                </div>
              )}
            </div>
          )}
          {up === 'job' && job && <JobPaper job={job} offered={false} />}
          {offer.value && (
            <div class="toast">
              {t('jobs.waiting')}
              <button type="button" class="choice" onClick={() => input.tap('job', false)}>
                <Glyph name="confirm" /> {t('jobs.read')}
              </button>
            </div>
          )}
        </>
      );
    };

    const Pin = (): JSX.Element => (
      <div class="goal" ref={pin} aria-hidden="true">
        <span>{away}</span>
        <svg viewBox="0 0 24 24">
          <path d="M12 21 3.5 9 12 4 20.5 9 Z" />
        </svg>
      </div>
    );

    const Drop = (): JSX.Element | null =>
      active.value && (
        <Item
          onPick={() => {
            ctx.sim.send('jobs:drop', {});
            closeDialog('pause');
          }}
        >
          {t('jobs.drop')}
        </Item>
      );

    return {
      slots: { job: Corner, world: Pin },
      pause: Drop,
      reset() {
        paper.value = undefined;
        seen = '';
      },
      event(e) {
        if (e.type === 'jobs:offered') paper.value = 'offer';
        else if (e.type === 'jobs:accepted') paper.value = undefined;
        else if (e.type === 'jobs:paid') {
          paper.value = 'slip';
          aloft = 0;
        } else if (e.type === 'jobs:failed') paper.value = undefined;
        // Nobody reads while they fall.
        else if (e.type === 'flight:crash') {
          paper.value = undefined;
          ctx.sim.send('jobs:read', {});
        }
      },
      frame({ dt, world }) {
        const s = world.state(Jobs);
        offer.value = s.offer;
        active.value = s.active;
        slip.value = s.slip;
        // A loaded game may begin with a paper that was never read.
        if (paper.value === undefined && s.slip) {
          // Whoever would rather look at the map has read enough.
          if (inHand.value === 'map') ctx.sim.send('jobs:read', {});
          else paper.value = 'slip';
        }
        if (paper.value === 'slip' && !s.slip) paper.value = undefined;

        const { x, y, z } = stage.focus;
        const home = world.define(PLACES, HOME);
        const next: Objective | undefined =
          objective(world) ??
          // With no helicopter there is nowhere to fly.
          (placeAt(world, x, z) === HOME || playerCraft(world)?.craft.wrecked
            ? undefined
            : {
                text: 'jobs.home',
                params: { place: home.name },
                target: { x: home.x, z: home.z, land: true },
              });
        // Redraw only when the words change. The bar moves by itself.
        const key = JSON.stringify([next?.text, next?.params, next?.progress === undefined]);
        if (key !== seen) {
          seen = key;
          goal.value = next;
        }
        if (bar.current) bar.current.style.transform = `scaleX(${next?.progress ?? 0})`;

        // Nobody has to put the slip away by hand before flying.
        const ground = world.use(Ground);
        if (paper.value === 'slip' && y - ground.height(x, z, y) > 6) {
          aloft += dt;
          if (aloft > LINGER) ctx.sim.send('jobs:read', {});
        }

        const to = next?.target;
        if (!to) {
          waypoint.value = undefined;
          if (pin.current) pin.current.style.opacity = '0';
          return;
        }
        const height = to.y ?? ground.top(to.x, to.z);
        const w = waypoint.value;
        if (w?.x !== to.x || w.z !== to.z || w.about !== to.about)
          waypoint.value = {
            x: to.x,
            y: height,
            z: to.z,
            ...(to.about !== undefined && { about: to.about }),
          };
        const far = Math.hypot(to.x - x, to.z - z);
        away.value = distance(far);
        if (!pin.current) return;
        // Higher up when far away, so it clears the hills in between.
        at.set(to.x, height + clamp(far * 0.05, 7, 60), to.z).project(stage.camera);
        const behind = at.z > 1;
        const { innerWidth: w1, innerHeight: h1 } = window;
        const px = (at.x * 0.5 + 0.5) * w1;
        const py = (0.5 - at.y * 0.5) * h1;
        const seenNow = !behind && px > w1 * 0.05 && px < w1 * 0.95 && py > h1 * 0.08 && py < h1 * 0.8;
        // Off to the side or behind the dials, the compass shows where it is. A mark stuck to the edge would only be in
        // the way.
        const { rem } = room;
        const free = seenNow && isFree(px - 4 * rem, py - 5 * rem, px + 4 * rem, py);
        pin.current.style.opacity = free && far > Math.max(CLOSE, to.about ?? 0) && !heard.value ? '1' : '0';
        if (seenNow)
          pin.current.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translateY(-100%)`;
      },
    };
  },
});
