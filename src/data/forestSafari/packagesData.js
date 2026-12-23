/**
 * Mock Packages API response.
 * Packages belong to a destination via destinationId; UI can join without nesting.
 */
export const packagesData = [
  {
    id: 'pkg-mrugavani-day',
    destinationId: 'dest-mrugavani',
    name: 'Mrugavani Day Trail',
    description: 'Half-day guided walk with cafeteria stop.',
    durationHours: 4,
    basePrice: 1200,
    currency: 'INR',
  },
  {
    id: 'pkg-mrugavani-safari',
    destinationId: 'dest-mrugavani',
    name: 'Mrugavani Safari Combo',
    description: 'Guided safari and watch tower visit.',
    durationHours: 6,
    basePrice: 1800,
    currency: 'INR',
  },
  {
    id: 'pkg-mahavir-day',
    destinationId: 'dest-mahavir',
    name: 'Mahavir Nature Escape',
    description: 'Wildlife viewing and lake-side stroll.',
    durationHours: 5,
    basePrice: 1200,
    currency: 'INR',
  },
  {
    id: 'pkg-mahavir-cottage',
    destinationId: 'dest-mahavir',
    name: 'Mahavir Cottage Stay',
    description: 'Overnight cottage with park access.',
    durationHours: 24,
    basePrice: 5500,
    currency: 'INR',
  },
  {
    id: 'pkg-sanjeevani-walk',
    destinationId: 'dest-sanjeevani',
    name: 'Sanjeevani Wellness Walk',
    description: 'Guided healing-forest walk with cafeteria.',
    durationHours: 3,
    basePrice: 1200,
    currency: 'INR',
  },
  {
    id: 'pkg-forestrek-day',
    destinationId: 'dest-forestrek',
    name: 'Forestrek Explorer',
    description: 'Lake view trail and park entry.',
    durationHours: 4,
    basePrice: 1200,
    currency: 'INR',
  },
  {
    id: 'pkg-forestrek-safari',
    destinationId: 'dest-forestrek',
    name: 'Forestrek Safari Ride',
    description: 'Safari loop through Chilkur forest trails.',
    durationHours: 5,
    basePrice: 1600,
    currency: 'INR',
  },
]
