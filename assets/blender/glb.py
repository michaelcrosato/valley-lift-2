"""Writes GLB files from numpy arrays, small ones: directions and colours in bytes."""

import json
import struct

import numpy as np

CORNERS, ORDER = 34962, 34963


def byte(a):
    """0 to 1 as a byte."""
    return np.clip(np.round(a * 255), 0, 255).astype(np.uint8)


class Glb:
    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def view(self, data, target):
        while len(self.blob) % 4:
            self.blob.append(0)
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data), "target": target})
        self.blob.extend(data)
        return len(self.views) - 1

    def accessor(self, a, comp, kind, norm=False, target=CORNERS, bounds=False):
        acc = {"bufferView": self.view(a.tobytes(), target), "componentType": comp, "count": len(a), "type": kind}
        if norm:
            acc["normalized"] = True
        if bounds:
            acc["min"], acc["max"] = [float(x) for x in a.min(0)], [float(x) for x in a.max(0)]
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def places(self, v):
        return self.accessor(v.astype(np.float32), 5126, "VEC3", bounds=True)

    def spots(self, uv):
        return self.accessor(uv.astype(np.float32), 5126, "VEC2")

    def shares(self, a):
        """Four numbers from 0 to 1 for each corner."""
        return self.accessor(byte(a), 5121, "VEC4", norm=True)

    def directions(self, n):
        n8 = np.zeros((len(n), 4), dtype=np.int8)
        n8[:, :3] = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12) * 127)
        nv = self.view(n8.tobytes(), CORNERS)
        self.views[nv]["byteStride"] = 4
        self.accessors.append({"bufferView": nv, "componentType": 5120, "count": len(n8), "type": "VEC3", "normalized": True})
        return len(self.accessors) - 1

    def order(self, index, corners):
        """The triangles. corners: how many corners there are to choose from."""
        big = corners > 65535
        return self.accessor(index.astype(np.uint32 if big else np.uint16), 5125 if big else 5123, "SCALAR", target=ORDER)

    def save(self, path, nodes, meshes, roots):
        while len(self.blob) % 4:
            self.blob.append(0)
        doc = {
            "asset": {"version": "2.0", "generator": "valley-lift"},
            "extensionsUsed": ["KHR_mesh_quantization"],
            "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0,
            "scenes": [{"nodes": roots}],
            "nodes": nodes,
            "meshes": meshes,
            "accessors": self.accessors,
            "bufferViews": self.views,
            "buffers": [{"byteLength": len(self.blob)}],
        }
        text = json.dumps(doc, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(self.blob)))
            f.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
            f.write(struct.pack("<II", len(self.blob), 0x004E4942) + self.blob)
