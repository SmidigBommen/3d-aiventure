#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy"]
# ///
"""Check creature .glb files against what the game expects of them, in seconds, before any work item uses them.

    tools/check_creatures.py FILE_OR_DIR... [--floating NAME,NAME] [--floor -0.05] [--float 0.15] [--json]

Per file: one skinned mesh, vertex colours (COLOR_0), no textures, a material named `surface`, exactly the
clips Idle, Attack, Hurt and Death, the rest pose standing on y = 0, and the lowest skinned vertex of every
clip: at its last frame (Death is held on it) and at its lowest moment. A name in --floating must keep its
lowest vertex at least --float metres up in the middle of Idle.

Exit code 1 when a file fails. The poses are computed as a renderer does: joint world matrix x inverse bind
matrix, weighted per vertex; the mesh node's own transform is ignored.
"""
import argparse
import json
import struct
import sys
from pathlib import Path

import numpy as np

CLIPS = ["Attack", "Death", "Hurt", "Idle"]
DTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Glb:
    def __init__(self, path: Path):
        raw = path.read_bytes()
        if raw[:4] != b"glTF":
            raise ValueError("not a binary glTF file")
        n = struct.unpack("<I", raw[12:16])[0]
        self.g = json.loads(raw[20:20 + n])
        self.bin = raw[20 + n + 8:]

    def accessor(self, i: int) -> np.ndarray:
        a = self.g["accessors"][i]
        view = self.g["bufferViews"][a["bufferView"]]
        dtype, width = np.dtype(DTYPE[a["componentType"]]), WIDTH[a["type"]]
        start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = view.get("byteStride") or dtype.itemsize * width
        if stride == dtype.itemsize * width:
            out = np.frombuffer(self.bin, dtype, a["count"] * width, start).reshape(a["count"], width)
        else:
            out = np.stack([np.frombuffer(self.bin, dtype, width, start + k * stride) for k in range(a["count"])])
        out = out.astype(np.float64) if dtype.kind == "f" else out
        if a.get("normalized"):
            out = out.astype(np.float64) / np.iinfo(dtype).max
        return out


def trs_matrix(t, r, s) -> np.ndarray:
    x, y, z, w = r / np.linalg.norm(r)
    m = np.identity(4)
    m[:3, :3] = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ]) * np.asarray(s)
    m[:3, 3] = t
    return m


def sample(times: np.ndarray, values: np.ndarray, mode: str, at: float, rotation: bool) -> np.ndarray:
    if mode == "CUBICSPLINE":   # in-tangent, value, out-tangent per key: the values, read linearly
        values = values.reshape(len(times), 3, -1)[:, 1]
    if at <= times[0]:
        return values[0]
    if at >= times[-1]:
        return values[-1]
    k = int(np.searchsorted(times, at, side="right")) - 1
    if mode == "STEP":
        return values[k]
    f = (at - times[k]) / (times[k + 1] - times[k])
    a, b = values[k], values[k + 1]
    if rotation and np.dot(a, b) < 0:
        b = -b
    return a + (b - a) * f   # rotations are normalised in trs_matrix


class Figure:
    def __init__(self, glb: Glb):
        g = self.g = glb.g
        self.glb = glb
        self.nodes = g["nodes"]
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get("children", [])}
        skinned = [n for n in self.nodes if "mesh" in n and "skin" in n]
        self.skinned = skinned
        if len(skinned) != 1:
            return
        skin = g["skins"][skinned[0]["skin"]]
        self.joints = skin["joints"]
        self.ibm = glb.accessor(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        pos, jnt, wgt = [], [], []
        for prim in g["meshes"][skinned[0]["mesh"]]["primitives"]:
            at = prim["attributes"]
            pos.append(glb.accessor(at["POSITION"]))
            jnt.append(glb.accessor(at["JOINTS_0"]).astype(int))
            wgt.append(glb.accessor(at["WEIGHTS_0"]))
        self.pos = np.concatenate(pos)
        self.jnt, self.wgt = np.concatenate(jnt), np.concatenate(wgt)
        self.wgt = self.wgt / self.wgt.sum(axis=1, keepdims=True)

    def local(self, i: int, pose: dict) -> np.ndarray:
        n = self.nodes[i]
        if "matrix" in n and i not in pose:
            return np.array(n["matrix"], dtype=float).reshape(4, 4).T
        p = pose.get(i, {})
        return trs_matrix(p.get("translation", n.get("translation", [0, 0, 0])),
                          np.asarray(p.get("rotation", n.get("rotation", [0, 0, 0, 1])), dtype=float),
                          p.get("scale", n.get("scale", [1, 1, 1])))

    def lowest(self, pose: dict) -> float:
        world: dict[int, np.ndarray] = {}

        def of(i: int) -> np.ndarray:
            if i not in world:
                m = self.local(i, pose)
                world[i] = of(self.parent[i]) @ m if i in self.parent else m
            return world[i]

        mats = np.stack([of(j) @ self.ibm[k] for k, j in enumerate(self.joints)])
        rows = mats[:, 1, :]                                    # the y row of every joint matrix
        hom = np.concatenate([self.pos, np.ones((len(self.pos), 1))], axis=1)
        y = np.einsum("vk,vkc,vc->v", self.wgt, rows[self.jnt], hom)
        return float(y.min())

    def clips(self) -> dict:
        out = {}
        for anim in self.g.get("animations", []):
            tracks = []
            for ch in anim["channels"]:
                if "node" not in ch["target"] or ch["target"]["path"] == "weights":
                    continue
                s = anim["samplers"][ch["sampler"]]
                tracks.append((ch["target"]["node"], ch["target"]["path"], self.glb.accessor(s["input"]).ravel(),
                               self.glb.accessor(s["output"]), s.get("interpolation", "LINEAR")))
            out[anim.get("name", "?")] = tracks
        return out

    def pose(self, tracks, at: float) -> dict:
        pose: dict[int, dict] = {}
        for node, path, times, values, mode in tracks:
            pose.setdefault(node, {})[path] = sample(times, values, mode, at, path == "rotation")
        return pose


def check(path: Path, floating: set[str], floor: float, lift: float) -> dict:
    name = path.stem
    glb = Glb(path)
    g = glb.g
    fig = Figure(glb)
    problems = []
    prims = [p for m in g.get("meshes", []) for p in m["primitives"]]
    mats = [m.get("name", "?") for m in g.get("materials", [])]
    if len(g.get("meshes", [])) != 1 or len(fig.skinned) != 1:
        problems.append(f"{len(g.get('meshes', []))} meshes, {len(fig.skinned)} skinned (expected one skinned mesh)")
    if not all("COLOR_0" in p["attributes"] for p in prims):
        problems.append("a primitive has no COLOR_0")
    if g.get("textures") or g.get("images"):
        problems.append("has textures")
    if "surface" not in mats:
        problems.append("no material named surface")
    names = sorted(a.get("name", "?") for a in g.get("animations", []))
    if names != CLIPS:
        problems.append(f"clips are {names}, expected {CLIPS}")
    row = {"file": path.name, "problems": problems, "clips": {}}
    if len(fig.skinned) != 1:
        return row
    row["rest"] = round(fig.lowest({}), 3)
    if abs(row["rest"]) > 0.2 and name not in floating:
        problems.append(f"rest pose has its lowest point at y = {row['rest']}, not on the ground")
    for clip, tracks in fig.clips().items():
        if not tracks:
            continue
        end = max(float(t[2][-1]) for t in tracks)
        times = sorted({float(x) for t in tracks for x in t[2]})
        lows = [fig.lowest(fig.pose(tracks, at)) for at in times]
        last, mid = fig.lowest(fig.pose(tracks, end)), fig.lowest(fig.pose(tracks, end / 2))
        row["clips"][clip] = {"seconds": round(end, 2), "last": round(last, 3), "lowest": round(min(lows), 3), "middle": round(mid, 3)}
        if last < floor:
            problems.append(f"{clip} ends {-last:.2f} m under the floor")
        if clip == "Idle" and name in floating and mid < lift:
            problems.append(f"floats {mid:.2f} m up in the middle of Idle, under {lift} m")
    return row


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+", type=Path)
    ap.add_argument("--floating", default="", help="file names (without .glb) that must float in Idle")
    ap.add_argument("--floor", type=float, default=-0.05, help="lowest allowed y of a clip's last frame (default -0.05)")
    ap.add_argument("--float", dest="lift", type=float, default=0.15, help="lowest allowed y in the middle of Idle for --floating (default 0.15)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    files = sorted(f for p in a.paths for f in ([p] if p.is_file() else p.rglob("*.glb")))
    floating = {x for x in a.floating.split(",") if x}
    rows = []
    for f in files:
        try:
            rows.append(check(f, floating, a.floor, a.lift))
        except Exception as e:  # a file that cannot be read is a failed file, not a crash
            rows.append({"file": f.name, "problems": [f"could not be read: {e}"], "clips": {}})
    if a.json:
        print(json.dumps(rows, indent=1))
    else:
        print(f"{'file':24s} rest   " + "  ".join(f"{c + ' last/lowest':>20s}" for c in CLIPS))
        for r in rows:
            cells = "  ".join(f"{r['clips'][c]['last']:9.2f} /{r['clips'][c]['lowest']:7.2f} " if c in r["clips"] else " " * 20 for c in CLIPS)
            print(f"{r['file']:24s} {r.get('rest', float('nan')):5.2f}  {cells}  {'ok' if not r['problems'] else 'FAILED'}")
        for r in rows:
            for p in r["problems"]:
                print(f"{r['file']}: {p}")
    bad = sum(1 for r in rows if r["problems"])
    print(f"{len(rows) - bad} of {len(rows)} files pass", file=sys.stderr if a.json else sys.stdout)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
