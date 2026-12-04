# V2 design review
This record covers the v2 editorial update and the follow-up from the first live review. The v1, v3, v4 and v5 presentations remain separate.

- **Home:** Give the first screen to the physical work. Show the main navigation after scrolling or Tab, and keep it available from then on. A clear circular status with a plain-language label appears only for real slow loading; the static artwork and work link remain usable. Regular mobile browsing stays poster-first and the optional 3D mode remains available.
- **Featured work:** Keep direct routes and deep links, swap Kiku for the Isolated Glitch Tester in Selected work, and use large imagery and brief verified descriptions. Kiku remains in Inside the builds. The Skylabs Reflow still links to the simulation; its local silent clip uses sampled real render poses and only loads on desktop hover or intentional keyboard focus, with reduced-motion/Save-Data respected.
- **About/Book:** Rounded imagery and small grouping surfaces, with whitespace replacing long rules. About removes Awards and music and retains contact and CV. Book uses the detail photo selected from the owner’s three Oct 21 board photos. This preview uses only the chosen frame as responsive WebPs, with original subject retained and metadata stripped. No change to the booking endpoint or availability, and no real bookings during verification.
- **Laptop hardware:** Four cards remain direct destinations. The actual assembly lifts on pointer hover or keyboard focus; pressing the model opens its own interactive view. The poster remains a direct target for touch and reduced-motion users.

## References carried into Projects

This is an editorial index, not a newspaper skin or a terminal that the visitor would have to learn. The [mobile reference study](mobile-design-reference-study.md) and [October reference capabilities ledger](reference-capabilities-20261007.md) are the starting point.

- [Paco Coursey’s redesign](https://paco.me/writing/redesign-2021) and [Lee Robinson’s portfolio](https://leerob.com/): one short visible line per project, larger image only where it earns the space, and no technical tag cloud. Hardware facts move into each case; search can still index them.
- [Apple’s object-led presentation](https://www.apple.com/macbook-air/) and the earlier [Image to Code research](reference-capabilities-20261007.md#4-image-to-code): let the aircraft render and real boards carry the visual identity, use warm-neutral typography and fit the scene to the viewport, preserve the real parts and assembly assets.
- [Rauno Freiberg’s interaction details](https://rauno.me/craft/interaction-design), [Vercel’s interface checks](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) and documented [Motion/Anime practices](reference-capabilities-20261007.md#5-animejs): reuse native labels and controls, keep scrolling reversible and meaning visible in fallback, use quiet focus and selection states. The prior component-library reel and the Kokonut/Watermelon studies informed reducing controls to the few meaningful states; indicator timing stays in the existing renderer rather than importing another animation engine.
- The prior Instagram ledger in [v2-design.md](v2-design.md) distinguishes the one public caption and one previously viewed reel from the inaccessible reels. This pass rechecked the four links and did not attribute unseen instructions to them. Bklit’s contextual-probe idea stays in the viewers rather than adding labels to the catalogue.

## Follow-up after live review

- **About:** One reading column for experience throughout. Education and Tools use spacing, not grid rules or separators.
- **Projects:** The new contact sheet alternates compact and wide object studies, with full objects on consistently lit charcoal stages. Actual device renders or photography replace cropped previews. The rUNSWift photo shows the physical NAO V6 in Filippini et al., Figure 2; it is labelled separately from the team gallery.
- **LoRa Talkie:** Black enclosure in the photo-matched assembled pose, actual H1 CAD used on the card, with CAD omissions and Muzi Works attribution retained on the case page.
- **Reflow:** A sharper 800 × 400 clip uses the same real simulation captures; it still downloads only after preview intent.
- **Board controls:** Give zoom and reset the compact 44px touch controls intended by the viewer stylesheet. Do not inherit older 136px button minima that create page overflow on a phone.
- **Skylabs landing:** Start the lossless decal transfers in parallel with the airframe. Publish the first completed runway draw before reconstructing the later telemetry model. Avoid repeated geometry-bounds and static scene updates as the plane moves. Keep the same airframe geometry and accessibility fallback.
