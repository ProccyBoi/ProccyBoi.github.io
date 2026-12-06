# Skylabs Sensor Test PCB simulator

Open `index.html` in a current browser with WebGL enabled. All rendering scripts and board data are included locally. Drag to rotate and use the **−**, **+**, and **Reset view** camera controls beneath the board. The neutral studio stage and orthographic framing follow the other Skylabs board viewers. From the focused 3D viewer, the arrow keys rotate, plus and minus zoom, and Home resets the view. Select one of the three banks to adjust its brightness and power. The two addressable RGB banks also support colour and spatial patterns; the four red emitters share one fixed-red control.

## Model provenance

- `board-data.js` is the supplied KiCad layout export and is unchanged. It supplies the board outline, component positions and rotations, front copper segments, pad types, shapes, dimensions and positions, and the available front-silkscreen text.
- Contact geometry follows that export. This includes Q3's opposite pad arrangement relative to Q1/Q2, the central thermal pad on each red LED, the SOT-223 tab, the ESP32 module castellations and the USB-C shield anchors. Exported package names and the [Espressif module drawing](https://documentation.espressif.com/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.pdf#page=40), [TI TXU0104 package drawing](https://www.ti.com/lit/ds/symlink/txu0104.pdf) and [ams OSRAM LJ CRBP.01 drawing](https://look.ams-osram.com/m/52bae5cfb8626588/original/LJ-CRBP-01.pdf#page=12) inform their respective package forms.
- Mechanical details, package finishes, markings, silkscreen font, drill sizes and custom pad radii are not independently verified. Component meshes and drill insets are illustrative, not fabrication CAD. The web model does not represent every copper layer or logo.
- Light effects illustrate the controls; the model does not predict measured optical output, electrical behaviour or firmware. It is not connected to the physical board. The sweep is ordered spatially, not by the electrical data chain.

Three.js and OrbitControls are distributed under the MIT licence; see `THREE-LICENSE.txt`. Archivo and IBM Plex Mono are bundled under the SIL Open Font License; see their accompanying license files. Portfolio navigation links open proccyboi.github.io when online.
