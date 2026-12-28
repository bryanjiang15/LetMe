"""Shared local checkpoint cache. Verify bytes before handing paths to a loader."""

import hashlib
from pathlib import Path

import torch


def checkpoint(url, digest, filename=None):
    torch.set_num_threads(min(4, torch.get_num_threads()))
    path = Path(torch.hub.get_dir()) / "checkpoints" / (filename or url.split("/")[-1])
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.hub.download_url_to_file(url, str(path), hash_prefix=digest)
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise RuntimeError(f"Invalid checkpoint. Remove {path} and restart.")
    return path
