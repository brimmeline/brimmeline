/**
 * Nº 02: ASSOCIATION — 240 Claude-audited three-clue Remote Associates triads.
 * Tier 1 (80 triads): warm-up openers; Tier 2 (160 triads): tighter main triads.
 */
export interface AssociateTriad {
  readonly id: string;
  readonly clues: readonly [string, string, string];
  readonly answer: string;
  readonly compounds: readonly [string, string, string];
  readonly tier: 1 | 2;
}

export const ASSOCIATES_BANK: readonly AssociateTriad[] = [
  {
    "id": "ra001",
    "clues": [
      "flower",
      "burn",
      "glasses"
    ],
    "answer": "sun",
    "compounds": [
      "sunflower",
      "sunburn",
      "sunglasses"
    ],
    "tier": 1
  },
  {
    "id": "ra002",
    "clues": [
      "bow",
      "coat",
      "drop"
    ],
    "answer": "rain",
    "compounds": [
      "rainbow",
      "raincoat",
      "raindrop"
    ],
    "tier": 1
  },
  {
    "id": "ra003",
    "clues": [
      "ball",
      "flake",
      "man"
    ],
    "answer": "snow",
    "compounds": [
      "snowball",
      "snowflake",
      "snowman"
    ],
    "tier": 1
  },
  {
    "id": "ra004",
    "clues": [
      "fly",
      "place",
      "truck"
    ],
    "answer": "fire",
    "compounds": [
      "firefly",
      "fireplace",
      "fire truck"
    ],
    "tier": 1
  },
  {
    "id": "ra005",
    "clues": [
      "melon",
      "fall",
      "proof"
    ],
    "answer": "water",
    "compounds": [
      "watermelon",
      "waterfall",
      "waterproof"
    ],
    "tier": 1
  },
  {
    "id": "ra006",
    "clues": [
      "light",
      "beam",
      "walk"
    ],
    "answer": "moon",
    "compounds": [
      "moonlight",
      "moonbeam",
      "moonwalk"
    ],
    "tier": 1
  },
  {
    "id": "ra007",
    "clues": [
      "brush",
      "paste",
      "pick"
    ],
    "answer": "tooth",
    "compounds": [
      "toothbrush",
      "toothpaste",
      "toothpick"
    ],
    "tier": 1
  },
  {
    "id": "ra008",
    "clues": [
      "ball",
      "print",
      "step"
    ],
    "answer": "foot",
    "compounds": [
      "football",
      "footprint",
      "footstep"
    ],
    "tier": 1
  },
  {
    "id": "ra009",
    "clues": [
      "shake",
      "bag",
      "cuff"
    ],
    "answer": "hand",
    "compounds": [
      "handshake",
      "handbag",
      "handcuff"
    ],
    "tier": 1
  },
  {
    "id": "ra010",
    "clues": [
      "mark",
      "shelf",
      "worm"
    ],
    "answer": "book",
    "compounds": [
      "bookmark",
      "bookshelf",
      "bookworm"
    ],
    "tier": 1
  },
  {
    "id": "ra011",
    "clues": [
      "cake",
      "board",
      "holder"
    ],
    "answer": "cup",
    "compounds": [
      "cupcake",
      "cupboard",
      "cup holder"
    ],
    "tier": 1
  },
  {
    "id": "ra012",
    "clues": [
      "fly",
      "milk",
      "scotch"
    ],
    "answer": "butter",
    "compounds": [
      "butterfly",
      "buttermilk",
      "butterscotch"
    ],
    "tier": 1
  },
  {
    "id": "ra013",
    "clues": [
      "fish",
      "mine",
      "rush"
    ],
    "answer": "gold",
    "compounds": [
      "goldfish",
      "gold mine",
      "gold rush"
    ],
    "tier": 1
  },
  {
    "id": "ra014",
    "clues": [
      "house",
      "top",
      "trunk"
    ],
    "answer": "tree",
    "compounds": [
      "treehouse",
      "treetop",
      "tree trunk"
    ],
    "tier": 1
  },
  {
    "id": "ra015",
    "clues": [
      "room",
      "time",
      "spread"
    ],
    "answer": "bed",
    "compounds": [
      "bedroom",
      "bedtime",
      "bedspread"
    ],
    "tier": 1
  },
  {
    "id": "ra016",
    "clues": [
      "bell",
      "knob",
      "mat"
    ],
    "answer": "door",
    "compounds": [
      "doorbell",
      "doorknob",
      "doormat"
    ],
    "tier": 1
  },
  {
    "id": "ra017",
    "clues": [
      "cut",
      "brush",
      "pin"
    ],
    "answer": "hair",
    "compounds": [
      "haircut",
      "hairbrush",
      "hairpin"
    ],
    "tier": 1
  },
  {
    "id": "ra018",
    "clues": [
      "beat",
      "ache",
      "break"
    ],
    "answer": "heart",
    "compounds": [
      "heartbeat",
      "heartache",
      "heartbreak"
    ],
    "tier": 1
  },
  {
    "id": "ra019",
    "clues": [
      "brow",
      "lid",
      "witness"
    ],
    "answer": "eye",
    "compounds": [
      "eyebrow",
      "eyelid",
      "eyewitness"
    ],
    "tier": 1
  },
  {
    "id": "ra020",
    "clues": [
      "drum",
      "ring",
      "plug"
    ],
    "answer": "ear",
    "compounds": [
      "eardrum",
      "earring",
      "earplug"
    ],
    "tier": 1
  },
  {
    "id": "ra021",
    "clues": [
      "stick",
      "gloss",
      "reading"
    ],
    "answer": "lip",
    "compounds": [
      "lipstick",
      "lip gloss",
      "lip reading"
    ],
    "tier": 1
  },
  {
    "id": "ra022",
    "clues": [
      "ache",
      "band",
      "light"
    ],
    "answer": "head",
    "compounds": [
      "headache",
      "headband",
      "headlight"
    ],
    "tier": 1
  },
  {
    "id": "ra023",
    "clues": [
      "nail",
      "print",
      "tip"
    ],
    "answer": "finger",
    "compounds": [
      "fingernail",
      "fingerprint",
      "fingertip"
    ],
    "tier": 1
  },
  {
    "id": "ra024",
    "clues": [
      "pack",
      "bone",
      "yard"
    ],
    "answer": "back",
    "compounds": [
      "backpack",
      "backbone",
      "backyard"
    ],
    "tier": 1
  },
  {
    "id": "ra025",
    "clues": [
      "shell",
      "horse",
      "weed"
    ],
    "answer": "sea",
    "compounds": [
      "seashell",
      "seahorse",
      "seaweed"
    ],
    "tier": 1
  },
  {
    "id": "ra026",
    "clues": [
      "plane",
      "port",
      "bag"
    ],
    "answer": "air",
    "compounds": [
      "airplane",
      "airport",
      "airbag"
    ],
    "tier": 1
  },
  {
    "id": "ra027",
    "clues": [
      "bee",
      "comb",
      "moon"
    ],
    "answer": "honey",
    "compounds": [
      "honeybee",
      "honeycomb",
      "honeymoon"
    ],
    "tier": 1
  },
  {
    "id": "ra028",
    "clues": [
      "shake",
      "chocolate",
      "man"
    ],
    "answer": "milk",
    "compounds": [
      "milkshake",
      "milk chocolate",
      "milkman"
    ],
    "tier": 1
  },
  {
    "id": "ra029",
    "clues": [
      "fish",
      "bean",
      "donut"
    ],
    "answer": "jelly",
    "compounds": [
      "jellyfish",
      "jelly bean",
      "jelly donut"
    ],
    "tier": 1
  },
  {
    "id": "ra030",
    "clues": [
      "bean",
      "mug",
      "table"
    ],
    "answer": "coffee",
    "compounds": [
      "coffee bean",
      "coffee mug",
      "coffee table"
    ],
    "tier": 1
  },
  {
    "id": "ra031",
    "clues": [
      "day",
      "mark",
      "place"
    ],
    "answer": "birth",
    "compounds": [
      "birthday",
      "birthmark",
      "birthplace"
    ],
    "tier": 1
  },
  {
    "id": "ra032",
    "clues": [
      "paper",
      "stand",
      "letter"
    ],
    "answer": "news",
    "compounds": [
      "newspaper",
      "newsstand",
      "newsletter"
    ],
    "tier": 1
  },
  {
    "id": "ra033",
    "clues": [
      "book",
      "pad",
      "worthy"
    ],
    "answer": "note",
    "compounds": [
      "notebook",
      "notepad",
      "noteworthy"
    ],
    "tier": 1
  },
  {
    "id": "ra034",
    "clues": [
      "cake",
      "handle",
      "dust"
    ],
    "answer": "pan",
    "compounds": [
      "pancake",
      "panhandle",
      "dustpan"
    ],
    "tier": 1
  },
  {
    "id": "ra035",
    "clues": [
      "corn",
      "music",
      "soda"
    ],
    "answer": "pop",
    "compounds": [
      "popcorn",
      "pop music",
      "soda pop"
    ],
    "tier": 1
  },
  {
    "id": "ra036",
    "clues": [
      "box",
      "castle",
      "paper"
    ],
    "answer": "sand",
    "compounds": [
      "sandbox",
      "sandcastle",
      "sandpaper"
    ],
    "tier": 1
  },
  {
    "id": "ra037",
    "clues": [
      "shoe",
      "back",
      "power"
    ],
    "answer": "horse",
    "compounds": [
      "horseshoe",
      "horseback",
      "horsepower"
    ],
    "tier": 1
  },
  {
    "id": "ra038",
    "clues": [
      "house",
      "hot",
      "watch"
    ],
    "answer": "dog",
    "compounds": [
      "doghouse",
      "hot dog",
      "watchdog"
    ],
    "tier": 1
  },
  {
    "id": "ra039",
    "clues": [
      "nap",
      "walk",
      "fish"
    ],
    "answer": "cat",
    "compounds": [
      "catnap",
      "catwalk",
      "catfish"
    ],
    "tier": 1
  },
  {
    "id": "ra040",
    "clues": [
      "cage",
      "bath",
      "house"
    ],
    "answer": "bird",
    "compounds": [
      "birdcage",
      "birdbath",
      "birdhouse"
    ],
    "tier": 1
  },
  {
    "id": "ra041",
    "clues": [
      "bowl",
      "hook",
      "tank"
    ],
    "answer": "fish",
    "compounds": [
      "fishbowl",
      "fishhook",
      "fish tank"
    ],
    "tier": 1
  },
  {
    "id": "ra042",
    "clues": [
      "mare",
      "owl",
      "stand"
    ],
    "answer": "night",
    "compounds": [
      "nightmare",
      "night owl",
      "nightstand"
    ],
    "tier": 1
  },
  {
    "id": "ra043",
    "clues": [
      "dream",
      "light",
      "break"
    ],
    "answer": "day",
    "compounds": [
      "daydream",
      "daylight",
      "daybreak"
    ],
    "tier": 1
  },
  {
    "id": "ra044",
    "clues": [
      "table",
      "zone",
      "capsule"
    ],
    "answer": "time",
    "compounds": [
      "timetable",
      "time zone",
      "time capsule"
    ],
    "tier": 1
  },
  {
    "id": "ra045",
    "clues": [
      "board",
      "hole",
      "chain"
    ],
    "answer": "key",
    "compounds": [
      "keyboard",
      "keyhole",
      "keychain"
    ],
    "tier": 1
  },
  {
    "id": "ra046",
    "clues": [
      "box",
      "man",
      "chain"
    ],
    "answer": "mail",
    "compounds": [
      "mailbox",
      "mailman",
      "chain mail"
    ],
    "tier": 1
  },
  {
    "id": "ra047",
    "clues": [
      "fire",
      "ground",
      "site"
    ],
    "answer": "camp",
    "compounds": [
      "campfire",
      "campground",
      "campsite"
    ],
    "tier": 1
  },
  {
    "id": "ra048",
    "clues": [
      "bus",
      "yard",
      "high"
    ],
    "answer": "school",
    "compounds": [
      "school bus",
      "schoolyard",
      "high school"
    ],
    "tier": 1
  },
  {
    "id": "ra049",
    "clues": [
      "work",
      "sick",
      "run"
    ],
    "answer": "home",
    "compounds": [
      "homework",
      "homesick",
      "home run"
    ],
    "tier": 1
  },
  {
    "id": "ra050",
    "clues": [
      "boat",
      "guest",
      "green"
    ],
    "answer": "house",
    "compounds": [
      "houseboat",
      "guesthouse",
      "greenhouse"
    ],
    "tier": 1
  },
  {
    "id": "ra051",
    "clues": [
      "walk",
      "kick",
      "burn"
    ],
    "answer": "side",
    "compounds": [
      "sidewalk",
      "sidekick",
      "sideburn"
    ],
    "tier": 1
  },
  {
    "id": "ra052",
    "clues": [
      "shop",
      "out",
      "bench"
    ],
    "answer": "work",
    "compounds": [
      "workshop",
      "workout",
      "workbench"
    ],
    "tier": 1
  },
  {
    "id": "ra053",
    "clues": [
      "ground",
      "list",
      "fair"
    ],
    "answer": "play",
    "compounds": [
      "playground",
      "playlist",
      "fair play"
    ],
    "tier": 1
  },
  {
    "id": "ra054",
    "clues": [
      "mill",
      "shield",
      "chime"
    ],
    "answer": "wind",
    "compounds": [
      "windmill",
      "windshield",
      "wind chime"
    ],
    "tier": 1
  },
  {
    "id": "ra055",
    "clues": [
      "storm",
      "nine",
      "thunder"
    ],
    "answer": "cloud",
    "compounds": [
      "storm cloud",
      "cloud nine",
      "thundercloud"
    ],
    "tier": 1
  },
  {
    "id": "ra056",
    "clues": [
      "quake",
      "worm",
      "mother"
    ],
    "answer": "earth",
    "compounds": [
      "earthquake",
      "earthworm",
      "mother earth"
    ],
    "tier": 1
  },
  {
    "id": "ra057",
    "clues": [
      "shell",
      "cracker",
      "pea"
    ],
    "answer": "nut",
    "compounds": [
      "nutshell",
      "nutcracker",
      "peanut"
    ],
    "tier": 1
  },
  {
    "id": "ra058",
    "clues": [
      "shell",
      "plant",
      "nog"
    ],
    "answer": "egg",
    "compounds": [
      "eggshell",
      "eggplant",
      "eggnog"
    ],
    "tier": 1
  },
  {
    "id": "ra059",
    "clues": [
      "walk",
      "fruit",
      "wedding"
    ],
    "answer": "cake",
    "compounds": [
      "cakewalk",
      "fruitcake",
      "wedding cake"
    ],
    "tier": 1
  },
  {
    "id": "ra060",
    "clues": [
      "lace",
      "horn",
      "box"
    ],
    "answer": "shoe",
    "compounds": [
      "shoelace",
      "shoehorn",
      "shoebox"
    ],
    "tier": 1
  },
  {
    "id": "ra061",
    "clues": [
      "mail",
      "smith",
      "berry"
    ],
    "answer": "black",
    "compounds": [
      "blackmail",
      "blacksmith",
      "blackberry"
    ],
    "tier": 2
  },
  {
    "id": "ra062",
    "clues": [
      "print",
      "jay",
      "collar"
    ],
    "answer": "blue",
    "compounds": [
      "blueprint",
      "blue jay",
      "blue collar"
    ],
    "tier": 2
  },
  {
    "id": "ra063",
    "clues": [
      "carpet",
      "tape",
      "herring"
    ],
    "answer": "red",
    "compounds": [
      "red carpet",
      "red tape",
      "red herring"
    ],
    "tier": 2
  },
  {
    "id": "ra064",
    "clues": [
      "thumb",
      "light",
      "card"
    ],
    "answer": "green",
    "compounds": [
      "green thumb",
      "green light",
      "green card"
    ],
    "tier": 2
  },
  {
    "id": "ra065",
    "clues": [
      "noise",
      "lie",
      "elephant"
    ],
    "answer": "white",
    "compounds": [
      "white noise",
      "white lie",
      "white elephant"
    ],
    "tier": 2
  },
  {
    "id": "ra066",
    "clues": [
      "lining",
      "ware",
      "screen"
    ],
    "answer": "silver",
    "compounds": [
      "silver lining",
      "silverware",
      "silver screen"
    ],
    "tier": 2
  },
  {
    "id": "ra067",
    "clues": [
      "heart",
      "tooth",
      "bitter"
    ],
    "answer": "sweet",
    "compounds": [
      "sweetheart",
      "sweet tooth",
      "bittersweet"
    ],
    "tier": 2
  },
  {
    "id": "ra068",
    "clues": [
      "bag",
      "sugar",
      "hash"
    ],
    "answer": "brown",
    "compounds": [
      "brown bag",
      "brown sugar",
      "hash brown"
    ],
    "tier": 2
  },
  {
    "id": "ra069",
    "clues": [
      "turkey",
      "shoulder",
      "war"
    ],
    "answer": "cold",
    "compounds": [
      "cold turkey",
      "cold shoulder",
      "cold war"
    ],
    "tier": 2
  },
  {
    "id": "ra070",
    "clues": [
      "shot",
      "spring",
      "tub"
    ],
    "answer": "hot",
    "compounds": [
      "hotshot",
      "hot spring",
      "hot tub"
    ],
    "tier": 2
  },
  {
    "id": "ra071",
    "clues": [
      "date",
      "spot",
      "fold"
    ],
    "answer": "blind",
    "compounds": [
      "blind date",
      "blind spot",
      "blindfold"
    ],
    "tier": 2
  },
  {
    "id": "ra072",
    "clues": [
      "line",
      "lock",
      "end"
    ],
    "answer": "dead",
    "compounds": [
      "deadline",
      "deadlock",
      "dead end"
    ],
    "tier": 2
  },
  {
    "id": "ra073",
    "clues": [
      "noon",
      "chair",
      "way"
    ],
    "answer": "high",
    "compounds": [
      "high noon",
      "high chair",
      "highway"
    ],
    "tier": 2
  },
  {
    "id": "ra074",
    "clues": [
      "key",
      "tide",
      "blow"
    ],
    "answer": "low",
    "compounds": [
      "low-key",
      "low tide",
      "low blow"
    ],
    "tier": 2
  },
  {
    "id": "ra075",
    "clues": [
      "cut",
      "bread",
      "circuit"
    ],
    "answer": "short",
    "compounds": [
      "shortcut",
      "shortbread",
      "short circuit"
    ],
    "tier": 2
  },
  {
    "id": "ra076",
    "clues": [
      "shot",
      "horn",
      "life"
    ],
    "answer": "long",
    "compounds": [
      "long shot",
      "longhorn",
      "lifelong"
    ],
    "tier": 2
  },
  {
    "id": "ra077",
    "clues": [
      "cross",
      "dutch",
      "take"
    ],
    "answer": "double",
    "compounds": [
      "double-cross",
      "double dutch",
      "double take"
    ],
    "tier": 2
  },
  {
    "id": "ra078",
    "clues": [
      "baked",
      "sister",
      "time"
    ],
    "answer": "half",
    "compounds": [
      "half-baked",
      "half-sister",
      "halftime"
    ],
    "tier": 2
  },
  {
    "id": "ra079",
    "clues": [
      "moon",
      "throttle",
      "house"
    ],
    "answer": "full",
    "compounds": [
      "full moon",
      "full throttle",
      "full house"
    ],
    "tier": 2
  },
  {
    "id": "ra080",
    "clues": [
      "lance",
      "fall",
      "way"
    ],
    "answer": "free",
    "compounds": [
      "freelance",
      "free fall",
      "freeway"
    ],
    "tier": 2
  },
  {
    "id": "ra081",
    "clues": [
      "punch",
      "clothes",
      "bottom"
    ],
    "answer": "line",
    "compounds": [
      "punchline",
      "clothesline",
      "bottom line"
    ],
    "tier": 2
  },
  {
    "id": "ra082",
    "clues": [
      "boxing",
      "leader",
      "mood"
    ],
    "answer": "ring",
    "compounds": [
      "boxing ring",
      "ringleader",
      "mood ring"
    ],
    "tier": 2
  },
  {
    "id": "ra083",
    "clues": [
      "office",
      "soap",
      "music"
    ],
    "answer": "box",
    "compounds": [
      "box office",
      "soapbox",
      "music box"
    ],
    "tier": 2
  },
  {
    "id": "ra084",
    "clues": [
      "walk",
      "chalk",
      "dart"
    ],
    "answer": "board",
    "compounds": [
      "boardwalk",
      "chalkboard",
      "dartboard"
    ],
    "tier": 2
  },
  {
    "id": "ra085",
    "clues": [
      "crystal",
      "gum",
      "room"
    ],
    "answer": "ball",
    "compounds": [
      "crystal ball",
      "gumball",
      "ballroom"
    ],
    "tier": 2
  },
  {
    "id": "ra086",
    "clues": [
      "handle",
      "crow",
      "code"
    ],
    "answer": "bar",
    "compounds": [
      "handlebar",
      "crowbar",
      "barcode"
    ],
    "tier": 2
  },
  {
    "id": "ra087",
    "clues": [
      "cow",
      "hop",
      "pepper"
    ],
    "answer": "bell",
    "compounds": [
      "cowbell",
      "bellhop",
      "bell pepper"
    ],
    "tier": 2
  },
  {
    "id": "ra088",
    "clues": [
      "rubber",
      "wagon",
      "stand"
    ],
    "answer": "band",
    "compounds": [
      "rubber band",
      "bandwagon",
      "bandstand"
    ],
    "tier": 2
  },
  {
    "id": "ra089",
    "clues": [
      "wild",
      "post",
      "report"
    ],
    "answer": "card",
    "compounds": [
      "wild card",
      "postcard",
      "report card"
    ],
    "tier": 2
  },
  {
    "id": "ra090",
    "clues": [
      "over",
      "sugar",
      "trench"
    ],
    "answer": "coat",
    "compounds": [
      "overcoat",
      "sugarcoat",
      "trench coat"
    ],
    "tier": 2
  },
  {
    "id": "ra091",
    "clues": [
      "top",
      "trick",
      "straw"
    ],
    "answer": "hat",
    "compounds": [
      "top hat",
      "hat trick",
      "straw hat"
    ],
    "tier": 2
  },
  {
    "id": "ra092",
    "clues": [
      "seat",
      "buckle",
      "conveyor"
    ],
    "answer": "belt",
    "compounds": [
      "seat belt",
      "belt buckle",
      "conveyor belt"
    ],
    "tier": 2
  },
  {
    "id": "ra093",
    "clues": [
      "bow",
      "breaker",
      "dye"
    ],
    "answer": "tie",
    "compounds": [
      "bow tie",
      "tiebreaker",
      "tie-dye"
    ],
    "tier": 2
  },
  {
    "id": "ra094",
    "clues": [
      "bean",
      "pipe",
      "sleeping"
    ],
    "answer": "bag",
    "compounds": [
      "beanbag",
      "bagpipe",
      "sleeping bag"
    ],
    "tier": 2
  },
  {
    "id": "ra095",
    "clues": [
      "arm",
      "lift",
      "wheel"
    ],
    "answer": "chair",
    "compounds": [
      "armchair",
      "chairlift",
      "wheelchair"
    ],
    "tier": 2
  },
  {
    "id": "ra096",
    "clues": [
      "tennis",
      "spoon",
      "cloth"
    ],
    "answer": "table",
    "compounds": [
      "table tennis",
      "tablespoon",
      "tablecloth"
    ],
    "tier": 2
  },
  {
    "id": "ra097",
    "clues": [
      "elbow",
      "mate",
      "service"
    ],
    "answer": "room",
    "compounds": [
      "elbow room",
      "roommate",
      "room service"
    ],
    "tier": 2
  },
  {
    "id": "ra098",
    "clues": [
      "paper",
      "flower",
      "stone"
    ],
    "answer": "wall",
    "compounds": [
      "wallpaper",
      "wallflower",
      "stonewall"
    ],
    "tier": 2
  },
  {
    "id": "ra099",
    "clues": [
      "seat",
      "sill",
      "bay"
    ],
    "answer": "window",
    "compounds": [
      "window seat",
      "windowsill",
      "bay window"
    ],
    "tier": 2
  },
  {
    "id": "ra100",
    "clues": [
      "dance",
      "plan",
      "ground"
    ],
    "answer": "floor",
    "compounds": [
      "dance floor",
      "floor plan",
      "ground floor"
    ],
    "tier": 2
  },
  {
    "id": "ra101",
    "clues": [
      "draw",
      "covered",
      "toll"
    ],
    "answer": "bridge",
    "compounds": [
      "drawbridge",
      "covered bridge",
      "toll bridge"
    ],
    "tier": 2
  },
  {
    "id": "ra102",
    "clues": [
      "rail",
      "block",
      "trip"
    ],
    "answer": "road",
    "compounds": [
      "railroad",
      "roadblock",
      "road trip"
    ],
    "tier": 2
  },
  {
    "id": "ra103",
    "clues": [
      "smart",
      "sweeper",
      "side"
    ],
    "answer": "street",
    "compounds": [
      "street-smart",
      "street sweeper",
      "side street"
    ],
    "tier": 2
  },
  {
    "id": "ra104",
    "clues": [
      "run",
      "hall",
      "one"
    ],
    "answer": "way",
    "compounds": [
      "runway",
      "hallway",
      "one-way"
    ],
    "tier": 2
  },
  {
    "id": "ra105",
    "clues": [
      "cable",
      "pool",
      "box"
    ],
    "answer": "car",
    "compounds": [
      "cable car",
      "carpool",
      "boxcar"
    ],
    "tier": 2
  },
  {
    "id": "ra106",
    "clues": [
      "tug",
      "gravy",
      "row"
    ],
    "answer": "boat",
    "compounds": [
      "tugboat",
      "gravy boat",
      "rowboat"
    ],
    "tier": 2
  },
  {
    "id": "ra107",
    "clues": [
      "wreck",
      "rocket",
      "cruise"
    ],
    "answer": "ship",
    "compounds": [
      "shipwreck",
      "rocket ship",
      "cruise ship"
    ],
    "tier": 2
  },
  {
    "id": "ra108",
    "clues": [
      "freight",
      "station",
      "bullet"
    ],
    "answer": "train",
    "compounds": [
      "freight train",
      "train station",
      "bullet train"
    ],
    "tier": 2
  },
  {
    "id": "ra109",
    "clues": [
      "paper",
      "cargo",
      "ticket"
    ],
    "answer": "plane",
    "compounds": [
      "paper plane",
      "cargo plane",
      "plane ticket"
    ],
    "tier": 2
  },
  {
    "id": "ra110",
    "clues": [
      "pin",
      "barrow",
      "steering"
    ],
    "answer": "wheel",
    "compounds": [
      "pinwheel",
      "wheelbarrow",
      "steering wheel"
    ],
    "tier": 2
  },
  {
    "id": "ra111",
    "clues": [
      "food",
      "reaction",
      "saw"
    ],
    "answer": "chain",
    "compounds": [
      "food chain",
      "chain reaction",
      "chainsaw"
    ],
    "tier": 2
  },
  {
    "id": "ra112",
    "clues": [
      "pad",
      "jaw",
      "smith"
    ],
    "answer": "lock",
    "compounds": [
      "padlock",
      "lockjaw",
      "locksmith"
    ],
    "tier": 2
  },
  {
    "id": "ra113",
    "clues": [
      "alarm",
      "work",
      "grandfather"
    ],
    "answer": "clock",
    "compounds": [
      "alarm clock",
      "clockwork",
      "grandfather clock"
    ],
    "tier": 2
  },
  {
    "id": "ra114",
    "clues": [
      "hour",
      "stained",
      "magnifying"
    ],
    "answer": "glass",
    "compounds": [
      "hourglass",
      "stained glass",
      "magnifying glass"
    ],
    "tier": 2
  },
  {
    "id": "ra115",
    "clues": [
      "pocket",
      "rearview",
      "image"
    ],
    "answer": "mirror",
    "compounds": [
      "pocket mirror",
      "rearview mirror",
      "mirror image"
    ],
    "tier": 2
  },
  {
    "id": "ra116",
    "clues": [
      "flash",
      "house",
      "weight"
    ],
    "answer": "light",
    "compounds": [
      "flashlight",
      "lighthouse",
      "lightweight"
    ],
    "tier": 2
  },
  {
    "id": "ra117",
    "clues": [
      "lamp",
      "tree",
      "night"
    ],
    "answer": "shade",
    "compounds": [
      "lampshade",
      "shade tree",
      "nightshade"
    ],
    "tier": 2
  },
  {
    "id": "ra118",
    "clues": [
      "horse",
      "room",
      "chocolate"
    ],
    "answer": "dark",
    "compounds": [
      "dark horse",
      "darkroom",
      "dark chocolate"
    ],
    "tier": 2
  },
  {
    "id": "ra119",
    "clues": [
      "side",
      "spot",
      "idea"
    ],
    "answer": "bright",
    "compounds": [
      "bright side",
      "bright spot",
      "bright idea"
    ],
    "tier": 2
  },
  {
    "id": "ra120",
    "clues": [
      "freeze",
      "dish",
      "end"
    ],
    "answer": "deep",
    "compounds": [
      "deep freeze",
      "deep dish",
      "deep end"
    ],
    "tier": 2
  },
  {
    "id": "ra121",
    "clues": [
      "mile",
      "cold",
      "stepping"
    ],
    "answer": "stone",
    "compounds": [
      "milestone",
      "stone-cold",
      "stepping stone"
    ],
    "tier": 2
  },
  {
    "id": "ra122",
    "clues": [
      "solid",
      "bottom",
      "climbing"
    ],
    "answer": "rock",
    "compounds": [
      "rock-solid",
      "rock bottom",
      "rock climbing"
    ],
    "tier": 2
  },
  {
    "id": "ra123",
    "clues": [
      "cast",
      "curtain",
      "waffle"
    ],
    "answer": "iron",
    "compounds": [
      "cast iron",
      "iron curtain",
      "waffle iron"
    ],
    "tier": 2
  },
  {
    "id": "ra124",
    "clues": [
      "wool",
      "stainless",
      "mill"
    ],
    "answer": "steel",
    "compounds": [
      "steel wool",
      "stainless steel",
      "steel mill"
    ],
    "tier": 2
  },
  {
    "id": "ra125",
    "clues": [
      "drift",
      "pecker",
      "chuck"
    ],
    "answer": "wood",
    "compounds": [
      "driftwood",
      "woodpecker",
      "woodchuck"
    ],
    "tier": 2
  },
  {
    "id": "ra126",
    "clues": [
      "tissue",
      "weight",
      "trail"
    ],
    "answer": "paper",
    "compounds": [
      "tissue paper",
      "paperweight",
      "paper trail"
    ],
    "tier": 2
  },
  {
    "id": "ra127",
    "clues": [
      "squid",
      "well",
      "invisible"
    ],
    "answer": "ink",
    "compounds": [
      "squid ink",
      "inkwell",
      "invisible ink"
    ],
    "tier": 2
  },
  {
    "id": "ra128",
    "clues": [
      "fountain",
      "pal",
      "pig"
    ],
    "answer": "pen",
    "compounds": [
      "fountain pen",
      "pen pal",
      "pigpen"
    ],
    "tier": 2
  },
  {
    "id": "ra129",
    "clues": [
      "rubber",
      "postage",
      "food"
    ],
    "answer": "stamp",
    "compounds": [
      "rubber stamp",
      "postage stamp",
      "food stamp"
    ],
    "tier": 2
  },
  {
    "id": "ra130",
    "clues": [
      "cover",
      "love",
      "head"
    ],
    "answer": "letter",
    "compounds": [
      "cover letter",
      "love letter",
      "letterhead"
    ],
    "tier": 2
  },
  {
    "id": "ra131",
    "clues": [
      "cross",
      "play",
      "buzz"
    ],
    "answer": "word",
    "compounds": [
      "crossword",
      "wordplay",
      "buzzword"
    ],
    "tier": 2
  },
  {
    "id": "ra132",
    "clues": [
      "nick",
      "brand",
      "drop"
    ],
    "answer": "name",
    "compounds": [
      "nickname",
      "brand name",
      "name-drop"
    ],
    "tier": 2
  },
  {
    "id": "ra133",
    "clues": [
      "neon",
      "stop",
      "language"
    ],
    "answer": "sign",
    "compounds": [
      "neon sign",
      "stop sign",
      "sign language"
    ],
    "tier": 2
  },
  {
    "id": "ra134",
    "clues": [
      "question",
      "check",
      "trade"
    ],
    "answer": "mark",
    "compounds": [
      "question mark",
      "checkmark",
      "trademark"
    ],
    "tier": 2
  },
  {
    "id": "ra135",
    "clues": [
      "melting",
      "ball",
      "blank"
    ],
    "answer": "point",
    "compounds": [
      "melting point",
      "ballpoint",
      "point-blank"
    ],
    "tier": 2
  },
  {
    "id": "ra136",
    "clues": [
      "parking",
      "light",
      "sweet"
    ],
    "answer": "spot",
    "compounds": [
      "parking spot",
      "spotlight",
      "sweet spot"
    ],
    "tier": 2
  },
  {
    "id": "ra137",
    "clues": [
      "back",
      "tear",
      "lemon"
    ],
    "answer": "drop",
    "compounds": [
      "backdrop",
      "teardrop",
      "lemon drop"
    ],
    "tier": 2
  },
  {
    "id": "ra138",
    "clues": [
      "night",
      "land",
      "out"
    ],
    "answer": "fall",
    "compounds": [
      "nightfall",
      "landfall",
      "fallout"
    ],
    "tier": 2
  },
  {
    "id": "ra139",
    "clues": [
      "box",
      "break",
      "roll"
    ],
    "answer": "spring",
    "compounds": [
      "box spring",
      "spring break",
      "spring roll"
    ],
    "tier": 2
  },
  {
    "id": "ra140",
    "clues": [
      "heat",
      "tidal",
      "length"
    ],
    "answer": "wave",
    "compounds": [
      "heat wave",
      "tidal wave",
      "wavelength"
    ],
    "tier": 2
  },
  {
    "id": "ra141",
    "clues": [
      "brain",
      "hail",
      "drain"
    ],
    "answer": "storm",
    "compounds": [
      "brainstorm",
      "hailstorm",
      "storm drain"
    ],
    "tier": 2
  },
  {
    "id": "ra142",
    "clues": [
      "brain",
      "frame",
      "dry"
    ],
    "answer": "freeze",
    "compounds": [
      "brain freeze",
      "freeze-frame",
      "freeze-dry"
    ],
    "tier": 2
  },
  {
    "id": "ra143",
    "clues": [
      "engine",
      "roller",
      "boat"
    ],
    "answer": "steam",
    "compounds": [
      "steam engine",
      "steamroller",
      "steamboat"
    ],
    "tier": 2
  },
  {
    "id": "ra144",
    "clues": [
      "screen",
      "stack",
      "liquid"
    ],
    "answer": "smoke",
    "compounds": [
      "smoke screen",
      "smokestack",
      "liquid smoke"
    ],
    "tier": 2
  },
  {
    "id": "ra145",
    "clues": [
      "saw",
      "bunny",
      "bowl"
    ],
    "answer": "dust",
    "compounds": [
      "sawdust",
      "dust bunny",
      "dust bowl"
    ],
    "tier": 2
  },
  {
    "id": "ra146",
    "clues": [
      "shaker",
      "rock",
      "lick"
    ],
    "answer": "salt",
    "compounds": [
      "salt shaker",
      "rock salt",
      "salt lick"
    ],
    "tier": 2
  },
  {
    "id": "ra147",
    "clues": [
      "cube",
      "plum",
      "cane"
    ],
    "answer": "sugar",
    "compounds": [
      "sugar cube",
      "sugarplum",
      "sugarcane"
    ],
    "tier": 2
  },
  {
    "id": "ra148",
    "clues": [
      "whipped",
      "cheese",
      "puff"
    ],
    "answer": "cream",
    "compounds": [
      "whipped cream",
      "cream cheese",
      "cream puff"
    ],
    "tier": 2
  },
  {
    "id": "ra149",
    "clues": [
      "ginger",
      "crumb",
      "winner"
    ],
    "answer": "bread",
    "compounds": [
      "gingerbread",
      "breadcrumb",
      "breadwinner"
    ],
    "tier": 2
  },
  {
    "id": "ra150",
    "clues": [
      "crust",
      "chart",
      "mud"
    ],
    "answer": "pie",
    "compounds": [
      "pie crust",
      "pie chart",
      "mud pie"
    ],
    "tier": 2
  },
  {
    "id": "ra151",
    "clues": [
      "alphabet",
      "kitchen",
      "bowl"
    ],
    "answer": "soup",
    "compounds": [
      "alphabet soup",
      "soup kitchen",
      "soup bowl"
    ],
    "tier": 2
  },
  {
    "id": "ra152",
    "clues": [
      "hot",
      "soy",
      "pan"
    ],
    "answer": "sauce",
    "compounds": [
      "hot sauce",
      "soy sauce",
      "saucepan"
    ],
    "tier": 2
  },
  {
    "id": "ra153",
    "clues": [
      "jelly",
      "stalk",
      "counter"
    ],
    "answer": "bean",
    "compounds": [
      "jelly bean",
      "beanstalk",
      "bean counter"
    ],
    "tier": 2
  },
  {
    "id": "ra154",
    "clues": [
      "cob",
      "field",
      "candy"
    ],
    "answer": "corn",
    "compounds": [
      "corncob",
      "cornfield",
      "candy corn"
    ],
    "tier": 2
  },
  {
    "id": "ra155",
    "clues": [
      "blue",
      "straw",
      "elder"
    ],
    "answer": "berry",
    "compounds": [
      "blueberry",
      "strawberry",
      "elderberry"
    ],
    "tier": 2
  },
  {
    "id": "ra156",
    "clues": [
      "passion",
      "fly",
      "punch"
    ],
    "answer": "fruit",
    "compounds": [
      "passion fruit",
      "fruit fly",
      "fruit punch"
    ],
    "tier": 2
  },
  {
    "id": "ra157",
    "clues": [
      "traffic",
      "session",
      "packed"
    ],
    "answer": "jam",
    "compounds": [
      "traffic jam",
      "jam session",
      "jam-packed"
    ],
    "tier": 2
  },
  {
    "id": "ra158",
    "clues": [
      "drum",
      "call",
      "jelly"
    ],
    "answer": "roll",
    "compounds": [
      "drumroll",
      "roll call",
      "jelly roll"
    ],
    "tier": 2
  },
  {
    "id": "ra159",
    "clues": [
      "potato",
      "poker",
      "blue"
    ],
    "answer": "chip",
    "compounds": [
      "potato chip",
      "poker chip",
      "blue chip"
    ],
    "tier": 2
  },
  {
    "id": "ra160",
    "clues": [
      "flower",
      "luck",
      "melting"
    ],
    "answer": "pot",
    "compounds": [
      "flowerpot",
      "potluck",
      "melting pot"
    ],
    "tier": 2
  },
  {
    "id": "ra161",
    "clues": [
      "fog",
      "bull",
      "car"
    ],
    "answer": "horn",
    "compounds": [
      "foghorn",
      "bullhorn",
      "car horn"
    ],
    "tier": 2
  },
  {
    "id": "ra162",
    "clues": [
      "organ",
      "dream",
      "drain"
    ],
    "answer": "pipe",
    "compounds": [
      "pipe organ",
      "pipe dream",
      "drainpipe"
    ],
    "tier": 2
  },
  {
    "id": "ra163",
    "clues": [
      "barbed",
      "live",
      "hay"
    ],
    "answer": "wire",
    "compounds": [
      "barbed wire",
      "live wire",
      "haywire"
    ],
    "tier": 2
  },
  {
    "id": "ra164",
    "clues": [
      "spinal",
      "vocal",
      "bungee"
    ],
    "answer": "cord",
    "compounds": [
      "spinal cord",
      "vocal cord",
      "bungee cord"
    ],
    "tier": 2
  },
  {
    "id": "ra165",
    "clues": [
      "bowling",
      "safety",
      "rolling"
    ],
    "answer": "pin",
    "compounds": [
      "bowling pin",
      "safety pin",
      "rolling pin"
    ],
    "tier": 2
  },
  {
    "id": "ra166",
    "clues": [
      "hang",
      "polish",
      "biting"
    ],
    "answer": "nail",
    "compounds": [
      "hangnail",
      "nail polish",
      "nail-biting"
    ],
    "tier": 2
  },
  {
    "id": "ra167",
    "clues": [
      "sledge",
      "claw",
      "jack"
    ],
    "answer": "hammer",
    "compounds": [
      "sledgehammer",
      "claw hammer",
      "jackhammer"
    ],
    "tier": 2
  },
  {
    "id": "ra168",
    "clues": [
      "hack",
      "see",
      "horse"
    ],
    "answer": "saw",
    "compounds": [
      "hacksaw",
      "seesaw",
      "sawhorse"
    ],
    "tier": 2
  },
  {
    "id": "ra169",
    "clues": [
      "butter",
      "pocket",
      "steak"
    ],
    "answer": "knife",
    "compounds": [
      "butter knife",
      "pocketknife",
      "steak knife"
    ],
    "tier": 2
  },
  {
    "id": "ra170",
    "clues": [
      "razor",
      "switch",
      "shoulder"
    ],
    "answer": "blade",
    "compounds": [
      "razor blade",
      "switchblade",
      "shoulder blade"
    ],
    "tier": 2
  },
  {
    "id": "ra171",
    "clues": [
      "step",
      "rope",
      "corporate"
    ],
    "answer": "ladder",
    "compounds": [
      "stepladder",
      "rope ladder",
      "corporate ladder"
    ],
    "tier": 2
  },
  {
    "id": "ra172",
    "clues": [
      "drum",
      "chop",
      "shift"
    ],
    "answer": "stick",
    "compounds": [
      "drumstick",
      "chopstick",
      "stick shift"
    ],
    "tier": 2
  },
  {
    "id": "ra173",
    "clues": [
      "golf",
      "sandwich",
      "book"
    ],
    "answer": "club",
    "compounds": [
      "golf club",
      "club sandwich",
      "book club"
    ],
    "tier": 2
  },
  {
    "id": "ra174",
    "clues": [
      "food",
      "martial",
      "yard"
    ],
    "answer": "court",
    "compounds": [
      "food court",
      "court-martial",
      "courtyard"
    ],
    "tier": 2
  },
  {
    "id": "ra175",
    "clues": [
      "mine",
      "trip",
      "magnetic"
    ],
    "answer": "field",
    "compounds": [
      "minefield",
      "field trip",
      "magnetic field"
    ],
    "tier": 2
  },
  {
    "id": "ra176",
    "clues": [
      "common",
      "hog",
      "battle"
    ],
    "answer": "ground",
    "compounds": [
      "common ground",
      "groundhog",
      "battleground"
    ],
    "tier": 2
  },
  {
    "id": "ra177",
    "clues": [
      "wonder",
      "lord",
      "slide"
    ],
    "answer": "land",
    "compounds": [
      "wonderland",
      "landlord",
      "landslide"
    ],
    "tier": 2
  },
  {
    "id": "ra178",
    "clues": [
      "theme",
      "bench",
      "trailer"
    ],
    "answer": "park",
    "compounds": [
      "theme park",
      "park bench",
      "trailer park"
    ],
    "tier": 2
  },
  {
    "id": "ra179",
    "clues": [
      "swimming",
      "gene",
      "table"
    ],
    "answer": "pool",
    "compounds": [
      "swimming pool",
      "gene pool",
      "pool table"
    ],
    "tier": 2
  },
  {
    "id": "ra180",
    "clues": [
      "piggy",
      "river",
      "blood"
    ],
    "answer": "bank",
    "compounds": [
      "piggy bank",
      "riverbank",
      "blood bank"
    ],
    "tier": 2
  },
  {
    "id": "ra181",
    "clues": [
      "fish",
      "dust",
      "struck"
    ],
    "answer": "star",
    "compounds": [
      "starfish",
      "stardust",
      "starstruck"
    ],
    "tier": 1
  },
  {
    "id": "ra182",
    "clues": [
      "cube",
      "berg",
      "skate"
    ],
    "answer": "ice",
    "compounds": [
      "ice cube",
      "iceberg",
      "ice skate"
    ],
    "tier": 1
  },
  {
    "id": "ra183",
    "clues": [
      "pot",
      "spoon",
      "bag"
    ],
    "answer": "tea",
    "compounds": [
      "teapot",
      "teaspoon",
      "tea bag"
    ],
    "tier": 1
  },
  {
    "id": "ra184",
    "clues": [
      "pie",
      "sauce",
      "orchard"
    ],
    "answer": "apple",
    "compounds": [
      "apple pie",
      "applesauce",
      "apple orchard"
    ],
    "tier": 1
  },
  {
    "id": "ra185",
    "clues": [
      "cake",
      "burger",
      "grater"
    ],
    "answer": "cheese",
    "compounds": [
      "cheesecake",
      "cheeseburger",
      "cheese grater"
    ],
    "tier": 1
  },
  {
    "id": "ra186",
    "clues": [
      "wave",
      "wash",
      "child"
    ],
    "answer": "brain",
    "compounds": [
      "brainwave",
      "brainwash",
      "brainchild"
    ],
    "tier": 1
  },
  {
    "id": "ra187",
    "clues": [
      "tub",
      "robe",
      "room"
    ],
    "answer": "bath",
    "compounds": [
      "bathtub",
      "bathrobe",
      "bathroom"
    ],
    "tier": 1
  },
  {
    "id": "ra188",
    "clues": [
      "room",
      "mate",
      "act"
    ],
    "answer": "class",
    "compounds": [
      "classroom",
      "classmate",
      "class act"
    ],
    "tier": 1
  },
  {
    "id": "ra189",
    "clues": [
      "guard",
      "boat",
      "style"
    ],
    "answer": "life",
    "compounds": [
      "lifeguard",
      "lifeboat",
      "lifestyle"
    ],
    "tier": 1
  },
  {
    "id": "ra190",
    "clues": [
      "ship",
      "suit",
      "bar"
    ],
    "answer": "space",
    "compounds": [
      "spaceship",
      "spacesuit",
      "spacebar"
    ],
    "tier": 1
  },
  {
    "id": "ra191",
    "clues": [
      "box",
      "break",
      "time"
    ],
    "answer": "lunch",
    "compounds": [
      "lunchbox",
      "lunch break",
      "lunchtime"
    ],
    "tier": 1
  },
  {
    "id": "ra192",
    "clues": [
      "board",
      "park",
      "roller"
    ],
    "answer": "skate",
    "compounds": [
      "skateboard",
      "skatepark",
      "roller skate"
    ],
    "tier": 1
  },
  {
    "id": "ra193",
    "clues": [
      "pit",
      "band",
      "rest"
    ],
    "answer": "arm",
    "compounds": [
      "armpit",
      "armband",
      "armrest"
    ],
    "tier": 1
  },
  {
    "id": "ra194",
    "clues": [
      "lace",
      "tie",
      "line"
    ],
    "answer": "neck",
    "compounds": [
      "necklace",
      "necktie",
      "neckline"
    ],
    "tier": 1
  },
  {
    "id": "ra195",
    "clues": [
      "bleed",
      "dive",
      "ring"
    ],
    "answer": "nose",
    "compounds": [
      "nosebleed",
      "nosedive",
      "nose ring"
    ],
    "tier": 1
  },
  {
    "id": "ra196",
    "clues": [
      "nail",
      "print",
      "tack"
    ],
    "answer": "thumb",
    "compounds": [
      "thumbnail",
      "thumbprint",
      "thumbtack"
    ],
    "tier": 1
  },
  {
    "id": "ra197",
    "clues": [
      "wash",
      "piece",
      "watering"
    ],
    "answer": "mouth",
    "compounds": [
      "mouthwash",
      "mouthpiece",
      "mouthwatering"
    ],
    "tier": 1
  },
  {
    "id": "ra198",
    "clues": [
      "box",
      "stick",
      "maker"
    ],
    "answer": "match",
    "compounds": [
      "matchbox",
      "matchstick",
      "matchmaker"
    ],
    "tier": 1
  },
  {
    "id": "ra199",
    "clues": [
      "ball",
      "camp",
      "board"
    ],
    "answer": "base",
    "compounds": [
      "baseball",
      "base camp",
      "baseboard"
    ],
    "tier": 1
  },
  {
    "id": "ra200",
    "clues": [
      "nut",
      "pod",
      "soup"
    ],
    "answer": "pea",
    "compounds": [
      "peanut",
      "pea pod",
      "pea soup"
    ],
    "tier": 1
  },
  {
    "id": "ra201",
    "clues": [
      "town",
      "writer",
      "pepper"
    ],
    "answer": "ghost",
    "compounds": [
      "ghost town",
      "ghostwriter",
      "ghost pepper"
    ],
    "tier": 2
  },
  {
    "id": "ra202",
    "clues": [
      "box",
      "puppet",
      "eye"
    ],
    "answer": "shadow",
    "compounds": [
      "shadowbox",
      "shadow puppet",
      "eyeshadow"
    ],
    "tier": 2
  },
  {
    "id": "ra203",
    "clues": [
      "loafer",
      "pincher",
      "lucky"
    ],
    "answer": "penny",
    "compounds": [
      "penny loafer",
      "penny-pincher",
      "lucky penny"
    ],
    "tier": 2
  },
  {
    "id": "ra204",
    "clues": [
      "ball",
      "clear",
      "ice"
    ],
    "answer": "crystal",
    "compounds": [
      "crystal ball",
      "crystal clear",
      "ice crystal"
    ],
    "tier": 2
  },
  {
    "id": "ra205",
    "clues": [
      "fright",
      "coach",
      "center"
    ],
    "answer": "stage",
    "compounds": [
      "stage fright",
      "stagecoach",
      "center stage"
    ],
    "tier": 2
  },
  {
    "id": "ra206",
    "clues": [
      "shot",
      "play",
      "sun"
    ],
    "answer": "screen",
    "compounds": [
      "screenshot",
      "screenplay",
      "sunscreen"
    ],
    "tier": 2
  },
  {
    "id": "ra207",
    "clues": [
      "picture",
      "time",
      "main"
    ],
    "answer": "frame",
    "compounds": [
      "picture frame",
      "time frame",
      "mainframe"
    ],
    "tier": 2
  },
  {
    "id": "ra208",
    "clues": [
      "story",
      "book",
      "under"
    ],
    "answer": "cover",
    "compounds": [
      "cover story",
      "book cover",
      "undercover"
    ],
    "tier": 2
  },
  {
    "id": "ra209",
    "clues": [
      "music",
      "cheat",
      "balance"
    ],
    "answer": "sheet",
    "compounds": [
      "sheet music",
      "cheat sheet",
      "balance sheet"
    ],
    "tier": 2
  },
  {
    "id": "ra210",
    "clues": [
      "front",
      "turner",
      "home"
    ],
    "answer": "page",
    "compounds": [
      "front page",
      "page-turner",
      "homepage"
    ],
    "tier": 2
  },
  {
    "id": "ra211",
    "clues": [
      "bedtime",
      "board",
      "short"
    ],
    "answer": "story",
    "compounds": [
      "bedtime story",
      "storyboard",
      "short story"
    ],
    "tier": 2
  },
  {
    "id": "ra212",
    "clues": [
      "sound",
      "fast",
      "record"
    ],
    "answer": "track",
    "compounds": [
      "soundtrack",
      "fast track",
      "track record"
    ],
    "tier": 2
  },
  {
    "id": "ra213",
    "clues": [
      "player",
      "broken",
      "world"
    ],
    "answer": "record",
    "compounds": [
      "record player",
      "broken record",
      "world record"
    ],
    "tier": 2
  },
  {
    "id": "ra214",
    "clues": [
      "duct",
      "measure",
      "red"
    ],
    "answer": "tape",
    "compounds": [
      "duct tape",
      "tape measure",
      "red tape"
    ],
    "tier": 2
  },
  {
    "id": "ra215",
    "clues": [
      "paper",
      "buzz",
      "clear"
    ],
    "answer": "cut",
    "compounds": [
      "paper cut",
      "buzz cut",
      "clear-cut"
    ],
    "tier": 2
  },
  {
    "id": "ra216",
    "clues": [
      "fast",
      "jail",
      "coffee"
    ],
    "answer": "break",
    "compounds": [
      "breakfast",
      "jailbreak",
      "coffee break"
    ],
    "tier": 2
  },
  {
    "id": "ra217",
    "clues": [
      "mug",
      "head",
      "moon"
    ],
    "answer": "shot",
    "compounds": [
      "mugshot",
      "headshot",
      "moonshot"
    ],
    "tier": 2
  },
  {
    "id": "ra218",
    "clues": [
      "word",
      "boarding",
      "free"
    ],
    "answer": "pass",
    "compounds": [
      "password",
      "boarding pass",
      "free pass"
    ],
    "tier": 2
  },
  {
    "id": "ra219",
    "clues": [
      "rain",
      "mate",
      "reality"
    ],
    "answer": "check",
    "compounds": [
      "rain check",
      "checkmate",
      "reality check"
    ],
    "tier": 2
  },
  {
    "id": "ra220",
    "clues": [
      "fork",
      "black",
      "perfect"
    ],
    "answer": "pitch",
    "compounds": [
      "pitchfork",
      "pitch-black",
      "pitch-perfect"
    ],
    "tier": 2
  },
  {
    "id": "ra221",
    "clues": [
      "door",
      "mouse",
      "tourist"
    ],
    "answer": "trap",
    "compounds": [
      "trapdoor",
      "mousetrap",
      "tourist trap"
    ],
    "tier": 2
  },
  {
    "id": "ra222",
    "clues": [
      "safety",
      "fish",
      "worth"
    ],
    "answer": "net",
    "compounds": [
      "safety net",
      "fishnet",
      "net worth"
    ],
    "tier": 2
  },
  {
    "id": "ra223",
    "clues": [
      "spider",
      "site",
      "dark"
    ],
    "answer": "web",
    "compounds": [
      "spiderweb",
      "website",
      "dark web"
    ],
    "tier": 2
  },
  {
    "id": "ra224",
    "clues": [
      "slip",
      "top",
      "hole"
    ],
    "answer": "knot",
    "compounds": [
      "slipknot",
      "topknot",
      "knothole"
    ],
    "tier": 2
  },
  {
    "id": "ra225",
    "clues": [
      "hole",
      "belt",
      "feedback"
    ],
    "answer": "loop",
    "compounds": [
      "loophole",
      "belt loop",
      "feedback loop"
    ],
    "tier": 2
  },
  {
    "id": "ra226",
    "clues": [
      "worm",
      "left",
      "coat"
    ],
    "answer": "hook",
    "compounds": [
      "hookworm",
      "left hook",
      "coat hook"
    ],
    "tier": 2
  },
  {
    "id": "ra227",
    "clues": [
      "egg",
      "sea",
      "shock"
    ],
    "answer": "shell",
    "compounds": [
      "eggshell",
      "seashell",
      "shell shock"
    ],
    "tier": 2
  },
  {
    "id": "ra228",
    "clues": [
      "fish",
      "gray",
      "pay"
    ],
    "answer": "scale",
    "compounds": [
      "fish scale",
      "grayscale",
      "pay scale"
    ],
    "tier": 2
  },
  {
    "id": "ra229",
    "clues": [
      "chicken",
      "span",
      "left"
    ],
    "answer": "wing",
    "compounds": [
      "chicken wing",
      "wingspan",
      "left wing"
    ],
    "tier": 2
  },
  {
    "id": "ra230",
    "clues": [
      "coat",
      "spin",
      "pony"
    ],
    "answer": "tail",
    "compounds": [
      "coattail",
      "tailspin",
      "ponytail"
    ],
    "tier": 2
  },
  {
    "id": "ra231",
    "clues": [
      "wish",
      "funny",
      "dry"
    ],
    "answer": "bone",
    "compounds": [
      "wishbone",
      "funny bone",
      "bone-dry"
    ],
    "tier": 2
  },
  {
    "id": "ra232",
    "clues": [
      "deep",
      "tight",
      "pig"
    ],
    "answer": "skin",
    "compounds": [
      "skin-deep",
      "skintight",
      "pigskin"
    ],
    "tier": 2
  },
  {
    "id": "ra233",
    "clues": [
      "hound",
      "bad",
      "stream"
    ],
    "answer": "blood",
    "compounds": [
      "bloodhound",
      "bad blood",
      "bloodstream"
    ],
    "tier": 2
  },
  {
    "id": "ra234",
    "clues": [
      "beer",
      "square",
      "canal"
    ],
    "answer": "root",
    "compounds": [
      "root beer",
      "square root",
      "root canal"
    ],
    "tier": 2
  },
  {
    "id": "ra235",
    "clues": [
      "bird",
      "money",
      "mustard"
    ],
    "answer": "seed",
    "compounds": [
      "birdseed",
      "seed money",
      "mustard seed"
    ],
    "tier": 2
  },
  {
    "id": "ra236",
    "clues": [
      "bay",
      "clover",
      "gold"
    ],
    "answer": "leaf",
    "compounds": [
      "bay leaf",
      "cloverleaf",
      "gold leaf"
    ],
    "tier": 2
  },
  {
    "id": "ra237",
    "clues": [
      "olive",
      "tree",
      "manager"
    ],
    "answer": "branch",
    "compounds": [
      "olive branch",
      "tree branch",
      "branch manager"
    ],
    "tier": 2
  },
  {
    "id": "ra238",
    "clues": [
      "main",
      "live",
      "jet"
    ],
    "answer": "stream",
    "compounds": [
      "mainstream",
      "livestream",
      "jet stream"
    ],
    "tier": 2
  },
  {
    "id": "ra239",
    "clues": [
      "high",
      "rip",
      "pool"
    ],
    "answer": "tide",
    "compounds": [
      "high tide",
      "riptide",
      "tide pool"
    ],
    "tier": 2
  },
  {
    "id": "ra240",
    "clues": [
      "pepper",
      "condition",
      "spear"
    ],
    "answer": "mint",
    "compounds": [
      "peppermint",
      "mint condition",
      "spearmint"
    ],
    "tier": 2
  }
];
