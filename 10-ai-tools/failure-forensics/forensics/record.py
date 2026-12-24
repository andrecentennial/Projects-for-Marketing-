"""Records what each step of a pipeline saw and produced, and can play a run back with one step changed.

    rec = Recorder()

    @rec.step("search", kind="retrieval")
    def search(question): ...

    with rec.run("What is the refund window?") as run:
        docs = search(question)
        run.output = answer(question, docs)

    trace = run.trace           # plain dicts, ready for json.dump
"""
from __future__ import annotations

import copy
import functools
import time
from contextlib import contextmanager


class Run:
    def __init__(self, request, overrides: dict | None = None):
        self.request, self.output, self.steps, self.overrides, self.error = request, None, [], overrides or {}, None
        self._made: list[tuple[object, str]] = []   # objects we've seen come out of steps, to follow the data

    @property
    def trace(self) -> dict:
        return {"request": self.request, "steps": self.steps, "output": self.output, "error": self.error}


class Recorder:
    def __init__(self):
        self._run: Run | None = None

    @contextmanager
    def run(self, request, overrides: dict | None = None):
        """overrides = {step name: output} swaps in a corrected output to test a theory."""
        run = self._run = Run(request, overrides)
        try:
            yield run
        except Exception as error:  # noqa: BLE001 - a crash is evidence, so keep it in the trace
            run.error = f"{type(error).__name__}: {error}"
        finally:
            self._run = None

    def step(self, name: str, kind: str = "step", needs: dict | None = None, retries: int = 0):
        """kind is llm, tool, retrieval or step. needs lists required arguments and their types, such as {"order_id": str}."""
        def wrap(function):
            @functools.wraps(function)
            def inner(*args, **kwargs):
                run = self._run
                if run is None:
                    return function(*args, **kwargs)
                names = function.__code__.co_varnames[:function.__code__.co_argcount]
                given = {**dict(zip(names, args)), **kwargs}
                id_ = f"{name}#{1 + sum(s['name'] == name for s in run.steps)}"
                came_from = [step for thing, step in run._made if any(thing is v or (_solid(thing) and thing == v) for v in given.values())]
                record = {"id": id_, "name": name, "kind": kind, "input": _plain(given), "output": None, "error": None, "from": sorted(set(came_from)), "tries": 0, "seconds": 0.0, "needs": {k: t.__name__ for k, t in (needs or {}).items()}}
                run.steps.append(record)
                began = time.perf_counter()
                try:
                    if name in run.overrides:
                        result = run.overrides[name]
                        record["replaced"] = True
                    else:
                        while True:
                            record["tries"] += 1
                            try:
                                result = function(*args, **kwargs)
                                break
                            except Exception:
                                if record["tries"] > retries:
                                    raise
                except Exception as error:
                    record["error"] = f"{type(error).__name__}: {error}"
                    raise
                finally:
                    record["seconds"] = round(time.perf_counter() - began, 4)
                record["output"] = _plain(result)
                run._made.append((result, id_))
                return result
            return inner
        return wrap


def _solid(value) -> bool:
    """Is this distinctive enough that an equal value elsewhere surely came from here?"""
    return (isinstance(value, str) and len(value) > 3) or (isinstance(value, (list, dict, tuple)) and len(value) > 0)


def _plain(value):
    if isinstance(value, dict):
        return {str(k): _plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_plain(v) for v in value]
    return copy.copy(value) if isinstance(value, (str, int, float, bool, type(None))) else repr(value)
