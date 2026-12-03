// Synthetic catalogue: every hotel, company and person below is invented.

const room = (name, bedType, maxAdults, maxChildren, rate, inclusions) => ({ name, bedType, maxAdults, maxChildren, rate, inclusions });

export const DESTINATIONS = [
  {
    name: 'Dubai', country: 'United Arab Emirates', tax: 10,
    hotels: [
      {
        name: 'Al Noor Creekside Hotel', stars: 3, location: 'Deira, near the Gold Souk',
        description: 'A practical base beside the creek abra station, popular with shopping groups and first-time visitors on a budget.',
        amenities: ['Free WiFi', 'Restaurant', 'Airport shuttle', 'Parking'],
        rooms: [
          room('Standard Room', '1 queen bed', 2, 0, 68, ['Free WiFi']),
          room('Superior Twin', '2 single beds', 2, 1, 84, ['Breakfast', 'Free WiFi']),
          room('Family Room', '1 king + 1 sofa bed', 3, 2, 119, ['Breakfast', 'Free WiFi', 'Late checkout']),
        ],
      },
      {
        name: 'Marina Dune Residences', stars: 4, location: 'Dubai Marina, 5 min walk to the tram',
        description: 'Apartment-style rooms with kitchenettes and marina views, suited to families and longer stays.',
        amenities: ['Free WiFi', 'Pool', 'Gym', 'Restaurant', 'Kids club', 'Parking'],
        rooms: [
          room('Studio', '1 king bed', 2, 1, 132, ['Free WiFi']),
          room('One-Bedroom Apartment', '1 king + 1 sofa bed', 3, 1, 176, ['Breakfast', 'Free WiFi']),
          room('Two-Bedroom Apartment', '1 king + 2 single beds', 4, 2, 248, ['Breakfast', 'Free WiFi', 'Airport transfer']),
        ],
      },
      {
        name: 'The Saffron Pearl Palm', stars: 5, location: 'Palm Jumeirah, private beach',
        description: 'A flagship beach resort on the crescent with butler service, six restaurants and a private stretch of sand.',
        amenities: ['Free WiFi', 'Pool', 'Spa', 'Gym', 'Beach access', 'Restaurant', 'Bar', 'Kids club', 'Airport shuttle'],
        rooms: [
          room('Deluxe Sea View', '1 king bed', 2, 1, 340, ['Breakfast', 'Free WiFi']),
          room('Club Room', '1 king bed', 2, 1, 425, ['Breakfast', 'Club lounge access', 'Free WiFi']),
          room('Palm Suite', '1 king + 1 sofa bed', 3, 2, 690, ['Half board', 'Club lounge access', 'Airport transfer']),
        ],
      },
    ],
  },
  {
    name: 'Bali', country: 'Indonesia', tax: 21,
    hotels: [
      {
        name: 'Ubud Fern Valley Lodge', stars: 3, location: 'Ubud, rice terrace edge',
        description: 'Twelve garden bungalows above a fern-lined valley, ten minutes by shuttle from Ubud centre.',
        amenities: ['Free WiFi', 'Pool', 'Restaurant', 'Airport shuttle'],
        rooms: [
          room('Garden Bungalow', '1 queen bed', 2, 0, 54, ['Breakfast']),
          room('Valley View Bungalow', '1 king bed', 2, 1, 72, ['Breakfast', 'Afternoon tea']),
          room('Family Bungalow', '1 king + 2 single beds', 4, 2, 110, ['Breakfast', 'Afternoon tea']),
        ],
      },
      {
        name: 'Seminyak Tide House', stars: 4, location: 'Seminyak, 200 m from the beach',
        description: 'A low-rise design hotel around a lagoon pool, close to the beach clubs and boutiques of Seminyak.',
        amenities: ['Free WiFi', 'Pool', 'Spa', 'Bar', 'Restaurant', 'Beach access'],
        rooms: [
          room('Lagoon Room', '1 king bed', 2, 0, 118, ['Breakfast', 'Free WiFi']),
          room('Pool Access Room', '1 king bed', 2, 1, 149, ['Breakfast', 'Free WiFi']),
          room('Tide Suite', '1 king + 1 sofa bed', 3, 1, 215, ['Breakfast', 'Sunset cocktails', 'Free WiFi']),
        ],
      },
      {
        name: 'Nusa Lumbung Cliff Villas', stars: 5, location: 'Nusa Dua, clifftop',
        description: 'Private pool villas on a limestone cliff with a funicular down to a sheltered cove.',
        amenities: ['Free WiFi', 'Pool', 'Spa', 'Gym', 'Beach access', 'Restaurant', 'Bar', 'Airport shuttle'],
        rooms: [
          room('One-Bedroom Pool Villa', '1 king bed', 2, 1, 395, ['Breakfast', 'Airport transfer']),
          room('Ocean Pool Villa', '1 king bed', 2, 1, 520, ['Breakfast', 'Airport transfer', 'Daily spa credit']),
          room('Two-Bedroom Cliff Villa', '2 king beds', 4, 2, 840, ['Half board', 'Airport transfer', 'Butler service']),
        ],
      },
    ],
  },
  {
    name: 'Bangkok', country: 'Thailand', tax: 17.7,
    hotels: [
      {
        name: 'Khlong Lantern Inn', stars: 3, location: 'Old Town, near Khao San Road',
        description: 'A friendly canal-side inn within walking distance of the Grand Palace area and river piers.',
        amenities: ['Free WiFi', 'Restaurant', 'Bar'],
        rooms: [
          room('Cosy Double', '1 double bed', 2, 0, 39, ['Free WiFi']),
          room('Canal Twin', '2 single beds', 2, 1, 49, ['Breakfast', 'Free WiFi']),
          room('Triple Room', '3 single beds', 3, 1, 66, ['Breakfast', 'Free WiFi']),
        ],
      },
      {
        name: 'Sukhumvit Orchid Tower', stars: 4, location: 'Sukhumvit Soi 21, by the BTS station',
        description: 'A business-friendly tower directly connected to the Skytrain, with a rooftop pool and meeting floors.',
        amenities: ['Free WiFi', 'Pool', 'Gym', 'Restaurant', 'Bar', 'Business centre', 'Parking'],
        rooms: [
          room('Superior Room', '1 king bed', 2, 0, 88, ['Free WiFi']),
          room('Executive Room', '1 king bed', 2, 1, 121, ['Breakfast', 'Executive lounge access']),
          room('Family Suite', '1 king + 2 single beds', 4, 2, 189, ['Breakfast', 'Executive lounge access']),
        ],
      },
      {
        name: 'Chao Phraya Royal Lotus', stars: 5, location: 'Riverside, private boat pier',
        description: 'A grand riverside hotel with its own shuttle boat, a teakwood spa and terrace dining over the water.',
        amenities: ['Free WiFi', 'Pool', 'Spa', 'Gym', 'Restaurant', 'Bar', 'Airport shuttle', 'Business centre'],
        rooms: [
          room('River View Room', '1 king bed', 2, 1, 214, ['Breakfast', 'Free WiFi']),
          room('Lotus Club Room', '1 king bed', 2, 1, 279, ['Breakfast', 'Club lounge access', 'Free WiFi']),
          room('Royal River Suite', '1 king + 1 sofa bed', 3, 2, 468, ['Breakfast', 'Club lounge access', 'Airport transfer']),
        ],
      },
    ],
  },
  {
    name: 'Singapore', country: 'Singapore', tax: 19.9,
    hotels: [
      {
        name: 'Kampong Lane Hotel', stars: 3, location: 'Kampong Glam, near Bugis MRT',
        description: 'A restored shophouse hotel among the cafes and textile shops of the Arab Quarter.',
        amenities: ['Free WiFi', 'Restaurant'],
        rooms: [
          room('Shophouse Room', '1 queen bed', 2, 0, 112, ['Free WiFi']),
          room('Heritage Twin', '2 single beds', 2, 1, 129, ['Breakfast', 'Free WiFi']),
        ],
      },
      {
        name: 'Orchard Canopy Hotel', stars: 4, location: 'Orchard Road, shopping belt',
        description: 'A garden-wrapped tower on Orchard Road with a sky terrace pool and direct mall access.',
        amenities: ['Free WiFi', 'Pool', 'Gym', 'Restaurant', 'Bar', 'Business centre'],
        rooms: [
          room('Deluxe Room', '1 king bed', 2, 1, 198, ['Free WiFi']),
          room('Premier Room', '1 king bed', 2, 1, 236, ['Breakfast', 'Free WiFi']),
          room('Canopy Family Room', '2 queen beds', 4, 2, 312, ['Breakfast', 'Free WiFi']),
        ],
      },
      {
        name: 'Bayfront Meridian Sands', stars: 5, location: 'Marina Bay waterfront',
        description: 'A landmark waterfront address with skyline suites, an infinity pool deck and a convention wing.',
        amenities: ['Free WiFi', 'Pool', 'Spa', 'Gym', 'Restaurant', 'Bar', 'Kids club', 'Business centre', 'Parking'],
        rooms: [
          room('Skyline Room', '1 king bed', 2, 1, 410, ['Breakfast', 'Free WiFi']),
          room('Bay Club Room', '1 king bed', 2, 1, 495, ['Breakfast', 'Club lounge access']),
          room('Meridian Suite', '1 king + 1 sofa bed', 3, 2, 780, ['Breakfast', 'Club lounge access', 'Airport transfer']),
        ],
      },
    ],
  },
];

export const ADMINS = [
  { name: 'Priya Nair', email: 'qc@saffronroute.test' },
  { name: 'Sam Whitlock', email: 'qc2@saffronroute.test' },
];

// Phone numbers use ranges reserved for fiction; .test domains never resolve.
export const AGENCIES = [
  {
    status: 'approved', email: 'agent@coralcompass.test', contactPerson: 'Asha Menon',
    companyName: 'Coral Compass Travels', phone: '+447700900101', country: 'India', city: 'Kochi',
    companyType: 'Travel Agency', years: 9, website: 'https://coralcompass.test', taxId: 'TAX-CC-20417', iata: 'IATA-900101',
  },
  {
    status: 'approved', email: 'agent@bluelantern.test', contactPerson: 'Daniel Okafor',
    companyName: 'Blue Lantern Holidays', phone: '+447700900102', country: 'Nigeria', city: 'Lagos',
    companyType: 'Tour Operator', years: 14, website: 'https://bluelantern.test', taxId: 'TAX-BL-55120', iata: null,
  },
  {
    status: 'pending', email: 'pending@harbourline.test', contactPerson: 'Mira Kapoor',
    companyName: 'Harbourline Tours', phone: '+447700900103', country: 'India', city: 'Mumbai',
    companyType: 'Tour Operator', years: 3, website: null, taxId: 'TAX-HL-88310', iata: null,
  },
  {
    status: 'changes_requested', email: 'changes@paperkite.test', contactPerson: 'Tomas Rivera',
    companyName: 'Paper Kite Journeys', phone: '+447700900104', country: 'Spain', city: 'Valencia',
    companyType: 'Online Travel Agency', years: 2, website: 'https://paperkite.test', taxId: null, iata: null,
    reason: 'The trade licence scan is cut off at the bottom. Please upload the full page, including the expiry date.',
  },
  {
    status: 'rejected', email: 'rejected@northfield.test', contactPerson: 'Lena Fischer',
    companyName: 'Northfield Getaways', phone: '+447700900105', country: 'Germany', city: 'Leipzig',
    companyType: 'Travel Agency', years: 0, website: null, taxId: null, iata: null,
    reason: 'The trade licence expired last year and the company could not be found in the business register.',
  },
  {
    status: 'suspended', email: 'suspended@sandpiper.test', contactPerson: 'Omar Haddad',
    companyName: 'Sandpiper Voyages', phone: '+447700900106', country: 'Jordan', city: 'Amman',
    companyType: 'Corporate Travel', years: 6, website: 'https://sandpiper.test', taxId: 'TAX-SP-10933', iata: 'IATA-900106',
    reason: 'Three bookings in a row were unpaid past the credit period. Access is paused until the account is settled.',
  },
];
