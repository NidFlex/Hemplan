# Electroplan

React + TypeScript application for incrementally migrating the Electroplan apartment-planning tool from the v43 HTML prototype.

## Run locally

```bash
npm install
npm run dev
npm run build
npm test
npm run lint
```

## Current migration slice

- React 18/Vite workspace with a v43-style project manager, five apartment/outline templates, recent-project slots, debounced browser autosave, and local JSON import/export.
- Separate Plan, Floors & Variants, Engineering Settings, Electrical, Board, Specification, Estimate, Water, Ventilation, and Audit screens share the same project document; switching sections no longer stacks every report below the plan.
- Floor workflows create blank or layout-copied floors, rename and remove floors, and save/restore independent A/B snapshots of floors, circuits, and settings.
- Engineering settings expose electrical supply/cable/protection assumptions, water pressure/pipe/slope and protections, ventilation assumptions, and wall height; recalculated reports and autosaved variants use the edited project settings.
- Zod document validation, a versioned project model, and migration of v43 JSON exports, including saved floors and legacy field aliases.
- An initial SVG 2D plan editor for viewing walls, openings, furniture, electrical nodes, dimensions, and room areas. It supports selecting and moving items/nodes, drawing orthogonal walls, zooming, panning, rotating, and deleting the selection. Furniture movement now applies v43-style wall magnets/alignment, collision checks with vertical clearance, and surface attachment.
- A categorized placement catalog for common kitchen, furniture, bathroom, technology, electrical, water, and ventilation objects. Click a catalog entry and then the plan to place it; furniture placement checks collisions and can magnet to walls, while engineering points receive source-aligned defaults and electrical circuit assignments. Selected objects can be copied into the project library and reused; v43-style dimensions, elevation, power, and module data are preserved.
- A v43-shaped cabinet constructor includes the eleven source presets, editable dimensions and elevation, plinth/chamfer, materials and custom colors, countertop/back/handles/sliding doors, and configurable sections with shelves, drawers, doors, and glazing. Modules can be saved as legacy-compatible project library entries or placed directly on the 2D plan; the module parameters survive library round-trips.
- An interactive isometric 3D view renders room floors, cutaway exterior walls, openings/glazing, furniture volumes, engineering nodes, routes, and shared trunks with member tap branches; visibility controls cover grid, room labels, furniture, shadows, wireframe, and the electrical, water, drain, and ventilation systems. Drag to orbit, Shift-drag to pan, scroll to zoom, and click to select. Editing remains in the 2D plan.
- Electrical auto-linking assigns consumers to a compatible nearby junction, sends 380 V and direct/power groups to the panel, and preserves manual route waypoints when link endpoints stay the same.
- Automatic electrical routes use A* on a 12 cm grid, avoid walls with clearance and turn penalties, and pass through door openings while treating windows/glazing as obstacles. Manual waypoints remain editable data and take precedence over auto-routes.
- The first v43-aligned electrical calculation slice estimates circuit loads, cable section and voltage drop, short-circuit current, protective devices, panel size, phase balance, cable lengths, and material cost. Results are shown per circuit; invalid electrical settings are reported rather than silently accepted.
- A separate electrical-board screen lays out the v43 incoming breaker, surge protector, voltage relay, and calculated group breakers across 12-module DIN rails, displays spare enclosure capacity, and lists manufacturer articles.
- Specification and estimate screens aggregate v43-aligned electrical, plumbing, ventilation, fixture, and cabinet data; the schedule exports to UTF-8 semicolon-delimited CSV, and the estimate itemizes materials, installation, overhead, profit, and VAT.
- The v43 water calculation covers cold/hot flows and lengths, pipe sizing and velocity, pressure losses and available head, drain slope/length including manual 3D waypoints, and a preliminary materials/equipment estimate.
- The v43 ventilation slice calculates room exhaust requirements, supply/exhaust balance, duct diameters, velocities, pressure losses, shaft capacity, manual-route lengths, and preliminary cost. The source defines multiple duct catalogs but references an unselected `DUCT.sizes` profile; the migration makes its chosen round-PVC fallback explicit.
- Fifteen v43 audit checks are migrated into expandable findings covering the project summary, electrical network/protection/cables, water pressure and drains, ventilation requirements/balance, object overlaps, and outlet coverage.
- The editor can seed water points from supported plumbing fixtures and room-based ventilation shafts/exhaust/supply nodes; these nodes are visible, draggable, and deletable on the 2D plan.
- The project manager's demo opens a two-floor, 96 m² furnished example with electrical, water, ventilation, and shared trunk data on both floors.
- The 2D route tool displays and edits orthogonal electrical, water-supply, drain, and ventilation runs; endpoints follow connected nodes. All route types share v43-style sampled corner fillets, with a saved 0–35 cm radius setting (12 cm default). As in v43, manual drain and ventilation waypoints affect route-length calculations, while electrical and water-supply estimates remain endpoint-based.
- The “Магистрали” action builds shared route trunks per engineering system with the v43 35 cm connection tolerance, recording member and parent relationships. The dedicated editor changes trunk levels, adds/detaches members, and removes bundles; member routes project onto their assigned trunk, and route geometry remains editable with the route tool. v43 string levels (`floor`/`wall`/`ceil`) and generated `parent` links are retained during import.
- Unit tests cover placement physics, A* detours/openings, auto-linking, orthogonal route editing, shared-trunk building, preserved waypoints, and the migration/geometry cases above.
- Geometry primitives and room extraction based on the v43 raster/flood-fill approach, with wall/opening rasterization limited to each feature's bounds and a 300-cell maximum grid dimension.
- Unit tests cover rotated rectangles, segment distance, SAT edge contact, room connectivity through internal door/window openings, preservation of rooms beside exterior windows, legacy elevation and field mapping, and schema validation.

The source HTML is `C:\Project\v43.html`. It contains application code, not a saved apartment document. To import a project, export its JSON from v43 and load that file in the app. Imported unknown legacy fields are retained in each entity's `extra` object.

Photo recognition now runs locally in the browser and ports v43's pixel features, ranking, category filters, manual type/dimension/name/color editing, palette, plan placement, and furniture handoff to the cabinet constructor. The source `SIG` table contains 40 types (not 46 as an earlier estimate stated). Photo recognition is heuristic and its dimensions still require user review.

The 2D plan can prepare separate A3 landscape engineering sheets for ЭМ, ВК, and ОВ with system-filtered routes, plan dimensions, height/route-level tables, calculation tables, a legend, and a title block. Each sheet opens in a preview with direct multi-page PDF download and a separate browser-print option.

The full v43 feature set is not yet migrated. The estimate currently uses v43's initial unit-work rates and does not replace a project-specific commercial quote. Cabinet parameters now feed a source-aligned `mParts` geometry builder for the isometric view, while the 2D plan uses the module footprint and countertop/chamfer styling; the constructor's front-elevation preview and several other 3D object models remain simplified. The 3D flow-animation and thermal-load layers are still not ported. The audit inventory matches v43's 15 rules, including feed-cycle reporting, but its thresholds have not been independently validated against current engineering standards.
