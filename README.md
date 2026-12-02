# Inner Voyage

![Inner Voyage](og.jpg)

## See it working

| Peel the body back, layer by layer | Slice through it, then read it like a scan |
| --- | --- |
| ![Peel back the layers](docs/peel-layers.gif) | ![Slice through the body](docs/scan-cut.gif) |

| Touch any part to learn it | Then fly inside |
| --- | --- |
| ![Touch a part to learn it](docs/touch-to-learn.gif) | ![Fly inside the body](docs/fly-inside.gif) |

A real human body to explore, and a voyage through it. Made by Abdul Raheem Nazir
([LinkedIn](https://www.linkedin.com/in/abdul-raheem-nazir/)).

- **The voyage** (what opens): the body's layers come away (skin, muscle, then organs, skeleton, vessels and nerves)
  as the camera circles it, then it goes in at the mouth, and worlds joined by portals follow at smaller and smaller
  scales: the airway, the air sacs, the heart, the brain, a single neuron. Six sections, about four and a half minutes.
- **The control bar**: play and pause, *10 s* back, *Next* (skip to the next section)
  and a timeline of the six sections with how long each takes. Drag along the timeline to go back
  or forward (within a section the flight follows the pointer; let go in another section to go there); the section's
  name opens the list of sections with their lengths. The bar fades after 10 seconds with nothing touched and comes back
  with any touch or movement of the mouse (on a touch screen the first tap only brings it back). Anything switched off
  shows it: *Labels* and *Tools* get a slash across their icon (and say "off"), a layer put away gets a crossed-out dot.
- **Pause at the body** to hold it: the tools appear (*Explore the body*, also from the bar's *Tools* button), and
  pressing play flies on from where it stopped. A realistic male or female body, about 2,400 named structures.
- **Every muscle and nerve**: touching a muscle gives its origin, insertion, action, nerve (with roots) and artery
  (about 190 muscles); touching a nerve gives its roots, course, the muscles it works, the skin it feels and what an
  injury to it looks like (about 30 nerves).
- **The atlas**: every part, a plain explanation for everyone first and then *For medical students* (what it is,
  structure, blood supply, nerves, clinical notes). Clicking a part goes straight to it: the body, paused, turns to it
  and lights it, or the voyage jumps to it. The search also finds every named structure of the 3D body.
- **The syllabus**: all 156 learning outcomes of the Anatomical Society's core regional anatomy syllabus for
  undergraduate medicine (Smith et al., *Journal of Anatomy* 2016, doi:10.1111/joa.12405), summarised in our own words,
  each with a plain explanation, what to know, its clinical point, and the 3D body set up to show it.
- **For teachers** (on this computer, not linked from the site and not uploaded): `review.html` lists every outcome
  summary, atlas entry, muscle and nerve with a box to tick and a place to sign, for a qualified anatomy teacher to check
  the content before it is used to teach.

For learning, not for diagnosis or treatment. The facts follow standard anatomy and physiology texts; they have not
yet been checked by a qualified anatomy teacher, which the teacher sheet is for.

## Exploring the body (paused at the body)

- **Turn it**: drag. The body turns in place round its middle (or round the part you came closer to) and stays in the
  middle of the free part of the screen, beside the tools and the card. Scroll, or pinch, to come closer to whatever is
  under the pointer; going back out drifts back to the middle. Right-drag, Shift-drag or two fingers slide it. A double
  click turns round that point. The arrow keys turn it too.
- **Layers**: skin, muscles, skeleton, organs, arteries, veins, nerves, lymph, each shown or put away.
- **Region**: the whole body, or one region of the syllabus (head and neck, back, thorax, upper limb, abdomen, pelvis
  and perineum, lower limb), cut out and framed.
- **Cut through**: axial, sagittal or coronal, with a slider to move the cut. With a region chosen, the cut goes
  through the middle of it and the slider moves only within it (through the head, say, or down the leg to the toes). A cut can be seen as a scan (CT, MRI T1,
  MRI T2): a teaching approximation that shades each tissue the way it looks on those scans, not real imaging. A scan
  starts square on to the slice (axial from the feet, as radiologists view it) and then turns, zooms and slides like
  the body; the slider carries the view along with the slice.
- **Show on the body**: the anatomical planes, direction words, the nine abdominal regions, pulse points, and where
  to listen to the heart's valves.
- **Show everything** puts every part and layer back; **Reset view** returns to the first view (the whole body from
  the front, nothing slid or zoomed; in a scan, the slice square on).
- Touch any part to name it and open its card (*Show only this*, *Hide it*, *In the atlas*).

## Run it

Needs only Node:

```
node tools/serve.mjs
```

then open http://localhost:8095/ . Add `?go` to skip the start screen, `?mode=rotate` to open paused at the body,
`?sex=female` or `?sex=male`, `?world=heart` (or `body`, `airway`, `alveolus`, `brain`, `neuron`).

`npm test` checks the geometry builders, the atlas (every part a world names has an entry), the syllabus (all 156
outcomes, each complete, each lighting something in the 3D body, and none lighting a namesake in the other limb) and
the labels (over a thousand crowded scenes at phone and desktop sizes: no name ever covers another or a panel).

The body chosen in Settings is remembered on the device. The voyage has one speed (twice the pace its worlds were
first made for), set by `PACE` in `src/ui/main.js`.

## Put it online (Netlify)

`node tools/deploy.mjs` makes `upload-to-netlify/`: the website only (about 22 MB, no file over 5 MB, no teacher sheet), checked for
anything private and opened in a headless Chrome to make sure every world loads. Drag that folder onto
https://app.netlify.com/drop (signed in, so the site is yours), or, for a new version of a site already there, onto
the drop zone at the bottom of the site's Deploys page. Once the site has its address, `node tools/deploy.mjs --url
https://name.netlify.app` puts the full address of its picture into the card shown when the link is shared; drag the
folder again afterwards.

## Controls

Drag to turn (paused), scroll or pinch to zoom, right-drag or two fingers to slide. Touch any part to read about it.
Keys: Space (pause / play), B or left arrow (10 s back), N or right arrow (next section; paused, the arrows turn the
view), A (atlas), T (the body's tools), S (settings), L (labels), F (fullscreen), Escape (close).

## Where the body comes from, and what was made for it

- **BodyParts3D** (Database Center for Life Science, Japan; CC BY 4.0): an adult male body segmented by anatomists into
  about 2,200 meshes: bones, muscles, organs, brain, eye, heart, arteries and veins. Attribution: "BodyParts3D, © The
  Database Center for Life Science licensed under CC Attribution 4.0 International".
- **Human Reference Atlas 3D Reference Objects** (HuBMAP, from the Visible Human Project female; CC BY 4.0): the female
  pelvis, uterus, uterine tubes, ovaries, bladder and breast, fitted onto the body (iterative closest points on the
  pelvis; the breast set on the chest by anatomical rules).
- **Made for this site**, to fit the body, from anatomy texts (drawn, not scanned, so accurate to about a centimetre):
  the lungs (from the space inside the chest, split into the bronchopulmonary segments by the nearest segmental
  airway), the thyroid and parathyroids, the spinal cord, dural sac, cauda equina and spinal nerves, about 80 major
  nerves (brachial plexus to the hand, lumbar and sacral plexuses to the foot, vagus, phrenic, recurrent laryngeal,
  accessory, facial, sympathetic trunks, intercostals), and a few muscles the data lacks (rectus abdominis,
  latissimus dorsi, face and jaw muscles); the main groups of lymph nodes (neck, armpit, elbow, groin, knee, beside the
  aorta, in the mesentery, at the lung roots) with the thoracic duct and cisterna chyli; the middle and inner ear (canal,
  eardrum, malleus, incus, stapes, cochlea, vestibule, the three semicircular canals, the auditory tube); the female
  vagina, urethra and external organs.
- **The female body** is the male body reshaped to female proportions (narrower shoulders and waist, wider hips,
  slightly smaller overall), with the female pelvis, organs and breasts from the Human Reference Atlas. Its skull, face
  and muscles are still the male model's: the open data has no complete female body.
- The skin is shown as on a teaching model, with the external genitals smoothed away; those organs are part of the
  reproductive system and are shown only in the syllabus views about them.

Rebuilding the bodies needs the original files (in `../Inner_Voyage_data/`, not part of the site) and meshoptimizer:
`node tools/body/build-male.mjs` and `node tools/body/build-female.mjs`.

## How it is made

- `src/body/`: the body: loading the compressed layers (meshoptimizer's codecs), tissue materials (fibres in muscle,
  pitted bone, lobed glands, light spreading under the surface), picking on the graphics card, overlays, studio light.
- `src/engine/`: the voyage engine (HDR render with bloom and a filmic curve; routes; portals that show the next
  world). At a portal the camera keeps its place, its speed eases to the next world's, its lens eases from one world's
  to the other's and the colour grade crosses over in the last seconds; a jump (the atlas, the timeline, *Next*)
  dissolves from the last picture instead of going through black. Paused, the camera stays on a sphere round its
  pivot, always looking straight at it, so what you turn stays in place.
- `src/kit/`: builders for the voyage's worlds (distance functions, tubes, tissue, cells).
- `src/worlds/`: one file per world (with each section's length, measured from its route and pace);
  `src/content/`: the atlas, the body map, the syllabus (`outcomeParts` finds what an outcome lights) and the muscle
  and nerve tables.
- `src/ui/`: the page (`main.js`: the control bar and timeline, settings, the explorer, cards, the atlas and syllabus
  views), where the names go (`labels.js`: beside each point, never over another name or a panel; when there is no
  room the less important give way) and the credit (`credit.js`). `review.html` is the teacher sheet.
- `tools/record/`: the showreel video (`node tools/record/record.mjs`, into `showreel/`) and the phone and tablet
  tests (`node tools/record/devices.mjs`); see `tools/record/README.md`.
- Libraries: three.js r170 (MIT) and the meshoptimizer decoder (MIT), both in `vendor/`.

## Credits

Made by Abdul Raheem Nazir (https://www.linkedin.com/in/abdul-raheem-nazir/). Anatomy data: BodyParts3D (DBCLS,
CC BY 4.0) and the Human Reference Atlas (HuBMAP, CC BY 4.0). Syllabus: the Anatomical Society core regional anatomy
syllabus (Smith, Finn, Stewart et al. 2016), summarised. The idea of worlds joined by portals comes from Ethan Mollick's
Portals; Inner Voyage is a separate, independent work, not affiliated with or endorsed by him.

## Licence

Code: Apache License 2.0 (see `LICENSE`). Third-party data and attributions: see `NOTICE`.

## Medical disclaimer

Inner Voyage is an educational simulation. It is not medical advice, not a diagnostic tool, and not validated for clinical use.
The anatomy is drawn from texts and is accurate to about a centimetre.

## Community

Inner Voyage is open source and run by its community. Anyone can learn from it, check it, and contribute.

- [Contributing](CONTRIBUTING.md): how to report a content error, fix a bug, or translate.
- [Governance](GOVERNANCE.md): how decisions are made and how people become maintainers.
- [Code of Conduct](CODE_OF_CONDUCT.md).
- Questions or concerns: official_abdulraheem@hotmail.com.

## Watch the showreel

A short film of the voyage is on the [latest release](https://github.com/RaheemNazir/inner-voyage/releases) (the video is too large to keep in the repository itself).
