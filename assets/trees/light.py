"""How much light gets through a crown to every leaf in it.

The leaves of a tree are spread into boxes of a quarter of a metre. From every corner of the model one then looks out in
many directions through those boxes. Three things come of it:

- how open it is to the sky, for the light that comes from everywhere,
- how much of the sun gets there, whichever way the sun stands: a middle value and a direction it grows in, four numbers,
- which way is out. A leaf is lit as part of a crown and of a clump, not as the flat card it is drawn on.
"""

import numpy as np

BOX = 0.25


def directions(n):
    """Spread evenly over a ball."""
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    a = i * np.pi * (3 - np.sqrt(5))
    r = np.sqrt(1 - z * z)
    return np.stack([np.cos(a) * r, np.sin(a) * r, z], 1)


class Crown:
    def __init__(self, at, area):
        """at (n,3): spots on the leaves. area (n,): how many square metres of leaf each stands for."""
        self.low = at.min(0) - 2 * BOX
        self.size = np.ceil((at.max(0) + 2 * BOX - self.low) / BOX).astype(int) + 1
        g = np.zeros(self.size)
        q = (at - self.low) / BOX
        i = np.floor(q).astype(int)
        f = q - i
        for corner in np.ndindex(2, 2, 2):
            w = np.prod([f[:, k] if c else 1 - f[:, k] for k, c in enumerate(corner)], axis=0)
            np.add.at(g, tuple((i + corner).T), area * w)
        self.boxes = g / BOX**3

    def leaf(self, p):
        """Square metres of leaf in a cubic metre at each of these points."""
        q = (p - self.low) / BOX
        i = np.floor(q).astype(int)
        f = q - i
        total = np.zeros(len(p))
        for corner in np.ndindex(2, 2, 2):
            j = i + corner
            inside = np.all((j >= 0) & (j < self.size), axis=1)
            w = np.prod([f[:, k] if c else 1 - f[:, k] for k, c in enumerate(corner)], axis=0)
            j = np.clip(j, 0, self.size - 1)
            total += np.where(inside, self.boxes[tuple(j.T)] * w, 0)
        return total

    def through(self, p, ways, thick=0.5):
        """How much light comes to each point from each direction, 0 to 1. A flat leaf that hangs any which way takes half
        of its area from the light."""
        reach = np.linalg.norm(self.size * BOX)
        depth = np.zeros((len(p), len(ways)))
        step, at = 0.2, 0.1
        while at < reach:
            for k, d in enumerate(ways):
                depth[:, k] += self.leaf(p + d * at) * step
            at += step
            step *= 1.12
        return np.exp(-thick * depth)


def shine(crown, p, thick=0.5):
    """For each point: how open it is (0 to 1), the four numbers for the sun, and the way out."""
    ways = directions(80)
    got = crown.through(p, ways, thick)
    up = np.clip(ways[:, 2] + 0.35, 0, 1)
    sky = (got * up).sum(1) / up.sum()
    out = got @ ways
    out /= np.linalg.norm(out, axis=1)[:, None] + 1e-9
    # The sun and the moon never stand higher than halfway up, so that is where it has to be right.
    here = (ways[:, 2] > -0.1) & (ways[:, 2] < 0.85)
    a = np.concatenate([np.ones((here.sum(), 1)), ways[here]], 1)
    sun = np.linalg.lstsq(a, got[:, here].T, rcond=None)[0].T
    return sky, sun, out
