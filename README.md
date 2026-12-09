# Mirroll

**A mirror for what matters.** https://parang1928-code.github.io/mirroll

Mirroll has two mirrors. One looks at your camera roll and shows what you value. The other looks at a codebase and shows its core.

## The core of any codebase

<p align="center"><img src="https://parang1928-code.github.io/mirroll/preact.svg" alt="The core of preactjs/preact: component.js, create-element.js and diff/index.js. Shape: Constellation. Principle: a virtual tree and a diff." width="720"></p>

```
npx github:parang1928-code/mirroll expressjs/express      # any public repo
npx github:parang1928-code/mirroll                        # or the folder you are in
```

You can also paste a repo into the site. It runs entirely in your browser.

It reports four things, and each one comes with evidence you can click:

- **Core files**, where the work actually happens.
- **Ground**: the files everything stands on (utils, constants, types, errors) that are not the engine.
- **Core elements**: the functions and classes defined in the core that the rest of the code reaches for most.
- **Principles**: the architectural ideas the code itself proves, for example middleware chains, a virtual tree and a diff, dependency injection, schemas that parse, or swappable adapters. Each one cites a file and a line. If no pattern clearly dominates, Mirroll says so rather than guessing.

It also gives the codebase a **shape**: **Sun** (one file holds the system in orbit), **Binary**, **Constellation**, **Tower** (layers on layers) or **Nebula** (loose and spread out).

### How it finds the core

1. **Graph.** Every `import`, `require`, `export … from` and Python `from … import` between files in the repo becomes an edge. Relative imports, index files and Python packages are resolved.
2. **Gravity.** PageRank asks what the code leans on, and betweenness asks where the traffic passes through. Either one alone fails in a predictable way. PageRank crowns `utils.js` and `constants.js`. Betweenness crowns thin glue files. Their geometric mean, scaled by how much code a file holds, finds the engine room. Files that only re-export or register are damped, files of a few lines cannot lead, and helper-shaped files (utils, types, constants, exceptions) become *ground* unless they actually run logic.
3. **Cut.** The core is the head of the ranking up to the sharpest drop, never more than half the files.
4. **Elements and principles.** Comments and strings are stripped. Then names defined in the core are counted across the rest of the code, and 18 pattern detectors look for evidence, weighted by where it occurs.

Checked against 52 well-known repos. **[The atlas](https://parang1928-code.github.io/mirroll/atlas.html)** has all of them, each linked to the exact commit and line; a few here:

| Repo | Core | Shape | Principles |
| --- | --- | --- | --- |
| vuejs/core | `component.ts`, `vnode.ts`, `ast.ts` | Constellation | A virtual tree and a diff |
| sveltejs/svelte | `client/runtime.js`, `compiler/state.js`, `reactivity/effects.js` | Constellation | Parse, transform, generate; Commands from declarations |
| preactjs/preact | `component.js`, `create-element.js`, `diff/index.js` | Constellation | A virtual tree and a diff |
| markedjs/marked | `Parser.ts`, `Lexer.ts`, `Tokenizer.ts`, `Renderer.ts` | Constellation | Parse, transform, generate |
| colinhacks/zod | `core/schemas.ts`, `core/checks.ts`, `core/core.ts`, `core/to-json-schema.ts` | Constellation | Schemas that parse, not just check; Async all the way down |
| sqlalchemy/sqlalchemy | `sql/elements.py`, `sql/compiler.py`, `sql/schema.py` | Tower | Registration by decorator; Schemas that parse, not just check |
| psf/requests | `requests/models.py`, `requests/sessions.py` | Sun | Sessions that remember |
| pallets/flask | `sansio/app.py`, `flask/app.py` | Constellation | Registration by decorator; Sessions that remember |
| expressjs/express | `application.js`, `response.js`, `express.js` | Constellation | Events and listeners; A chain of middleware |
| eslint/eslint | `linter/linter.js`, `utils/ast-utils.js`, `rule-tester/rule-tester.js` | Nebula | Schemas that parse, not just check; Commands from declarations |

When the engine is wrong about a project, the atlas has a one-click issue for it. Rebuild it with `node tools/atlas.mjs <clones> site`.

The engine is [`core/core.mjs`](core/core.mjs): pure, no dependencies, and the same file runs in the CLI and the browser. It handles JavaScript, TypeScript and Python.

```
node --test
npx github:parang1928-code/mirroll --json      # the full analysis, for your own tools
```

Put the card in your README:

```md
![The core of this repo](./mirroll.svg)
```

…and keep it true as the code changes, with the Action. Save this as `.github/workflows/mirroll.yml`:

```yaml
name: mirroll
on:
  push:
    branches: [main]
permissions:
  contents: write
jobs:
  card:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: parang1928-code/mirroll@main
```

It reads the repo on every push, rewrites `mirroll.svg` only when the core moves, and lists the core in the run summary. Inputs: `path` (where the card goes), `folder` (one package of a monorepo), `name`, and `commit: false` to write the card without committing it. Outputs: `core`, `shape`, `changed`.

## Your camera roll

Choose photos from across the years. Mirroll reads each scene with a small vision model (MobileCLIP, through transformers.js) and measures how close it sits to ten human values, such as connection, care, awe, growth and beauty. It returns a three-letter type and a name, for example **CAG**, *Wide Hearth*.

- **Nothing leaves your phone.** The model runs in the browser.
- Photos that look like IDs, cards, documents or private moments are excluded before analysis.
- Photos are sampled evenly across their capture dates, and near-duplicates (the same scene shot ten times) are set aside, so one afternoon cannot dominate.

MIT · made by Junik Park
