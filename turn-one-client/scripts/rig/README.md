# The 3D instrument's models

The car, the PU26 power unit and the parts around it come from our own Blender library. Only geometry is
exported: no textures, liveries or third-party marks.

Needs Blender 5.0 and Node. The `.blend` files are read, never saved.

| Output | Source in the library | Kind | Detail |
|---|---|---|---|
| `car` | `t1car_master.blend` | `car` | `0.5` |
| `pu` | `Turn_One_PU26.blend` | `pu` | `0.74` |
| `nk` | `T1_NakedCar_2026.blend` | `nk` | `1.1` |

```bash
blender --background --factory-startup --disable-autoexec <file>.blend \
  --python scripts/rig/export.py -- <dir>/<output> <kind> <detail>

node scripts/rig/pack.mjs <dir>
```

Each scene also has a still picture, drawn by the real instrument in a hidden Chrome or Edge:

```bash
node scripts/rig/posters.mjs
```

It also draws the pictures shown when a page is shared (`lib/site/social.ts`). Run it after changing a model, a
view, a shape, a shader or one of those titles.

`pack.mjs` writes `public/rig/<output>.<hash>.bin` and `lib/rig/models.gen.ts`. The hash is in the file
name, so browsers may keep the files forever. If a part is added or renamed, the tests in `lib/rig` say
when it has no label; where it goes in the exploded car is in `lib/rig/parts.ts`.
