"""Context-managed Unicorn engine session ensuring hooks and native engines are released."""
from __future__ import annotations

from unicorn import Uc


class UcSession:
    """Owns a ``unicorn.Uc`` instance, its registered hooks, and deterministic teardown."""

    def __init__(self, arch: int, mode: int) -> None:
        self._uc: Uc | None = Uc(arch, mode)
        self._hooks: list[int] = []

    @property
    def uc(self) -> Uc:
        if self._uc is None:
            raise RuntimeError('UcSession is already closed')
        return self._uc

    def hook_add(self, *args, **kwargs) -> int:
        handle = self.uc.hook_add(*args, **kwargs)
        self._hooks.append(handle)
        return handle

    def hook_del(self, handle: int) -> None:
        if self._uc is not None:
            self._uc.hook_del(handle)
        if handle in self._hooks:
            self._hooks.remove(handle)

    def __getattr__(self, name: str):
        return getattr(self.uc, name)

    def close(self) -> None:
        uc = self._uc
        if uc is None:
            return
        self._uc = None
        try:
            for handle in self._hooks:
                try:
                    uc.hook_del(handle)
                except Exception:
                    pass
            self._hooks.clear()
        finally:
            close_fn = getattr(uc, 'close', None)
            if callable(close_fn):
                close_fn()

    def __enter__(self) -> 'UcSession':
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def __del__(self) -> None:
        try:
            self.close()
        except Exception:
            pass
