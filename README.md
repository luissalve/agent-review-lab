[![Agent Review Lab. Two branches converge on one approval.](./assets/cover.png)](https://luissalve.github.io/agent-review-lab/)

# Agent Review Lab

**Can you still merge when an agent edits the code after review?** Coordinate two simulated coding agents, run five real checks in your browser and decide whether to approve a revision. A later edit leaves the earlier test and approval records visible so you can see exactly why the merge is blocked.

[Open the interactive lab](https://luissalve.github.io/agent-review-lab/) · [Review engine](./engine.mjs) · [Automated checks](./tests/engine.test.mjs) · [Guía en español](#guía-en-español)

[![The coordinator joins a code patch and independent tests. The current, tested and approved fingerprints match.](./assets/preview.png)](https://luissalve.github.io/agent-review-lab/)

## Try the late edit

1. Select **Start agents**. Collect the code and tests in either order. A partial delivery stays separate until the coordinator has both.
2. Run the five tests and review the diff. Approve the tested revision. The three identifiers should match.
3. Before merging, choose **Change code → Refactor**. The rewrite preserves behavior. The earlier evidence still belongs to the previous revision.
4. Run the checks again. The code now passes, but the old approval still cannot authorize a merge. Review the new revision.
5. Choose **Change code → Introduce a bug**. One boundary case fails. Apply the fix, test it, approve it and simulate the merge. Save the evidence as JSON.

## How the check works

| Decision | Required evidence |
| --- | --- |
| Build the candidate | Both agents have delivered their assigned work. |
| Allow approval | The latest run passed all cases against the current revision. |
| Simulate a merge | The candidate, passing run and approval match on the revision number and complete SHA-256 fingerprint. |

The rendered diff and checks use the same bundled JavaScript function. The manifest includes its source, five input and expected-value pairs, the revision number and the previous fingerprint. The browser hashes the UTF-8 encoding of `JSON.stringify(manifest)` using Web Crypto. Short identifiers keep the interface readable. The comparison uses all 64 hexadecimal characters.

A change generates a new revision even when it restores earlier code. The history records the order of events. Resetting or reloading clears the session.

### Recompute the exported fingerprint

With Node.js 22 or 24, replace `review.json` with the file you saved after the simulated merge.

```sh
node -e "const e = require('./review.json'); const h = require('node:crypto').createHash('sha256').update(JSON.stringify(e.manifest)).digest('hex'); console.log(e.gate === 'merged' && e.test.passed && [e, e.test, e.approval].every(r => r.hash === h && r.revision === e.manifest.revision))"
```

The agents, reviewer identity and merge are simulated. This local exercise demonstrates consistency within a session. The export is editable and cannot authenticate a reviewer or replace server-side checks. It covers the sample manifest, not the entire Git repository. No credentials, customer data, API keys, model calls or writes to GitHub are involved in the lab.

## Run locally

Serve the repository over localhost or HTTPS so the browser can load modules and use Web Crypto. There is no build step or dependency installation.

```sh
node --test tests/engine.test.mjs
python -m http.server 8080 --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:8080/). The [CI workflow](./.github/workflows/verify.yml) checks the browser modules and measures coverage of the review engine.

## Guía en español

[Abre la demo](https://luissalve.github.io/agent-review-lab/) y selecciona **ES** si aparece en inglés. El coordinador asigna la implementación y las pruebas a dos agentes simulados. Recibe sus entregas en el orden que prefieras, ejecuta las pruebas y aprueba el cambio.

Antes de integrar, elige **Cambiar código → Refactorizar**. Aunque el comportamiento siga igual, cambiaron la versión y su huella. Repite las pruebas y observa que todavía falta una aprobación válida. También puedes introducir un error, detectar qué caso falla y corregirlo.

Las pruebas se ejecutan en el navegador. La integración es una simulación. Puedes descargar la evidencia para comparar las tres huellas sin enviar datos a ningún servicio.

---

[Luis Monsalve](https://github.com/luissalve) · [More engineering projects](https://github.com/luissalve#interactive-demos)
