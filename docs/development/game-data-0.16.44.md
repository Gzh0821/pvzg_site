# Gardendless 0.16.44 data synchronization

Shared almanac and tool inputs are refreshed from the verified 0.16.44 game payload. Thirteen consumed Features/Objects files changed; unchanged mirrors were retained. Native endless templates were compared semantically, and the Egyptian boss templates now use levels 32/42 from this release.

- Chinese and English almanacs contain 188 official plants, including Zaptail. Mode-only brain plants remain outside the official almanac order.
- Five card images use the native SeedPacker atlas and skeleton transforms, composited with the existing tools frames.
- Pool variants expose six rows in the board, wave controls, rail/cart controls, boss placement and validation. Mold matrices preserve the sixth row through import/export.
- Garden layout verification compared all 48/24/14/48 slots against the native prefabs, including ground type and initial unlock state. The serialized layout SHA-256 is `2fd5744bbff7834e96246f6f8adf0533092a01d8fcb2c21f9aa30045f64508e8`.
- Existing unknown native fields remain preserved; no dedicated IZombie gameplay editor was introduced.

Validation: 85 component tests passed, including decoder stress and save-editor fixtures; three new pool/local-lawn/roundtrip regressions passed. Almanac, board-object and wave-roundtrip checks passed. VuePress rendered 1,447 pages. Browser checks covered the Zaptail page and a sixth-row mold edit/export/reimport. The upstream missing child feature `summer_bug_armor4` remains reported by the almanac audit.

Download metadata is unchanged; the independent desktop release uses its own GitHub repository.

Deployment: source `3781c637b8` passed the existing Cloudflare Pages and GitHub Pages checks. Cloudflare deployment `1509de5f-83b3-4664-89d5-74b05f0fe37a` serves the production site. Live checks confirmed the Zaptail page and its image, and the 54-cell pool board at a 390px viewport without page overflow.
