# windcourt

[Open the 3D tour](https://lincyin.github.io/windcourt/) in a WebGL 2 browser. The public viewer loads the apartment directly, with no sign-in or access key.

Explore a furnished apartment from above, switch to a floor plan, or walk through the rooms. The viewer runs in a browser and includes 16 starting points across 15 lighting zones.

The tour follows the first Chinese or English entry in your browser’s language preferences. It uses Simplified Chinese for all Chinese locales and defaults to English if neither language is listed. Changing the language keeps your view, open panels and light settings intact.

The compass turns with the camera. Its red tip always points north, toward the kitchen windows. The trees are illustrative, with taller crowns on the north side and lower ones close to sill height elsewhere. From the fifth floor, overlapping crowns hide the trunks. More distant leaves soften progressively, while nearby window hardware and indoor plants remain sharp. The floor plan hides the garden.

The walk-in closets hold four seasons of clothing, with menswear on the left and womenswear on the right. The storage room has stocked wire shelves and a wall of tools. On the balcony, the cat’s water fountain and snack bowl sit away from the litter tray. The guest bathroom has two light-diffusing privacy panes and tiled sills.

Three oak frames in the main bedroom corridor show sections of *Summer Pond*, an original AI-generated Impressionist painting. As you enter, the two outer panels hang on the left with 536 mm of wall between their frames. The center panel hangs farther down the right wall, beyond the open door.

The storage room holds a large suitcase and a carry-on. Each walk-in closet holds one more large suitcase. The shelves also hold spare bulbs, batteries, kitchen supplies, filters and saved electronics boxes. All packaging is drawn for the tour in English. References include [Downy April Fresh](https://downy.com/en-us/fabric-softener/liquid-fabric-softener/ultimate-soft-april-fresh), [Tide Original](https://tide.com/en-us/shop/type/liquid/tide-original-liquid), [Charmin Ultra Soft](https://www.charmin.com/en-us/shop-products/ultra-soft-toilet-paper) and [Seventh Generation bath tissue](https://www.seventhgeneration.com/bathroom-tissue-2-ply).

Storage boxes follow three IKEA designs. The shelves hold ten [KUGGIS](https://www.ikea.com/us/en/p/kuggis-box-with-lid-white-s49561155/) boxes, seven [FJÄDERHARV](https://www.ikea.com/gb/en/p/fjaederharv-storage-box-with-lid-white-90596901/) boxes and three [KVARNVIK](https://www.ikea.com/us/en/p/kvarnvik-storage-box-with-lid-gray-10466951/) boxes. The pegboard uses [SKÅDIS](https://www.ikea.com/us/en/p/skadis-container-white-20320798/) cups and ledges. Dimensions are adapted to the available space.

The lighting uses 3500 K throughout the apartment, with 4000 K for the kitchen and island. The 55 recessed spotlights use an estimated 40° beam angle.

The media console includes an [Apple TV 4K](https://support.apple.com/en-gb/111839) and a horizontal [PS5 Pro](https://blog.playstation.com/2024/11/07/getting-started-with-playstation-5-pro-out-today/). Both are custom models based on published dimensions.

While you turn in place, the viewer reprojects a wider view of the trees. It refreshes the view when you move, change the lighting or stop turning. The interior keeps its own full-resolution colour buffer.

Revision 30 adds two top-hung windows to the second bedroom. Click or tap either pane or its lower handle. The handle turns first, then the bottom edge swings out. Select it again to close. The 18-degree opening is a visual estimate.

Storage has two custom-width wire racks inspired by [IKEA OMAR](https://www.ikea.com/gb/en/p/omar-1-shelf-section-s69829083/) and a larger pegboard. The island has a bowl of fruit modeled after the [Marimekko Oiva / Räsymatto serving bowl](https://www.marimekko.com/eu_en/oiva-rasymatto-serving-bowl-white-black-069899-191).

Revision 28 replaces the two stem lamps with freestanding shades. The study has an [Audo Copenhagen Hashira](https://audocph.com/products/hashira-floor-lamp) in natural linen on a low ash base. A white [Artemide Chimera](https://www.artemide.it/en/subfamily/31959/chimera) stands by the bedroom window. The model uses the [original 180 cm profile](https://www.deplain.com/media/productfile/a/r/artemide-chimera-data-sheet.pdf). Both fixtures have the same controls as before. Finishes and light distribution are approximate.

Revision 27 places a gray-green [Louis Poulsen AJ Floor](https://www.louispoulsen.com/en-gb/c/indoor-lighting/floor-lamps/aj-floor-lamp?v=90328-5744171931-04) beside the study sofa and [Isamu Noguchi’s Akari 14A](https://shop.noguchi.org/products/akari-14a) by the main bedroom window. The AJ directs light onto the seat. The Akari diffuses it through a ribbed paper shade. These models use published dimensions and product photos, with approximate finishes and lighting. Select **Reading lamp** or **Window floor lamp** in the room’s light panel to try either one.

Revision 26 centers the ceramic sculpture in each bathroom above the toilet. The alignment uses the visible edges of each sculpture, so the off-center shapes sit evenly over the seat. Both day and night lighting have been updated.

Revision 25 adds nine wall-mounted plants to each face of the dining pier and five potted plants across the apartment. The tableware is modeled after Marimekko designs, including the [Oiva / Unikko](https://www.marimekko.com/eu_en/073642-190) collection. The patterns and shapes are interpretations made for the walkthrough.

The public site streams a losslessly compressed scene into memory. The model, textures and lighting data match the offline version. The viewer checks small groups of adjacent triangles to skip off-screen geometry and speed up clicks and door prompts. Moving panels and shades keep their own live bounds.

During movement the viewer smooths diagonal edges and uses hardware multisampling where the device and buffer size allow. Once the camera stops, it combines nine or thirteen subpixel views to refine thin geometry and material detail. Each pass also samples a different part of the shadow and contact shading pattern. Once the image settles, drawing stops. Turning, moving a door or changing the light resets the accumulation. A nearby vanity mirror updates as the viewer moves. Turns in place reuse the existing reflection. The small makeup mirror uses a polished silver finish.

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

Open `web/dist/offline/index.html` directly. The standalone file includes the model and works without a network connection.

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
npm test
npm run build
npm run offline
```

## Publish with GitHub Pages

The workflow in [pages.yml](.github/workflows/pages.yml) runs the tests and builds the public tour on pushes to `main`. It publishes only `web/dist/public`. The build includes the viewer, the model with its navigation and lighting data, and the license notice. Changes to the model produce a new content-based filename.

To check a release locally, run the following from the repository root.

```sh
cd web
npm ci
npm test
npm run pages
```

Serve `web/dist/public` over HTTP for a browser preview. Keep the Blender project, plans, reference images and any old access links out of the repository.

The viewer uses Three.js and meshoptimizer. See [NOTICE.txt](NOTICE.txt) for their licenses. The oak finish uses wood scans from [Poly Haven](https://polyhaven.com/). The book on the dining table uses a spread from [The Grammar of Ornament, Owen Jones, 1856](https://library.si.edu/digital-library/book/grammarornament00jone), digitized by Smithsonian Libraries.
