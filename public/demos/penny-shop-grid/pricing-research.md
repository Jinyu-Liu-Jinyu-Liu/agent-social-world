# Item grid: US retail price references

Checked: 2026-11-08 04:06 UTC (2026-11-07 23:06 US Eastern). Official retail references in this table are in USD and serve only as internal numerical pricing references. The shop displays GAME_CREDIT with the symbol ₳; no exchange rate is claimed.

The integer display prices below are **design suggestions** based on samples from official US retailer pages, not live merchant quotes, transaction commitments or market-wide averages. Ranges are game/demo estimates around those samples, not observed market minimums and maximums. Samples are category analogues for real human clothing and decorations; retailers are not claimed to sell these pet illustrations. Retail sample amounts exclude tax, shipping and separately purchased accessories.

| Item ID / item | Verifiable official USD example | Suggested integer game-credit range | Default game-credit display price | Source |
| --- | --- | --- | --- | --- |
| `hat` Bucket hat | H&M US: Rib-Knit Bucket Hat **$24.99** | ₳20–₳30 | **₳25** | [Official page](https://www2.hm.com/en_us/women/accessories/hats.html) |
| `glasses` Round glasses | Zenni Optical US: Clear Round Glasses #2031523 — Non-Prescription **$35.00** | ₳25–₳40 | **₳35** | [Official page](https://www.zennioptical.com/p/tr-square-eyeglass-frames/20315/2031523?type=nonrx) |
| `scarf` Scarf | H&M US: Fine-Knit Scarf **$19.99** | ₳15–₳25 | **₳20** | [Official page](https://www2.hm.com/en_us/productpage.1308919009.html) |
| `bag` Backpack | H&M US: Packable Backpack **$29.99** | ₳25–₳40 | **₳30** | [Official page](https://www2.hm.com/en_us/productpage.1346352001.html) |
| `outfit` Autumn sweater | H&M US: Knit Sweater — Light beige **$29.99** | ₳25–₳40 | **₳30** | [Official page](https://www2.hm.com/en_us/productpage.0610962001.html) |
| `beret` Beret | H&M US: Wool Beret **$24.99** | ₳20–₳30 | **₳25** | [Official page](https://www2.hm.com/en_us/women/accessories/hats.html) |
| `beanie` Knit beanie | H&M US: Knit Beanie — Cream **$14.99** | ₳10–₳20 | **₳15** | [Official page](https://www2.hm.com/en_us/productpage.1356880004.html) |
| `flower-crown` Flower crown | AbracadabraNYC: Pink & White Flower Garland Crown **$22.95** (out-of-stock price sample) | ₳14–₳25 | **₳20** | [Official page](https://abracadabranyc.com/collections/flower-crowns) |
| `lantern` Festival lantern | Paper Lantern Store US: 12-inch Traditional Chinese New Year Paper Lantern with Tassel **$4.24** | ₳3–₳8 | **₳5** | [Official page](https://www.paperlanternstore.com/collections/specialty-lanterns/red) |

Selection rationale: ordinary knitted scarves, autumn sweaters, everyday backpacks and hats use mass-market apparel retail prices. The glasses sample explicitly selects **Non-Prescription**, not prescription lenses, an eye exam or reading magnification. Flower-crown samples are artificial-flower festival/costume accessories, not custom fresh-flower bridal arrangements. The lantern is a single decorative paper lantern with tassel, not camping lighting equipment; the sample does not establish that a bulb, batteries or carrying stick are included.

Flower-crown cross-checks: [AbracadabraNYC Flower Crown $13.95](https://abracadabranyc.com/products/flower-crown), [Michaels Flower Crown Garland $16.99](https://www.michaels.com/product/flower-crown-garland-328750277171970051). Some crowns on Abracadabra's category page are out of stock; their listed prices are retained only as design-price references. The Michaels item is a marketplace listing on its site; the third-party seller was not independently verified. The default ₳20 uses a numerical anchor between these price samples. [Official flower-crown category](https://abracadabranyc.com/collections/flower-crowns)

Other category references: [H&M Rib-Knit Beanie $9.99](https://www2.hm.com/en_us/women/accessories/hats.html), [H&M Long Scarf $24.99](https://www2.hm.com/en_us/women/accessories/scarves.html), [Paper Lantern Store 16-inch Paper Lantern with Tassel $5.32](https://www.paperlanternstore.com/collections/specialty-lanterns/red).

## Random prices and refreshes

The editable design uses the integer prices in the table by default. If random pricing is implemented, draw one integer within the suggested range for each item ID on an **explicit restock/new catalogVersion**, then persist it. Scrolling, filtering, layout changes, reopening the popup, selecting an item and purchase confirmation do not reroll prices. Lock the displayed unit price when entering confirmation; keep it unchanged through confirmation and checkout. Activate the next restock only after existing selections are completed or closed. Display game credits as `₳25`, without fractional cents.

The machine-readable price catalog is this package's `catalog.json`, containing original price samples, official links, ranges, defaults and random-price refresh rules.
