# CiraFlix design system

Cinematic artwork first, quiet chrome around it, frosted glass only on what floats.

## From the references

- **Netflix TV screens:** full-width artwork with a gradient scrim, title and actions bottom left.
- **Peacock-style and Cinevia mobile concepts:** floating bottom bar with a labelled active pill, orange for the chosen item, chip filters.
- **Serivia desktop concept:** poster rows with year and rating underneath, continue-watching cards with progress, metadata chips on the hero.

No logos, names or artwork from the references are reused. The CiraFlix mark is an open blue "C" around an orange play triangle, on a white tile (`app-icon.svg`). After changing it, regenerate the icons with `npx tauri icon app-icon.json`; Android uses the padded `app-icon-android.svg`.

## Color

Tokens live in `src/styles.css`.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Light blue | `#43bdf7` | `#6dcdff` | Main actions, links, focus ring |
| Orange | `#ff8c3f` | `#ff9b55` | Selected state |
| Red | `#c22a35` | `#ff7178` | Errors and destructive actions only |
| Background | `#ecf2f8` | `#090e15` | |
| Surface | `#ffffff` | `#121a26` | |

The accent setting swaps light blue and orange. Components use `lead` and `accent`, never a hue name.

## Type

Outfit (bundled, works offline): geometric and open, close to the references, and readable at small sizes.

## Shape and depth

- Radii: controls 12px, surfaces 20px, floating bar 24px.
- Content surfaces are solid, with a hairline border and no shadow.
- Glass and shadow are for floating layers: navigation, toasts, and later player controls and sheets. Strength 0 makes them solid.
- Text over artwork always sits on a gradient scrim.

## Motion

- Screens: 180 ms fade with a small rise.
- Selection indicators and the navigation bar: springs.
- Dialogs, menus and dropdowns: a 160 ms rise. On phones dialogs are bottom sheets; side panels slide in.
- Theme change: one cross-fade of the whole page.
- Nothing loops. Reduced motion removes movement and keeps state changes.

## Copy

Plain sentences. Empty states say why they are empty. A control that does nothing is not shown.
