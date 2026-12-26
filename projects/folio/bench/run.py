"""Time clean builds of identical Markdown pages. Run from projects/folio."""
import argparse
import csv
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import tempfile
import time

SECTION = """
## Example {n}

Use **Folio** to read [the guide](index.md) and `render()`.
日本語の段落とリンクを含むサンプルです。Requests must be smaller than 2 MiB.

- Read the source
- Generate HTML
- Check the result

```text
if count < 10 && count > 0 then print("ready")
```

| Option | Default |
| --- | --- |
| title | Guide |
| lang | ja |
"""


def generate(root, count, sections):
    src = root / "src"
    src.mkdir()
    (root / "book.toml").write_text(
        '[book]\ntitle = "Guide"\n[output.html]\n'
        '[output.html.search]\nenable = false\n[output.html.print]\nenable = false\n'
    )
    summary = ["# Summary\n"]
    pages = {}
    body = "".join(SECTION.format(n=n) for n in range(sections))
    for i in range(count):
        name = f"p{i:06}" if i else "index"
        title = f"Chapter {i:06}"
        summary.append(f"- [{title}]({name}.md)\n")
        (src / f"{name}.md").write_text(f"# {title}\n{body}", encoding="utf8")
        pages[f"{name}.html"] = title
    size = sum(p.stat().st_size for p in src.iterdir())
    (src / "SUMMARY.md").write_text("".join(summary))
    return pages, size


def measure(command, dest, pages, sections):
    if dest.exists():
        shutil.rmtree(dest)
    start = time.perf_counter_ns()
    result = subprocess.run(command, capture_output=True)
    elapsed = (time.perf_counter_ns() - start) / 1e6
    if result.returncode:
        sys.exit(result.stderr.decode(errors="replace") or result.returncode)
    for path, title in pages.items():
        html = (dest / path).read_text(encoding="utf8")
        if title not in html or f"Example {sections - 1}" not in html or "<table" not in html:
            raise ValueError(f"Invalid output: {path}")
    return elapsed, sum(p.stat().st_size for p in dest.rglob("*") if p.is_file())


def run(args, root, count, writer):
    pages, size = generate(root, count, args.sections)
    dest = root / "out"
    commands = {"folio": ["./folio", root / "src", dest, "Guide"]}
    if args.mdbook:
        commands["mdbook"] = ["mdbook", "build", root, "-d", dest]
    samples = {name: [] for name in commands}
    sizes = {}
    for trial in range(args.runs + 1):
        for name in list(commands)[::(-1 if trial % 2 else 1)]:
            ms, sizes[name] = measure(commands[name], dest, pages, args.sections)
            if trial:
                samples[name].append(ms)
    for name, times in samples.items():
        median = statistics.median(times)
        writer.writerow([name, count, size, sizes[name], round(median, 3),
                         round(1000 * count / median), round(size / median * 1000 / 2**20, 2),
                         *[round(t, 3) for t in times]])
        sys.stdout.flush()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, nargs="+", default=[100, 1000])
    parser.add_argument("--sections", type=int, default=10)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--mdbook", action="store_true")
    args = parser.parse_args()
    if min(*args.pages, args.sections, args.runs) < 1:
        parser.error("Counts must be positive")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(["tool", "pages", "input_bytes", "output_bytes", "median_ms",
                     "pages_s", "MiB_s", *[f"ms_{i+1}" for i in range(args.runs)]])
    for count in args.pages:
        with tempfile.TemporaryDirectory(dir=Path.cwd()) as directory:
            run(args, Path(directory), count, writer)
