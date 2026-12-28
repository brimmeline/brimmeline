import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { percentile } from './probe';
import type { DrillSummary, Rng } from './types';

type Pair = readonly [clue: string, answer: string, distractor1: string, distractor2: string];
type Link = readonly [clues: string, answer: string, explanation: string];
type ChoiceLink = readonly [...Link, distractor1: string, distractor2: string];

const PAIRS: readonly Pair[] = [
  ['needle', 'thread', 'glass', 'rain'],
  ['lock', 'key', 'salt', 'feather'],
  ['bow', 'arrow', 'wheel', 'soap'],
  ['hammer', 'nail', 'ribbon', 'steam'],
  ['bread', 'butter', 'chalk', 'ink'],
  ['salt', 'pepper', 'velvet', 'wheel'],
  ['socks', 'shoes', 'leaves', 'tape'],
  ['toothbrush', 'toothpaste', 'rope', 'flour'],
  ['pen', 'paper', 'coal', 'sand'],
  ['fork', 'knife', 'cloud', 'brick'],
  ['pillow', 'blanket', 'ladder', 'cheese'],
  ['soap', 'water', 'coin', 'seed'],
  ['letter', 'envelope', 'kettle', 'shelf'],
  ['paint', 'brush', 'gravel', 'sugar'],
  ['table', 'chair', 'snow', 'yarn'],
  ['door', 'handle', 'lemon', 'honey'],
  ['shirt', 'buttons', 'dust', 'grapes'],
  ['drum', 'sticks', 'bottle', 'vinegar'],
  ['racket', 'ball', 'towel rail', 'wire'],
  ['screw', 'screwdriver', 'slipper', 'eraser'],
  ['comb', 'hair', 'stone', 'soup'],
  ['lamp', 'bulb', 'pencil', 'thread'],
  ['bicycle', 'pedals', 'straw', 'pastry'],
  ['cake', 'frosting', 'foil', 'glue'],
  ['glove', 'hand', 'sugar', 'twig'],
  ['book', 'pages', 'flour', 'rubber'],
  ['camera', 'lens', 'yarn', 'sandals'],
  ['curtain', 'rod', 'glove', 'pepper'],
  ['fish', 'water', 'nail', 'wax'],
  ['suitcase', 'luggage tag', 'garden hose', 'roof tile'],
  ['cup', 'saucer', 'hammer', 'ribbon'],
  ['mug', 'coffee', 'gravel', 'hinge'],
  ['tea', 'kettle', 'ladder', 'brick'],
  ['broom', 'dustpan', 'candle', 'buckle'],
  ['bucket', 'mop', 'wallet', 'chalk'],
  ['spoon', 'bowl', 'staple', 'rope'],
  ['pin', 'cushion', 'teapot', 'wrench'],
  ['bolt', 'nut', 'apple', 'scarf'],
  ['plug', 'socket', 'feather', 'grape'],
  ['stamp', 'postcard', 'skillet', 'curtain'],
  ['chalk', 'blackboard', 'blanket', 'kettle'],
  ['violin', 'bow', 'sponge', 'brick'],
  ['anchor', 'ship', 'pillow', 'lemon'],
  ['saddle', 'horse', 'zipper', 'soap'],
  ['collar', 'leash', 'plate', 'eraser'],
  ['oar', 'rowboat', 'toaster', 'button'],
  ['tent', 'sleeping bag', 'keyhole', 'teapot'],
  ['lantern', 'battery', 'butter', 'needle'],
  ['umbrella', 'rain', 'carpet', 'sugar'],
  ['sunscreen', 'beach', 'stapler', 'blanket'],
  ['helmets', 'bicycles', 'pancakes', 'curtains'],
  ['flour', 'yeast', 'mirror', 'wrench'],
  ['chips', 'salsa', 'paint', 'string'],
  ['peanut butter', 'jam', 'gravel', 'brass'],
  ['milk', 'cereal', 'leather', 'chalk'],
  ['bacon', 'eggs', 'ribbon', 'cement'],
  ['ice', 'lemonade', 'wool', 'scissors'],
  ['cheese', 'crackers', 'hinges', 'soap'],
  ['soup', 'ladle', 'pencil', 'pedal'],
  ['pasta', 'strainer', 'wallet', 'umbrella'],
  ['toast', 'toaster', 'wrench', 'gloves'],
  ['cork', 'bottle', 'shoe', 'envelope'],
  ['matches', 'candle', 'towel', 'shovel'],
  ['firewood', 'chimney', 'notebook', 'compass'],
  ['shovel', 'snow', 'ink', 'velvet'],
  ['rake', 'leaves', 'coffee', 'glass'],
  ['hose', 'garden', 'ribbon', 'violin'],
  ['watering can', 'plants', 'staples', 'slippers'],
  ['seed', 'soil', 'chrome', 'zipper'],
  ['hive', 'honey', 'concrete', 'lamp'],
  ['spider', 'web', 'kettle', 'shoe'],
  ['bird', 'nest', 'hammer', 'chalk'],
  ['squirrel', 'acorn', 'envelope', 'sponge'],
  ['clock', 'alarm', 'flour', 'brick'],
  ['calendar', 'dates', 'butter', 'wrench'],
  ['compass', 'map', 'towel', 'cookie'],
  ['passport', 'airport', 'skillet', 'candle'],
  ['ticket', 'train', 'pillow', 'sugar'],
  ['bookmark', 'chapter', 'shovel', 'kettle'],
  ['stapler', 'staples', 'grapes', 'wool'],
  ['ruler', 'centimetres', 'vinegar', 'blanket'],
  ['scissors', 'paper', 'butter', 'gravel'],
  ['glue', 'collage', 'coffee', 'helmet'],
  ['notebook', 'pencil', 'ladle', 'buckle'],
  ['eraser', 'pencil', 'teapot', 'hammer'],
  ['whiteboard', 'marker', 'scarf', 'anchor'],
  ['mirror', 'reflection', 'flour', 'pedal'],
  ['towel', 'shower', 'staple', 'acorn'],
  ['hanger', 'closet', 'soup', 'gravel'],
  ['wallet', 'cash', 'chalk', 'leaves'],
  ['belt', 'buckle', 'apple', 'feather'],
  ['glasses', 'case', 'butter', 'shovel'],
  ['watch', 'wrist', 'kettle', 'brick'],
  ['ring', 'finger', 'towel', 'soup'],
  ['scarf', 'winter', 'wrench', 'ink'],
  ['mittens', 'snow', 'coffee', 'hinge'],
  ['apron', 'kitchen', 'compass', 'anchor'],
  ['napkin', 'dinner', 'hammer', 'battery'],
  ['tray', 'cafeteria', 'ribbon', 'acorn'],
  ['coaster', 'mug', 'shovel', 'zipper'],
  ['thermometer', 'fever', 'violin', 'pillow'],
  ['bandage', 'scrape', 'kettle', 'chalk'],
  ['whistle', 'referee', 'butter', 'curtain'],
  ['baton', 'conductor', 'gravel', 'towel'],
  ['microphone', 'stage', 'flour', 'shovel'],
  ['spotlight', 'theatre', 'soap', 'acorn'],
  ['tripod', 'camera', 'sugar', 'blanket'],
  ['headset', 'music', 'brick', 'butter'],
  ['keyboard', 'monitor', 'ladle', 'scarf'],
  ['charger', 'phone', 'apple', 'feather'],
  ['router', 'wi-fi', 'candle', 'wrench'],
  ['mouse', 'cursor', 'soup', 'towel'],
  ['steering wheel', 'car', 'chalk', 'honey'],
  ['seatbelt', 'passenger', 'kettle', 'ribbon'],
  ['headlight', 'highway', 'flour', 'pillow'],
  ['brake', 'pedal', 'grape', 'envelope'],
  ['tire', 'pump', 'coffee', 'curtain'],
  ['gas', 'tank', 'wool', 'pencil'],
];

const LINKS: readonly ChoiceLink[] = [
  ['piano / lock', 'key', 'piano key · key to a lock', 'pedal', 'door'],
  ['tennis / fishing', 'net', 'tennis net · fishing net', 'racket', 'hook'],
  ['traffic / flashlight', 'light', 'traffic light · flashlight', 'lane', 'handle'],
  ['bird / airplane', 'wing', 'bird wing · airplane wing', 'beak', 'tire'],
  ['phone / theatre', 'screen', 'phone screen · theatre screen', 'stage', 'charger'],
  ['traffic / ice cream', 'cone', 'traffic cone · ice cream cone', 'lane', 'scoop'],
  ['guitar / kite', 'string', 'guitar string · kite string', 'fret', 'tail'],
  ['dining / multiplication', 'table', 'dining table · multiplication table', 'chair', 'fork'],
  ['shoelace / gift ribbon', 'bow', 'shoelace bow · gift bow', 'sole', 'box'],
  ['bed / notebook', 'sheet', 'bed sheet · sheet of paper', 'pillow', 'spiral'],
  ['car / tree', 'trunk', 'car trunk · tree trunk', 'wheel', 'leaf'],
  ['football / farm', 'field', 'football field · farm field', 'goal', 'barn'],
  ['arm / wall clock', 'hand', 'hand at the end of an arm · clock hand', 'elbow', 'chime'],
  ['ocean / sound', 'wave', 'ocean wave · sound wave', 'beach', 'speaker'],
  ['school / bicycle', 'bell', 'school bell · bicycle bell', 'desk', 'pedal'],
  ['glasses / picture', 'frame', 'glasses frame · picture frame', 'lens', 'paint'],
  ['train / shower', 'rail', 'train rail · shower rail', 'engine', 'towel'],
  ['tooth / plant', 'root', 'tooth root · plant root', 'gum', 'leaf'],
  ['rain / hiking', 'boot', 'rain boot · hiking boot', 'drop', 'summit'],
  ['zipper / comb', 'teeth', 'zipper teeth · comb teeth', 'slider', 'hair'],
  ['printing / bench', 'press', 'printing press · bench press', 'ink', 'seat'],
  ['stove / phone call', 'ring', 'stove ring · phone ring', 'pan', 'voice'],
  ['desk / lava', 'lamp', 'desk lamp · lava lamp', 'drawer', 'volcano'],
  ['compass / sewing machine', 'needle', 'compass needle · sewing machine needle', 'map', 'pedal'],
  ['bunk / flower', 'bed', 'bunk bed · flower bed', 'ladder', 'stem'],
  ['airplane / coin', 'tail', 'airplane tail · tails side of a coin', 'pilot', 'heads'],
  ['newspaper / book title', 'page', 'newspaper page · book title page', 'headline', 'cover'],
  ['river crossing / guitar', 'bridge', 'river bridge · guitar bridge', 'boat', 'fret'],
  ['clock / portrait', 'face', 'clock face · face in a portrait', 'alarm', 'brush'],
  ['tiger / zebra', 'stripes', 'tiger stripes · zebra stripes', 'claws', 'hooves'],
  ['oven / thermostat', 'temperature', 'oven temperature · thermostat setting', 'tray', 'battery'],
  ['book / backbone', 'spine', 'book spine · spinal column', 'page', 'rib'],
  ['front door / drawer', 'knob', 'doorknob · drawer knob', 'hinge', 'cutlery'],
  ['computer / window', 'screen', 'computer screen · window screen', 'keyboard', 'sill'],
  ['road / stop', 'sign', 'road sign · stop sign', 'asphalt', 'brake'],
  ['shoe / fish', 'sole', 'sole of a shoe · sole fish', 'heel', 'gills'],
  ['birthday / greeting', 'card', 'birthday card · greeting card', 'cake', 'hello'],
  ['rubber / marching', 'band', 'rubber band · marching band', 'eraser', 'parade'],
  ['swimming / car', 'pool', 'swimming pool · car pool', 'goggles', 'garage'],
  ['tea / flower', 'pot', 'teapot · flowerpot', 'cup', 'petal'],
  ['snow / foot', 'ball', 'snowball · football', 'flake', 'ankle'],
  ['rain / trench', 'coat', 'raincoat · trench coat', 'cloud', 'shovel'],
  ['egg / sea', 'shell', 'eggshell · seashell', 'yolk', 'tide'],
  ['honey / full', 'moon', 'honeymoon · full moon', 'bee', 'empty'],
  ['sun / reading', 'glasses', 'sunglasses · reading glasses', 'beam', 'book'],
  ['hair / tooth', 'brush', 'hairbrush · toothbrush', 'clip', 'paste'],
  ['traffic / strawberry', 'jam', 'traffic jam · strawberry jam', 'signal', 'seed'],
  ['pocket / wrist', 'watch', 'pocket watch · wristwatch', 'lint', 'bone'],
  ['tooth / belly', 'ache', 'toothache · bellyache', 'fairy', 'button'],
  ['bath / living', 'room', 'bathroom · living room', 'tub', 'sofa'],
  ['cross / side', 'walk', 'crosswalk · sidewalk', 'puzzle', 'dish'],
  ['butter / dragon', 'fly', 'butterfly · dragonfly', 'toast', 'fire'],
  ['key / surf', 'board', 'keyboard · surfboard', 'ring', 'wave'],
  ['suit / book', 'case', 'suitcase · bookcase', 'tie', 'shelf'],
  ['pan / cup', 'cake', 'pancake · cupcake', 'stove', 'saucer'],
  ['lip / walking', 'stick', 'lipstick · walking stick', 'gloss', 'trail'],
  ['door / welcome', 'mat', 'doormat · welcome mat', 'lock', 'porch'],
  ['time / coast', 'line', 'timeline · coastline', 'clock', 'tide'],
  ['book / rain', 'drop', 'book drop · raindrop', 'shelf', 'cloud'],
  ['fire / side', 'arm', 'firearm · sidearm', 'flame', 'hip'],
  ['music / night', 'stand', 'music stand · nightstand', 'tempo', 'pillow'],
  ['hair / paper', 'clip', 'hairclip · paperclip', 'shampoo', 'staple'],
  ['ear / wedding', 'ring', 'earring · wedding ring', 'lobe', 'cake'],
  ['moon / sun', 'beam', 'moonbeam · sunbeam', 'tide', 'shade'],
  ['ice / skating', 'rink', 'ice rink · skating rink', 'cube', 'boot'],
  ['water / oil', 'well', 'water well · oil well', 'tap', 'tide'],
  ['gold / star', 'fish', 'goldfish · starfish', 'coin', 'sky'],
  ['foot / hand', 'print', 'footprint · handprint', 'sock', 'ink'],
  ['tooth / guitar', 'pick', 'toothpick · guitar pick', 'floss', 'chord'],
  ['book / birth', 'mark', 'bookmark · birthmark', 'spine', 'date'],
  ['head / tail', 'light', 'headlight · taillight', 'hat', 'wing'],
  ['back / front', 'yard', 'backyard · front yard', 'spine', 'radish'],
  ['sand / shoe', 'box', 'sandbox · shoebox', 'beach', 'lace'],
  ['news / wall', 'paper', 'newspaper · wallpaper', 'press', 'paint'],
  ['horse / dance', 'shoe', 'horseshoe · dance shoe', 'barn', 'tutu'],
  ['apple / pine', 'tree', 'apple tree · pine tree', 'pie', 'cone'],
  ['coffee / tea', 'cup', 'coffee cup · teacup', 'bean', 'leaf'],
  ['wine / shot', 'glass', 'wine glass · shot glass', 'vineyard', 'target'],
  ['door / alarm', 'bell', 'doorbell · alarm bell', 'knob', 'clock'],
  ['eye / window', 'shade', 'eyeshade · window shade', 'brow', 'sill'],
  ['table / wash', 'cloth', 'tablecloth · washcloth', 'napkin', 'soap'],
  ['rain / violin', 'bow', 'rainbow · violin bow', 'drop', 'string'],
  ['car / house', 'key', 'car key · house key', 'tire', 'chimney'],
  ['finger / toe', 'nail', 'fingernail · toenail', 'ring', 'sock'],
  ['day / lunch', 'break', 'daybreak · lunch break', 'noon', 'tray'],
  ['web / camp', 'site', 'website · campsite', 'browser', 'tent'],
  ['book / gift', 'shop', 'bookshop · gift shop', 'shelf', 'wrap'],
  ['snow / sand', 'storm', 'snowstorm · sandstorm', 'sled', 'dune'],
  ['hand / air', 'bag', 'handbag · airbag', 'strap', 'vent'],
  ['back / six', 'pack', 'backpack · six-pack', 'zipper', 'can'],
  ['ear / head', 'phone', 'earphone · headphone', 'drum', 'band'],
  ['wind / water', 'mill', 'windmill · watermill', 'gust', 'dam'],
  ['sun / wall', 'flower', 'sunflower · wallflower', 'seed', 'brick'],
  ['door / gate', 'way', 'doorway · gateway', 'doormat', 'livestock'],
  ['flag / air', 'ship', 'flagship · airship', 'mast', 'cloud'],
  ['arm / wheel', 'chair', 'armchair · wheelchair', 'desk', 'ramp'],
  ['bird / green', 'house', 'birdhouse · greenhouse', 'nest', 'glass'],
  ['check / pass', 'book', 'checkbook · passbook', 'bank', 'stamp'],
  ['sun / moon', 'rise', 'sunrise · moonrise', 'warmth', 'crater'],
  ['bed / story', 'time', 'bedtime · storytime', 'sheet', 'page'],
  ['sea / street', 'food', 'seafood · street food', 'salt', 'cart'],
  ['air / sea', 'port', 'airport · seaport', 'gate', 'dock'],
  ['fire / wood', 'work', 'firework · woodwork', 'spark', 'saw'],
  ['home / team', 'work', 'homework · teamwork', 'desk', 'goal'],
  ['rain / bath', 'water', 'rainwater · bathwater', 'cloud', 'tub'],
  ['snow / continental', 'drift', 'snowdrift · continental drift', 'flake', 'map'],
  ['lamp / fence', 'post', 'lamppost · fence post', 'bulb', 'wire'],
  ['cross / rail', 'road', 'crossroad · railroad', 'puzzle', 'train'],
  ['note / sketch', 'book', 'notebook · sketchbook', 'pen', 'chalk'],
  ['river / flower', 'bed', 'riverbed · flower bed', 'boat', 'stem'],
  ['tree / boat', 'house', 'treehouse · boathouse', 'branch', 'dock'],
  ['ice / bottle', 'cap', 'ice cap · bottle cap', 'chill', 'cork'],
  ['water / sky', 'line', 'waterline · skyline', 'hull', 'tower'],
  ['star / flash', 'light', 'starlight · flashlight', 'moon', 'switch'],
  ['hand / foot', 'ball', 'handball · football', 'glove', 'cleat'],
  ['head / foot', 'note', 'headnote · footnote', 'title', 'sock'],
  ['life / row', 'boat', 'lifeboat · rowboat', 'vest', 'oar'],
  ['sun / stage', 'set', 'sunset · stage set', 'dawn', 'prop'],
  ['match / tool', 'box', 'matchbox · toolbox', 'flame', 'wrench'],
  ['key / boxing', 'ring', 'keyring · boxing ring', 'lock', 'glove'],
  ['shoe / neck', 'lace', 'shoelace · necklace', 'boot', 'clasp'],
  ['eye / camera', 'lens', 'eye lens · camera lens', 'lid', 'flash'],
  ['chalk / chess', 'board', 'chalkboard · chessboard', 'dust', 'knight'],
  ['tree / family', 'branch', 'tree branch · family branch', 'bark', 'cousin'],
  ['ocean / electrical', 'current', 'ocean current · electrical current', 'tide', 'wire'],
  ['back / bowling', 'alley', 'back alley · bowling alley', 'front', 'pin'],
  ['soccer / tennis', 'match', 'soccer match · tennis match', 'cleat', 'racket'],
  ['violin / ship', 'bow', 'violin bow · ship bow', 'string', 'anchor'],
  ['tree / dog', 'bark', 'tree bark · dog bark', 'leaf', 'tail'],
  ['coil / hot', 'spring', 'coil spring · hot spring', 'wire', 'steam'],
  ['nail / archive', 'file', 'nail file · archive file', 'polish', 'folder'],
  ['golf / sandwich', 'club', 'golf club · club sandwich', 'tee', 'bread'],
  ['flight / observation', 'deck', 'flight deck · observation deck', 'ticket', 'binoculars'],
  ['eye / school', 'pupil', 'pupil of the eye · school pupil', 'lash', 'desk'],
  ['orchestra / train', 'conductor', 'orchestra conductor · train conductor', 'baton', 'ticket'],
  ['clock / check mark', 'tick', 'clock tick · tick mark', 'hand', 'box'],
  ['bathroom / kitchen', 'sink', 'bathroom sink · kitchen sink', 'shower', 'oven'],
  ['horse / foot', 'race', 'horse race · footrace', 'saddle', 'track'],
  ['light / heavy', 'weight', 'lightweight · heavyweight', 'lamp', 'scale'],
  ['foot / music', 'note', 'footnote · music note', 'sock', 'chord'],
  ['river / cave', 'mouth', 'river mouth · cave mouth', 'bank', 'rock'],
  ['book / tree', 'leaf', 'book leaf · tree leaf', 'cover', 'twig'],
  ['life / wing', 'span', 'lifespan · wingspan', 'age', 'feather'],
  ['lightning / bowling', 'strike', 'lightning strike · bowling strike', 'cloud', 'lane'],
  ['tennis / volleyball', 'serve', 'tennis serve · volleyball serve', 'fork', 'racket'],
  ['blind / sheep', 'fold', 'blindfold · sheepfold', 'eye', 'wool'],
  ['radio / train', 'station', 'radio station · train station', 'dial', 'track'],
  ['ice / rock', 'climber', 'ice climber · rock climber', 'puck', 'boulder'],
  ['mountain / bus', 'pass', 'mountain pass · bus pass', 'peak', 'fare'],
  ['movie / shooting', 'star', 'movie star · shooting star', 'cast', 'target'],
  ['glass / wine', 'bottle', 'glass bottle · wine bottle', 'window', 'vineyard'],
  ['river / cash', 'flow', 'river flow · cash flow', 'dam', 'wallet'],
  ['world wide / spider', 'web', 'World Wide Web · spider web', 'globe', 'fly'],
  ['lightning / door', 'bolt', 'lightning bolt · door bolt', 'cloud', 'hinge'],
  ['gold / coal', 'mine', 'gold mine · coal mine', 'ring', 'ash'],
  ['eye / water', 'colour', 'eye colour · watercolour', 'lash', 'cup'],
  ['shoe / fog', 'horn', 'shoehorn · foghorn', 'sole', 'mist'],
  ['fire / steam', 'engine', 'fire engine · steam engine', 'hose', 'kettle'],
  ['police / telephone', 'line', 'police line · telephone line', 'badge', 'cord'],
  ['rolling / bowling', 'pin', 'rolling pin · bowling pin', 'dough', 'lane'],
  ['sun / lamp', 'shade', 'sunshade · lampshade', 'ray', 'socket'],
  ['session / apricot', 'jam', 'jam session · apricot jam', 'meeting', 'pit'],
  ['book / bed', 'cover', 'book cover · bedcover', 'page', 'pillow'],
  ['clock / wind', 'chime', 'clock chime · wind chime', 'dial', 'gust'],
  ['pocket / steak', 'knife', 'pocketknife · steak knife', 'coin', 'fork'],
  ['potter / steering', 'wheel', 'potter’s wheel · steering wheel', 'clay', 'tire'],
  ['coffee / kitchen', 'table', 'coffee table · kitchen table', 'espresso', 'oven'],
  ['snow / rain', 'drop', 'snowdrop · raindrop', 'flake', 'downpour'],
  ['farm / light', 'house', 'farmhouse · lighthouse', 'field', 'bulb'],
  ['spinal / newspaper', 'column', 'spinal column · newspaper column', 'nerve', 'headline'],
  ['chair / robot', 'arm', 'chair arm · robot arm', 'cushion', 'circuit'],
  ['coat / hat', 'rack', 'coat rack · hat rack', 'sleeve', 'brim'],
  ['salt / sugar', 'shaker', 'salt shaker · sugar shaker', 'pepper', 'spoon'],
  ['bread / cheese', 'board', 'breadboard · cheeseboard', 'loaf', 'knife'],
  ['school / city', 'bus', 'school bus · city bus', 'bell', 'stop'],
  ['window / door', 'frame', 'window frame · door frame', 'sill', 'doorknob'],
  ['ice / whipped', 'cream', 'ice cream · whipped cream', 'cone', 'pie'],
  ['fire / garden', 'hose', 'fire hose · garden hose', 'truck', 'lawn'],
  ['table / lawn', 'tennis', 'table tennis · lawn tennis', 'plate', 'grass'],
  ['bus / bike', 'lane', 'bus lane · bike lane', 'fare', 'handlebar'],
  ['snow / skate', 'board', 'snowboard · skateboard', 'flake', 'lace'],
  ['candle / bee', 'wax', 'candle wax · beeswax', 'wick', 'hive'],
  ['base / basket', 'ball', 'baseball · basketball', 'mitt', 'hoop'],
  ['jelly / shell', 'fish', 'jellyfish · shellfish', 'jar', 'beach'],
  ['camp / forest', 'fire', 'campfire · forest fire', 'tent', 'moss'],
  ['sauce / fry', 'pan', 'saucepan · frying pan', 'jar', 'oil'],
  ['pillow / stair', 'case', 'pillowcase · staircase', 'sheet', 'riser'],
  ['door / wheel', 'stop', 'doorstop · wheel stop', 'knob', 'hub'],
  ['garden / hedge', 'shears', 'garden shears · hedge shears', 'hose', 'sparrow'],
  ['dish / face', 'cloth', 'dishcloth · facecloth', 'soap', 'brow'],
  ['soap / tackle', 'box', 'soapbox · tackle box', 'bubble', 'hook'],
  ['candle / drum', 'stick', 'candlestick · drumstick', 'flame', 'beat'],
  ['wind / sun', 'screen', 'windscreen · sunscreen', 'gust', 'ray'],
  ['makeup / dashboard', 'mirror', 'makeup mirror · dashboard mirror', 'blush', 'speed'],
  ['foot / door', 'step', 'footstep · doorstep', 'ankle', 'hinge'],
  ['leaf / snow', 'blower', 'leaf blower · snowblower', 'stem', 'sled'],
  ['flag / ski', 'pole', 'flagpole · ski pole', 'fabric', 'slope'],
  ['beach / bath', 'towel', 'beach towel · bath towel', 'dune', 'tap'],
  ['dish / hand', 'soap', 'dish soap · hand soap', 'rack', 'palm'],
  ['roof / floor', 'tile', 'roof tile · floor tile', 'ridge', 'carpet'],
  ['chimney / factory', 'stack', 'chimney stack · factory stack', 'flue', 'shift'],
  ['maple / corn', 'syrup', 'maple syrup · corn syrup', 'bark', 'husk'],
  ['copper / drain', 'pipe', 'copper pipe · drainpipe', 'coin', 'grate'],
  ['clothes / power', 'line', 'clothesline · power line', 'hamper', 'torque'],
  ['balance / baking', 'sheet', 'balance sheet · baking sheet', 'scale', 'flour'],
  ['flight / lesson', 'plan', 'flight plan · lesson plan', 'runway', 'chalk'],
  ['seed / merchant', 'bank', 'seed bank · merchant bank', 'soil', 'receipt'],
  ['ski / high', 'jump', 'ski jump · high jump', 'binding', 'tower'],
  ['curtain / roll', 'call', 'curtain call · roll call', 'rod', 'paper'],
  ['heat / shock', 'wave', 'heat wave · shock wave', 'oven', 'battery'],
  ['aircraft / mail', 'carrier', 'aircraft carrier · mail carrier', 'cockpit', 'envelope'],
  ['postal / dress', 'code', 'postal code · dress code', 'parcel', 'ribbon'],
  ['news / progress', 'report', 'news report · progress report', 'press', 'stair'],
  ['salary / market', 'cap', 'salary cap · market cap', 'payroll', 'stall'],
  ['court / dinner', 'date', 'court date · dinner date', 'verdict', 'plate'],
  ['safety / hair', 'pin', 'safety pin · hairpin', 'helmet', 'shampoo'],
  ['parking / gas', 'meter', 'parking meter · gas meter', 'curb', 'flame'],
  ['mouse / sketch', 'pad', 'mouse pad · sketchpad', 'cursor', 'charcoal'],
  ['record / shipping', 'label', 'record label · shipping label', 'needle', 'crate'],
  ['coral / barrier', 'reef', 'coral reef · barrier reef', 'polyp', 'fence'],
  ['press / early', 'release', 'press release · early release', 'ink', 'dawn'],
  ['credit / speed', 'limit', 'credit limit · speed limit', 'card', 'pedal'],
  ['error / birth', 'rate', 'error rate · birth rate', 'typo', 'crib'],
  ['bike / saw', 'chain', 'bike chain · saw chain', 'pedal', 'sawdust'],
  ['wind / rail', 'tunnel', 'wind tunnel · rail tunnel', 'gust', 'sleeper'],
  ['bonus / backing', 'track', 'bonus track · backing track', 'gift', 'singer'],
  ['mountain / firing', 'range', 'mountain range · firing range', 'summit', 'whistle'],
  ['coast / knee', 'guard', 'coast guard · knee guard', 'tide', 'joint'],
  ['combination / pad', 'lock', 'combination lock · padlock', 'sequence', 'cushion'],
  ['dance / town', 'hall', 'dance hall · town hall', 'tempo', 'mayor'],
  ['boiler / waiting', 'room', 'boiler room · waiting room', 'steam', 'queue'],
  ['frost / bread', 'line', 'frost line · breadline', 'flake', 'crust'],
  ['draft / water', 'proof', 'draftproof · waterproof', 'version', 'jug'],
  ['shelf / half', 'life', 'shelf life · half-life', 'bracket', 'fraction'],
  ['head / cash', 'count', 'headcount · cash count', 'hat', 'wallet'],
  ['cover / chain', 'letter', 'cover letter · chain letter', 'blanket', 'linkage'],
  ['talk / game', 'show', 'talk show · game show', 'speech', 'dice'],
  ['circuit / ice', 'breaker', 'circuit breaker · icebreaker', 'wire', 'cube'],
  ['quarter / corner', 'back', 'quarterback · cornerback', 'coin', 'angle'],
  ['snap / mug', 'shot', 'snapshot · mugshot', 'button', 'handle'],
  ['launch / knee', 'pad', 'launch pad · kneepad', 'rocket', 'joint'],
  ['can / letter', 'opener', 'can opener · letter opener', 'lid', 'stamp'],
  ['chin / ankle', 'strap', 'chin strap · ankle strap', 'beard', 'sock'],
  ['check / letter', 'box', 'checkbox · letterbox', 'tick', 'stamp'],
];

const OPEN: readonly Link[] = [
  ['river / savings', 'bank', 'river bank · savings bank'],
  ['birthday / wax', 'candle', 'birthday candle · wax candle'],
  ['mail / tool storage', 'box', 'mailbox · toolbox'],
  ['police / merit award', 'badge', 'police badge · merit badge'],
  ['camera / lightning', 'flash', 'camera flash · flash of lightning'],
  ['chess / royalty', 'king', 'chess king · royal king'],
  ['baker / baseball player', 'batter', 'cake batter · baseball batter'],
  ['baseball / cave', 'bat', 'baseball bat · cave bat'],
  ['bottle / baseball', 'cap', 'bottle cap · baseball cap'],
  ['cake / map', 'layer', 'layer cake · map layer'],
  ['kangaroo / coin purse', 'pouch', 'kangaroo pouch · coin pouch'],
  ['train / music album', 'track', 'train track · album track'],
  ['jewelry / fence', 'chain', 'jewelry chain · chain-link fence'],
  ['computer / mouse trap', 'mouse', 'computer mouse · mouse trap'],
  ['fish / measuring weight', 'scale', 'fish scale · weighing scale'],
  ['postage / rubber ink pad', 'stamp', 'postage stamp · rubber stamp'],
  ['tree / dog', 'bark', 'tree bark · dog bark'],
  ['orchestra / train', 'conductor', 'orchestra conductor · train conductor'],
  ['guitar / kite', 'string', 'guitar string · kite string'],
  ['piano / lock', 'key', 'piano key · lock key'],
  ['metal coil / season', 'spring', 'metal spring · spring season'],
  ['fingernail / paper folder', 'file', 'nail file · paper file'],
  ['ocean / electricity', 'current', 'ocean current · electrical current'],
  ['violin / ship front', 'bow', 'violin bow · ship bow'],
  ['tree / car luggage', 'trunk', 'tree trunk · car trunk'],
  ['clock / human', 'face', 'clock face · human face'],
  ['zipper / mouth', 'teeth', 'zipper teeth · human teeth'],
  ['book / skeleton', 'spine', 'book spine · human spine'],
  ['bird / airplane', 'wing', 'bird wing · airplane wing'],
  ['glasses / painting', 'frame', 'glasses frame · picture frame'],
  ['mountain / bus fare', 'pass', 'mountain pass · bus pass'],
  ['radio / train', 'station', 'radio station · train station'],
  ['storm / door lock', 'bolt', 'lightning bolt · door bolt'],
  ['gold / coal', 'mine', 'gold mine · coal mine'],
  ['clock / wind', 'chime', 'clock chime · wind chime'],
  ['shoe / fish', 'sole', 'shoe sole · sole fish'],
  ['tennis / fishing', 'net', 'tennis net · fishing net'],
  ['ocean / sound', 'wave', 'ocean wave · sound wave'],
  ['school / bicycle', 'bell', 'school bell · bicycle bell'],
  ['bed / paper', 'sheet', 'bed sheet · sheet of paper'],
  ['football / farm', 'field', 'football field · farm field'],
  ['compass / sewing', 'needle', 'compass needle · sewing needle'],
  ['river crossing / guitar', 'bridge', 'river bridge · guitar bridge'],
  ['dining / multiplication', 'table', 'dining table · multiplication table'],
  ['traffic / ice cream', 'cone', 'traffic cone · ice cream cone'],
  ['printing / bench', 'press', 'printing press · bench press'],
  ['tooth / plant', 'root', 'tooth root · plant root'],
  ['phone / cinema', 'screen', 'phone screen · cinema screen'],
  ['traffic / strawberry', 'jam', 'traffic jam · strawberry jam'],
  ['swimming / car share', 'pool', 'swimming pool · car pool'],
  ['rubber / marching', 'band', 'rubber band · marching band'],
  ['tea / flower', 'pot', 'teapot · flowerpot'],
  ['egg / sea', 'shell', 'eggshell · seashell'],
  ['pocket / wrist', 'watch', 'pocket watch · wristwatch'],
  ['hair / tooth', 'brush', 'hairbrush · toothbrush'],
  ['sun / reading', 'glasses', 'sunglasses · reading glasses'],
  ['suit / book', 'case', 'suitcase · bookcase'],
  ['key / surf', 'board', 'keyboard · surfboard'],
  ['fire / steam', 'engine', 'fire engine · steam engine'],
  ['coat / hat', 'rack', 'coat rack · hat rack'],
  ['pocket / steak', 'knife', 'pocketknife · steak knife'],
  ['farm / light', 'house', 'farmhouse · lighthouse'],
];

export interface ConnectionItem {
  clue: string;
  answer: string;
  explanation: string;
  choices: readonly string[];
}

export type ConnectionPhase = 'pairs' | 'links' | 'open';

export interface QuickConnectionsState {
  /** `beat` is the frozen gap before `nextPhase`. */
  phase: 'idle' | ConnectionPhase | 'beat' | 'done';
  /** True during the brief post-timer window to finish the active clue. */
  grace: boolean;
  nextPhase: ConnectionPhase;
  sample: boolean;
  decks: readonly (readonly ConnectionItem[])[];
  index: number;
  startedAtMs: number;
  itemAtMs: number;
  elapsedMs: number;
  revealed: boolean;
  streak: number;
  bestStreak: number;
  results: readonly { phase: ConnectionPhase; correct: boolean; rtMs: number }[];
  feedback: string;
}

const PAIRS_MS = 30_000;
const LINKS_END_MS = 90_000;
const SAMPLE_CHOICES_PER_PHASE = 3;
/** Nobody reads a clue and answers faster than this: such a key was meant for the item before. */
export const CONNECTIONS_MIN_RT_MS = 80;
export const CONNECTIONS_SPRINT_MS = LINKS_END_MS;
/** Extra time after a timed phase clock hits zero to finish the active clue. */
export const CONNECTIONS_GRACE_MS = 5_000;

const SEEN_KEY = 'brimmeline.wordBridgeSeen.v1';
const MAX_SEEN = 240;

function loadSeenClues(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage.getItem(SEEN_KEY) ?? 'null');
    if (Array.isArray(parsed)) {
      return parsed.filter((clue): clue is string => typeof clue === 'string').slice(-MAX_SEEN);
    }
  } catch {
    // Storage can be unavailable.
  }
  return [];
}

export function createQuickConnectionsState(
  sample = false, source?: number | Rng, avoidClues?: ReadonlySet<string>,
): QuickConnectionsState {
  const seenClues = source === undefined ? avoidClues ?? new Set(loadSeenClues())
    : typeof source === 'function' ? avoidClues : undefined;
  let seed = typeof source === 'number' ? source >>> 0 : createDrillSeed(source);
  const shuffle = <T>(items: readonly T[]): T[] => {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const next = drawDrillRandom(seed);
      seed = next.seed;
      const j = Math.floor(next.draw * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };
  /** Place recently seen clues at the back of the deck so consecutive sessions stay fresh. */
  const orderDeck = (items: readonly ConnectionItem[], tierSize = items.length): ConnectionItem[] => {
    const ordered: ConnectionItem[] = [];
    for (let i = 0; i < items.length; i += tierSize) ordered.push(...shuffle(items.slice(i, i + tierSize)));
    if (!seenClues?.size) return ordered;
    return [...ordered.filter((item) => !seenClues.has(item.clue)), ...ordered.filter((item) => seenClues.has(item.clue))];
  };
  const choiceItem = (clue: string, answer: string, explanation: string, a: string, b: string): ConnectionItem =>
    ({ clue, answer, explanation, choices: shuffle([answer, a, b]) });
  return {
    phase: 'idle', grace: false, nextPhase: 'pairs', sample, index: 0, startedAtMs: 0, itemAtMs: 0, elapsedMs: 0, revealed: false,
    streak: 0, bestStreak: 0, results: [], feedback: '',
    decks: [
      orderDeck(PAIRS.map(([clue, answer, a, b]) => choiceItem(`${clue} + ?`, answer, `${clue} + ${answer}`, a, b))),
      orderDeck(LINKS.map(([clue, answer, explanation, a, b]) => choiceItem(clue, answer, explanation, a, b)), 80),
      orderDeck(OPEN.map(([clue, answer, explanation]) => ({ clue, answer, explanation, choices: [] }))),
    ],
  };
}

export function connectionItem(state: QuickConnectionsState, offset = 0): ConnectionItem | undefined {
  const phaseIndex = ['pairs', 'links', 'open'].indexOf(state.phase);
  const deck = state.decks[phaseIndex];
  return deck?.[(state.index + offset) % deck.length];
}

export function startQuickConnections(state: QuickConnectionsState, now: number): QuickConnectionsState {
  return state.phase === 'idle' ? { ...state, phase: 'pairs', startedAtMs: now, itemAtMs: now } : state;
}

export function tickQuickConnections(state: QuickConnectionsState, now: number): QuickConnectionsState {
  if (state.phase === 'idle' || state.phase === 'beat' || state.phase === 'done') return state;
  const elapsedMs = Math.max(state.elapsedMs, now - state.startedAtMs);
  if (state.sample || state.phase === 'open') return { ...state, elapsedMs };
  const endMs = state.phase === 'pairs' ? PAIRS_MS : LINKS_END_MS;
  if (elapsedMs < endMs) return { ...state, elapsedMs };
  if (elapsedMs < endMs + CONNECTIONS_GRACE_MS) return { ...state, elapsedMs: endMs, grace: true };
  return enterBeat({ ...state, elapsedMs: endMs }, state.phase === 'pairs' ? 'links' : 'open');
}

const enterBeat = (state: QuickConnectionsState, nextPhase: ConnectionPhase): QuickConnectionsState =>
  ({ ...state, phase: 'beat', grace: false, nextPhase, index: 0, revealed: false, feedback: '' });

/** Leave the beat: the next clue appears and its clock starts now. */
export function startConnectionPhase(state: QuickConnectionsState, now: number): QuickConnectionsState {
  return state.phase === 'beat'
    ? { ...state, phase: state.nextPhase, startedAtMs: now - state.elapsedMs, itemAtMs: now } : state;
}

export function revealConnection(state: QuickConnectionsState, now: number): QuickConnectionsState {
  const next = tickQuickConnections(state, now);
  return next.phase === 'open' ? { ...next, revealed: true } : next;
}

export function answerQuickConnections(
  state: QuickConnectionsState, item: ConnectionItem, answer: number | boolean, now: number,
): QuickConnectionsState {
  const next = tickQuickConnections(state, now);
  if (connectionItem(next) !== item || next.phase === 'idle' || next.phase === 'beat' || next.phase === 'done') return next;
  const open = next.phase === 'open';
  let correct: boolean;
  if (open) {
    if (!next.revealed || typeof answer !== 'boolean') return next;
    correct = answer;
  } else {
    if (typeof answer !== 'number' || !Object.hasOwn(item.choices, answer)) return next;
    if (now - next.itemAtMs < CONNECTIONS_MIN_RT_MS) return next;
    correct = item.choices[answer] === item.answer;
  }
  const index = next.index + 1;
  // Self-checks are not scored, so they leave the streak alone.
  const streak = open ? next.streak : correct ? next.streak + 1 : 0;
  const answered: QuickConnectionsState = {
    ...next, index, itemAtMs: now, revealed: false, streak, bestStreak: Math.max(streak, next.bestStreak),
    feedback: open ? '' : `${correct ? '✓' : '×'} ${item.explanation}`,
    results: [...next.results, { phase: next.phase, correct, rtMs: Math.max(CONNECTIONS_MIN_RT_MS, now - next.itemAtMs) }],
  };
  if (open && index === 2) return { ...answered, phase: 'done' };
  if (next.grace) return enterBeat(answered, next.phase === 'pairs' ? 'links' : 'open');
  if (next.sample && !open && index === SAMPLE_CHOICES_PER_PHASE) {
    return enterBeat(answered, next.phase === 'pairs' ? 'links' : 'open');
  }
  return next.phase === 'links' && index === next.decks[1].length ? enterBeat(answered, 'open') : answered;
}

export function summarizeQuickConnections(state: QuickConnectionsState) {
  const timesFor = (phase: 'pairs' | 'links') => state.results.filter((r) => r.phase === phase && r.correct).map((r) => r.rtMs);
  const median = (times: number[]) => times.length ? Math.round(percentile(times.sort((a, b) => a - b), 0.5)) : 0;
  const pairs = timesFor('pairs');
  const links = timesFor('links');
  const medianRtMs = median([...pairs, ...links]);
  const scored = state.results.filter(({ phase }) => phase !== 'open');
  const checks = state.results.filter(({ phase }) => phase === 'open');
  const attempts = scored.length;
  const solved = scored.filter(({ correct }) => correct).length;
  const selfChecks = checks.length;
  const selfChecksHit = checks.filter(({ correct }) => correct).length;
  const accuracy = attempts ? solved / attempts : 0;
  return {
    drillId: 'quick-connections', durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel: [
      medianRtMs > 0 && `Median ${medianRtMs} ms`,
      attempts > 0 ? `${solved}/${attempts} links · ${Math.round(accuracy * 100)}% clean` : 'No scored links',
      selfChecks > 0 && `Self-checks ${selfChecksHit}/${selfChecks}`,
    ].filter(Boolean).join(' · '),
    metrics: { medianRtMs, solved, attempts, accuracy, selfChecks, selfChecksHit, bestStreak: state.bestStreak, phase1MedianMs: median(pairs), phase2MedianMs: median(links) },
  } satisfies DrillSummary;
}
