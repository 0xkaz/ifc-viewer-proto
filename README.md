# IFC Viewer Experiment

Experimental browser IFC viewer for validating IFC4 files with That Open Engine, three.js, and web-ifc.

[Japanese README](README.ja.md)

## Overview

This repository is an experiment to check whether the `fixtures/golden-house.ifc` IFC4 fixture can be opened by a real browser BIM viewer stack. It is intentionally narrow in scope and should be read as a verification log for IFC preview behavior, not as a product or a full BIM authoring or model management application.

## Screenshot

![IFC Preview viewer showing golden-house.ifc with the validation panel](screenshots/viewer-app.png)

The viewer loads `fixtures/golden-house.ifc` automatically and shows the IFC4 validation summary alongside the 3D viewport.

## Requirements

- Node.js 22+
- pnpm 11+

## Setup

```sh
pnpm install
pnpm dev
```

Open the local Vite URL shown in the terminal. The app loads `fixtures/golden-house.ifc` automatically. Drop another `.ifc` file onto the viewport or use **Load IFC** to replace the model.

## Build And Test

```sh
pnpm test
pnpm build
```

The Vite config serves and bundles local assets only:

- `fixtures/golden-house.ifc`
- `web-ifc` WASM files from `node_modules/web-ifc`

No CDN or runtime external API is used.

## Validation Panel

The panel extracts statistics from the raw IFC STEP text before viewer loading:

- building storey count
- `IfcWallStandardCase` count
- `IfcSpace` count
- `IFCSIUNIT` length unit with `.MILLI.` and `.METRE.`
- GlobalId list for IFC rooted entities

Golden fixture expectations are storeys `2`, walls `9`, spaces `4`, and a declared millimetre length unit.

## Notes

- Uploaded IFC files are processed in the browser session only and are not persisted by this prototype.
- The validation panel is computed from raw IFC STEP text before viewer conversion, so it can still report model statistics if geometry loading fails.
- See `REPORT.md` for the current fixture compatibility notes, verification results, and observed compatibility behavior.

## License

MIT
