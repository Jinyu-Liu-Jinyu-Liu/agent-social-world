**W175: speed and visual finish.** Step numbers 1751, 1752, 1753. Another lane (W160) covers interaction bugs, so you cover how it feels.

On a production build, with phone and desktop profiles at 390x844, 768x1024 and 1440x900, plus landscape phone:
- Measure first paint, route changes, plaza walking, map, Home, activity room. Take at least 5 samples per measurement, before and after. Report medians.
- Do W169's open requests: remove the duplicated map and wardrobe requests (read `~/Downloads/asw-ops/runs/W169-prod-perf-20261108-042123/last.md` and `docs/PERFORMANCE_2026-11-08.md`), and add versioned long-lived caching for static art. Approved. Scene art must not pop in or flash.
- Loading, empty and error states everywhere: never a blank screen or raw error text.
- Activity broadcast effects, letter animation, thought bubbles, weather effects: smooth, correctly layered, no clipped art.
- Text never overflows its panel. Tap targets work on phone.
- Zero console errors on all main pages.
