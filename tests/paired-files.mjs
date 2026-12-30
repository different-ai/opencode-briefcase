// The later register repeats several question terms on every line.
export const storage = {
  path: "first.txt",
  question: "In first.txt, what is the storage reading?",
  lines: Array.from(
    { length: 28 },
    (_, n) =>
      "Operations | ledger " +
      n +
      " | West | stock check | " +
      (n === 26 ? "Storage: 9 kWh. Handle with care." : "Storage: provisional."),
  ),
}
export const parcels = {
  path: "second.txt",
  question:
    "In second.txt, how many red parcels had missing barcodes at the retail eastern depot in the failed delivery report?",
  lines: Array.from(
    { length: 32 },
    (_, n) =>
      "Retail | failed delivery report | eastern depot | missing cases | barcodes | " +
      (n === 15 ? "red parcels 8" : "assorted " + n),
  ),
}
export const entries = [storage, parcels]
export const expected = [storage.lines[26], parcels.lines[15]]
