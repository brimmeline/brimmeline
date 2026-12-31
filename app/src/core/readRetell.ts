import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { DEFAULT_READING_WPM, getWordDurationMs, tokenizeArticle } from './reading';
import type { DrillSummary, ReadingWordToken, Rng } from './types';

export const READ_RETELL_MIN_WPM = 110;
export const READ_RETELL_MAX_WPM = 260;
export const READ_RETELL_PEEK_MS = 3_000;
/** Tight one-sentence distillation word cap. */
export const SYNTHESIS_MAX_WORDS = 18;
/** Soft guide for distillation (never cuts the user off). */
export const READ_RETELL_GUIDE_MS = { distill: 45_000 } as const;

const WPM_STEP = 5;
const OVERSPEED_PER_SENTENCE = 0.05;
const SAMPLE_ANCHORS = 2;
/** Shortest reading time that gives a meaningful measured pace. */
const MIN_PACE_MS = 2_000;

export interface ReadRetellPassage {
  id: string;
  title: string;
  author: string;
  source: string;
  text: string;
  /** Key concepts found in the passage, in reading order. */
  anchors: readonly string[];
}

export const READ_RETELL_PASSAGES: readonly ReadRetellPassage[] = [
  // https://www.gutenberg.org/ebooks/20203
  {
    id: 'spectator',
    title: 'Rebuilding The Spectator',
    author: 'Benjamin Franklin',
    source: 'Autobiography (1791)',
    text: 'I bought it, read it over and over, and was much delighted with it. I thought the writing excellent, and wished, if possible, to imitate it. With this view I took some of the papers, and, making short hints of the sentiment in each sentence, laid them by a few days, and then, without looking at the book, tried to complete the papers again, by expressing each hinted sentiment at length, and as fully as it had been expressed before, in any suitable words that should come to hand. Then I compared my Spectator with the original, discovered some of my faults, and corrected them.',
    anchors: ['imitate', 'short hints', 'without looking', 'original'],
  },
  // https://www.gutenberg.org/files/57628/57628-h/57628-h.htm#CHAPTER_XI
  {
    id: 'attention',
    title: 'Attention at a Dinner Party',
    author: 'William James',
    source: 'The Principles of Psychology, Chapter XI (1890)',
    text: 'All forms of attentive effort would be exercised at once by one whom we might suppose at a dinner-party resolutely to listen to a neighbor giving him insipid and unwelcome advice in a low voice, whilst all around the guests were loudly laughing and talking about exciting and interesting things. There is no such thing as voluntary attention sustained for more than a few seconds at a time. What is called sustained voluntary attention is a repetition of successive efforts which bring back the topic to the mind.',
    anchors: ['dinner-party', 'low voice', 'laughing', 'successive efforts'],
  },
  // https://www.gutenberg.org/ebooks/14474
  {
    id: 'candle-wick',
    title: 'Up the Wick',
    author: 'Michael Faraday',
    source: 'The Chemical History of a Candle (1861)',
    text: 'Then, there is another point about these candles which will answer a question,—that is, as to the way in which this fluid gets out of the cup, up the wick, and into the place of combustion. But how does the flame get hold of the fuel? There is a beautiful point about that—capillary attraction. It is by what is called capillary attraction that the fuel is conveyed to the part where combustion goes on, and is deposited there, not in a careless way, but very beautifully in the very midst of the centre of action which takes place around it.',
    anchors: ['cup', 'wick', 'combustion', 'capillary'],
  },
  // https://www.galapagos.to/TEXTS/J-OF-R-G.HTM
  {
    id: 'galapagos-birds',
    title: 'The Mocking-Bird and the Pitcher',
    author: 'Charles Darwin',
    source: 'The Voyage of the Beagle (1839)',
    text: 'Before concluding my account of the zoology of these islands, I must describe more in details the tameness of the birds. One day a mocking-bird alighted on the edge of a pitcher (made of the shell of a tortoise), which I held in my hand whilst lying down. It began very quietly to sip the water, and allowed me to lift it with the vessel from the ground. I often tried, and very nearly succeeded, in catching these birds by their legs. Formerly the birds appear to have been even tamer than at present.',
    anchors: ['mocking-bird', 'shell of a tortoise', 'sip the water', 'legs'],
  },
  // https://www.gutenberg.org/ebooks/245
  {
    id: 'river-surface',
    title: 'Reading the River',
    author: 'Mark Twain',
    source: 'Life on the Mississippi (1883)',
    text: 'It turned out to be true. The face of the water, in time, became a wonderful book—a book that was a dead language to the uneducated passenger, but which told its mind to me without reserve, delivering its most cherished secrets as clearly as if it uttered them with a voice. And it was not a book to be read once and thrown aside, for it had a new story to tell every day. Throughout the long twelve hundred miles there was never a page that was void of interest, never one that you could leave unread without loss, never one that you would want to skip, thinking you could find higher enjoyment in some other thing.',
    anchors: ['wonderful book', 'uneducated passenger', 'new story', 'twelve hundred miles'],
  },
  // https://www.gutenberg.org/ebooks/105
  {
    id: 'anne-elliot',
    title: 'Anne Elliot on Advice',
    author: 'Jane Austen',
    source: 'Persuasion (1817)',
    text: '“I have been thinking over the past, and trying impartially to judge of the right and wrong, I mean with regard to myself; and I must believe that I was right, much as I suffered from it, that I was perfectly right in being guided by the friend whom you will love better than you do now. To me, she was in the place of a parent. Do not mistake me, however. I am not saying that she did not err in her advice. It was, perhaps, one of those cases in which advice is good or bad only as the event decides; and for myself, I certainly never should, in any circumstance of tolerable similarity, give such advice.”',
    anchors: ['right and wrong', 'guided', 'parent', 'give such advice'],
  },
  // https://www.gutenberg.org/ebooks/2944
  {
    id: 'latent-conviction',
    title: 'Speak Your Latent Conviction',
    author: 'Ralph Waldo Emerson',
    source: 'Self-Reliance (1841)',
    text: 'Speak your latent conviction, and it shall be the universal sense; for the inmost in due time becomes the outmost, and our first thought is rendered back to us by the trumpets of the Last Judgment. Familiar as the voice of the mind is to each, the highest merit we ascribe to Moses, Plato and Milton is that they set at naught books and traditions, and spoke not what men, but what they thought. A man should learn to detect and watch that gleam of light which flashes across his mind from within, more than the lustre of the firmament of bards and sages.',
    anchors: ['conviction', 'trumpets', 'traditions', 'gleam'],
  },
  // https://moderntranslationproject.com/seneca/moral-letters/morell/book-1/
  {
    id: 'guarding-time',
    title: 'The Hours We Lose',
    author: 'Seneca (trans. Thomas Morell)',
    source: 'Moral Letters to Lucilius, Letter I (1786)',
    text: 'Where will you find a man who sets any value upon time? who rates a day, or seems to understand that he dies daily? For herein are we deceived; we look forwards at death; whereas death, in a great measure, is already passed: all the lapsed years of life are in the tenure of death. Act therefore, my Lucilius, as you inform me you do. Embrace every hour: the stronger hold you have on today, the less will be your dependence on tomorrow. Life, however unimproved, still glides away.',
    anchors: ['sets any value', 'dies daily', 'lapsed years', 'embrace every hour'],
  },
  // https://www.gutenberg.org/ebooks/3300
  {
    id: 'pin-factory',
    title: 'The Pin-Maker’s Trade',
    author: 'Adam Smith',
    source: 'The Wealth of Nations (1776)',
    text: 'One man draws out the wire, another straights it, a third cuts it, a fourth points it, a fifth grinds it at the top for receiving the head; to make the head requires two or three distinct operations; to put it on is a peculiar business, to whiten the pins is another; it is even a trade by itself to put them into the paper. I have seen a small manufactory of this kind where ten men only were employed, and they could make among them upwards of forty-eight thousand pins in a day. If they had all wrought separately and independently, they certainly could not each of them have made twenty.',
    anchors: ['draws out', 'distinct operations', 'forty-eight thousand', 'separately'],
  },
  // https://www.gutenberg.org/ebooks/205
  {
    id: 'deliberately',
    title: 'Living Deliberately',
    author: 'Henry David Thoreau',
    source: 'Walden (1854)',
    text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived. I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation, unless it was quite necessary. I wanted to live deep and suck out all the marrow of life, to cut a broad swath and shave close, to drive life into a corner, and reduce it to its lowest terms.',
    anchors: ['deliberately', 'essential facts', 'resignation', 'lowest terms'],
  },
  // https://www.gutenberg.org/ebooks/2680
  {
    id: 'inner-citadel',
    title: 'Retreat Within',
    author: 'Marcus Aurelius (trans. George Long)',
    source: 'Meditations, Book IV (1862)',
    text: 'Men seek retreats for themselves, houses in the country, sea-shores, and mountains; and thou too art wont to desire such things very much. But this is altogether a mark of the most common sort of men, for it is in thy power whenever thou shalt choose to retire into thyself. For nowhere either with more quiet or more freedom from trouble does a man retire than into his own soul. Constantly then give to thyself this retreat, and renew thyself; and let thy principles be brief and fundamental, which, as soon as thou shalt recur to them, will be sufficient to cleanse the soul completely.',
    anchors: ['retreats', 'retire into thyself', 'renew thyself', 'brief and fundamental'],
  },
  // https://www.gutenberg.org/ebooks/5200
  {
    id: 'reading-bacon',
    title: 'Of Studies',
    author: 'Francis Bacon',
    source: 'Essays (1625)',
    text: 'Read not to contradict and confute; nor to believe and take for granted; nor to find talk and discourse; but to weigh and consider. Some books are to be tasted, others to be swallowed, and some few to be chewed and digested; that is, some books are to be read only in parts; others to be read, but not curiously; and some few to be read wholly, and with diligence and attention. Reading maketh a full man; conference a ready man; and writing an exact man.',
    anchors: ['weigh and consider', 'tasted', 'chewed and digested', 'exact man'],
  },
  {
    id: 'pantheon-dome',
    title: 'Lightening the Roman Dome',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Nearly two millennia after Roman builders poured it, the Pantheon still spans forty-three meters without steel reinforcement. Its secret lies in how the concrete changes as the dome rises. Near the heavy base, masons mixed dense basalt into the mortar to resist outward thrust. Higher up, they switched to brick and porous volcanic tuff, and near the open oculus they folded in featherweight pumice. Recessed coffers carved into the underside trimmed even more dead load without sacrificing stiffness. By steadily shedding weight toward the crown, the builders let gravity compress the vault gently instead of tearing it apart.',
    anchors: ['concrete changes', 'dense basalt', 'featherweight pumice', 'shedding weight'],
  },
  {
    id: 'whispering-gallery',
    title: 'How a Whisper Travels a Dome',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Stand close to the curved stone wall of St. Paul’s whispering gallery and murmur a sentence, and a listener across the circular hall hears every syllable clearly. Ordinary speech fades quickly in open air because sound waves spread outward in all directions and thin out over distance. Against a smooth circular curve, however, sound launched along the wall strikes at a shallow grazing angle and reflects repeatedly around the rim. Instead of scattering across the empty middle, acoustic energy hugs the masonry in a narrow ribbon, preserving clarity over dozens of meters without anyone raising their voice.',
    anchors: ['curved stone wall', 'spread outward', 'grazing angle', 'narrow ribbon'],
  },
  {
    id: 'dead-reckoning',
    title: 'The Drift of Dead Reckoning',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Before reliable sea clocks existed, mariners plotted open-ocean crossings largely by dead reckoning. Every watch, a sailor trailed a knotted log-line astern to estimate speed while the helmsman logged the compass heading. Plotting those segments end to end on a chart traced the ship’s supposed track across empty water. Yet unseen ocean currents, sideways leeway from crosswinds, and tiny compass errors crept into every leg. Because each new estimate started from the last one, small daily mistakes never canceled out; they compounded steadily until a vessel could be scores of miles off course before sighting land.',
    anchors: ['knotted log-line', 'compass heading', 'unseen ocean currents', 'compounded steadily'],
  },
  {
    id: 'optical-kerning',
    title: 'Why Equal Spacing Looks Wrong',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'If you place every letter in a headline at the exact same horizontal distance from its neighbor, the word immediately looks lumpy and awkward. Straight vertical stems like H and I sit tightly together, whereas open diagonals like A and V carve out a yawning white gap between them. Skilled typographers ignore strict ruler measurements and practice optical kerning instead. They imagine pouring an equal volume of sand between each pair of shapes, tucking overhanging arms closer and nudging dense verticals apart. The eye reads smooth rhythm not from uniform gaps, but from balanced negative space.',
    anchors: ['exact same horizontal distance', 'yawning white gap', 'optical kerning', 'balanced negative space'],
  },
  {
    id: 'mycorrhizal-network',
    title: 'The Underground Forest Trade',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Beneath a mature woodland floor, tree roots rarely gather minerals alone. Microscopic fungal filaments wrap around fine root tips and extend far deeper into narrow soil pores than roots could ever reach. In a quiet biochemical barter, the fungi mine phosphorus, nitrogen, and trace water from cramped crevices and deliver them to the host tree. In return, the tree pumps down energy-rich sugars forged by sunlit leaves high in the canopy. Because a single fungal web often colonizes several neighboring trees at once, surplus nutrients can shift across the forest floor from thriving elders to shaded saplings.',
    anchors: ['fungal filaments', 'biochemical barter', 'energy-rich sugars', 'shaded saplings'],
  },
  {
    id: 'quench-temper',
    title: 'Hardening and Tempering Steel',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'A blade fresh from a quenching bath is remarkably hard, yet almost useless in practice. Plunging red-hot high-carbon steel into oil or water locks its iron and carbon atoms into a rigid, strained crystal lattice that holds a keen edge. Left in that state, however, the metal behaves almost like glass and snaps cleanly on impact. To give the steel toughness, a smith gently reheats it in a second step called tempering. That controlled warmth lets trapped stresses relax slightly, trading a sliver of peak hardness for the springy resilience needed to absorb shock without shattering.',
    anchors: ['quenching bath', 'strained crystal lattice', 'tempering', 'springy resilience'],
  },
  {
    id: 'handwashing-ward',
    title: 'The Clue Between Two Wards',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'In 1847, physician Ignaz Semmelweis faced a chilling mystery at Vienna’s general hospital: mothers in the doctors’ maternity clinic died of childbed fever far more often than those in the midwives’ ward next door. The two rooms shared the same air, food, and linen, leaving only one glaring routine difference. Doctors and medical students routinely walked straight from morning autopsies to deliver babies, while midwives never handled cadavers. Once Semmelweis ordered staff to scrub their hands in chlorinated lime solution before examining patients, the ward’s mortality rate plummeted, proving unseen contamination traveled on bare skin.',
    anchors: ['chilling mystery', 'morning autopsies', 'chlorinated lime', 'mortality rate plummeted'],
  },
  {
    id: 'wing-vortices',
    title: 'Taming Wingtip Vortices',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'An airplane stays aloft because air pressure beneath its wings is higher than the pressure rushing across the top. At the very tip of each wing, however, that pressurized air curls upward and inward into the low-pressure zone, rolling off the trailing edge as a tight horizontal tornado. Those spinning wingtip vortices steal forward energy from the engines, creating induced drag that burns extra fuel on every flight. Upturned winglets interrupt that sideways spill, weakening the swirl and effectively extending the wing’s lift without requiring a wider wingspan that would no longer fit standard airport gates.',
    anchors: ['pressurized air curls', 'wingtip vortices', 'induced drag', 'Upturned winglets'],
  },
  {
    id: 'contour-lines',
    title: 'Reading Slope on Flat Paper',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'A topographic map translates three-dimensional mountains onto a flat sheet using a single quiet convention: the contour line. Every point along one brown curve sits at the exact same elevation above sea level, separated from its neighboring line by a fixed vertical step. Once a hiker grasps that rule, the spacing between lines turns into a visual gauge of steepness. Where contours crowd tightly together, the ground plunges into a cliff or sharp ridge; where they drift wide apart, the terrain eases into a gentle meadow. Closed concentric loops mark summits, while sharp V-shapes point uphill along stream valleys.',
    anchors: ['exact same elevation', 'visual gauge of steepness', 'crowd tightly together', 'concentric loops'],
  },
  {
    id: 'jevons-paradox',
    title: 'When Efficiency Raises Demand',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Common sense suggests that doubling an engine’s fuel efficiency should cut total fuel consumption in half. Watching nineteenth-century British coal mines, economist William Stanley Jevons observed the exact opposite. When James Watt’s improved steam engine extracted far more work from each ton of coal, steam power suddenly became cheap enough for factories, railways, and mills that had never used it before. Total coal consumption surged rather than shrank. Whenever an efficiency gain sharply lowers the effective price of a resource, new uses multiply faster than savings accumulate, turning conservation into an unexpected engine of higher demand.',
    anchors: ['fuel efficiency', 'exact opposite', 'effective price', 'higher demand'],
  },
  {
    id: 'achromatic-lens',
    title: 'Canceling Color Fringes in Glass',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Early refracting telescopes frustrated astronomers with stubborn rainbow halos ringing every bright star. Because a single glass lens bends violet light slightly more sharply than red light, each color comes to focus at a different distance, blurring fine detail. Eighteenth-century opticians solved this chromatic aberration by cementing two distinct lenses together: a convex element of crown glass paired with a concave element of denser flint glass. The second glass bends colors in the opposite direction just enough to reunite red and blue at one shared focal point while leaving most of the telescope’s magnifying power intact.',
    anchors: ['rainbow halos', 'chromatic aberration', 'crown glass', 'shared focal point'],
  },
  {
    id: 'controlled-burns',
    title: 'Fire That Prevents Wildfire',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'For decades, forest agencies treated every spark in western pine woods as an enemy to extinguish before noon. Yet total fire suppression quietly rewrote the ecology of the forest floor. Without periodic low-intensity flames clearing fallen needles and crowded saplings, thick ladders of dry underbrush piled up beneath mature trunks. When drought and lightning finally arrived, fire no longer crept harmlessly across the soil; it climbed those fuel ladders straight into the upper canopy. Today, land managers ignite careful prescribed burns in cool weather, trading manageable surface smoke for protection against catastrophic crown fires.',
    anchors: ['total fire suppression', 'dry underbrush', 'fuel ladders', 'prescribed burns'],
  },
  {
    id: 'escapement-rhythm',
    title: 'The Tick That Keeps Time',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Hanging a heavy weight from a gear train will not make a clock; left unchecked, gravity simply spins the wheels faster and faster until the rope runs out. Mechanical timekeeping only began when medieval clockmakers invented the escapement, a toothed latch that repeatedly arrests and releases the driving gear. Each swing of a pendulum or balance wheel lets one tooth slip past before catching the next, converting continuous downward pull into crisp, identical pulses. Far from merely powering the hands, the escapement imposes a disciplined rhythm that turns falling energy into measurable seconds.',
    anchors: ['gear train', 'escapement', 'identical pulses', 'disciplined rhythm'],
  },
  {
    id: 'keystone-arch',
    title: 'Why Weight Locks a Stone Arch',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'A flat stone lintel cracks easily under a heavy load because its underside stretches in tension, a force brittle rock resists poorly. Curve those same cut stones into a semicircular arch, however, and the physics flips completely. Wedge-shaped blocks press sideways against one another as gravity pulls downward, funneling weight outward along the curve and down into sturdy abutments. Every cart rolling over the crown actually squeezes the stones tighter together rather than pulling them apart. By converting weak tensile pull into pure compression, an unmortared masonry arch can carry traffic for centuries.',
    anchors: ['flat stone lintel', 'Wedge-shaped blocks', 'sturdy abutments', 'pure compression'],
  },
  {
    id: 'vowel-shifts',
    title: 'Dominoes Inside Spoken Language',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Spoken vowels do not drift in isolation; they occupy a crowded acoustic map inside the mouth where clear margins keep words distinct. When speakers in a region begin pronouncing one vowel slightly higher or farther forward, it crowds into a neighbor’s territory and risks blurring everyday pairs of words. Over generations, listeners unconsciously nudge the neighboring vowel aside to preserve contrast, which in turn pushes the next sound down the chain. Linguists call this a chain shift: a slow, collective rearrangement that transforms an accent’s pronunciation while preserving the distinctions speakers need to understand one another.',
    anchors: ['crowded acoustic map', 'neighbor’s territory', 'preserve contrast', 'chain shift'],
  },
  {
    id: 'stellar-parallax',
    title: 'Triangulating the Nearby Stars',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Hold a thumb at arm’s length and blink one eye, then the other, and your thumb appears to jump against the distant wall. Astronomers apply the same geometry on an immense baseline to measure distances to nearby stars. Photographing a star in January and again in July shifts the telescope across the entire diameter of Earth’s orbit around the Sun. Close stars trace a tiny apparent wobble against far more distant background stars, and the angle of that shift reveals their exact distance. Without ever leaving home, parallax turned Earth’s annual orbit into a cosmic rangefinder.',
    anchors: ['arm’s length', 'entire diameter', 'apparent wobble', 'cosmic rangefinder'],
  },
  {
    id: 'kiln-glaze',
    title: 'Turning Clay Surface Into Glass',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Fired earthenware holds its shape, yet its microscopic pores still drink water slowly like a dry sponge. Potters seal that porous body by coating the vessel in a thin slurry of powdered silica, fluxes, and mineral oxides before firing it again. Inside a scorching kiln, the flux lowers silica’s melting point so the chalky dust fuses into a smooth liquid film that bonds chemically to the clay wall. As the furnace cools, that molten skin hardens into durable glass, transforming fragile dirt into a waterproof, stain-resistant vessel capable of surviving centuries of kitchen use.',
    anchors: ['microscopic pores', 'powdered silica', 'smooth liquid film', 'durable glass'],
  },
  {
    id: 'equal-temperament',
    title: 'The Compromise Inside Every Piano',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Nature builds musical harmony from crisp whole-number frequency ratios, yet stacking twelve pure fifths never lands cleanly on an exact octave. Early keyboard tuners therefore had to hide that stubborn mismatch in remote keys that sounded painfully out of tune. Equal temperament solved the impasse through a democratic compromise: it divides the octave into twelve mathematically identical semitone steps. Every fifth and third on a modern piano sits infinitesimally shy of pure acoustic perfection, too subtle for most ears to mind, yet that tiny impurity unlocks the freedom to play effortlessly in any key.',
    anchors: ['whole-number frequency ratios', 'stubborn mismatch', 'Equal temperament', 'tiny impurity'],
  },
  {
    id: 'bus-bunching',
    title: 'Why Buses Arrive in Threes',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Wait long enough at a city curb and three identical buses often roll up nose to tail, even when dispatchers spaced them neatly ten minutes apart. The culprit is a runaway feedback loop triggered by any small delay. Once a bus falls two minutes behind schedule, more waiting passengers accumulate at the next stop, forcing longer boarding times that slow it further. Meanwhile, the trailing bus encounters half-empty sidewalks, skips stops quickly, and steadily closes the gap. Unless drivers hold briefly at checkpoints to restore spacing, minor street friction inevitably clumps an evenly spaced route into convoys.',
    anchors: ['runaway feedback loop', 'longer boarding times', 'half-empty sidewalks', 'restore spacing'],
  },
  {
    id: 'rain-shadow',
    title: 'Mountains That Manufacture Deserts',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Drive east across the Cascade Range and lush evergreen rainforest gives way to dry sagebrush steppe in less than an hour. That abrupt climate border is sculpted by a rain shadow. When moisture-laden winds blow off the ocean and strike a high mountain barrier, the air is forced rapidly upward. Rising air expands and cools, wringing out its water vapor as dense clouds and heavy rain along the windward slopes. By the time the same airstream crests the summit and sinks down the leeward side, it warms by compression and holds little moisture, parching the valley below.',
    anchors: ['rain shadow', 'forced rapidly upward', 'windward slopes', 'warms by compression'],
  },
  {
    id: 'twill-weave',
    title: 'The Diagonal Strength of Twill',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Look closely at blue denim or wool gabardine and you will spot crisp diagonal ribs marching steadily across the cloth. Unlike plain weave, where every crosswise weft thread passes strictly over one warp yarn and under the next, twill steps its interlacing point one thread sideways on every row. Because threads cross less frequently, weavers can pack more yarns tightly into each inch of fabric. That denser structure resists tearing, hides dirt along its textured ridges, and drapes more smoothly around moving joints, explaining why workwear and tailoring alike have relied on twill for centuries.',
    anchors: ['diagonal ribs', 'plain weave', 'pack more yarns', 'drapes more smoothly'],
  },
  {
    id: 'fermentation-salt',
    title: 'Salt as a Selective Gatekeeper',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Before refrigeration, preserving a harvest of cabbage or cucumbers depended less on killing all microbes than on choosing which ones thrived. Submerging chopped vegetables in a measured salt brine draws water out of plant cells while stressing most spoilage molds and harmful bacteria. Hardy lactic acid bacteria, however, tolerate salt comfortably and quickly multiply across the jar. As they digest natural plant sugars, they flood the liquid with tart lactic acid, dropping its pH until rivals cannot survive. Rather than sterilizing food, lacto-fermentation uses salt to tilt an invisible ecosystem in flavor’s favor.',
    anchors: ['measured salt brine', 'lactic acid bacteria', 'dropping its pH', 'invisible ecosystem'],
  },
  {
    id: 'tidal-resonance',
    title: 'Why Some Bays Amplify the Tide',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Out in the open Atlantic, the ocean surface rises and falls by barely a meter as the moon passes overhead. Inside Canada’s Bay of Fundy, however, that same twice-daily pulse climbs more than sixteen meters, stranding fishing boats on dry mudflats hours later. The bay acts like water sloshing in a bathtub pushed at just the right tempo. Because the funnel-shaped inlet narrows and shallows as it heads inland, its natural back-and-forth sloshing period closely matches the twelve-hour tidal cycle. Each arriving wave reinforces the previous rebound, stacking ordinary ocean swells into the highest tides on Earth.',
    anchors: ['twice-daily pulse', 'bathtub', 'sloshing period', 'reinforces the previous rebound'],
  },
  {
    id: 'beaver-dams',
    title: 'Wetlands Built From Mud and Sticks',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'A fast mountain creek carved straight down a valley rushes spring snowmelt away in days, leaving its banks parched by late summer. When beavers weave branches and mud across that channel, they slow the current and spread water sideways into shallow terraced ponds. Silt settles out of the calmer pools, clarifying downstream rivers while water seeps patiently into surrounding soils and aquifers. During dry months, those saturated meadows act like natural sponges, releasing cool flow back into the stream and creating green firebreaks that resist wildfire far better than drained, incised channels.',
    anchors: ['spring snowmelt', 'terraced ponds', 'natural sponges', 'green firebreaks'],
  },
  {
    id: 'roman-aqueducts',
    title: 'Gravity Without a Single Pump',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Pictures of Roman aqueducts highlight towering stone arcades, yet most of their mileage actually ran hidden underground in masonry trenches. The real engineering triumph was surveying a continuous, barely perceptible downward slope over dozens of miles. Too steep a grade would send water scouring through plaster walls; too flat a channel would stall into stagnant silt. Using simple weighted levels called chorobates, Roman surveyors held gradients as shallow as a few centimeters per kilometer. Across hills pierced by tunnels and valleys crossed on arches, gravity alone delivered millions of gallons daily without a single mechanical pump.',
    anchors: ['hidden underground', 'barely perceptible downward slope', 'chorobates', 'mechanical pump'],
  },
  {
    id: 'bioluminescence',
    title: 'Cold Light in the Deep Ocean',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'An incandescent bulb wastes most of its electricity as heat, glowing only because its metal filament reaches scorching temperatures. Below sunlight’s reach in the deep sea, jellies, squid, and anglerfish generate bright blue-green light through a far cleaner chemical reaction. When an enzyme called luciferase oxidizes a light-emitting molecule, nearly all the released energy emerges directly as photons rather than warmth. In perpetual darkness, that cold light serves every survival tactic imaginable: luring curious prey, startling predators with blinding flashes, and matching faint overhead twilight to erase a fish’s silhouette from below.',
    anchors: ['incandescent bulb', 'luciferase', 'directly as photons', 'erase a fish’s silhouette'],
  },
  {
    id: 'ice-cores',
    title: 'Ancient Air Sealed in Polar Ice',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Each winter across central Antarctica and Greenland, fresh snowfall blankets the ice sheet and slowly compresses under the weight of later storms. Over centuries, loose snowflakes recrystallize into dense glacial ice, sealing off microscopic pockets of the surrounding sky like time capsules. When glaciologists drill vertical cylinders miles deep into those domes, they recover a continuous timeline stretching back hundreds of thousands of years. Crushing thin slices in a vacuum chamber releases trapped prehistoric air, letting scientists measure past carbon dioxide and methane directly rather than guessing from indirect rock clues.',
    anchors: ['fresh snowfall', 'time capsules', 'vertical cylinders', 'prehistoric air'],
  },
  {
    id: 'dry-stone-walls',
    title: 'Walls That Outlast Their Mortar',
    author: 'Brimmeline',
    source: 'Original short essay',
    text: 'Along windswept English hills and New England pastures, mortarless fieldstone walls often remain sturdy long after newer cemented walls have cracked and toppled. Cement binds masonry into a rigid slab that traps rainwater behind its face; when winter frost expands that trapped moisture, the brittle bond fractures. A skilled dry-stone builder relies instead on friction, gravity, and interlocking overlap, bridging every vertical joint with a stone laid squarely above it. Rain drains effortlessly through the tiny gaps, and when frozen ground heaves slightly in winter, the wall settles back into place without breaking.',
    anchors: ['mortarless fieldstone walls', 'traps rainwater', 'interlocking overlap', 'drains effortlessly'],
  },
];

/** `beat` is the frozen pause between Read and Distill. */
export type ReadRetellPhase = 'intro' | 'read' | 'beat' | 'distill' | 'done';
export type SynthesisDelivery = 'typed' | 'spoken';

export interface ReadRetellState {
  sampleMode: boolean;
  passageIndex: number;
  passage: ReadRetellPassage;
  text: string;
  anchors: readonly string[];
  tokens: ReadingWordToken[];
  phase: ReadRetellPhase;
  phaseElapsedMs: number;
  playing: boolean;
  wpm: number;
  overspeed: boolean;
  wordIndex: number;
  wordElapsedMs: number;
  peekRemainingMs: number;
  peeksUsed: number;
  readMs: number;
  completedPhases: number;
  /** Held strictly in memory for the completion screen; never saved or synced. */
  distilledText: string;
  delivery: SynthesisDelivery | null;
}

export interface ReadRetellOptions {
  sampleMode?: boolean;
  passageIndex?: number;
  wpm?: number;
  rng?: Rng;
}

const clampWpm = (wpm: number) => (Number.isFinite(wpm)
  ? Math.max(READ_RETELL_MIN_WPM, Math.min(READ_RETELL_MAX_WPM, wpm))
  : DEFAULT_READING_WPM);

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function sampleText({ text, anchors }: ReadRetellPassage): string {
  const lastAnchor = anchors[SAMPLE_ANCHORS - 1];
  if (!lastAnchor) return text;
  const anchorAt = text.toLowerCase().indexOf(lastAnchor.toLowerCase()) + lastAnchor.length - 1;
  for (const { segment, index } of sentenceSegmenter.segment(text)) {
    if (index + segment.length > anchorAt) return text.slice(0, index + segment.length).trim();
  }
  return text;
}

function loadPassage(index: number, sampleMode: boolean) {
  const count = READ_RETELL_PASSAGES.length;
  const passageIndex = ((Math.trunc(index) % count) + count) % count;
  const passage = READ_RETELL_PASSAGES[passageIndex];
  const text = sampleMode ? sampleText(passage) : passage.text;
  return {
    passageIndex,
    passage,
    text,
    anchors: sampleMode ? passage.anchors.slice(0, SAMPLE_ANCHORS) : passage.anchors,
    tokens: tokenizeArticle({ id: passage.id, title: passage.title, subtitle: '', paragraphs: [text] }),
  };
}

const SEEN_KEY = 'brimmeline.synthesisSeen.v1';
const MAX_SEEN = 32;
const VALID_PASSAGE_IDS = new Set(READ_RETELL_PASSAGES.map(({ id }) => id));
let seenInMemory: string[] = [];

/** Read browser localStorage without touching Node's experimental globalThis.localStorage getter. */
function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readSeenPassageIds(): string[] {
  try {
    const raw = browserStorage()?.getItem(SEEN_KEY);
    if (!raw) return seenInMemory;
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) return seenInMemory;
    return stored
      .filter((id): id is string => typeof id === 'string' && VALID_PASSAGE_IDS.has(id))
      .slice(-MAX_SEEN);
  } catch {
    return seenInMemory;
  }
}

function pickRandomPassageIndex(): number {
  const seen = readSeenPassageIds();
  const available = READ_RETELL_PASSAGES.map((_, i) => i).filter((i) => !seen.includes(READ_RETELL_PASSAGES[i].id));
  const pool = available.length > 0 ? available : READ_RETELL_PASSAGES.map((_, i) => i);
  const index = pool[Math.floor(drawDrillRandom(createDrillSeed()).draw * pool.length)];
  const pickedId = READ_RETELL_PASSAGES[index].id;
  seenInMemory = [...seen.filter((id) => id !== pickedId), pickedId].slice(-MAX_SEEN);
  try {
    browserStorage()?.setItem(SEEN_KEY, JSON.stringify(seenInMemory));
  } catch {
    // Storage can be unavailable. Keep the history for this page.
  }
  return index;
}

export function createReadRetellState({
  sampleMode = false, passageIndex, wpm = DEFAULT_READING_WPM, rng,
}: ReadRetellOptions = {}): ReadRetellState {
  const index = passageIndex !== undefined && Number.isFinite(passageIndex)
    ? passageIndex
    : rng !== undefined
      ? Math.floor(drawDrillRandom(createDrillSeed(rng)).draw * READ_RETELL_PASSAGES.length)
      : pickRandomPassageIndex();
  return {
    sampleMode,
    ...loadPassage(index, sampleMode),
    phase: 'intro',
    phaseElapsedMs: 0,
    playing: false,
    wpm: clampWpm(wpm),
    overspeed: false,
    wordIndex: 0,
    wordElapsedMs: 0,
    peekRemainingMs: 0,
    peeksUsed: 0,
    readMs: 0,
    completedPhases: 0,
    distilledText: '',
    delivery: null,
  };
}

/* ---------- Word cap & anchor matching ---------- */

export function countSynthesisWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

/** Keep distillation to one tight sentence of at most SYNTHESIS_MAX_WORDS words (no newlines). */
export function clampSynthesisWords(text: string): string {
  const clean = text.replace(/[\r\n]+/g, ' ');
  const tokens = clean.trim().split(/\s+/u).filter(Boolean);
  if (tokens.length <= SYNTHESIS_MAX_WORDS) return clean;
  // Allow trimming back down, block adding words past the cap.
  let count = 0;
  let end = clean.length;
  for (const match of clean.matchAll(/\S+/gu)) {
    count++;
    if (count === SYNTHESIS_MAX_WORDS) {
      end = (match.index ?? 0) + match[0].length;
      break;
    }
  }
  return clean.slice(0, end);
}

/** Check which passage anchors (or their primary words) show up in a typed distillation. */
export function matchedSynthesisAnchors(sentence: string, anchors: readonly string[]): string[] {
  const norm = sentence.normalize('NFKC').toLowerCase();
  if (!norm.trim()) return [];
  const words = new Set(norm.match(/[a-z0-9]+/gu) ?? []);
  return anchors.filter((anchor) => {
    const low = anchor.toLowerCase();
    if (norm.includes(low)) return true;
    const parts = (low.match(/[a-z0-9]+/gu) ?? []).filter((w) => w.length >= 4);
    return parts.length > 0 && parts.some((part) => words.has(part) || norm.includes(part.slice(0, Math.max(4, part.length - 1))));
  });
}

/* ---------- Setup & Controls ---------- */

export function nextReadRetellPassage(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? { ...state, ...loadPassage(state.passageIndex + 1, state.sampleMode) } : state;
}

const paceIsLive = ({ phase }: ReadRetellState) => phase === 'intro' || phase === 'read';

export function setReadRetellWpm(state: ReadRetellState, wpm: number): ReadRetellState {
  return paceIsLive(state) ? { ...state, wpm: clampWpm(wpm) } : state;
}

export function adjustReadRetellWpm(state: ReadRetellState, direction: number): ReadRetellState {
  return Number.isFinite(direction) ? setReadRetellWpm(state, state.wpm + Math.sign(direction) * WPM_STEP) : state;
}

export function toggleReadRetellOverspeed(state: ReadRetellState): ReadRetellState {
  return paceIsLive(state) ? { ...state, overspeed: !state.overspeed } : state;
}

/* ---------- Phases ---------- */

function enterPhase(state: ReadRetellState, phase: ReadRetellPhase): ReadRetellState {
  return { ...state, phase, phaseElapsedMs: 0, playing: phase === 'read', peekRemainingMs: 0 };
}

export function startReadRetell(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? enterPhase(state, 'read') : state;
}

export function startReadRetellPhase(state: ReadRetellState): ReadRetellState {
  return state.phase === 'beat' ? enterPhase(state, 'distill') : state;
}

export function pressReadRetell(state: ReadRetellState): ReadRetellState {
  switch (state.phase) {
    case 'intro':
      return startReadRetell(state);
    case 'read':
      return { ...state, playing: !state.playing };
    case 'beat':
      return startReadRetellPhase(state);
    default:
      return state;
  }
}

export function skipReadRetellPhase(state: ReadRetellState): ReadRetellState {
  return state.phase === 'read' ? enterPhase(state, 'beat') : state;
}

export function peekReadRetell(state: ReadRetellState): ReadRetellState {
  if (state.phase !== 'distill' || state.peekRemainingMs > 0) return state;
  return { ...state, peekRemainingMs: READ_RETELL_PEEK_MS, peeksUsed: state.peeksUsed + 1 };
}

/** Complete distillation by typing a <=18-word sentence OR logging a spoken distillation. */
export function submitSynthesisDistillation(
  state: ReadRetellState,
  delivery: SynthesisDelivery,
  text = '',
): ReadRetellState {
  if (state.phase !== 'distill') return state;
  const cleaned = delivery === 'typed' ? clampSynthesisWords(text).trim() : '';
  if (delivery === 'typed' && countSynthesisWords(cleaned) === 0) return state;
  return {
    ...enterPhase(state, 'done'),
    distilledText: cleaned,
    delivery,
    completedPhases: state.completedPhases + 1,
  };
}

export function readRetellEffectiveWpm(state: ReadRetellState): number {
  const sentence = state.overspeed ? state.tokens[state.wordIndex]?.sentenceIndex ?? 0 : 0;
  return Math.min(READ_RETELL_MAX_WPM, state.wpm * (1 + OVERSPEED_PER_SENTENCE) ** sentence);
}

export function readRetellWordMs(state: ReadRetellState): number {
  const token = state.tokens[state.wordIndex];
  return token ? getWordDurationMs(token, readRetellEffectiveWpm(state)) : 0;
}

function tickReading(state: ReadRetellState, deltaMs: number): ReadRetellState {
  if (!state.playing) return state;
  let next = state;
  let left = deltaMs;
  while (next.wordIndex < next.tokens.length) {
    const need = Math.max(0, readRetellWordMs(next) - next.wordElapsedMs);
    if (left < need) {
      const readMs = next.readMs + left;
      return { ...next, wordElapsedMs: next.wordElapsedMs + left, readMs, phaseElapsedMs: readMs };
    }
    left -= need;
    next = { ...next, wordIndex: next.wordIndex + 1, wordElapsedMs: 0, readMs: next.readMs + need };
  }
  return enterPhase({ ...next, completedPhases: next.completedPhases + 1 }, 'beat');
}

export function tickReadRetell(state: ReadRetellState, deltaMs: number): ReadRetellState {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  switch (state.phase) {
    case 'intro':
    case 'beat':
    case 'done':
      return state;
    case 'read':
      return tickReading(state, deltaMs);
    case 'distill':
      return {
        ...state,
        phaseElapsedMs: state.phaseElapsedMs + deltaMs,
        peekRemainingMs: Math.max(0, state.peekRemainingMs - deltaMs),
      };
  }
}

export function readRetellMeasuredWpm(state: ReadRetellState): number {
  return state.readMs >= MIN_PACE_MS ? Math.round(state.wordIndex / (state.readMs / 60_000)) : 0;
}

export function summarizeReadRetell(state: ReadRetellState, durationSec: number, earlyExit: boolean): DrillSummary {
  const wpm = readRetellMeasuredWpm(state);
  const wordsUsed = state.delivery === 'typed' ? countSynthesisWords(state.distilledText) : 0;
  const anchorsMatched = state.delivery === 'typed' ? matchedSynthesisAnchors(state.distilledText, state.anchors).length : 0;
  const deliveryLabel = state.delivery === 'typed'
    ? `Distilled in ${wordsUsed} word${wordsUsed === 1 ? '' : 's'}`
    : state.delivery === 'spoken' ? 'Distilled aloud' : '';
  return {
    drillId: 'read-retell',
    durationSec,
    earlyExit,
    metricLabel: [
      wpm > 0 && `${wpm} WPM`,
      deliveryLabel,
      state.peeksUsed > 0 && `${state.peeksUsed} peek${state.peeksUsed === 1 ? '' : 's'}`,
    ].filter(Boolean).join(' · '),
    metrics: {
      wpm,
      wordsUsed,
      anchorsCovered: anchorsMatched,
      anchorsTotal: state.anchors.length,
      peeksUsed: state.peeksUsed,
      completedPhases: state.completedPhases,
    },
  };
}
