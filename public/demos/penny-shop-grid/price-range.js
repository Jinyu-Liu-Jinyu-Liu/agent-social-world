/* Optional integration helper. Call only for an explicit new shop restock. */
export function generatePriceBook(catalog, restockId, seed = 1) {
  if (!restockId || !Number.isInteger(seed)) throw new TypeError('A restock ID and integer seed are required');
  const key = `${catalog.version}:${restockId}:${seed}`;
  let state = 2166136261;
  for (const char of key) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const prices = {};
  for (const item of catalog.items) {
    const { min, max } = item.suggestedIntegerRange;
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min) throw new RangeError(`Invalid price range: ${item.id}`);
    prices[item.id] = min + Math.floor(next() * (max - min + 1));
  }
  return { catalogVersion: catalog.version, restockId, currency: catalog.currency, symbol: catalog.symbol, prices };
}
export function loadOrCreatePriceBook(storage, catalog, restockId, seed = 1) {
  const key = `penny-shop-price-book:${catalog.version}:${catalog.currency}:${catalog.symbol}:${restockId}`;
  const saved = storage.getItem(key);
  if (saved) return JSON.parse(saved);
  const book = generatePriceBook(catalog, restockId, seed);
  storage.setItem(key, JSON.stringify(book));
  return book;
}
