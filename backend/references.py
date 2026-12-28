"""Prepare public audio benchmark fixtures in a new directory, never in the player."""

import hashlib
import io
import json
import struct
import sys
import urllib.request
import zipfile
import zlib
from pathlib import Path


def get(url, digest, limit, partial=False):
    headers = {"Range": f"bytes=0-{limit - 1}"} if partial else {}
    with urllib.request.urlopen(
        urllib.request.Request(url, headers=headers), timeout=180
    ) as response:
        data = response.read(limit)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Reference changed or incomplete: " + url)
    return data


def guitarset(folder, data, annotations):
    # Read complete deflated members in the verified ZIP prefix only. Later
    # members and the central directory would require the rest of the archive.
    pos = count = 0
    while pos + 30 < len(data):
        sig, _, _, method, _, _, crc, size, _, n, e = struct.unpack_from(
            "<I5H3I2H", data, pos
        )
        if sig != 0x04034B50 or method != 8:
            raise ValueError("Unexpected archive layout")
        name = data[pos + 30 : pos + 30 + n].decode()
        start = pos + 30 + n + e
        pos = start + size
        if pos > len(data):
            break
        if pos <= 28000001 or not name.endswith("_comp_mic.wav"):
            continue
        audio = zlib.decompress(data[start:pos], -15)
        if zlib.crc32(audio) != crc:
            raise ValueError("Bad recording checksum")
        path = folder / Path(name).name
        path.write_bytes(audio)
        entries = json.loads(annotations.read(name.replace("_mic.wav", ".jams")))[
            "annotations"
        ]
        path.with_suffix(".json").write_text(
            json.dumps([a for a in entries if a["namespace"] == "chord"])
        )
        grid = next(a for a in entries if a["namespace"] == "beat_position")
        path.with_suffix(".beats").write_text(json.dumps(grid["data"]))
        count += 1
    if count != 9:
        raise ValueError("Expected nine held-out recordings")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=False)
    sources = {
        "https://gclef-cmu.org/multtipop/audio/": {
            "nJmBlBEdxAV.mp3": "c9c6ba268419ba214ff9c175d2f488e6e2e087460c0ce5d8c3fd1edf4aa17103",
            "jDgXyA-yxKl.mp3": "f97a42f25589e321d9fce6310f5899bf98945a5461f589093a781c06cddc2b79",
        },
        "https://raw.githubusercontent.com/mir-dataset-loaders/mirdata/master/tests/resources/mir_datasets/vocadito/": {
            "Audio/vocadito_1.wav": "b509768315efad8120183b48e01d6090f1649d5bcc691241940dc7a100274ab8",
            "Annotations/Notes/vocadito_1_notesA1.csv": "974fdcddce8db5c7bca52e2752d70f6f60efac105a46a6536a11c6f02d33c7b3",
        },
    }
    for base, items in sources.items():
        for name, digest in items.items():
            (folder / Path(name).name).write_bytes(get(base + name, digest, 4_000_000))
    base = "https://zenodo.org/records/3371780/files/"
    labels = get(
        base + "annotation.zip",
        "8daa02e6417ccca1685feb44b135e95928ad7037e5032ecb326b5791856fda99",
        45_000_000,
    )
    prefix = get(
        base + "audio_mono-mic.zip",
        "78162b0649f406068dcf5b31896ba7a13f79fc39994750f8594b91afa17cab3c",
        68_000_001,
        True,
    )
    with zipfile.ZipFile(io.BytesIO(labels)) as annotations:
        guitarset(folder, prefix, annotations)
