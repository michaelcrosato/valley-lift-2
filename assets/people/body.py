"""A body: where its joints are, how thick it is, which bone moves which place, and how it stands.

Bodies are made with the arms held out, so that arms and trunk are apart and clothes can be put on. Then the arms are
lowered into the pose in which people stand about in the game (STANDS). That is also the pose the model is stored in.
"""

import math

import numpy as np

import field as F

JOINTS = ("hips", "chest", "head", "arm-l", "fore-l", "arm-r", "fore-r", "leg-l", "shin-l", "leg-r", "shin-r")
# The four parts of a skirt (left and right, in front and behind), and what moves in a face.
SKIRT = ("skirt-lf", "skirt-rf", "skirt-lb", "skirt-rb")
FACE = ("jaw", "lids", "eye-l", "eye-r")
BONES = (*JOINTS, *SKIRT, *FACE)
PARENT = {"chest": "hips", "head": "chest", "arm-l": "chest", "fore-l": "arm-l", "arm-r": "chest", "fore-r": "arm-r", "leg-l": "hips", "shin-l": "leg-l", "leg-r": "hips", "shin-r": "leg-r"}
BONE = {j: i for i, j in enumerate(BONES)}
# Radians: how far the arms are away from the body, and how much the elbows are bent. src/view/figure.ts has the same.
STANDS = {"out": 0.13, "elbow": 0.22}
HELD_OUT = {"out": 0.72, "elbow": 0.05}
# From the shoulder to the elbow, and from there to the wrist and to the middle of what a hand holds.
UPPER, WRIST, GRIP = 0.27, 0.230, 0.30
# How high the joints of the arms are.
SHOULDER = 1.392


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turn(axis, a):
    c, s = math.cos(a), math.sin(a)
    return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])


class Body:
    """`wide` makes everything thicker but the bones, `shoulder` is how far out the arm joints are, `bust`, `belly` and
    `hip` are metres of what is there more than on a slim man."""

    def __init__(self, wide=1.0, shoulder=0.186, neck=0.056, bust=0.0, belly=0.0, hip=0.0, waist=0.0, strong=1.0, toes=9.0):
        self.wide, self.shoulder, self.neck = wide, shoulder, neck
        self.bust, self.belly, self.hip, self.waist, self.strong, self.toes = bust, belly, hip, waist, strong, toes
        x = shoulder
        self.joints = {
            "hips": (0, 0.95, 0), "chest": (0, 1.08, 0.01), "head": (0, 1.50, 0.012),
            "arm-r": (x, SHOULDER, 0.012), "fore-r": (x, SHOULDER - UPPER, 0.012),
            "leg-r": (0.095, 0.915, 0), "shin-r": (0.10, 0.50, 0),
        }
        for j in ("arm", "fore", "leg", "shin"):
            a = self.joints[f"{j}-r"]
            self.joints[f"{j}-l"] = (-a[0], a[1], a[2])

    def key(self):
        return (self.wide, self.shoulder, self.neck, self.bust, self.belly, self.hip, self.waist, self.strong, self.toes)

    # ---- poses

    def turns(self, pose):
        """Turning matrices of the joints that are not at rest."""
        out = {}
        for s, k in ((1, "r"), (-1, "l")):
            out[f"arm-{k}"] = turn("z", s * pose["out"])
            out[f"fore-{k}"] = turn("x", pose["elbow"])
        return out

    def matrices(self, pose):
        """For every joint what it does to a place that is given for a body with its arms straight down."""
        own = self.turns(pose)
        out = {}
        for j in JOINTS:
            p = np.array(self.joints[j], np.float64)
            r = own.get(j, np.eye(3))
            pr, pt = out[PARENT[j]] if j in PARENT else (np.eye(3), np.zeros(3))
            out[j] = (pr @ r, pr @ (p - r @ p) + pt)
        return out

    def bend(self, v, w, start, end):
        """Takes places from one pose to another. `w` is how much each bone moves each of them."""
        a, b = self.matrices(start), self.matrices(end)
        out = np.zeros_like(v)
        for j in JOINTS:
            m = w[:, BONE[j]]
            k = m > 0
            if k.any():
                (ra, ta), (rb, tb) = a[j], b[j]
                r = rb @ ra.T
                out[k] += m[k, None] * ((v[k] - ta) @ r.T + tb)
        return out

    def weights(self, v, pose=HELD_OUT, loose=1.0):
        """How much each bone moves each place. `loose` widens the bend for wide clothes."""
        x, y, z = v.T
        w = np.zeros((len(v), len(BONES)))
        side = np.where(x >= 0, 1, -1)
        ax = np.abs(x)
        # The trunk, from the hips to the head.
        up = smooth(0.97, 1.17, y)
        nod = smooth(1.468, 1.565, y + (z - 0.01) * 0.25)
        trunk = {"hips": 1 - up, "chest": up * (1 - nod), "head": nod}
        # Arms: on the far side of the plane that halves the angle between the arm and the side of the body.
        a = pose["out"]
        s = np.stack([ax - self.shoulder, y - SHOULDER, z - 0.012], 1)
        across = s @ np.array([math.cos(a / 2), math.sin(a / 2), 0])
        arm = smooth(-0.055 * loose, 0.045 * loose, across - 0.004)
        along = s @ np.array([math.sin(a), -math.cos(a), 0])
        arm = np.where((y > 1.60) | (ax < 0.06), 0, arm)
        fore = smooth(-0.05, 0.05, along - UPPER)
        # Legs: from a line that rises from the crotch to the hip bone.
        groin = 0.862 + 0.115 * smooth(0.0, 0.15, ax)
        leg = smooth(0.065 * loose, -0.085 * loose, y - groin) * smooth(0.0, 0.035, ax) * (1 - arm)
        shin = smooth(0.06, -0.06, y - 0.50)
        for j, m in trunk.items():
            w[:, BONE[j]] = m * (1 - arm) * (1 - leg)
        for k, on in (("r", side > 0), ("l", side < 0)):
            w[on, BONE[f"arm-{k}"]] = (arm * (1 - fore))[on]
            w[on, BONE[f"fore-{k}"]] = (arm * fore)[on]
            w[on, BONE[f"leg-{k}"]] = (leg * (1 - shin))[on]
            w[on, BONE[f"shin-{k}"]] = (leg * shin)[on]
        return strongest(w)

    # ---- shape

    def arm(self, p, more=0.0):
        """One arm, given from its shoulder joint, hanging straight down. The hand is made elsewhere."""
        k = self.wide**0.7 * self.strong
        # It is sculpted running a little outwards, as arms do, but hangs straight from its joint.
        p = p + np.outer(np.clip(-p[:, 1] / UPPER, 0, 1) * 0.02, (1, 0, 0)).astype(np.float32)
        d = F.limb(p, (0, 0, 0), (0.018, -0.26, 0), 0.047 * k + more, 0.036 * k + more)
        d = F.smin(d, F.egg(p, (0.010, -0.045, 0.002), (0.053 * k + more, 0.085 + more, 0.058 * k + more)), 0.03)
        d = F.smin(d, F.egg(p, (0.010, -0.155, -0.012), (0.040 * k + more, 0.085 + more, 0.040 * k + more)), 0.03)
        d = F.smin(d, F.egg(p, (0.014, -0.150, 0.016), (0.038 * k + more, 0.095 + more, 0.036 * k + more)), 0.03)
        # The forearm is thickest a hand below the elbow, and flat at the wrist.
        d = F.smin(d, F.ball(p, (0.020, -0.272, 0.006), 0.036 * k + more), 0.03)
        d = F.smin(d, F.egg(p, (0.021, -0.335, -0.004), (0.041 * k + more, 0.095 + more, 0.040 * k + more)), 0.035)
        d = F.smin(d, F.limb(p, (0.021, -0.36, -0.004), (0.020, -0.515, -0.004), 0.034 * k + more, 0.0265 + more, 0.80), 0.035)
        return d

    def along_arm(self, p, pose):
        """Places as an arm sees them that hangs straight down from 0. Both arms at once."""
        q = F.mirrored(p)
        m = self.matrices(pose)
        up, fore = m["arm-r"], m["fore-r"]
        s = np.array(self.joints["arm-r"], np.float32)
        e = self.joints["fore-r"][1]
        u = (q - up[1].astype(np.float32)) @ up[0].astype(np.float32)
        f = (q - fore[1].astype(np.float32)) @ fore[0].astype(np.float32)
        # Bent at the elbow: each half where its own bone takes it.
        t = smooth(0.03, -0.03, u[:, 1] - e)[:, None].astype(np.float32)
        return u * (1 - t) + f * t - s

    def arms(self, p, pose, more=0.0):
        """Both arms as they are held."""
        return self.arm(self.along_arm(p, pose), more)

    def trunk(self, p, more=0.0):
        """From the hips to the root of the neck."""
        b, q = self.wide, F.mirrored(p)
        g = more
        # Ribs, broad above and narrowing down to the waist, and the pelvis.
        d = F.egg(p, (0, 1.265, 0.016), (0.150 * b + g, 0.205 + g, 0.108 * b + g))
        d = F.smin(d, F.egg(q, (0.085, 1.335, -0.028), (0.080 * b + g, 0.085 + g, 0.066 * b + g)), 0.05)
        d = F.smin(d, F.egg(q, (0.095, 1.330, 0.058), (0.078 * b + g, 0.105 + g, 0.056 * b + g)), 0.05)
        w = 0.128 * b - self.waist
        d = F.smin(d, F.limb(p, (0, 1.17, 0.010), (0, 1.02, 0.004), w * 0.86 + g, w * 0.86 + g, 0.78, (0, 0, 1)), 0.08)
        d = F.smin(d, F.egg(q, (0.050, 1.10, 0.004), (0.088 * b - self.waist + g, 0.13 + g, 0.088 * b + g)), 0.05)
        d = F.smin(d, F.egg(p, (0, 0.950, 0.006), (0.160 * b + self.hip + g, 0.105 + g, 0.104 * b + g)), 0.08)
        d = F.smin(d, F.egg(q, (0.072, 0.900, 0.052), (0.082 * b + self.hip * 0.6 + g, 0.092 + g, 0.074 * b + g)), 0.04)
        if self.belly > 0:
            d = F.smin(d, F.egg(p, (0, 1.075, -0.020), (0.135 * b + self.belly * 0.5 + g, 0.14 + g, 0.088 * b + self.belly + g)), 0.07)
        if self.bust > 0:
            d = F.smin(d, F.egg(q, (0.078, 1.275, -0.066 * b), (0.066 + self.bust * 0.3 + g, 0.066 + g, 0.040 + self.bust + g), turn("y", -0.22)), 0.035)
        # Shoulders: they slope from the neck down to the joints.
        x = self.shoulder
        d = F.smin(d, F.limb(q, (0.032, 1.480, 0.028), (x - 0.014, SHOULDER + 0.002, 0.012), 0.043 + g, 0.045 * self.strong + g), 0.05)
        d = F.smin(d, F.egg(q, (0.07, 1.425, 0.042), (0.095 + g, 0.058 + g, 0.050 * b + g), turn("z", -0.30)), 0.04)
        return d

    def throat(self, p, more=0.0):
        """The neck up to under the jaw, with the two cords that end above the breastbone, and the collarbones."""
        q, r = F.mirrored(p), self.neck
        d = F.limb(p, (0, 1.425, 0.030), (0, 1.575, 0.006), r * 1.05 + more, r * 0.96 + more, 0.97)
        if more == 0:
            d = F.smin(d, F.limb(q, (0.014, 1.432, -0.036), (r * 0.98, 1.580, 0.020), 0.0075, 0.012), 0.022)
            d = F.smin(d, F.limb(q, (0.018, 1.432, -0.042), (self.shoulder - 0.035, SHOULDER + 0.040, 0.004), 0.0075, 0.009), 0.022)
            d = F.smax(d, -F.ball(p, (0, 1.440, -0.062), 0.016), 0.022)
        return d

    def legs(self, p, more=0.0, boots=True):
        q, b = F.mirrored(p), self.wide
        g = more
        d = F.limb(q, (0.090 + self.hip * 0.3, 0.875, 0.004), (0.100, 0.51, -0.004), 0.083 * b + self.hip * 0.35 + g, 0.053 * b**0.6 + g)
        d = F.smin(d, F.ball(q, (0.100, 0.495, -0.010), 0.050 * b**0.6 + g), 0.03)
        d = F.smin(d, F.limb(q, (0.100, 0.48, 0.002), (0.100, 0.10, 0.012), 0.048 * b**0.6 + g, 0.036 + g), 0.03)
        d = F.smin(d, F.egg(q, (0.100, 0.355, 0.026), (0.050 * b**0.7 + g, 0.115 + g, 0.050 * b**0.7 + g)), 0.03)
        return F.smin(d, self.boots(p, g), 0.02) if boots else d

    def boots(self, p, more=0.0):
        """Only roughly, for clothes to lie on. What one sees is made in shoes.py."""
        q = F.mirrored(p)
        c, s = math.cos(math.radians(self.toes)), math.sin(math.radians(self.toes))
        q = q - np.array((0.100, 0, 0.012), np.float32)
        q = np.stack([q[:, 0] * c + q[:, 2] * s, q[:, 1], q[:, 2] * c - q[:, 0] * s], 1).astype(np.float32)
        d = F.limb(q, (0, 0.26, 0.004), (0, 0.075, 0.004), 0.056 + more, 0.050 + more)
        d = F.smin(d, F.limb(q, (0, 0.050, 0.020), (0.002, 0.044, -0.165), 0.046 + more, 0.044 + more), 0.05)
        return np.maximum(d, 0.0 - q[:, 1])

    def skin(self, p, pose=HELD_OUT, more=0.0):
        """All of it but head and hands."""
        d = F.smin(self.trunk(p, more), self.throat(p, more), 0.05)
        d = F.smin(d, self.legs(p, more, boots=False), 0.05)
        x = np.abs(p[:, 0])
        k = 0.012 + 0.05 * smooth(1.30, 1.42, p[:, 1]) * smooth(0.02, 0.12, x)
        return F.smin(d, self.arms(p, pose, more), k.astype(np.float32))


def strongest(w, most=4):
    """Only so many bones for every corner, and together they make one."""
    k = np.argsort(w, 1)
    w = w.copy()
    np.put_along_axis(w, k[:, :-most], 0, 1)
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def only(bone, n):
    """Corners that are all moved by one bone."""
    w = np.zeros((n, len(BONES)))
    w[:, BONE[bone]] = 1
    return w


def swinging(v, w, top=0.93, free=0.80):
    """Below the hips, what hangs freely goes with the four parts of a skirt and not with the legs themselves."""
    k = smooth(top, free, v[:, 1])
    right, front = smooth(-0.10, 0.10, v[:, 0]), smooth(0.09, -0.09, v[:, 2])
    legs = [BONE[j] for j in ("hips", "leg-l", "leg-r", "shin-l", "shin-r")]
    all_ = w[:, legs].sum(1)
    w = w.copy()
    w[:, legs] = 0
    w[:, BONE["hips"]] = all_ * (1 - k)
    for j, a in zip(SKIRT, ((1 - right) * front, right * front, (1 - right) * (1 - front), right * (1 - front))):
        w[:, BONE[j]] = all_ * k * a
    return strongest(w)
