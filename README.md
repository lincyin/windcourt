# windcourt

Explore a furnished apartment from above, switch to a floor plan, or walk through the rooms. The viewer runs in a browser and includes 15 starting points.

Revision 23 follows two workshop photographs for the bathroom basins. Each rounded rectangle rolls into a wider floor with a drain cover in the same finish as the counter. The primary vanity uses warm white travertine with continuous grain. The guest vanity uses white solid surface.

The kitchen faucet follows the [Moen Sleek 7864 profile](https://assets.moen.com/shared/docs/product-specifications/7864sp.pdf). The island uses a single heated drinking water tap inspired by the [COLMO CWHO-RC119](https://www.midea.cn/32/1000000000400693809294.html). Both use polished chrome with local reflections over flush stainless sinks. These product references illustrate the intended appearance.

Both basins retain the shallower profiles introduced in revision 22. In the guest bathroom the shower wall extends 80 mm farther into the room and the opposite wall recedes by 80 mm. The clear opening remains 620 mm. These dimensions are a design preview pending site confirmation.

The viewer retains more detail on leaves, curved fixtures, and upholstery. When the camera stops, the renderer blends three to seven samples to soften thin edges and then stops drawing. A nearby vanity mirror updates as the viewer moves. Turns in place reuse the existing reflection. The small makeup mirror uses a polished silver finish.

## Controls

- **Room lights** — Select the bulb or press L. Walking across a threshold changes the available lights. In the overhead views, select a room inside the panel without moving the camera. Individual switches and the two room controls update the lamps, nearby surfaces and visible large mirrors. Press Escape to close the panel. Click the scene to resume mouse look.
- **Presets** — Day starts with accent strips on. Night starts with all fixtures on. Changes to the two settings are stored independently on the device. The 97 controls include 55 individual ceiling spots. Each vertex carries the four strongest local light contributions, so switching lights approximates the baked distribution without extra per-light render passes.

- **Day and night** — Use the sun or moon button, or press N while walking. The viewer restores your last choice on this device. Daylight and fixture lighting are traced separately. Indirect light includes three diffuse bounces. Each balcony shade controls the contribution of its window. The most visible clear exterior pane can reflect the room at night. Static lighting does not recalculate when a door swings.
- **Obstacles** — Walk at an angle to slide along an edge. When a nearby gap is available, the viewer can skirt a small obstruction. Click or tap a clear spot on the floor to follow a route around larger objects. Movement keys interrupt the route.
- **Overview** — Drag to orbit, scroll or pinch to zoom, and double-click a room to enter it.
- **Walk** — Move the mouse to look around and use WASD or the arrow keys to walk. Click the floor to walk there.
- **Doors** — Click a door or cabinet panel to open or close it. When walking, aim the center dot at a nearby panel and click, tap the prompt, or press F. A manually closed door stays closed as you approach. Switching views preserves your choices.
- **Roman shades** — Click either balcony shade to raise or lower it independently. The same walk controls work here.
- **Release the cursor** — Press Esc once to keep your position and use the room menu. Click the scene to resume mouse look or press Esc again to return to the overview. Browsers without pointer lock support drag controls.
- **Phone** — Turn the device to look around, drag to adjust the view, and tap the floor to move. Motion access is optional. Dragging works without sensor permission.

## Local preview

Use Node.js 24. The repository includes a browser-ready model and a navigation map.

```sh
cd web
npm ci
npm run offline
```

Open `web/dist/offline/index.html` directly. This file contains a readable copy of the apartment. Keep it private.

## Rebuild the geometry

The raw geometry is stored losslessly as `export/home.glb.gz` to keep single files below the repository size limit. Navigation tools can read this archive directly. To recover an editable copy in a clean checkout, run `gzip -dk export/home.glb.gz` at the repository root. The browser uses the separate optimized model in `web/house.glb`.

The source Blender file, plans, and reference photographs stay local. Run Blender 5.2 with the source file in background mode and pass `export/export.py` as the Python script. The exporter uses NumPy and Pillow. Set `BLENDER_PILLOW_PATH` to a compatible site-packages directory if necessary. It writes `export/home.glb`. After changing the geometry, refresh the archive with `gzip -n -c export/home.glb > export/home.glb.gz`.

Run Blender again with the same source file and `export/sources.py` to capture the two lighting rigs. Keep the generated `fixtures.json` local. From the repository root, use a separate Python environment with NumPy, SciPy and embreex for the diffuse bake and reflection probes. Keep the temporary arrays and `radiance.glb` local. Use the compressed version to regenerate navigation and test the controls.

```sh
python -m pip install numpy scipy embreex
python export/daylight.py
cd web
npm ci
node compress.mjs
node ../nav/generate15.mjs house.glb
node ../nav/test15.mjs
cp ../nav/nav.json .
node test-lighting.mjs
npm run build
npm run offline
```

## Publish an encrypted build

Keep the existing `web/.key` in the local build directory to preserve previously shared links. If it is missing, the sealed build creates a new random key.

```sh
cd web
npm run build
npm run sealed
node security.mjs
```

The public site needs only the bundled HTML, the encrypted data file it references, the license notice, and the Pages configuration file. Keep previous encrypted data files available for cached pages. The link fragment carries the decryption key. Anyone with the complete link can read the model. Never commit the key, a complete link, or the offline build.

The viewer uses Three.js and meshoptimizer. See [NOTICE.txt](NOTICE.txt) for their licenses. The oak finish uses wood scans from [Poly Haven](https://polyhaven.com/). The book on the dining table uses a spread from [The Grammar of Ornament, Owen Jones, 1856](https://library.si.edu/digital-library/book/grammarornament00jone), digitized by Smithsonian Libraries.
