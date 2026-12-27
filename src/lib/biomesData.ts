export interface SingaporeBiome {
  id: string;
  name: string;
  habitatType: 'Coastal Rainforest' | 'Mangrove & Mudflat' | 'Intertidal Seagrass' | 'Coral Reef' | 'Freshwater Swamp' | 'Urban Montane Dome';
  location: string;
  areaHa: number;
  biodiversityScore: number;
  canopyTempC: number;
  humidityPct: number;
  rainfallMmYr: number;
  accent: string;
  summary: string;
  keySpecies: string[];
  ecosystemServices: string[];
  threatsAndProtection: string;
  mapsUrl: string;
  nparksUrl: string;
  fieldDossierPrompt: string;
}

export interface SingaporeSpecies {
  id: string;
  commonName: string;
  scientificName: string;
  group: 'Mammal' | 'Bird' | 'Reptile' | 'Marine' | 'Insect' | 'Amphibian' | 'Flora';
  status: 'Critically Endangered' | 'Endangered' | 'Vulnerable' | 'Near Threatened' | 'Least Concern' | 'Native Protected';
  biomeId: string;
  habitatNote: string;
  diet: string;
  activePeriod: 'Diurnal' | 'Nocturnal' | 'Crepuscular' | 'Tidal';
  conservationTip: string;
  fact: string;
}

export const SINGAPORE_BIOMES: SingaporeBiome[] = [
  {
    id: 'bukit-timah',
    name: 'Bukit Timah Nature Reserve',
    habitatType: 'Coastal Rainforest',
    location: 'Upper Bukit Timah, Central Singapore',
    areaHa: 163,
    biodiversityScore: 98,
    canopyTempC: 27,
    humidityPct: 86,
    rainfallMmYr: 2350,
    accent: '#10b981',
    summary: 'One of the world’s few remaining patches of primary tropical rainforest inside a major city, containing more tree species in a single hectare than all of North America.',
    keySpecies: ['Sunda Pangolin', 'Banded Leaf Monkey', 'Sunda Colugo', 'Greater Racket-tailed Drongo', 'Shoreas (Dipterocarps)'],
    ecosystemServices: ['Carbon sequestration & urban cooling', 'Hillside rainwater retention', 'Primary seed bank for island-wide restoration'],
    threatsAndProtection: 'Protected under the Parks and Trees Act; Eco-Link@BKE connects wildlife corridors to Central Catchment.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bukit+Timah+Nature+Reserve+Singapore',
    nparksUrl: 'https://www.nparks.gov.sg/gardens-parks-and-nature/parks-and-nature-reserves/bukit-timah-nature-reserve',
    fieldDossierPrompt: 'Give a field ecology briefing on Bukit Timah Nature Reserve: forest canopy layers, flagship dipterocarp trees, nocturnal mammals, and the Eco-Link@BKE corridor.',
  },
  {
    id: 'sungei-buloh',
    name: 'Sungei Buloh Wetland Reserve',
    habitatType: 'Mangrove & Mudflat',
    location: 'Kranji, North-West Coast',
    areaHa: 202,
    biodiversityScore: 94,
    canopyTempC: 29,
    humidityPct: 83,
    rainfallMmYr: 2180,
    accent: '#0ea5e9',
    summary: 'Singapore’s first ASEAN Heritage Park and vital pit-stop along the East Asian–Australasian Flyway supporting thousands of migratory shorebirds every season.',
    keySpecies: ['Estuarine Crocodile', 'Smooth-coated Otter', 'Common Redshank', 'Giant Mudskipper', 'Mangrove Horseshoe Crab'],
    ecosystemServices: ['Coastal erosion & storm surge defense', 'Natural tidal water filtration', 'Blue carbon storage in anaerobic mud'],
    threatsAndProtection: 'Strict boardwalk access protects root systems and nesting mudflats; coastal restoration monitors rising sea levels.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Sungei+Buloh+Wetland+Reserve+Singapore',
    nparksUrl: 'https://www.nparks.gov.sg/sbwr',
    fieldDossierPrompt: 'Explain how Sungei Buloh mangrove roots prevent erosion, store blue carbon, and host migratory birds on the East Asian–Australasian Flyway.',
  },
  {
    id: 'chek-jawa',
    name: 'Chek Jawa Wetlands',
    habitatType: 'Intertidal Seagrass',
    location: 'Eastern Tip of Pulau Ubin',
    areaHa: 100,
    biodiversityScore: 91,
    canopyTempC: 29,
    humidityPct: 80,
    rainfallMmYr: 2100,
    accent: '#f59e0b',
    summary: 'Six converging coastal ecosystems—sandy beach, rocky shore, seagrass lagoon, coral rubble, mangroves, and coastal forest—revealed during spring low tides.',
    keySpecies: ['Knobbly Sea Star', 'Carpet Anemone', 'Oriental Pied Hornbill', 'Straw-headed Bulbul', 'Wild Boar'],
    ecosystemServices: ['Juvenile fish nursery habitat', 'Sediment trapping via seagrass meadows', 'Living marine ecology classroom'],
    threatsAndProtection: 'Guided low-tide access rules prevent trampling of delicate seagrass beds and echinoderms.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Chek+Jawa+Wetlands+Pulau+Ubin+Singapore',
    nparksUrl: 'https://www.nparks.gov.sg/gardens-parks-and-nature/parks-and-nature-reserves/pulau-ubin-and-chek-jawa',
    fieldDossierPrompt: 'Create an interactive low-tide guide to Chek Jawa Wetlands covering its 6 ecosystems, responsible viewing etiquette, and indicator species.',
  },
  {
    id: 'sisters-islands',
    name: 'Sisters’ Islands Marine Park',
    habitatType: 'Coral Reef',
    location: 'Southern Islands, Singapore Strait',
    areaHa: 40,
    biodiversityScore: 89,
    canopyTempC: 29,
    humidityPct: 79,
    rainfallMmYr: 2050,
    accent: '#06b6d4',
    summary: 'Singapore’s first marine park safeguarding over 250 hard coral species and serving as a coral nursery source for surrounding southern reefs.',
    keySpecies: ['Hawksbill Turtle', 'Fluted Giant Clam', 'Ocellaris Clownfish', 'Neptune’s Cup Sponge', 'Blue-spotted Fantail Ray'],
    ecosystemServices: ['Wave attenuation along southern coast', 'Genetic coral larval seeding', 'Marine biodiversity monitoring station'],
    threatsAndProtection: 'No-take marine protection zone; active coral transplantation and thermal bleaching surveillance.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Sisters+Islands+Marine+Park+Singapore',
    nparksUrl: 'https://www.nparks.gov.sg/gardens-parks-and-nature/parks-and-nature-reserves/sisters-islands-marine-park',
    fieldDossierPrompt: 'Summarize coral reef resilience inside Sisters’ Islands Marine Park, including coral nurseries, Hawksbill turtle nesting protection, and sediment adaptation.',
  },
  {
    id: 'central-catchment',
    name: 'Central Catchment Nature Reserve',
    habitatType: 'Freshwater Swamp',
    location: 'MacRitchie, Pierce, Seletar & Nee Soon',
    areaHa: 2880,
    biodiversityScore: 96,
    canopyTempC: 27,
    humidityPct: 87,
    rainfallMmYr: 2420,
    accent: '#22c55e',
    summary: 'Singapore’s largest nature reserve housing the island’s last substantial freshwater swamp forest at Nee Soon, critical reservoirs, and rainforest canopies.',
    keySpecies: ['Raffles’ Banded Langur', 'Singapore Freshwater Crab', 'Flying Lemur (Colugo)', 'Malayan Water Monitor', 'Crested Goshawk'],
    ecosystemServices: ['Municipal freshwater catchment & filtration', 'Island’s core biodiversity stronghold', 'Microclimate cooling across central districts'],
    threatsAndProtection: 'Strict catchment protection, ranger patrols, and ongoing native sapling reforestation.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=MacRitchie+Reservoir+TreeTop+Walk+Singapore',
    nparksUrl: 'https://www.nparks.gov.sg/gardens-parks-and-nature/parks-and-nature-reserves/central-catchment-nature-reserve',
    fieldDossierPrompt: 'Analyze the Nee Soon Swamp Forest and MacRitchie ecosystem: why endemic freshwater species depend on undisturbed canopy shade and low runoff pollution.',
  },
  {
    id: 'cloud-forest',
    name: 'Gardens by the Bay & Cloud Forest',
    habitatType: 'Urban Montane Dome',
    location: 'Marina Bay Waterfront',
    areaHa: 101,
    biodiversityScore: 84,
    canopyTempC: 23,
    humidityPct: 88,
    rainfallMmYr: 2200,
    accent: '#a855f7',
    summary: 'Biophilic engineering replicating cool tropical montane cloud forests using biomass-fueled cooling, solar Supertrees, and closed-loop rainwater capture.',
    keySpecies: ['Tropical Pitcher Plants (Nepenthes)', 'Epiphytic Orchids', 'Tree Ferns', 'Rhododendrons', 'Urban Sunbirds & Butterflies'],
    ecosystemServices: ['Energy-efficient horticultural cooling', 'Public biodiversity education showcase', 'Rainwater harvesting & urban heat mitigation'],
    threatsAndProtection: 'Demonstrates climate-controlled ex-situ conservation of endangered montane flora threatened by global warming.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Cloud+Forest+Gardens+by+the+Bay+Singapore',
    nparksUrl: 'https://www.gardensbythebay.com.sg',
    fieldDossierPrompt: 'Break down the engineering and botany inside Singapore’s Cloud Forest Dome and Supertrees: passive cooling, biomass energy, and montane orchid conservation.',
  },
];

export const SINGAPORE_WILDLIFE: SingaporeSpecies[] = [
  { id: 'sp-otter', commonName: 'Smooth-coated Otter', scientificName: 'Lutrogale perspicillata', group: 'Mammal', status: 'Vulnerable', biomeId: 'sungei-buloh', habitatNote: 'Marina Bay, Bishan-Ang Mo Kio, Sungei Buloh', diet: 'Fish, crabs, amphibians', activePeriod: 'Diurnal', conservationTip: 'Keep 5m distance, never feed, and keep dogs leashed.', fact: 'Family romps returned naturally after Singapore cleaned its waterways.' },
  { id: 'sp-pangolin', commonName: 'Sunda Pangolin', scientificName: 'Manis javanica', group: 'Mammal', status: 'Critically Endangered', biomeId: 'bukit-timah', habitatNote: 'Primary & secondary rainforests', diet: 'Ants and termites', activePeriod: 'Nocturnal', conservationTip: 'Slow down near nature reserve roads at night.', fact: 'The world’s only mammal covered entirely in protective keratin scales.' },
  { id: 'sp-langur', commonName: 'Raffles’ Banded Langur', scientificName: 'Presbytis femoralis', group: 'Mammal', status: 'Critically Endangered', biomeId: 'central-catchment', habitatNote: 'Central Catchment canopy', diet: 'Young leaves, fruits, seeds', activePeriod: 'Diurnal', conservationTip: 'Report sightings to NParks conservation researchers.', fact: 'Fewer than ~75 individuals survive in Singapore’s forest core.' },
  { id: 'sp-colugo', commonName: 'Sunda Colugo', scientificName: 'Galeopterus variegatus', group: 'Mammal', status: 'Least Concern', biomeId: 'bukit-timah', habitatNote: 'Upper canopy trunks', diet: 'Soft leaves, buds, sap', activePeriod: 'Nocturnal', conservationTip: 'Avoid shining bright white flashlights directly in their eyes.', fact: 'Can glide over 100m between tall rainforest trees using its patagium.' },
  { id: 'sp-hornbill', commonName: 'Oriental Pied Hornbill', scientificName: 'Anthracoceros albirostris', group: 'Bird', status: 'Native Protected', biomeId: 'chek-jawa', habitatNote: 'Pulau Ubin, Changi, urban parks', diet: 'Figs, berries, insects, small lizards', activePeriod: 'Diurnal', conservationTip: 'Preserve mature cavity trees and smart nest boxes.', fact: 'Once locally extinct in the 1800s, now thriving across the island.' },
  { id: 'sp-bulbul', commonName: 'Straw-headed Bulbul', scientificName: 'Pycnonotus zeylanicus', group: 'Bird', status: 'Critically Endangered', biomeId: 'chek-jawa', habitatNote: 'Wooded park edges & Pulau Ubin', diet: 'Fruit and small invertebrates', activePeriod: 'Diurnal', conservationTip: 'Never support illegal wild songbird trade.', fact: 'Singapore holds one of the most important wild populations left on Earth.' },
  { id: 'sp-redshank', commonName: 'Common Redshank', scientificName: 'Tringa totanus', group: 'Bird', status: 'Least Concern', biomeId: 'sungei-buloh', habitatNote: 'Tidal mudflats', diet: 'Worms, crustaceans, molluscs', activePeriod: 'Tidal', conservationTip: 'Stay behind blinds on boardwalks so flocks conserve energy.', fact: 'Travels thousands of kilometres from Siberia/East Asia each winter.' },
  { id: 'sp-turtle', commonName: 'Hawksbill Turtle', scientificName: 'Eretmochelys imbricata', group: 'Marine', status: 'Critically Endangered', biomeId: 'sisters-islands', habitatNote: 'Southern reefs & East Coast nests', diet: 'Sea sponges & algae', activePeriod: 'Diurnal', conservationTip: 'Call NParks helpline if you spot a nesting turtle; turn off bright lights.', fact: 'Helps keep coral reefs healthy by grazing dominant sponges.' },
  { id: 'sp-crab-sg', commonName: 'Singapore Freshwater Crab', scientificName: 'Johora singaporensis', group: 'Marine', status: 'Critically Endangered', biomeId: 'central-catchment', habitatNote: 'Hill streams at Bukit Timah & Bukit Gombak', diet: 'Detritus & tiny aquatic prey', activePeriod: 'Nocturnal', conservationTip: 'Never release aquarium pets into natural streams.', fact: 'Found nowhere else in the entire world except Singapore.' },
  { id: 'sp-croc', commonName: 'Estuarine Crocodile', scientificName: 'Crocodylus porosus', group: 'Reptile', status: 'Native Protected', biomeId: 'sungei-buloh', habitatNote: 'Brackish estuaries & Kranji mangroves', diet: 'Fish, birds, shoreline prey', activePeriod: 'Crepuscular', conservationTip: 'Remain strictly behind railings and observe warning signs.', fact: 'Apex wetland predator regulating fish populations across the reserve.' },
  { id: 'sp-mudskipper', commonName: 'Giant Mudskipper', scientificName: 'Periophthalmodon schlosseri', group: 'Amphibian', status: 'Least Concern', biomeId: 'sungei-buloh', habitatNote: 'Exposed mangrove mudflats', diet: 'Small crabs and insects', activePeriod: 'Tidal', conservationTip: 'Watch quietly along Sungei Buloh Main Bridge at low tide.', fact: 'An amphibious fish that walks on muscular pectoral fins and breathes through skin.' },
  { id: 'sp-clam', commonName: 'Fluted Giant Clam', scientificName: 'Tridacna squamosa', group: 'Marine', status: 'Vulnerable', biomeId: 'sisters-islands', habitatNote: 'Shallow sunlit coral reefs', diet: 'Symbiotic zooxanthellae algae & plankton', activePeriod: 'Diurnal', conservationTip: 'Avoid touching reef substrates while diving.', fact: 'Filters seawater continuously while hosting photosynthetic algae in its mantle.' },
  { id: 'sp-horseshoe', commonName: 'Mangrove Horseshoe Crab', scientificName: 'Carcinoscorpius rotundicauda', group: 'Marine', status: 'Vulnerable', biomeId: 'sungei-buloh', habitatNote: 'Soft muddy mangrove floors', diet: 'Molluscs & benthic worms', activePeriod: 'Tidal', conservationTip: 'Never pick up by the tail spine (telson).', fact: 'Ancient lineage over 400 million years old — older than the dinosaurs.' },
  { id: 'sp-seastar', commonName: 'Knobbly Sea Star', scientificName: 'Protoreaster nodosus', group: 'Marine', status: 'Endangered', biomeId: 'chek-jawa', habitatNote: 'Seagrass lagoons', diet: 'Algal films & small sponges', activePeriod: 'Tidal', conservationTip: 'Observe in water without lifting onto dry air.', fact: 'An iconic indicator species for healthy Singapore seagrass meadows.' },
  { id: 'sp-orchid', commonName: 'Tiger Orchid', scientificName: 'Grammatophyllum speciosum', group: 'Flora', status: 'Critically Endangered', biomeId: 'cloud-forest', habitatNote: 'Tall canopy trees & botanical domes', diet: 'Photosynthetic epiphyte', activePeriod: 'Diurnal', conservationTip: 'Appreciate rare native orchids from public boardwalks.', fact: 'The world’s largest orchid species; clumps can weigh over a tonne.' },
  { id: 'sp-pitcher', commonName: 'Raffles’ Pitcher Plant', scientificName: 'Nepenthes rafflesiana', group: 'Flora', status: 'Vulnerable', biomeId: 'cloud-forest', habitatNote: 'Open scrub & Cloud Forest dome', diet: 'Photosynthesis + trapped insects', activePeriod: 'Diurnal', conservationTip: 'Never pluck pitchers from nature trails.', fact: 'Adapted nutrient traps allow it to thrive in acidic tropical soils.' },
];
