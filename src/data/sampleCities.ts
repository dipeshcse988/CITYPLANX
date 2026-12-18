import type { CityProject, ZoneType, ZoneTypeMeta } from "../types/city";

export const ZONE_TYPE_META: Record<ZoneType, ZoneTypeMeta> = {
  residential: {
    type: "residential",
    label: "Residential Areas",
    shortLabel: "Residential",
    color: "#3B82F6",
    fillHex: "#1D4ED8",
    strokeHex: "#60A5FA",
    textHex: "#DBEAFE",
    description: "Housing districts, mixed-income apartments, and neighborhood blocks.",
  },
  commercial: {
    type: "commercial",
    label: "Commercial Areas",
    shortLabel: "Commercial",
    color: "#0EA5E9",
    fillHex: "#0369A1",
    strokeHex: "#38BDF8",
    textHex: "#E0F2FE",
    description: "Central business districts, retail corridors, and civic office hubs.",
  },
  industrial: {
    type: "industrial",
    label: "Industrial Areas",
    shortLabel: "Industrial",
    color: "#F59E0B",
    fillHex: "#B45309",
    strokeHex: "#FBBF24",
    textHex: "#FEF3C7",
    description: "Clean manufacturing, logistics warehousing, and energy utilities.",
  },
  education: {
    type: "education",
    label: "Educational Institutions",
    shortLabel: "Education",
    color: "#818CF8",
    fillHex: "#4338CA",
    strokeHex: "#A5B4FC",
    textHex: "#E0E7FF",
    description: "Universities, STEM research campuses, and K-12 public schools.",
  },
  hospital: {
    type: "hospital",
    label: "Hospitals & Healthcare",
    shortLabel: "Hospital",
    color: "#F43F5E",
    fillHex: "#BE123C",
    strokeHex: "#FB7185",
    textHex: "#FFE4E6",
    description: "Regional medical centers, trauma clinics, and emergency dispatch.",
  },
  park: {
    type: "park",
    label: "Parks & Green Spaces",
    shortLabel: "Parks",
    color: "#10B981",
    fillHex: "#047857",
    strokeHex: "#34D399",
    textHex: "#D1FAE5",
    description: "Urban forests, botanical parks, and green cooling corridors.",
  },
  transport: {
    type: "transport",
    label: "Roads & Public Transport",
    shortLabel: "Transit / Road",
    color: "#64748B",
    fillHex: "#334155",
    strokeHex: "#94A3B8",
    textHex: "#F1F5F9",
    description: "Arterial avenues, rapid busways, metro stations, and mobility hubs.",
  },
  water: {
    type: "water",
    label: "Water Bodies",
    shortLabel: "Water",
    color: "#06B6D4",
    fillHex: "#0E7490",
    strokeHex: "#22D3EE",
    textHex: "#CFFAFE",
    description: "Rivers, retention reservoirs, waterfronts, and ecological canals.",
  },
};

export const ZONE_TYPES_ORDER: ZoneType[] = [
  "residential",
  "commercial",
  "industrial",
  "education",
  "hospital",
  "park",
  "transport",
  "water",
];

export const SAMPLE_CITIES: CityProject[] = [
  {
    id: "neoveridia-metro",
    name: "NeoVeridia Metro",
    region: "Coastal Bay Corridor",
    description:
      "A mid-sized coastal smart city balancing rapid tech employment, waterfront ecology, and multi-modal transit corridors.",
    gridCols: 24,
    gridRows: 16,
    cellSizeMeters: 100,
    zones: [
      // Water bodies (Riverfront & East Harbor)
      { id: "nv-w1", name: "Veridia River Channel", type: "water", x: 0, y: 12, w: 18, h: 2, density: "medium", notes: "Primary stormwater and cooling river corridor" },
      { id: "nv-w2", name: "East Harbor Basin", type: "water", x: 18, y: 10, w: 6, h: 6, density: "medium", notes: "Deepwater coastal bay and ferry terminal basin" },

      // Arterial Roads & Transit Corridors
      { id: "nv-t1", name: "North-South Metro Spine", type: "transport", x: 10, y: 0, w: 2, h: 12, density: "high", notes: "Automated light rail + dedicated bus rapid transit" },
      { id: "nv-t2", name: "Crosstown Boulevard", type: "transport", x: 0, y: 6, w: 24, h: 1, density: "high", notes: "East-west arterial avenue with protected bike lanes" },
      { id: "nv-t3", name: "Port Freight Expressway", type: "transport", x: 17, y: 1, w: 1, h: 9, density: "medium", notes: "Dedicated logistics corridor to East Harbor" },

      // Residential Districts
      { id: "nv-r1", name: "Northridge Residences", type: "residential", x: 1, y: 1, w: 4, h: 4, density: "medium", notes: "Mid-rise solar housing blocks" },
      { id: "nv-r2", name: "Civic Heights", type: "residential", x: 6, y: 1, w: 4, h: 5, density: "high", notes: "High-density transit-oriented apartments" },
      { id: "nv-r3", name: "Riverbend Quarter", type: "residential", x: 1, y: 7, w: 5, h: 4, density: "medium", notes: "Family neighborhoods near river promenade" },
      { id: "nv-r4", name: "Bayview Commons", type: "residential", x: 12, y: 7, w: 4, h: 4, density: "high", notes: "Mixed-income waterfront towers" },

      // Commercial Hubs
      { id: "nv-c1", name: "Central Financial Plaza", type: "commercial", x: 12, y: 1, w: 4, h: 4, density: "high", notes: "Primary CBD office & civic district" },
      { id: "nv-c2", name: "Harborwalk Retail Hub", type: "commercial", x: 7, y: 7, w: 3, h: 4, density: "medium", notes: "Pedestrian commercial & cultural plaza" },

      // Industrial
      { id: "nv-i1", name: "Apex Clean-Tech Park", type: "industrial", x: 19, y: 1, w: 4, h: 4, density: "medium", notes: "Semiconductor & modular manufacturing" },
      { id: "nv-i2", name: "Harbor Logistics Yard", type: "industrial", x: 19, y: 7, w: 4, h: 3, density: "high", notes: "Automated port freight & cold storage" },

      // Education
      { id: "nv-e1", name: "Veridia Institute of Tech", type: "education", x: 5, y: 1, w: 1, h: 4, density: "high", notes: "University engineering & urban research campus" },
      { id: "nv-e2", name: "Riverbend Public Academy", type: "education", x: 1, y: 14, w: 4, h: 2, density: "medium", notes: "K-12 STEM magnet school & community library" },

      // Hospitals
      { id: "nv-h1", name: "Metro General Hospital", type: "hospital", x: 12, y: 5, w: 2, h: 1, density: "high", notes: "420-bed trauma & digital health center" },
      { id: "nv-h2", name: "Southshore Medical Clinic", type: "hospital", x: 6, y: 14, w: 2, h: 2, density: "medium", notes: "Outpatient & emergency response station" },

      // Parks & Green Spaces
      { id: "nv-p1", name: "Canopy Botanical Park", type: "park", x: 6, y: 11, w: 4, h: 1, density: "low", notes: "Linear ecological buffer along river" },
      { id: "nv-p2", name: "Emerald Central Commons", type: "park", x: 14, y: 5, w: 3, h: 1, density: "low", notes: "Shaded urban cooling park" },
      { id: "nv-p3", name: "South Meadow Reserve", type: "park", x: 9, y: 14, w: 7, h: 2, density: "low", notes: "Wetland biodiversity park & solar canopy trails" },
    ],
  },
  {
    id: "aethelgard-ecohub",
    name: "Aethelgard Eco-Hub",
    region: "Nordic Fjord Valley",
    description:
      "A green-first compact district engineered for 15-minute walkability, generous ecological buffers, and zero-emission rail.",
    gridCols: 24,
    gridRows: 16,
    cellSizeMeters: 100,
    zones: [
      { id: "ae-w1", name: "Fjord Mirror Lake", type: "water", x: 16, y: 0, w: 8, h: 5, density: "low", notes: "Glacial freshwater reservoir" },
      { id: "ae-w2", name: "West Canal", type: "water", x: 0, y: 10, w: 12, h: 1, density: "low", notes: "Hydro-cooling canal" },
      { id: "ae-t1", name: "Greenway Rail Loop", type: "transport", x: 8, y: 1, w: 1, h: 14, density: "high", notes: "Electric tramway spine" },
      { id: "ae-t2", name: "Solar Promenade", type: "transport", x: 1, y: 7, w: 22, h: 1, density: "medium", notes: "Micromobility & electric busway" },
      { id: "ae-r1", name: "Timberline Village", type: "residential", x: 2, y: 2, w: 5, h: 4, density: "medium", notes: "Mass-timber passive housing" },
      { id: "ae-r2", name: "Lakeside Terrace", type: "residential", x: 10, y: 2, w: 5, h: 4, density: "medium", notes: "Net-zero neighborhood district" },
      { id: "ae-r3", name: "Meadowside Flats", type: "residential", x: 2, y: 12, w: 5, h: 3, density: "low", notes: "Garden courtyard apartments" },
      { id: "ae-c1", name: "Fjord Innovation Center", type: "commercial", x: 10, y: 8, w: 5, h: 3, density: "medium", notes: "Clean-tech startups & co-op market" },
      { id: "ae-i1", name: "Geothermal Microgrid Plant", type: "industrial", x: 19, y: 12, w: 4, h: 3, density: "low", notes: "Clean district heating & battery plant" },
      { id: "ae-e1", name: "Nordic Sustainability Campus", type: "education", x: 10, y: 12, w: 4, h: 3, density: "medium", notes: "Climate engineering academy" },
      { id: "ae-h1", name: "Fjord Wellness Hospital", type: "hospital", x: 13, y: 6, w: 2, h: 1, density: "medium", notes: "Regional medical center" },
      { id: "ae-p1", name: "Central Forest Belt", type: "park", x: 2, y: 8, w: 6, h: 2, density: "low", notes: "Continuous urban woodland" },
      { id: "ae-p2", name: "Lakeshore Arboretum", type: "park", x: 16, y: 5, w: 7, h: 2, density: "low", notes: "Public botanical reserve" },
      { id: "ae-p3", name: "Eastern Buffer Woods", type: "park", x: 16, y: 8, w: 3, h: 7, density: "low", notes: "Noise & emissions buffer zone" },
    ],
  },
  {
    id: "apex-logistics-port",
    name: "Apex Logistics Port",
    region: "Delta Industrial Zone",
    description:
      "A high-density industrial and commercial port city under rapid population growth—ideal for stress-testing congestion and buffer deficits.",
    gridCols: 24,
    gridRows: 16,
    cellSizeMeters: 100,
    zones: [
      { id: "ap-w1", name: "Delta Shipping Channel", type: "water", x: 0, y: 13, w: 24, h: 3, density: "high", notes: "Commercial container port waterway" },
      { id: "ap-t1", name: "Freight Spine Highway", type: "transport", x: 11, y: 0, w: 2, h: 13, density: "high", notes: "Heavy arterial highway" },
      { id: "ap-t2", name: "Midtown Crossway", type: "transport", x: 0, y: 6, w: 24, h: 1, density: "high", notes: "Primary commuter highway" },
      { id: "ap-r1", name: "Westside High-Rise", type: "residential", x: 1, y: 1, w: 5, h: 5, density: "high", notes: "Dense worker housing" },
      { id: "ap-r2", name: "Foundry Row Housing", type: "residential", x: 6, y: 1, w: 5, h: 5, density: "high", notes: "Directly borders industrial zone" },
      { id: "ap-r3", name: "Midtown Towers", type: "residential", x: 1, y: 7, w: 5, h: 5, density: "high", notes: "High-density commuter residential" },
      { id: "ap-c1", name: "Delta Trade Center", type: "commercial", x: 13, y: 1, w: 5, h: 4, density: "high", notes: "Maritime brokerage & commerce" },
      { id: "ap-c2", name: "Portside Market", type: "commercial", x: 6, y: 7, w: 5, h: 4, density: "high", notes: "Commercial retail district" },
      { id: "ap-i1", name: "Heavy Manufacturing Sector", type: "industrial", x: 18, y: 1, w: 5, h: 5, density: "high", notes: "Steelworks & heavy assembly" },
      { id: "ap-i2", name: "Container Terminal North", type: "industrial", x: 13, y: 7, w: 10, h: 5, density: "high", notes: "High-throughput cargo yards" },
      { id: "ap-e1", name: "Polytechnic Trade School", type: "education", x: 13, y: 5, w: 3, h: 1, density: "medium", notes: "Vocational engineering campus" },
      { id: "ap-h1", name: "Delta Trauma Hospital", type: "hospital", x: 1, y: 12, w: 3, h: 1, density: "high", notes: "Port emergency medical facility" },
      { id: "ap-p1", name: "Pocket Plaza Park", type: "park", x: 6, y: 11, w: 3, h: 1, density: "low", notes: "Small civic green square" },
    ],
  },
];
