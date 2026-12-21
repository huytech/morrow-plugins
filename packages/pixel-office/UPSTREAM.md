# Upstream

- Project: `Thunderunruly/agent-office`
- Package: `dsh-pixel-office`
- Imported commit: `76a5b2fe9aee3d0a324470eb4f0fbb3bd8db79c4`
- License: MIT, preserved in `LICENSE`

Morrow keeps the scene, model, renderer, and source layout close to upstream. Compatibility changes should stay in the package manifest, `src/app.js`, metadata, and narrowly documented adapters so a future upstream refresh can be compared file by file.

The plugin remains optional. It must not be added to Desktop, Host, or official bundle manifests.
