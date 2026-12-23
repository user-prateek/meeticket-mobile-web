/**
 * Merge park listing + ratings + distances by parkId.
 * UI components should only consume this merged shape.
 *
 * When APIs are ready, pass API arrays into this helper instead of mocks.
 */
export function mergeParkData(parks = [], ratings = [], distances = []) {
  const ratingsById = new Map(ratings.map((item) => [String(item.parkId), item]))
  const distancesById = new Map(distances.map((item) => [String(item.parkId), item]))

  return parks.map((park) => {
    const parkId = String(park.parkId)
    const rating = ratingsById.get(parkId)
    const distance = distancesById.get(parkId)

    return {
      parkId,
      parkName: park.parkName,
      description: park.description,
      image: park.image,
      category: park.category,
      filterTags: Array.isArray(park.filterTags) ? park.filterTags : [],
      price: Number(park.price) || 0,
      isFeatured: Boolean(park.isFeatured),
      rating: rating?.rating ?? null,
      reviewCount: rating?.reviewCount ?? null,
      distance: distance?.distance ?? '',
    }
  })
}
