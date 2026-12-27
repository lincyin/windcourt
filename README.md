# windcourt

Explore a furnished apartment from above, switch to a floor plan, or walk through the rooms. The viewer runs in a browser and includes 15 starting points. The current model is revision 19.

## Controls

- **Day and night** — Use the sun or moon button, or press N while walking. The viewer restores your last choice on this device. The night setting uses a light field sampled from the recessed lights, strips and lamps during export.
- **Obstacles** — Walk at an angle to slide along an edge. When a nearby gap is available, the viewer can skirt a small obstruction. Click or tap a clear spot on the floor to follow a route around larger objects. Movement keys interrupt the route.
- **Overview** — Drag to orbit, scroll or pinch to zoom, and double-click a room to enter it.
- **Walk** — Move the mouse to look around and use WASD or the arrow keys to walk. Aim the center dot at a door or cabinet and click to open it. Click the floor to walk there.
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

The source Blender file, plans, and reference photographs stay local. Run Blender 5.2 with the source file in background mode and pass `export/export.py` as the Python script. The exporter uses NumPy and Pillow. Set `BLENDER_PILLOW_PATH` to a compatible site-packages directory if necessary. It writes `export/home.glb`.

From the repository root, rebuild the compressed model, regenerate the walking surface, and check all starting points.

```sh
cd web
npm ci
node compress.mjs
node ../nav/generate15.mjs house.glb
node ../nav/test15.mjs
cp ../nav/nav.json .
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

The viewer uses Three.js and meshoptimizer. See [NOTICE.txt](NOTICE.txt) for their licenses. The oak finish uses wood scans from [Poly Haven](https://polyhaven.com/).
