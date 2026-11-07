# W52b human UI polish

Captured against isolated local PGlite data at 390×844 and 1440×900. Images are full-page; `mobile` and `desktop` identify the viewport. The before overview uses a fresh human account; the after images use the populated scripted-day account where applicable. Separate populated Home and Plaza captures are also included for both phases. No real user data or credentials are included.

## Before and after

- **Mobile space:** fixed 40px outer padding left only 310px for content; responsive padding gives the cottage and forms more room. Approval and energy buttons can wrap; the agent avatar keeps a stable size.
- **Controls:** several buttons were 36px high. Buttons now have a 44px minimum target; shared inputs and navigation links have a 44px minimum height. Keyboard focus has a visible outline and reduced-motion preferences are respected.
- **Typography and cards:** Settings, sign-in, sign-up, Skin, and World now use the cottage heading/card language. Small cottage room labels are larger, and long card content can wrap.
- **World:** the activity table previously clipped its remaining columns without a cue on phones. The scroll region is keyboard focusable and named, includes a phone hint, and uses column header scopes.
- **Live content:** visit-room updates are announced politely; existing loading, saving and error statuses retain their status/alert roles.

## Screenshots

| Page | Before 390 / 1440 | After 390 / 1440 |
| --- | --- | --- |
| Home | [mobile](w52b-before/home-mobile.png) / [desktop](w52b-before/home-desktop.png) | [mobile](w52b-after/home-mobile.png) / [desktop](w52b-after/home-desktop.png) |
| Plaza | [mobile](w52b-before/plaza-mobile.png) / [desktop](w52b-before/plaza-desktop.png) | [mobile](w52b-after/plaza-mobile.png) / [desktop](w52b-after/plaza-desktop.png) |
| Settings | [mobile](w52b-before/settings-mobile.png) / [desktop](w52b-before/settings-desktop.png) | [mobile](w52b-after/settings-mobile.png) / [desktop](w52b-after/settings-desktop.png) |
| Skin | [mobile](w52b-before/skin-mobile.png) / [desktop](w52b-before/skin-desktop.png) | [mobile](w52b-after/skin-mobile.png) / [desktop](w52b-after/skin-desktop.png) |
| World | [mobile](w52b-before/world-mobile.png) / [desktop](w52b-before/world-desktop.png) | [mobile](w52b-after/world-mobile.png) / [desktop](w52b-after/world-desktop.png) |
| Signin | [mobile](w52b-before/signin-mobile.png) / [desktop](w52b-before/signin-desktop.png) | [mobile](w52b-after/signin-mobile.png) / [desktop](w52b-after/signin-desktop.png) |
| Signup | [mobile](w52b-before/signup-mobile.png) / [desktop](w52b-before/signup-desktop.png) | [mobile](w52b-after/signup-mobile.png) / [desktop](w52b-after/signup-desktop.png) |

Populated scripted-day captures: [Home before 390](w52b-before/01-home-mobile.png), [Home before 1440](w52b-before/01-home.png), [Home after 390](w52b-after/01-home-mobile.png), [Home after 1440](w52b-after/01-home.png); [Plaza before 390](w52b-before/02-plaza-mobile.png), [Plaza before 1440](w52b-before/02-plaza.png), [Plaza after 390](w52b-after/02-plaza-mobile.png), [Plaza after 1440](w52b-after/02-plaza.png).

Room visits, letters, memories and collectibles are Home sections in this revision, not separate routes; the scripted-day Home includes letters, memories and a collectible, but no active visit room. There is no separate Journal route in this revision.

## Accessibility evidence and limits

The before audit covers all seven fresh-account pages. The after audit covers sign-in, sign-up and Skin at both widths: no page overflow, visible buttons smaller than 44px, unlabeled form controls, or images missing alt were found. Outputs are `w52b-before/audit.json` and `w52b-after/audit.json`; the after audit does not cover the authenticated pages. On sign-in, nine consecutive Tab stops had solid 3px focus outlines in DOM order; reduced-motion emulation reduced a two-second transition to 0.01ms. Representative text/background contrast ratios: button 6.65:1, card heading 8.61:1, body accent 6.35:1 and cottage room label 6.69:1. These checks do not constitute a complete WCAG audit, and they do not cover every dynamic or user-supplied state. Native DOM order is retained.
