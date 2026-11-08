Follow-up (JL coordinator decision on your change request):

1. Authorized: a city-level location contract. Any city worldwide, not five presets: use the Open-Meteo geocoding API (free, no key) to pick a city by name; store only city name, country, timezone and the geocoder's city coordinates rounded to 1 decimal. Never send more precise coordinates to Open-Meteo.
2. Existing stored two-decimal coordinates: coarsen them at read time (round to 1 decimal before any use or display). Do not rewrite existing rows in this branch.
3. Prepare the existing-data rewrite separately: a migration on a new branch `w127-location-coarsen` (based on your branch, not merged into it), with fresh and forward migration proof and a row-count query. It is merged only after JL approves rewriting user data.
4. Make one real Open-Meteo request (live connectivity check) and show the attribution "Weather data by Open-Meteo.com" where weather appears.
5. Full `pnpm -s check` and your two E2E commands, commit on `w127-real-world`. Report ≤5 lines, including both branch heads.
