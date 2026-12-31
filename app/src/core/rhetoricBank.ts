/**
 * Nº 07: RHETORIC — 160 Claude-audited five-choice logical reasoning arguments across 20 domains.
 * `choices[0]` is always the canonical best answer; the engine shuffles choice order per run.
 */
export type RhetoricTask =
  | 'FIND THE FLAW'
  | 'WEAKEN THIS'
  | 'HIDDEN ASSUMPTION'
  | 'RESOLVE THE PARADOX'
  | 'STRENGTHEN THIS';

export interface RhetoricItem {
  readonly id: string;
  readonly task: RhetoricTask;
  readonly passage: string;
  /** Single-line claim left visible once the passage tucks away. */
  readonly foldedClaim: string;
  /** Five choices; index 0 is always the canonical best answer before shuffling. */
  readonly choices: readonly [string, string, string, string, string];
  readonly explanation: string;
}

export const RHETORIC_BANK: readonly RhetoricItem[] = [
  {
    "id": "r001",
    "task": "FIND THE FLAW",
    "passage": "City hospital records show that twice as many cyclists as motorcyclists were treated for concussions last year. Because every trauma center reports head injuries under the same protocol, riding a bicycle must carry double the concussion risk of riding a motorcycle.",
    "foldedClaim": "Twice as many injured cyclists means cycling carries twice the concussion risk.",
    "choices": [
      "It ignores how many total cyclists and motorcyclists rode in the city.",
      "It overlooks whether trauma centers treated injuries from neighboring towns.",
      "It assumes concussion diagnoses were reviewed by the same physicians.",
      "It fails to account for helmets worn by older riders.",
      "It treats minor and severe injuries as equally expensive to treat."
    ],
    "explanation": "Raw injury counts cannot establish relative risk without comparing the total number of cyclists and motorcyclists exposed."
  },
  {
    "id": "r002",
    "task": "FIND THE FLAW",
    "passage": "Researchers interviewed two hundred adults over age ninety and found that nearly all of them drank black tea daily for decades. Based on this pattern, the study concludes that a daily black-tea habit substantially extends human lifespan.",
    "foldedClaim": "Nearly all interviewed ninety-year-olds drank tea, so daily tea extends life.",
    "choices": [
      "It never checks tea-drinking rates among people who died earlier.",
      "It fails to track which tea brands were most widely sold.",
      "It overlooks whether participants drank tea with milk or plain.",
      "It ignores whether green tea offers even stronger health benefits.",
      "It assumes two hundred interviewees represent every cultural tea tradition."
    ],
    "explanation": "Without checking how many non-survivors also drank tea daily, longevity cannot be attributed to black tea."
  },
  {
    "id": "r003",
    "task": "WEAKEN THIS",
    "passage": "A national health survey found that people who frequently visit physical therapists report significantly higher rates of chronic back pain than people who never go. Therefore, regular physical therapy sessions appear to worsen chronic back pain.",
    "foldedClaim": "Frequent physical-therapy visitors report more pain, so therapy worsens pain.",
    "choices": [
      "People usually start seeing physical therapists because back pain already developed.",
      "Some physical therapy clinics specialize in shoulder injuries rather than backs.",
      "Survey respondents often forget how many appointments they attended last year.",
      "Insurance plans typically limit covered physical therapy visits to twelve annually.",
      "Physical therapists generally recommend stretching routines alongside clinic visits."
    ],
    "explanation": "If existing back pain prompts people to seek therapy, the correlation reflects reverse causation rather than harm."
  },
  {
    "id": "r004",
    "task": "WEAKEN THIS",
    "passage": "Two years after a regional clinic network began offering free annual thyroid scans, diagnosed thyroid cancer cases in the region rose by sixty percent. Officials concluded that an environmental toxin must have recently entered the local water supply.",
    "foldedClaim": "Thyroid diagnoses jumped 60% after free scans, pointing to water toxins.",
    "choices": [
      "The free scans detected slow-growing tumors that previously went undiagnosed.",
      "Local water plants upgraded their chlorine filtration systems five years earlier.",
      "Neighboring regions do not offer free thyroid scans to residents.",
      "Patients often schedule thyroid scans during their routine summer checkups.",
      "Thyroid cancer survival rates have improved steadily over the past decade."
    ],
    "explanation": "Expanded screening naturally uncovers pre-existing cases, explaining the rise in diagnoses without any new water toxin."
  },
  {
    "id": "r005",
    "task": "HIDDEN ASSUMPTION",
    "passage": "In a supervised hospital trial, patients given a bitter herbal syrup recovered from bronchitis two days faster than patients given standard tablets. Prescribing this syrup to outpatients will therefore shorten average bronchitis recovery times nationwide.",
    "foldedClaim": "Hospital syrup sped recovery, so prescribing it to outpatients cuts recovery time.",
    "choices": [
      "Outpatients will actually take the bitter syrup without hospital supervision.",
      "Standard tablets cost more to manufacture than the herbal syrup.",
      "Hospital staff preferred administering liquid syrup over solid tablets.",
      "Bronchitis cases peak during the same winter months across all regions.",
      "Patients in the hospital trial had never taken herbal remedies before."
    ],
    "explanation": "The outpatient benefit requires unsupervised patients to comply with a bitter medicine they took under nurse supervision."
  },
  {
    "id": "r006",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A city banned trans fats in restaurant fryers, expecting heart-attack admissions to fall within three years. Because every restaurant complied with inspections, the policy must have reduced residents' overall intake of harmful dietary fats.",
    "foldedClaim": "Full restaurant compliance with the trans-fat ban reduced harmful fat intake.",
    "choices": [
      "Restaurants did not replace trans fats with equally harmful substitutes.",
      "Residents dined at local restaurants more often after the ban.",
      "Health inspectors checked every restaurant kitchen at least twice yearly.",
      "Trans fats had previously been banned in several neighboring cities.",
      "Local hospitals recorded heart-attack admissions using updated billing codes."
    ],
    "explanation": "Banning trans fats reduces harmful fat intake only if kitchens did not substitute equally unhealthy fats."
  },
  {
    "id": "r007",
    "task": "RESOLVE THE PARADOX",
    "passage": "A regional trauma center introduced a faster emergency triage system and hired additional surgeons. Yet over the next year, its overall patient mortality rate increased, even though survival rates improved within every individual injury-severity category.",
    "foldedClaim": "Survival rose in every severity tier, yet overall hospital mortality increased.",
    "choices": [
      "The center began receiving a much higher share of critically injured patients.",
      "Newly hired surgeons required several weeks of orientation before taking shifts.",
      "Ambulances from distant suburbs occasionally arrived during peak evening traffic.",
      "Minor-injury patients waited slightly longer in the lobby after triage.",
      "Hospital administrators revised the forms used to log routine outpatient visits."
    ],
    "explanation": "A larger share of critical cases raises overall mortality even while survival improves inside every severity group."
  },
  {
    "id": "r008",
    "task": "STRENGTHEN THIS",
    "passage": "Elementary schools that installed hallway hand-sanitizer dispensers recorded thirty percent fewer winter flu absences than nearby schools without dispensers. Public health officials argue that the dispensers themselves directly reduced classroom flu transmission across the district.",
    "foldedClaim": "Schools with sanitizer dispensers had 30% fewer flu absences, proving efficacy.",
    "choices": [
      "Both groups of schools had identical flu vaccination and cleaning policies.",
      "Students liked the scent of the sanitizer used in the dispensers.",
      "District officials purchased the dispensers from a local medical supplier.",
      "Winter temperatures were milder this year than in the previous decade.",
      "Teachers reminded parents to report student absences before nine each morning."
    ],
    "explanation": "Matching vaccination and cleaning policies rules out major confounders, strengthening the causal link to the dispensers."
  },
  {
    "id": "r009",
    "task": "FIND THE FLAW",
    "passage": "Every neighborhood in Millbrook saw its average commute time decrease over the past decade after light-rail stations opened nearby. Therefore, no individual commuter in Millbrook can be spending more time traveling to work now than ten years ago.",
    "foldedClaim": "Every neighborhood's average commute fell, so no individual's commute grew.",
    "choices": [
      "It assumes a falling neighborhood average precludes increases for some individuals.",
      "It ignores whether light-rail ticket prices increased over the decade.",
      "It relies on data from only one city instead of several.",
      "It fails to distinguish between bus riders and rail passengers.",
      "It overlooks whether downtown offices shortened standard workday hours."
    ],
    "explanation": "A group average can drop even while some individuals experience longer commutes, invalidating the universal conclusion."
  },
  {
    "id": "r010",
    "task": "WEAKEN THIS",
    "passage": "City engineers propose widening the congested Riverside Expressway from four lanes to six to cut peak-hour travel times by a third. They calculate that adding fifty percent more road capacity will permanently eliminate morning bottlenecks.",
    "foldedClaim": "Widening the expressway by 50% will permanently eliminate morning bottlenecks.",
    "choices": [
      "Faster initial speeds typically draw former transit riders and diverted drivers back.",
      "Construction crews will need eighteen months to finish repaving the shoulders.",
      "Nearby pedestrian bridges also require routine concrete maintenance next summer.",
      "Expressway tollbooths switched to electronic scanning several years ago.",
      "Some commuters prefer listening to radio broadcasts during morning drives."
    ],
    "explanation": "If extra road capacity attracts additional drivers, rising traffic volume refills the lanes and erodes time savings."
  },
  {
    "id": "r011",
    "task": "WEAKEN THIS",
    "passage": "After police placed automated speed cameras at the ten intersections with the highest crash totals last year, collisions at those ten sites fell by forty percent. The mayor credits the cameras with causing the entire reduction.",
    "foldedClaim": "Crashes fell 40% at the ten worst sites, so cameras caused the entire drop.",
    "choices": [
      "Unusually high single-year crash totals typically drop the next year regardless.",
      "Drivers received mailed notices two weeks after passing a camera.",
      "The city painted brighter crosswalk stripes in a distant suburban district.",
      "Camera maintenance fees consumed half of the revenue collected from fines.",
      "Several neighboring towns debated adopting similar speed cameras next year."
    ],
    "explanation": "Picking sites at a random statistical peak means crash counts naturally regress downward even without effective cameras."
  },
  {
    "id": "r012",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Making downtown bus rides free on weekdays will cut city-center air pollution by twenty percent. Ridership models predict that eliminating fares will double the number of daily bus trips taken across the downtown loop.",
    "foldedClaim": "Free buses will double ridership, cutting downtown air pollution by 20%.",
    "choices": [
      "Many of the new bus riders would otherwise have driven cars.",
      "Downtown parking garages will lower their hourly rates to stay competitive.",
      "City buses currently run on diesel rather than electric batteries.",
      "Fare collection machines require expensive monthly software updates.",
      "Most downtown commuters live outside the city's central boundary."
    ],
    "explanation": "Additional bus trips lower air pollution only if they replace car trips rather than walking or cycling."
  },
  {
    "id": "r013",
    "task": "HIDDEN ASSUMPTION",
    "passage": "To solve its housing shortage, the city council rezoned twelve commercial corridors to allow six-story apartment buildings. Because those parcels can legally hold fifteen thousand new units, the city's rental shortage will end within five years.",
    "foldedClaim": "Rezoning corridors for 15,000 units will end the rental shortage in five years.",
    "choices": [
      "Developers will find it financially viable to build on those parcels.",
      "Existing retail tenants support the council's updated zoning map.",
      "Every newly built apartment will have at least two bedrooms.",
      "Surrounding suburbs have also rezoned their commercial strips for housing.",
      "Current property owners bought their land more than twenty years ago."
    ],
    "explanation": "Legal zoning capacity creates housing only if developers can profitably finance and build the permitted apartments."
  },
  {
    "id": "r014",
    "task": "RESOLVE THE PARADOX",
    "passage": "After a metro authority extended its main subway line by four suburban stations, total daily subway ridership rose by eighteen percent. Surprisingly, peak-hour crowding inside trains approaching the downtown core actually decreased over the same period.",
    "foldedClaim": "Subway ridership rose 18% after extension, yet downtown peak crowding dropped.",
    "choices": [
      "The authority simultaneously increased train frequency and added longer railcars.",
      "Suburban riders bought monthly passes instead of single-ride paper tickets.",
      "The four new stations featured covered bicycle racks and retail kiosks.",
      "Construction of the extension finished two months ahead of its schedule.",
      "Ticket inspectors checked fares more frequently on late-night weekend trains."
    ],
    "explanation": "Running longer trains more frequently expands passenger capacity faster than ridership grows, lowering peak crowding."
  },
  {
    "id": "r015",
    "task": "RESOLVE THE PARADOX",
    "passage": "When Harbor City banned short-term tourist rentals in its historic district, long-term apartment vacancies inside that district quickly doubled. Yet citywide average rents continued climbing faster than in neighboring metropolitan areas throughout the following twelve months.",
    "foldedClaim": "Historic-district vacancies doubled after the ban, yet citywide rents surged.",
    "choices": [
      "The historic district accounts for only a tiny fraction of city apartments.",
      "Hotel room rates near the airport fell slightly during the winter.",
      "Several historic townhouses were repainted to comply with preservation rules.",
      "Tourists still visited the district's waterfront museums during weekend trips.",
      "Landlords in the district began requiring standard twelve-month leases."
    ],
    "explanation": "Doubling vacancies inside a tiny district cannot offset rising rental demand across the rest of the city."
  },
  {
    "id": "r016",
    "task": "STRENGTHEN THIS",
    "passage": "Six months after Elm Street replaced curbside parking with protected bike lanes, sales tax receipts at Elm Street shops climbed twelve percent. City planners conclude that adding the protected bike lanes boosted business for merchants along the corridor.",
    "foldedClaim": "Elm Street sales rose 12% after bike lanes came, so the lanes boosted business.",
    "choices": [
      "Similar nearby shopping streets that kept curbside parking saw flat sales.",
      "Cyclists voted Elm Street the most scenic corridor in a local poll.",
      "The bike lanes were painted bright green to improve nighttime visibility.",
      "Merchants along Elm Street extended their holiday window displays by a week.",
      "Citywide parking garage revenue remained steady during the same six months."
    ],
    "explanation": "Flat sales on comparable streets with parking rule out a broader retail boom, isolating the bike lanes' effect."
  },
  {
    "id": "r017",
    "task": "FIND THE FLAW",
    "passage": "Every individual wall panel in the new civic hall weighs less than half as much as a traditional concrete slab. Because each panel is unusually light, the entire civic hall will place less total load on its foundation than a conventional concrete building of the same size.",
    "foldedClaim": "Lighter wall panels guarantee the whole building puts less load on its foundation.",
    "choices": [
      "It overlooks whether the design requires far more panels or heavier framing.",
      "It fails to specify which quarry supplied aggregate for traditional slabs.",
      "It ignores whether interior acoustics differ between wall panel materials.",
      "It assumes builders completed the foundation before ordering wall panels.",
      "It relies on weight comparisons instead of measuring exterior wind resistance."
    ],
    "explanation": "Lighter individual panels do not ensure a lighter structure if extra panels or heavy framing add total weight."
  },
  {
    "id": "r018",
    "task": "WEAKEN THIS",
    "passage": "A timber-frame office design costs fifteen percent less to construct than an identical reinforced-concrete building. Because construction accounts for the largest single check a developer writes, choosing timber will minimize the building's total fifty-year ownership cost.",
    "foldedClaim": "Cheaper upfront timber construction minimizes 50-year total ownership cost.",
    "choices": [
      "Timber frames require far costlier moisture repairs and insurance over fifty years.",
      "Timber beams can be prefabricated indoors before arriving at the jobsite.",
      "Concrete production generates more carbon emissions than harvesting lumber.",
      "Architects often leave interior timber ceilings exposed for visual warmth.",
      "Construction lenders typically inspect blueprints before approving building loans."
    ],
    "explanation": "Higher ongoing repair and insurance expenses over fifty years can outweigh a fifteen-percent upfront construction savings."
  },
  {
    "id": "r019",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Laboratory tests showed that a new recycled-plastic paver costs the same to install as asphalt and resists vertical-load cracking twice as long. Paving coastal highways with these units will therefore halve long-term highway resurfacing expenses.",
    "foldedClaim": "Same-cost plastic pavers last twice as long in labs, halving highway costs.",
    "choices": [
      "Salt spray and weather will not degrade the pavers faster than asphalt.",
      "Drivers prefer the darker surface color of recycled-plastic pavers.",
      "Recycled plastic comes primarily from household bottles rather than industrial scrap.",
      "Asphalt paving crews can finish one mile of highway per night.",
      "Several inland parking lots have already been surfaced with similar pavers."
    ],
    "explanation": "Lab load durability halves coastal resurfacing costs only if outdoor weather and salt do not prematurely ruin the pavers."
  },
  {
    "id": "r020",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A bridge contractor plans to hire a second crane crew so steel girders can be lifted twice as fast. Project managers therefore predict that the bridge's overall completion date will move forward by three months.",
    "foldedClaim": "Doubling girder-lifting speed with a second crane cuts three months off completion.",
    "choices": [
      "Girder lifting is currently the bottleneck delaying subsequent construction steps.",
      "The second crane crew earns the same hourly wage as the first.",
      "Steel suppliers deliver girders by river barge rather than freight rail.",
      "The bridge spans a navigable waterway with strict shipping clearances.",
      "Project managers used digital scheduling software to draft the timeline."
    ],
    "explanation": "Speeding up girder lifting shortens the overall schedule only if later construction tasks are actually waiting on girders."
  },
  {
    "id": "r021",
    "task": "RESOLVE THE PARADOX",
    "passage": "After an office complex installed triple-pane windows and ultra-efficient heat pumps, engineering audits confirmed a forty-percent drop in electricity needed per degree of cooling. Yet the complex's total summer electricity bill rose slightly the next year.",
    "foldedClaim": "Cooling efficiency jumped 40%, yet total summer electricity bills rose.",
    "choices": [
      "Tenants expanded evening office hours and kept thermostats set much colder.",
      "Window installers sealed exterior frames using weatherproof silicone caulk.",
      "The building won a regional architectural award for daylight design.",
      "Heat pumps operate more quietly than older rooftop compressor units.",
      "Engineering audits were conducted during a typical weekday afternoon."
    ],
    "explanation": "Longer operating hours and colder thermostat settings can raise total electricity use despite far more efficient cooling."
  },
  {
    "id": "r022",
    "task": "RESOLVE THE PARADOX",
    "passage": "A state bridge agency switched from visual inspections to high-resolution drone imaging and ultrasonic sensors. Within a year, the number of bridges flagged as structurally deficient jumped by thirty-five percent, even though no severe floods or earthquakes had occurred.",
    "foldedClaim": "Flagged deficient bridges jumped 35% with no storms after adopting drone sensors.",
    "choices": [
      "The sensors uncovered internal cracks that earlier visual checks could not see.",
      "Drone operators completed safety certification before inspecting highway overpasses.",
      "Older steel bridges require periodic repainting to prevent surface rust.",
      "State legislators approved extra maintenance funding for rural county roads.",
      "Heavy freight trucks are prohibited from using narrow historic bridges."
    ],
    "explanation": "More sensitive inspection tools detect pre-existing hidden cracks, raising flagged counts without any new structural damage."
  },
  {
    "id": "r023",
    "task": "STRENGTHEN THIS",
    "passage": "During a magnitude-6.5 earthquake, every apartment building retrofitted with base-isolation bearings escaped structural damage, whereas half of nearby unretrofitted buildings suffered severe cracking. Engineers conclude that the base-isolation retrofits themselves protected those buildings from earthquake damage.",
    "foldedClaim": "Zero retrofitted buildings cracked while half of others did, proving bearings worked.",
    "choices": [
      "Sensors recorded seventy percent less shaking above the bearings than below them.",
      "Base-isolation bearings are made from alternating layers of rubber and steel.",
      "Retrofitting work took place without forcing residents to move out.",
      "Earthquake sensors recorded the strongest shaking twenty seconds after onset.",
      "City codes now require base isolation on all newly built hospitals."
    ],
    "explanation": "Direct sensor evidence showing drastically reduced shaking above the bearings confirms the protective mechanism in action."
  },
  {
    "id": "r024",
    "task": "STRENGTHEN THIS",
    "passage": "Architects claim that installing perforated wood panels in a noisy library atrium reduced reverberation enough to improve reading comprehension. Visitors surveyed after the renovation reported that the atrium felt noticeably calmer and easier to concentrate in.",
    "foldedClaim": "Perforated wood panels cut reverberation and improved library reading comprehension.",
    "choices": [
      "Acoustic meters measured shorter echo decay and test scores rose after installation.",
      "The wood panels were sourced from sustainably managed regional forests.",
      "Library attendance increased slightly during final exam week in December.",
      "Several visitors praised the warm color of the oak ceiling slats.",
      "Librarians moved the return desk closer to the main entrance."
    ],
    "explanation": "Objective acoustic measurements and improved comprehension test scores directly verify both the noise drop and cognitive gain."
  },
  {
    "id": "r025",
    "task": "FIND THE FLAW",
    "passage": "Marine biologists know that healthy coral reefs always require clear, low-nutrient ocean water to thrive. Because water testing around Reef Island confirms unusually clear, low-nutrient water, the island's coral reef must be thriving.",
    "foldedClaim": "Healthy reefs need clear low-nutrient water; Reef Island has it, so it thrives.",
    "choices": [
      "It treats a necessary condition for reef health as sufficient to guarantee it.",
      "It relies on water samples taken near the island's southern cove.",
      "It ignores whether tourist boats anchor near neighboring rocky shoals.",
      "It fails to measure how deeply sunlight penetrates muddy rivers.",
      "It assumes coral reefs grow at the same speed in every ocean."
    ],
    "explanation": "Clear, low-nutrient water is necessary for healthy coral, but heat waves or disease can still harm a reef."
  },
  {
    "id": "r026",
    "task": "FIND THE FLAW",
    "passage": "Volunteer birdwatchers logged twice as many bald eagle sightings near paved parkways as inside remote wilderness preserves last year. Wildlife officials cited this log as evidence that eagles prefer roadside habitats over remote forests.",
    "foldedClaim": "Volunteers logged twice as many roadside eagles, so eagles prefer roadsides.",
    "choices": [
      "It overlooks that far more birdwatchers visit paved parkways than remote preserves.",
      "It fails to record whether eagles were perched or flying overhead.",
      "It excludes nocturnal owls from the annual wildlife sighting tally.",
      "It relies on volunteer binoculars rather than satellite tracking collars.",
      "It assumes bald eagles migrate along the same routes each autumn."
    ],
    "explanation": "More roadside sightings likely reflect where volunteers spend time rather than where bald eagles prefer to live."
  },
  {
    "id": "r027",
    "task": "WEAKEN THIS",
    "passage": "Over the past five years, a coastal bay banned commercial crab traps, and local sea-otter populations grew by forty percent. Marine conservationists argue that eliminating accidental entanglements in crab traps drove the rapid recovery of the bay's otters.",
    "foldedClaim": "Otters grew 40% after a crab-trap ban, proving entanglement cuts drove recovery.",
    "choices": [
      "Nearby bays without trap bans saw identical otter growth after kelp rebounded.",
      "Commercial crabbers moved their boats to deeper waters outside the bay.",
      "Sea otters also eat sea urchins and clams when crabs are scarce.",
      "State rangers issued twelve fines for illegal trapping during the first year.",
      "Tourism along the bay's boardwalk rose slightly during summer months."
    ],
    "explanation": "Identical otter growth in unbanned bays where kelp recovered points to habitat rebound rather than the trap ban."
  },
  {
    "id": "r028",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A timber company plans to offset its factory's carbon emissions by planting ten thousand fast-growing pine saplings on cleared hillside land. Because mature pines store that exact amount of carbon, the factory will achieve net-zero emissions.",
    "foldedClaim": "Planting 10,000 pines offsets factory emissions to achieve net-zero.",
    "choices": [
      "The saplings will survive to maturity without burning or being logged.",
      "Native oak trees grow more slowly than fast-growing pine species.",
      "The company already owns the hillside land where saplings are planted.",
      "Factory smokestacks are inspected annually by regional air-quality boards.",
      "Local residents use the hillside trails for weekend hiking."
    ],
    "explanation": "Offsetting emissions with saplings requires the trees to actually survive to maturity and retain stored carbon."
  },
  {
    "id": "r029",
    "task": "RESOLVE THE PARADOX",
    "passage": "Park biologists reintroduced gray wolves to a valley hoping to reduce overgrazing by elk. Within three years, riverbank willow trees flourished and beaver colonies tripled, even though the valley's total elk population barely declined.",
    "foldedClaim": "Willows and beavers boomed after wolf reintroduction, though elk numbers held.",
    "choices": [
      "Elk avoided open riverbanks where wolves hunted, letting streamside willows regrow.",
      "Wolves occasionally traveled outside park borders during harsh winter storms.",
      "Park rangers tagged forty elk with radio collars before wolves arrived.",
      "Spring snowmelt filled the valley's main river slightly earlier than usual.",
      "Beavers generally build dams using fallen branches rather than pine trunks."
    ],
    "explanation": "Wolves altered where elk grazed rather than how many survived, freeing riverbank willows to recover and sustain beavers."
  },
  {
    "id": "r030",
    "task": "RESOLVE THE PARADOX",
    "passage": "A mountain weather station recorded three of its coldest winter days in a century during the past five years. Yet climatologists analyzing that same station's records confirmed that its five-year average temperature was the warmest ever measured.",
    "foldedClaim": "A station hit record winter lows yet logged its warmest five-year average.",
    "choices": [
      "Far warmer nights and prolonged summer heat waves outweighed brief cold snaps.",
      "Technicians recalibrated the station's wind-speed gauge twice during the decade.",
      "Neighboring valleys received slightly less autumn rainfall than historical norms.",
      "The weather station sits two hundred meters above the town's main square.",
      "Meteorologists publish daily temperature highs in local newspapers each morning."
    ],
    "explanation": "Three extreme cold days barely pull down a five-year mean when temperatures stay consistently warmer across other seasons."
  },
  {
    "id": "r031",
    "task": "STRENGTHEN THIS",
    "passage": "Neighborhoods with mature street trees record afternoon summer pavement temperatures up to six degrees cooler than treeless blocks nearby. Urban ecologists argue that planting shade trees directly cools neighborhood microclimates rather than merely coinciding with cooler hilltop locations.",
    "foldedClaim": "Tree-lined blocks are 6 degrees cooler, showing shade trees directly cool streets.",
    "choices": [
      "Blocks that lost trees to storms quickly warmed to match treeless streets.",
      "Residents on tree-lined streets reported higher satisfaction with park benches.",
      "Older neighborhoods tend to have narrower sidewalks than newer subdivisions.",
      "City arborists watered newly planted saplings twice weekly during droughts.",
      "Asphalt absorbs more midday sunlight than light-colored concrete sidewalks."
    ],
    "explanation": "Immediate warming after storm-driven tree loss isolates canopy shade as the cause rather than neighborhood elevation."
  },
  {
    "id": "r032",
    "task": "STRENGTHEN THIS",
    "passage": "Towns downstream of restored coastal marshes suffered half as much storm-surge flooding during Hurricane Marta as comparable towns behind concrete seawalls. Hydrologists conclude that restored marshes absorb storm-surge energy more effectively than concrete seawalls do.",
    "foldedClaim": "Marsh towns flooded half as much, so marshes absorb surges better than seawalls.",
    "choices": [
      "Offshore gauges recorded equally strong surges approaching both groups of towns.",
      "Restored marshes also provide nesting habitat for migratory shorebirds.",
      "Concrete seawalls cost municipalities more to repair after salt corrosion.",
      "Hurricane Marta made landfall two hours before high tide peaked.",
      "Coastal residents evacuated inland twelve hours before the storm arrived."
    ],
    "explanation": "Equal incoming surges rule out the possibility that marsh towns flooded less simply because a weaker surge reached them."
  },
  {
    "id": "r033",
    "task": "FIND THE FLAW",
    "passage": "Either farms continue using synthetic nitrogen fertilizers or global grain harvests will collapse by forty percent. Since no society can tolerate a forty-percent drop in grain supply, synthetic fertilizer use must remain at current levels indefinitely.",
    "foldedClaim": "Keep current synthetic fertilizer levels or suffer a 40% grain collapse.",
    "choices": [
      "It ignores partial reductions or alternative methods that preserve grain yields.",
      "It overlooks that fertilizer prices fluctuate with natural gas markets.",
      "It assumes every country grows the exact same varieties of wheat.",
      "It fails to mention how long harvested grain can sit in silos.",
      "It relies on global totals instead of individual farm profit margins."
    ],
    "explanation": "Presenting only full current use or harvest collapse ignores middle paths like precision dosing or crop rotation."
  },
  {
    "id": "r034",
    "task": "FIND THE FLAW",
    "passage": "Switching from monoculture corn to cover-cropped fields lowered Farmer Lin's corn yield per acre by eight percent. Because lower harvest volume means less revenue, adopting cover crops was clearly a financial mistake for Lin.",
    "foldedClaim": "Cover crops cut Lin's corn yield 8%, so they were a financial mistake.",
    "choices": [
      "It equates lower revenue with lower profit, ignoring potential cost savings.",
      "It assumes Farmer Lin planted the same corn hybrid as her neighbors.",
      "It fails to specify which cover-crop seeds were sown in autumn.",
      "It overlooks whether local grain elevators stayed open on weekends.",
      "It relies on one farm's harvest rather than a regional census."
    ],
    "explanation": "Lower revenue can still raise net profit if cover crops cut Lin's fertilizer, herbicide, or fuel expenses."
  },
  {
    "id": "r035",
    "task": "WEAKEN THIS",
    "passage": "A consumer survey found that households buying mostly organic produce visit emergency rooms twenty percent less often than households buying conventional produce. The report concludes that eating organic produce dramatically lowers acute illness risk.",
    "foldedClaim": "Organic shoppers visit ERs 20% less, proving organic food cuts illness.",
    "choices": [
      "Organic-produce buyers have higher incomes and better preventive medical care.",
      "Organic apples generally cost more per pound than conventional varieties.",
      "Some grocery chains display organic greens near the store entrance.",
      "Survey participants answered questions online rather than by telephone.",
      "Organic certification requires farms to avoid synthetic pesticides for three years."
    ],
    "explanation": "Higher incomes and better preventive care explain fewer ER visits without crediting organic produce for lower illness."
  },
  {
    "id": "r036",
    "task": "WEAKEN THIS",
    "passage": "In one arid farm valley, drip-irrigation systems use forty percent less water per acre than traditional flood irrigation. Regional water managers therefore project that funding drip conversions across the valley will reduce total aquifer withdrawals by forty percent.",
    "foldedClaim": "Drip irrigation uses 40% less water per acre, cutting aquifer draw by 40%.",
    "choices": [
      "Farmers often expand planted acreage or switch to thirstier crops after converting.",
      "Drip tubing requires annual flushing to clear mineral sediment from emitters.",
      "Flood irrigation has been practiced in the valley for over a century.",
      "Equipment dealers offered free installation workshops for participating growers.",
      "Aquifer levels are monitored monthly using deep observation wells."
    ],
    "explanation": "Expanding irrigated acreage or planting water-intensive crops absorbs per-acre savings, preventing a forty-percent drop in total withdrawals."
  },
  {
    "id": "r037",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A new tasteless edible coating keeps supermarket strawberries fresh for six extra days before molding. Food-policy analysts predict that applying this coating to all commercial strawberries will cut household strawberry waste in half nationwide.",
    "foldedClaim": "Coating keeps strawberries fresh 6 extra days, halving household berry waste.",
    "choices": [
      "Mold spoilage causes most household strawberry waste rather than other factors.",
      "Grocery stores will sell coated strawberries in recyclable cardboard trays.",
      "The edible coating is derived from plant waxes rather than beeswax.",
      "Consumers buy more strawberries during summer months than in winter.",
      "Strawberry growers harvest berries by hand to avoid bruising the fruit."
    ],
    "explanation": "Delaying mold cuts waste in half only if mold spoilage accounts for most strawberries discarded in households."
  },
  {
    "id": "r038",
    "task": "RESOLVE THE PARADOX",
    "passage": "Ideal spring rains produced the largest regional cherry harvest in twenty years, with orchard yields rising thirty percent above normal. Yet total net income across the region's cherry growers dropped sharply compared with the previous average season.",
    "foldedClaim": "Cherry yields jumped 30% in a bumper year, yet grower income fell sharply.",
    "choices": [
      "The sudden oversupply crashed wholesale cherry prices faster than volume rose.",
      "Orchard owners hired seasonal crews to prune branches in late winter.",
      "Regional supermarkets displayed local cherries near imported summer peaches.",
      "Most cherry trees in the valley belong to two popular sweet varieties.",
      "Cold-storage warehouses remained open an extra hour each evening during harvest."
    ],
    "explanation": "When excess supply drives wholesale prices down faster than output rises, total grower revenue and net income fall."
  },
  {
    "id": "r039",
    "task": "STRENGTHEN THIS",
    "passage": "Apple orchards bordered by wildflower strips harvested twenty-two percent more marketable fruit per tree than nearby orchards bordered by mowed grass. Agronomists argue that wildflower strips attract native bees that directly boost apple pollination.",
    "foldedClaim": "Orchards with wildflower strips yielded 22% more apples due to native bees.",
    "choices": [
      "Netting trees to exclude native bees erased the wildflower orchards' yield advantage.",
      "Wildflower strips bloomed in bright shades of purple and yellow.",
      "Apple consumers increasingly prefer crisp red varieties over tart green ones.",
      "Mowing grass borders consumes diesel fuel throughout the summer season.",
      "Some orchard owners also kept honeybee hives near their packing barns."
    ],
    "explanation": "Showing the yield gain disappears when native bees are excluded directly confirms bees caused the extra harvest."
  },
  {
    "id": "r040",
    "task": "STRENGTHEN THIS",
    "passage": "After dairy cooperatives installed solar-powered milk chillers at rural collection depots, rejected sour milk shipments fell by sixty percent. Analysts credit the rapid on-site chilling with preserving milk quality during long truck trips to urban dairies.",
    "foldedClaim": "Solar milk chillers cut sour shipments 60% by preserving milk before transport.",
    "choices": [
      "Rejection rates stayed unchanged at depots whose chillers were delayed in delivery.",
      "Solar panels require periodic wiping to remove road dust in dry seasons.",
      "Urban dairies packaged chilled milk into both glass bottles and paper cartons.",
      "Cooperative members voted on which depots would receive the first chillers.",
      "Milk consumption in nearby towns rose slightly during school terms."
    ],
    "explanation": "Unchanged rejection rates at depots still awaiting chillers make region-wide causes such as cooler weather unlikely, supporting the chillers' impact."
  },
  {
    "id": "r041",
    "task": "FIND THE FLAW",
    "passage": "A regional bakery raised its sourdough prices by 20 percent, causing unit sales to fall sharply and total sourdough revenue to drop 5 percent. Concluding that the price hike lowered profitability, the owner immediately restored the original prices.",
    "foldedClaim": "Lower revenue after a price hike proves the hike reduced profit.",
    "choices": [
      "Ignores whether selling fewer loaves cut costs enough to raise profit.",
      "Assumes buyers who stopped purchasing sourdough switched to rival bakeries.",
      "Fails to consider whether customers noticed the 20 percent increase.",
      "Treats a drop in unit sales as evidence of lower product quality.",
      "Overlooks the possibility that revenue on other pastries also declined."
    ],
    "explanation": "Revenue ignores costs; selling fewer loaves at higher margins can still leave net profit higher than before."
  },
  {
    "id": "r042",
    "task": "WEAKEN THIS",
    "passage": "Last spring, a supermarket chain replaced paper coupons with a smartphone loyalty app, and average checkout basket size rose 14 percent over the next quarter. Executives argue the app encourages shoppers to buy more items per visit.",
    "foldedClaim": "The loyalty app caused shoppers to buy larger baskets per visit.",
    "choices": [
      "Thrifty shoppers who bought small baskets stopped visiting after paper coupons ended.",
      "Developing and maintaining the smartphone app cost more than printing paper coupons.",
      "Several competing supermarkets introduced similar loyalty apps during the following autumn.",
      "Some app users still prefer receiving printed receipts at the checkout register.",
      "Store managers reported slightly fewer checkout errors after paper coupons disappeared."
    ],
    "explanation": "If small-basket shoppers left, average basket size rises mechanically without anyone buying more per visit."
  },
  {
    "id": "r043",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Self-checkout kiosks at Northgate Hardware process customer purchases 30 percent faster than staffed registers. Because transactions finish sooner, store executives plan to cut cashier hours by 30 percent without lengthening customer wait times.",
    "foldedClaim": "Faster kiosks allow cutting cashier hours 30% without longer waits.",
    "choices": [
      "Kiosks will not require staff troubleshooting that offsets their faster checkout speed.",
      "Most hardware shoppers prefer scanning bulky items without employee help.",
      "Competitor hardware stores already operate more self-checkout kiosks than staffed lanes.",
      "Cashier wages represent the single largest operating expense for Northgate Hardware.",
      "Customer foot traffic will decline slightly after the new kiosks are installed."
    ],
    "explanation": "If kiosks frequently need employee intervention, cutting cashier hours would still lengthen queues."
  },
  {
    "id": "r044",
    "task": "RESOLVE THE PARADOX",
    "passage": "Six months after a video streaming service launched a cheaper ad-supported subscription tier, its total subscriber base expanded by 18 percent. Surprisingly, even though many existing members downgraded to the cheaper plan, average revenue per user increased by 6 percent.",
    "foldedClaim": "Users downgraded to a cheaper tier, yet revenue per user rose.",
    "choices": [
      "Ad revenue generated per budget-tier viewer exceeded the subscription fee reduction.",
      "The streaming service licensed fewer new movies during that six-month period.",
      "Competitors raised their ad-free subscription prices during the same quarter.",
      "New subscribers watched slightly fewer hours per week than longtime members.",
      "Customer support costs per subscriber fell after the new tier launched."
    ],
    "explanation": "Advertising income more than offset lower subscription fees, lifting total revenue per user despite downgrades."
  },
  {
    "id": "r045",
    "task": "STRENGTHEN THIS",
    "passage": "Two beachfront hotels in the same resort town renovated their rooms in April, but only Harborview also adopted dynamic nightly pricing. Over the summer, Harborview's occupancy rate beat its rival by 11 percentage points, leading analysts to credit dynamic pricing.",
    "foldedClaim": "Dynamic pricing caused Harborview's 11-point occupancy lead over its rival.",
    "choices": [
      "Both hotels posted nearly identical occupancy rates for five consecutive prior summers.",
      "Dynamic pricing software is widely used by airlines and urban business hotels.",
      "Harborview spent slightly more on lobby artwork than its beachfront competitor did.",
      "Overall tourist arrivals in the resort town reached a ten-year high that summer.",
      "Harborview's guests rated the renovated rooms favorably in post-stay online surveys."
    ],
    "explanation": "Matching historical occupancy rules out a preexisting advantage and isolates dynamic pricing as the differentiator."
  },
  {
    "id": "r046",
    "task": "FIND THE FLAW",
    "passage": "Every branch of a coffee chain that stays open past 8 p.m. ranks in the top half of the company for daily sales. Regional managers therefore propose extending evening hours nationwide so every branch performs above the company average.",
    "foldedClaim": "Extending evening hours will put every branch above the company average.",
    "choices": [
      "Assumes every branch can simultaneously outperform the average of all branches.",
      "Ignores whether evening customers prefer decaffeinated coffee over espresso drinks.",
      "Confuses a branch's daily sales volume with its annual customer loyalty.",
      "Overlooks that some branches already open earlier in the morning than others.",
      "Relies on sales figures from urban stores without checking suburban rent costs."
    ],
    "explanation": "Mathematically, every branch cannot exceed the group average; raising all sales raises the average too."
  },
  {
    "id": "r047",
    "task": "WEAKEN THIS",
    "passage": "A trade survey of restaurants that survived a severe local recession found that 80 percent maintained their pre-recession advertising budgets. Citing this result, the trade association urges struggling diners never to cut marketing spend during downturns.",
    "foldedClaim": "Survivors kept ad budgets intact, so keeping ad spend aids survival.",
    "choices": [
      "About 80 percent of bankrupt restaurants also kept their ad budgets unchanged.",
      "Restaurants that survived tended to update their menus more frequently than before.",
      "Advertising rates in local newspapers declined slightly during the economic downturn.",
      "Some surviving restaurants relied mainly on word of mouth rather than paid ads.",
      "Several trade association board members own regional restaurant marketing agencies."
    ],
    "explanation": "If failed restaurants kept ad budgets at the same rate, unchanged ad spend shows no link to survival."
  },
  {
    "id": "r048",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A parcel-delivery firm aims to cut warehouse staff turnover in half this year. Because exit interviews show departing workers most frequently complain about rigid shift schedules, management plans to allow flexible start times to achieve its retention target.",
    "foldedClaim": "Flexible start times will halve turnover because workers cite rigid shifts.",
    "choices": [
      "Flexible start times will persuade enough would-be leavers to remain employed.",
      "Competing warehouses in the region do not currently offer flexible shift schedules.",
      "Flexible start times will also raise hourly package-sorting speed on busy days.",
      "Exit interviews accurately capture the complaints of employees who choose to stay.",
      "Warehouse managers receive annual bonuses tied directly to lowering staff turnover."
    ],
    "explanation": "Addressing a frequent complaint cuts turnover in half only if the change actually keeps workers from quitting."
  },
  {
    "id": "r049",
    "task": "RESOLVE THE PARADOX",
    "passage": "Two years after a city tripled fines for illegal commercial dumping, municipal inspectors issued 40 percent fewer dumping citations. Yet during the same period, city crews hauled away far more illegally dumped construction debris from vacant lots than before.",
    "foldedClaim": "Dumping citations fell 40% after higher fines, yet illegal debris grew.",
    "choices": [
      "Steeper fines pushed haulers to dump overnight when municipal inspectors were off duty.",
      "Commercial landfill tipping fees stayed flat throughout the two-year period.",
      "The city hired additional crews to sweep major downtown boulevards each week.",
      "Most fined contractors paid their penalties promptly without contesting them in court.",
      "Residential recycling participation rose steadily across nearly every neighborhood."
    ],
    "explanation": "Shifting dumping to unmonitored night hours explains fewer citations alongside increased illegal debris."
  },
  {
    "id": "r050",
    "task": "STRENGTHEN THIS",
    "passage": "Every commercial lease drafted by Meridian Properties requires formal mediation before either party can file a lawsuit. Because Meridian faces half as many tenant lawsuits as comparable office landlords, its general counsel claims mandatory mediation resolves disputes before court.",
    "foldedClaim": "Mandatory mediation explains why Meridian faces half as many tenant lawsuits.",
    "choices": [
      "Meridian tenants initiate formal lease disputes at the same rate as peer buildings.",
      "Mediation sessions typically cost less per hour than hiring trial attorneys.",
      "Meridian's office buildings are located primarily in the city's central business district.",
      "Several rival landlords recently asked Meridian's counsel for sample lease wording.",
      "Local judges generally encourage businesses to settle contract disagreements out of court."
    ],
    "explanation": "Equal dispute rates show Meridian resolves more conflicts before court rather than merely facing fewer disputes."
  },
  {
    "id": "r051",
    "task": "FIND THE FLAW",
    "passage": "Under municipal code, no food truck may legally operate downtown without passing a semi-annual sanitation inspection. Because Spice Cart passed its sanitation inspection last week, its owner insists the city cannot legally bar the truck from downtown streets.",
    "foldedClaim": "Passing sanitation inspection guarantees legal permission to operate downtown.",
    "choices": [
      "Treats a necessary condition for legal operation as sufficient to guarantee permission.",
      "Assumes sanitation standards are enforced identically across every city neighborhood.",
      "Overlooks the possibility that the inspection certificate could later be misplaced.",
      "Relies on a vendor's self-interested reading of municipal health statistics.",
      "Confuses past inspection compliance with future food-safety performance."
    ],
    "explanation": "Passing inspection is required, not sufficient; other permits, parking rules, or zoning limits could still bar operation."
  },
  {
    "id": "r052",
    "task": "WEAKEN THIS",
    "passage": "After coastal Riverview banned single-use plastic grocery bags, litter along its beaches fell 35 percent within a year. Neighboring inland Oakdale's council argues passing the exact same grocery-bag ban will achieve a similar drop in its highway litter.",
    "foldedClaim": "Riverview's grocery-bag ban will similarly reduce Oakdale's highway litter.",
    "choices": [
      "Oakdale's highway litter consists almost entirely of cans and fast-food wrappers.",
      "Oakdale has slightly more grocery stores per capita than coastal Riverview does.",
      "Reusable cloth bags take more energy to manufacture than thin plastic bags.",
      "Riverview's ban applied to small corner markets as well as large supermarkets.",
      "Several Oakdale grocers already offer small discounts to shoppers bringing reusable bags."
    ],
    "explanation": "If grocery bags make up almost none of Oakdale's highway litter, banning them cannot match Riverview's drop."
  },
  {
    "id": "r053",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A proposed statute imposes steep personal fines on corporate executives whose firms miss mandatory chemical-spill reporting deadlines. Lawmakers supporting the bill argue these penalties will ensure companies promptly disclose spills instead of hiding them.",
    "foldedClaim": "Personal fines for late reporting will ensure prompt chemical-spill disclosure.",
    "choices": [
      "Executives believe hidden spills are likely enough to be caught to deter concealment.",
      "Chemical manufacturers currently employ dedicated staff to draft environmental compliance filings.",
      "Steep corporate fines have historically generated significant revenue for state agencies.",
      "Most chemical spills occur during highway transport rather than inside factories.",
      "Lawmakers consulted industry trade associations before finalizing the bill's penalty amounts."
    ],
    "explanation": "Penalties deter concealment only if executives expect hidden spills to face a credible risk of detection."
  },
  {
    "id": "r054",
    "task": "RESOLVE THE PARADOX",
    "passage": "Regulators mandated plain-language warranties on major household appliances to curb consumer confusion and legal disputes. Yet over the next two years, consumer lawsuits alleging breached warranty terms rose 25 percent even though appliance defect rates stayed unchanged.",
    "foldedClaim": "Clearer warranties coincided with 25% more lawsuits despite steady defects.",
    "choices": [
      "Plain wording helped buyers spot warranty breaches hidden in prior dense legal text.",
      "Appliance manufacturers slightly shortened the average duration of standard product warranties.",
      "Online reviews of major household appliances became more detailed during that period.",
      "Small-claims court filing fees remained unchanged across most jurisdictions during those years.",
      "Retailers began offering optional extended service plans at the checkout counter."
    ],
    "explanation": "Readable terms enabled consumers to recognize actionable violations they previously missed in legalistic fine print."
  },
  {
    "id": "r055",
    "task": "STRENGTHEN THIS",
    "passage": "After a state replaced cash bail with automated risk assessments for nonviolent offenses, missed court appearances fell 12 percent. Critics credit a new text-reminder system launched the same month, but justice officials maintain risk assessments drove the improvement.",
    "foldedClaim": "Risk assessments, not text reminders, reduced missed court appearances by 12%.",
    "choices": [
      "Counties using risk assessments without text reminders saw the same 12 percent drop.",
      "Text-reminder systems cost far less to operate than automated risk-assessment software.",
      "Most defendants charged with nonviolent offenses owned cell phones able to receive texts.",
      "Several neighboring states announced plans to study the state's bail reforms closely.",
      "Court clerks reported spending less administrative time processing bail paperwork each week."
    ],
    "explanation": "An identical drop where text reminders were absent isolates risk assessments as the active cause."
  },
  {
    "id": "r056",
    "task": "FIND THE FLAW",
    "passage": "No resident living near the Harbor Rooftop Lounge has ever filed a formal municipal noise complaint against the venue. The lounge's attorney therefore argues that its weekend music has consistently complied with the city's decibel limits.",
    "foldedClaim": "Zero noise complaints prove the lounge complied with decibel limits.",
    "choices": [
      "Infers compliance with legal limits solely from the absence of formal complaints.",
      "Assumes weekend concerts attract larger crowds than weekday dining hours do.",
      "Fails to specify how many apartments overlook the lounge's outdoor terrace.",
      "Confuses municipal decibel regulations with private residential lease agreements.",
      "Relies on testimony from an attorney rather than an acoustic engineer."
    ],
    "explanation": "Neighbors may tolerate excessive noise or skip filing complaints, so zero complaints do not prove compliance."
  },
  {
    "id": "r057",
    "task": "WEAKEN THIS",
    "passage": "After a software team deployed an automated code-review assistant, median pull-request merge time dropped from two days to four hours. Engineering leaders conclude the tool dramatically accelerated thorough peer review without sacrificing quality.",
    "foldedClaim": "Faster merge times show the bot accelerated thorough code reviews.",
    "choices": [
      "Developers began splitting changes into tiny trivial edits that bypass human review.",
      "The automated assistant occasionally flagged minor style formatting issues in older files.",
      "Senior engineers continued to write technical design documents before major feature launches.",
      "The team added two junior developers shortly before adopting the review assistant.",
      "Automated build servers also received a memory upgrade six months earlier."
    ],
    "explanation": "Splitting edits to dodge human review shrinks merge time while undermining thoroughness, refuting the leaders' conclusion."
  },
  {
    "id": "r058",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Industry incident reports show that 70 percent of corporate data breaches last year began with stolen employee passwords. A security chief argues that requiring physical hardware login keys for all staff will eliminate most breach risk at her company.",
    "foldedClaim": "Hardware login keys will eliminate most breach risk by stopping stolen passwords.",
    "choices": [
      "Attackers will not readily shift to exploiting unpatched software once passwords fail.",
      "Hardware login keys are less expensive than annual cybersecurity insurance premiums.",
      "Employees rarely misplace physical security keys during business travel.",
      "Most corporate data breaches are publicly disclosed within seventy-two hours.",
      "Rival companies in the same industry plan to adopt hardware keys next year."
    ],
    "explanation": "Blocking stolen passwords eliminates most breach risk only if attackers cannot easily switch to other entry paths."
  },
  {
    "id": "r059",
    "task": "RESOLVE THE PARADOX",
    "passage": "Immediately after a cloud provider upgraded its intrusion-detection engine, logged security alerts nearly tripled in a single month. Yet during that same month, confirmed unauthorized access to customer accounts dropped to zero.",
    "foldedClaim": "Security alerts tripled while confirmed account breaches fell to zero.",
    "choices": [
      "The upgraded engine logs and blocks intrusion attempts the old one missed.",
      "Security analysts took slightly longer to close routine support tickets that month.",
      "Customer sign-ups for the cloud platform grew steadily throughout the quarter.",
      "The provider migrated its billing dashboard to a separate internal server cluster.",
      "Most customers enabled weekly email summaries of their account login history."
    ],
    "explanation": "Catching and blocking previously missed attempts generates more alerts while stopping those attempts from becoming breaches."
  },
  {
    "id": "r060",
    "task": "STRENGTHEN THIS",
    "passage": "A payment database suffered severe latency spikes every Tuesday morning until engineers disabled a scheduled background index-rebuild job. The infrastructure team concludes the rebuild job, rather than Tuesday morning customer traffic, caused the slowdowns.",
    "foldedClaim": "The background rebuild job, not Tuesday traffic, caused database spikes.",
    "choices": [
      "Tuesday morning transaction volume stayed equally high after the job was disabled.",
      "Engineers also ran similar index-rebuild jobs overnight on weekends without incident.",
      "The database vendor recently released an optional patch improving query logging.",
      "Customer complaints about checkout speed peaked mostly on holiday shopping days.",
      "The infrastructure team documented the configuration change in its internal wiki."
    ],
    "explanation": "Confirming high Tuesday traffic persisted after slowdowns vanished rules out traffic as the cause."
  },
  {
    "id": "r061",
    "task": "FIND THE FLAW",
    "passage": "Either last night's database migration is breaking our checkout service, or our external payment gateway is throttling requests. Because the payment gateway's status monitor confirms normal response times, the database migration must be causing the checkout failures.",
    "foldedClaim": "Normal gateway latency proves the database migration broke checkout.",
    "choices": [
      "Assumes without evidence that only two possible causes could explain the failures.",
      "Treats normal gateway latency as proof that the gateway never experiences outages.",
      "Confuses slow response times with complete disconnection from the payment gateway.",
      "Overlooks that previous database migrations completed smoothly without customer impact.",
      "Fails to distinguish between checkout errors on mobile apps and web browsers."
    ],
    "explanation": "Eliminating one named suspect proves the other only if no third cause—like a cache or network bug—exists."
  },
  {
    "id": "r062",
    "task": "WEAKEN THIS",
    "passage": "In server benchmarks, a new data-compression algorithm shrank API responses by 40 percent while adding negligible server CPU load. Mobile engineers plan to enable it globally to speed up page loads for every customer.",
    "foldedClaim": "Shrinking payloads 40% with low server CPU will speed all page loads.",
    "choices": [
      "Decompressing the new format on budget phones takes longer than downloading raw data.",
      "The compression library requires updating two backend configuration files before deployment.",
      "Desktop users on fiber connections already experience sub-second page-load speeds.",
      "Several open-source contributors recently submitted minor bug fixes to the library.",
      "Server bandwidth bills currently represent a modest share of total cloud spending."
    ],
    "explanation": "Slower client-side decompression on budget phones would make page loads slower, not faster, for those customers."
  },
  {
    "id": "r063",
    "task": "HIDDEN ASSUMPTION",
    "passage": "An accounting-software firm expanded its automated unit-test coverage from 60 percent to 98 percent of the codebase this year. Based on that jump, product managers predict customer-reported defects will decline sharply in the upcoming release.",
    "foldedClaim": "Raising code test coverage to 98% will sharply cut customer bugs.",
    "choices": [
      "The new tests verify the real-world edge cases where customer bugs actually occur.",
      "Competitor accounting suites maintain lower automated test coverage than 98 percent.",
      "Automated unit tests run faster than manual quality-assurance checks before launch.",
      "Customer support teams categorize every reported software bug by severity level.",
      "The upcoming release adds fewer visual interface changes than last year's update."
    ],
    "explanation": "High line coverage prevents customer defects only if the tests actually check realistic failure scenarios."
  },
  {
    "id": "r064",
    "task": "RESOLVE THE PARADOX",
    "passage": "Before a major holiday sale, an online retailer doubled its fleet of web servers to handle heavy traffic. Yet during peak shopping hours, timeout errors on the checkout page jumped sharply compared with the previous year's sale.",
    "foldedClaim": "Doubling web servers led to more peak checkout timeouts, not fewer.",
    "choices": [
      "The extra web servers flooded a single shared database beyond its connection limit.",
      "The retailer offered slightly deeper discounts on electronics than during last year's sale.",
      "Newly added web servers ran an updated operating system with stricter security patches.",
      "Shoppers browsed more product photos on mobile devices than on desktop computers.",
      "The engineering team finished provisioning the additional servers three days before launch."
    ],
    "explanation": "Scaling the front tier alone pushed concurrent requests past the shared database's capacity, causing timeouts."
  },
  {
    "id": "r065",
    "task": "STRENGTHEN THIS",
    "passage": "An auto insurer offered a 10 percent discount to drivers who installed dashboard braking sensors, and enrollees subsequently filed 18 percent fewer collision claims than non-enrollees. Company actuaries credit the sensors with encouraging safer driving.",
    "foldedClaim": "Braking sensors caused enrollees' 18% lower collision-claim rate.",
    "choices": [
      "Enrollees previously filed collision claims at the same rate as non-enrollees.",
      "Dashboard sensors cost the insurer far less than an average collision payout.",
      "Most enrollees renewed their auto policies when the first discount year ended.",
      "Several rival insurers plan to launch similar sensor discounts next spring.",
      "Traffic fatalities across the state declined modestly during the same calendar year."
    ],
    "explanation": "Identical pre-program claim rates rule out self-selection by already-safe drivers and support a causal effect."
  },
  {
    "id": "r066",
    "task": "FIND THE FLAW",
    "passage": "For six consecutive years, small-cap value funds have trailed large-cap growth funds. An advisor recommends shifting heavily into small-cap value now, arguing that six straight losing years make an imminent rebound overdue.",
    "foldedClaim": "Six straight lagging years make a small-cap value rebound overdue.",
    "choices": [
      "Assumes a losing streak automatically raises the odds of an immediate reversal.",
      "Ignores differences in annual management fees between small-cap and large-cap funds.",
      "Overlooks that some investors prefer holding bonds alongside equity mutual funds.",
      "Fails to specify whether returns were measured before or after capital-gains taxes.",
      "Treats large-cap growth stocks as riskier than small-cap value stocks."
    ],
    "explanation": "Past underperformance alone does not force a near-term rebound without an underlying valuation or earnings catalyst."
  },
  {
    "id": "r067",
    "task": "WEAKEN THIS",
    "passage": "A private credit fund has outperformed its public bond benchmark for four straight years while reporting remarkably low monthly price volatility. Its pitch deck concludes that the fund delivers superior returns without exposing investors to added risk.",
    "foldedClaim": "Steady outperformance and low volatility prove the fund takes no extra risk.",
    "choices": [
      "Its illiquid loans are rarely revalued until a borrower actually defaults.",
      "The fund requires a higher minimum investment than most public bond ETFs.",
      "Public bond benchmarks include government securities alongside investment-grade corporate debt.",
      "The fund's lead manager previously worked at a major commercial lending bank.",
      "Some institutional investors allocate only a small fraction of capital to credit."
    ],
    "explanation": "Stale pricing on illiquid loans hides true risk behind artificially smooth monthly numbers until defaults hit."
  },
  {
    "id": "r068",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Over the past three years, default rates on home-equity loans at Crestline Bank dropped from 3.2 percent to 1.4 percent. Credit executives claim this proves their new automated underwriting algorithm evaluates borrower risk far better than human loan officers did.",
    "foldedClaim": "Lower loan defaults prove automated underwriting beats human officers.",
    "choices": [
      "Favorable economic shifts like rising home prices did not drive the lower defaults.",
      "Automated underwriting software processes loan applications faster than human officers.",
      "Human loan officers previously approved slightly smaller home-equity credit lines.",
      "Crestline Bank expanded its mortgage lending into two neighboring states recently.",
      "Borrowers generally prefer receiving same-day decisions on home-equity loan requests."
    ],
    "explanation": "Crediting the algorithm requires assuming broader economic tailwinds did not independently reduce borrower defaults."
  },
  {
    "id": "r069",
    "task": "RESOLVE THE PARADOX",
    "passage": "After a regional health insurer cut monthly premiums on its high-deductible plan by 15 percent, enrollment surged. Unexpectedly, the insurer's average annual claim payout per enrollee on that plan fell substantially the following year.",
    "foldedClaim": "Cutting premiums grew enrollment, yet average payouts per enrollee dropped.",
    "choices": [
      "Lower premiums attracted healthy new enrollees who rarely submit medical claims.",
      "The insurer kept its annual deductible threshold unchanged after lowering monthly premiums.",
      "Hospital billing rates across the region rose slightly faster than general inflation.",
      "Longtime enrollees reported higher satisfaction with the insurer's online claims portal.",
      "Competing insurers maintained higher monthly premiums on comparable high-deductible plans."
    ],
    "explanation": "An influx of healthier members diluted the risk pool, pulling down average claim costs per enrollee."
  },
  {
    "id": "r070",
    "task": "STRENGTHEN THIS",
    "passage": "Whenever Alder Equity acquires a midsize manufacturer, the target's operating margins expand within 18 months. Skeptics argue Alder merely selects firms already poised to improve, but partners insist their hands-on operational restructuring creates the margin gains.",
    "foldedClaim": "Alder's restructuring, not its choice of targets, drives margin gains.",
    "choices": [
      "Rival buyers who outbid Alder on similar targets saw no comparable margin gains.",
      "Alder partners have decades of combined experience managing industrial supply chains.",
      "Target companies often keep their existing factory workforce after Alder acquires them.",
      "Operating margins across the broader manufacturing sector fluctuated moderately during those years.",
      "Alder typically holds acquired companies for five to seven years before selling."
    ],
    "explanation": "When Alder's preferred targets fail to improve under other buyers, restructuring—not selection—explains the gains."
  },
  {
    "id": "r071",
    "task": "FIND THE FLAW",
    "passage": "Every stock in an investor's twelve-company portfolio carries a very low probability of bankruptcy over the next decade. From this, the investor concludes that the portfolio as a whole faces minimal risk of a severe simultaneous downturn.",
    "foldedClaim": "Low individual bankruptcy risk guarantees minimal portfolio-wide downturn risk.",
    "choices": [
      "Assumes low individual failure risk prevents holdings from falling sharply together.",
      "Overlooks that twelve stocks require more monitoring than a broad index fund.",
      "Relies on ten-year projections instead of shorter quarterly earnings forecasts.",
      "Ignores the brokerage commissions paid when assembling the twelve-company portfolio.",
      "Confuses a stock's historical dividend yield with its future share price."
    ],
    "explanation": "Financially sound companies in correlated sectors can still lose half their value simultaneously during a downturn."
  },
  {
    "id": "r072",
    "task": "WEAKEN THIS",
    "passage": "Actively managed emerging-market mutual funds currently open to investors have beaten their index benchmark by 1.5 percentage points annually over the past decade. A brokerage cites this figure to argue that active stock picking outperforms passive indexing in emerging markets.",
    "foldedClaim": "Active stock picking outperforms passive indexing in emerging markets.",
    "choices": [
      "Poorly performing active funds routinely close and vanish from ten-year performance records.",
      "Emerging-market stocks generally exhibit wider daily price swings than developed-market equities.",
      "Some passive index funds rebalance their country weightings only twice a year.",
      "Active fund managers frequently visit foreign companies before buying their shares.",
      "Investors can buy both active funds and index funds through the same brokerage."
    ],
    "explanation": "Excluding closed laggards creates survivorship bias, inflating the apparent success of active management."
  },
  {
    "id": "r073",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Switching circuit-board deliveries from ocean freight to air cargo cuts transit time from 28 days to 3 days. Operations planners argue this switch will let their assembly plant respond to sudden customer demand surges within one week.",
    "foldedClaim": "3-day air cargo will let the plant meet demand surges within a week.",
    "choices": [
      "Suppliers can manufacture extra circuit boards quickly enough to ship on short notice.",
      "Air cargo rates will remain cheaper than paying overtime to assembly-line staff.",
      "Ocean freight ports experienced unusually severe container congestion during the past winter.",
      "Circuit boards weigh far less per unit than the finished electronic appliances.",
      "Customer demand surges occur primarily during the final two months of the year."
    ],
    "explanation": "Faster shipping enables one-week responsiveness only if suppliers can produce extra boards without long factory lead times."
  },
  {
    "id": "r074",
    "task": "RESOLVE THE PARADOX",
    "passage": "To shorten customer delivery times, a furniture maker relocated final assembly to an inland facility just 50 miles from its primary retail market. Yet six months after moving, average customer order wait times had grown by ten days.",
    "foldedClaim": "Moving assembly closer to buyers lengthened customer wait times by ten days.",
    "choices": [
      "Imported parts faced longer customs and rail delays reaching the inland plant.",
      "Local highway tolls near the new inland plant were lower than before.",
      "The furniture maker introduced two new wood stains alongside its classic finishes.",
      "Retail store managers praised the lower local trucking cost per finished sofa.",
      "Warehouse rent per square foot was cheaper inland than near the coast."
    ],
    "explanation": "Longer inbound delays for imported parts slowed assembly enough to outweigh shorter final deliveries."
  },
  {
    "id": "r075",
    "task": "STRENGTHEN THIS",
    "passage": "After a beverage bottler mounted vibration sensors on its conveyor motors, unplanned line stoppages fell 42 percent over the next year. Plant engineers credit the sensors with catching bearing wear early enough to prevent breakdowns.",
    "foldedClaim": "Vibration sensors caused the 42% drop in unplanned conveyor stoppages.",
    "choices": [
      "Identical bottling lines at sister plants without sensors saw unchanged stoppage rates.",
      "Replacement conveyor bearings are stocked directly inside the plant's maintenance storeroom.",
      "The vibration sensors transmit temperature readings wirelessly to a central tablet.",
      "Annual beverage output at the plant rose slightly during the summer peak season.",
      "Maintenance technicians completed a half-day training session before installing the sensors."
    ],
    "explanation": "Unchanged breakdowns at unsensored sister lines rule out company-wide trends and isolate the sensors' effect."
  },
  {
    "id": "r076",
    "task": "FIND THE FLAW",
    "passage": "Two shipments of aluminum housings from a new supplier arrived with minor surface scratches during a severe winter storm. Concluding that the supplier's factory has sloppy quality control, the procurement director immediately terminated the annual contract.",
    "foldedClaim": "Scratched storm deliveries prove the supplier's factory has poor quality control.",
    "choices": [
      "Blames factory quality control without ruling out storm-related transit damage.",
      "Fails to compare the new supplier's prices against competing aluminum vendors.",
      "Assumes minor surface scratches affect the structural strength of aluminum housings.",
      "Terminates an annual contract without first checking warehouse inventory levels.",
      "Relies on feedback from warehouse inspectors instead of assembly-line workers."
    ],
    "explanation": "Scratches appearing after rough winter transit could stem from shipping handling rather than factory defects."
  },
  {
    "id": "r077",
    "task": "WEAKEN THIS",
    "passage": "Consolidating six regional warehouses into one central hub will save a parts distributor $4 million annually in facility leases and staffing. Executives conclude that the consolidation will substantially cut total distribution costs.",
    "foldedClaim": "Saving $4M a year on leases and staff will cut total distribution costs.",
    "choices": [
      "Longer trucking routes from the hub will add $5.5 million in annual freight.",
      "Two of the regional warehouses have existing leases expiring within six months.",
      "The central hub will use automated barcode scanners for incoming pallet intake.",
      "Some competitors already operate a single national hub rather than regional depots.",
      "Warehouse supervisors at closing sites will be offered relocation stipends."
    ],
    "explanation": "Added annual freight costs exceeding the $4 million facility savings would raise total distribution expenses instead."
  },
  {
    "id": "r078",
    "task": "HIDDEN ASSUMPTION",
    "passage": "To safeguard production against regional disruptions, an electronics maker split its microchip orders evenly between two separate factories located in the same coastal province. Management asserts this dual-sourcing plan prevents any single regional outage from halting assembly.",
    "foldedClaim": "Using two nearby factories keeps any single regional outage from halting assembly.",
    "choices": [
      "The two factories do not depend on the same port or regional power grid.",
      "Microchip prices at both factories will remain fixed throughout the fiscal year.",
      "Splitting orders reduces shipping weight on each weekly cargo vessel.",
      "Both factories employ certified technicians trained on identical silicon-etching equipment.",
      "Competitors in the electronics sector source chips from at least three provinces."
    ],
    "explanation": "If both factories relied on the same port or grid, one regional outage could stop both and halt assembly."
  },
  {
    "id": "r079",
    "task": "RESOLVE THE PARADOX",
    "passage": "A precision-machining shop slowed its metal-cutting spindles by 15 percent to extend blade life, even though slower cutting increases machining time per part. Surprisingly, the shop's weekly output of shippable parts rose by 12 percent.",
    "foldedClaim": "Slowing cutting speed 15% increased weekly shippable output by 12%.",
    "choices": [
      "Slower cutting sharply reduced heat defects that had forced scrapping and rework.",
      "Replacement cutting blades were ordered from a domestic steel vendor that quarter.",
      "Machinists spent slightly less time sweeping metal shavings off the shop floor.",
      "Customer orders for precision metal parts stayed strong throughout the fiscal quarter.",
      "Electricity consumption per spindle hour declined modestly at the slower speed."
    ],
    "explanation": "Sharply reducing scrap and rework let more finished parts pass inspection despite slower cycle time."
  },
  {
    "id": "r080",
    "task": "STRENGTHEN THIS",
    "passage": "When a solar-panel plant switched to a new glass-coating supplier in October, panel efficiency ratings climbed 4 percent across every line. Engineers conclude the new coating, rather than drier autumn factory air, produced the efficiency gain.",
    "foldedClaim": "The new glass coating, not drier autumn air, raised panel efficiency 4%.",
    "choices": [
      "Control panels made with the old coating in October showed no efficiency gain.",
      "The new coating cures slightly faster in ovens than the old formula.",
      "Solar-panel demand typically dips slightly during late autumn in northern markets.",
      "The new supplier previously delivered specialty glass to major automotive manufacturers.",
      "Factory humidity sensors were calibrated by an outside technician in September."
    ],
    "explanation": "Flat performance on October control panels using the old coating rules out drier air as the cause."
  },
  {
    "id": "r081",
    "task": "FIND THE FLAW",
    "passage": "Underwater excavations of ancient Mediterranean harbors routinely recover stone jars and metal ingots, while wooden crates and woven textiles are almost never found. Archaeologists in the report conclude that regional sea trade dealt almost exclusively in stone and metal goods.",
    "foldedClaim": "Harbor recoveries prove ancient sea trade was mostly stone and metal.",
    "choices": [
      "Treats durable surviving materials as representative of all shipped goods.",
      "Assumes ancient ships could not carry heavy metal cargo safely.",
      "Overlooks inland river ports that also handled regional commerce.",
      "Fails to distinguish luxury metals from ordinary household stoneware.",
      "Equates the total weight of artifacts with their market value."
    ],
    "explanation": "Wood and textiles rot underwater while stone and metal endure, so recovered items skew toward durable goods."
  },
  {
    "id": "r082",
    "task": "WEAKEN THIS",
    "passage": "After the municipal history museum eliminated general admission fees last spring, average visitor stay time dropped from ninety minutes to forty-five. Board members argue that people value exhibits less when they do not pay to enter.",
    "foldedClaim": "Dropping admission fees made visitors value exhibits less.",
    "choices": [
      "Free entry drew nearby office workers for brief lunch-break visits.",
      "Several other regional museums still charge full admission for special exhibitions.",
      "Gift shop sales per visitor remained unchanged after admission became free.",
      "The museum added three new audio-guide languages during the same quarter.",
      "Total annual attendance rose only slightly during the museum's winter months."
    ],
    "explanation": "Brief repeat visits by nearby workers lower the average stay without indicating reduced appreciation."
  },
  {
    "id": "r083",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Coins minted in 142 BCE were found sealed beneath the intact mortar floor of the citadel's watchtower. Because no newer artifacts appeared under that floor, archaeologists conclude the floor was laid before 130 BCE.",
    "foldedClaim": "142 BCE coins under the floor prove it was laid before 130 BCE.",
    "choices": [
      "The coins had not circulated for decades before being sealed there.",
      "The watchtower was the first structure erected inside the citadel walls.",
      "Builders intentionally buried coins beneath floors as good-luck offerings.",
      "The citadel's builders used local currency rather than imported silver coins.",
      "Other towers in the region were built using identical mortar mixtures."
    ],
    "explanation": "Minting dates set only the earliest possible date for the floor, so coins that circulated for decades would allow a much later one."
  },
  {
    "id": "r084",
    "task": "RESOLVE THE PARADOX",
    "passage": "When the national archive digitized its fragile nineteenth-century city maps and posted high-resolution scans online for free, archivists expected reading-room requests to fall. Instead, in-person requests to inspect those exact physical maps tripled over the next year.",
    "foldedClaim": "Free online map scans tripled in-person requests for the physical maps.",
    "choices": [
      "Scans alerted scholars to the maps, whose watermarks require physical light inspection.",
      "The archive lengthened its weekday reading-room hours by thirty minutes that winter.",
      "Most casual web visitors downloaded only maps of major downtown boulevards.",
      "Digitizing the maps required removing them from storage vaults for several weeks.",
      "Several neighboring county archives began charging fees for photocopies of deeds."
    ],
    "explanation": "Online visibility introduced scholars to the collection while prompting visits to verify physical features like watermarks."
  },
  {
    "id": "r085",
    "task": "STRENGTHEN THIS",
    "passage": "Excavations at the river town of Karis show that residents abandoned their homes around 800 CE, just as sediment records indicate a severe regional drought. Historians argue that prolonged water shortages drove the exodus rather than invading armies.",
    "foldedClaim": "Drought, not invasion, drove residents to abandon Karis around 800 CE.",
    "choices": [
      "Homes stood intact with pottery neatly stacked and doorways bricked shut.",
      "Neighboring valleys experienced mild flooding roughly two centuries before the abandonment.",
      "Karis maintained a stone watchwall along its northern ridge throughout its history.",
      "Later settlers reoccupied the ruined riverbank more than four hundred years afterward.",
      "Trade records show Karis imported copper tools from coastal towns decades earlier."
    ],
    "explanation": "Intact, sealed homes indicate an orderly planned departure rather than a violent flight from attackers."
  },
  {
    "id": "r086",
    "task": "FIND THE FLAW",
    "passage": "Of the four hundred museum visitors who submitted voluntary comment cards last month, eighty-five percent complained that the new lighting was too dim. The director concluded that an overwhelming majority of all museum visitors dislike the new lighting.",
    "foldedClaim": "Comment cards show most museum visitors dislike the new lighting.",
    "choices": [
      "Generalizes from self-selected complainants most motivated to leave feedback.",
      "Relies on visitor opinions rather than objective light-meter measurements.",
      "Fails to consider that dim lighting helps preserve light-sensitive paintings.",
      "Assumes four hundred responses are too many to analyze accurately.",
      "Compares last month's visitors against attendance figures from previous years."
    ],
    "explanation": "Dissatisfied visitors are far more likely to fill out voluntary comment cards than satisfied ones."
  },
  {
    "id": "r087",
    "task": "WEAKEN THIS",
    "passage": "Chemical analysis of teeth from a fourteenth-century monastery cemetery shows the buried individuals ate far more marine fish than residents of nearby farming villages. Researchers conclude that medieval monks across the region followed a stricter fish-based diet than laypeople.",
    "foldedClaim": "Cemetery teeth prove medieval monks ate more marine fish than laypeople.",
    "choices": [
      "Wealthy coastal merchants routinely paid for burial plots in that monastery's cemetery.",
      "Freshwater rivers near the farming villages occasionally froze over during harsh winters.",
      "Monastery kitchen ledgers from a different century list modest purchases of dried herring.",
      "Tooth enamel preserves dietary signatures better than most other skeletal remains.",
      "Some monks traveled between monasteries for annual administrative councils."
    ],
    "explanation": "If wealthy laypeople were buried there, the skeletons do not purely represent monks' diets."
  },
  {
    "id": "r088",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Eighteenth-century parish records show that seventy percent of local merchants signed their wills with full signatures, whereas only twenty percent of laborers did. Therefore, merchants in that parish could read far more reliably than laborers could.",
    "foldedClaim": "Higher signature rates prove parish merchants read better than laborers.",
    "choices": [
      "Signing one's name reliably reflects the ability to read.",
      "All merchants and laborers in the parish left written wills behind.",
      "Laborers earned too little property to require legal witnesses for wills.",
      "Parish clerks taught merchants how to draft legal contracts themselves.",
      "Merchants signed their wills at a younger age than laborers did."
    ],
    "explanation": "The argument leaps from signing names to reading ability without establishing that the two skills tracked together."
  },
  {
    "id": "r089",
    "task": "RESOLVE THE PARADOX",
    "passage": "Over the past five years, a regional literary publisher cut its annual list of new titles in half and eliminated bookstore promotional tours. Yet the publisher's total unit sales and annual profits both climbed to record highs.",
    "foldedClaim": "Cutting new releases and tours coincided with record sales and profits.",
    "choices": [
      "Two older backlist novels went viral online and drove surging reprint orders.",
      "Paper and ink costs across the publishing industry increased by twelve percent.",
      "Several rival publishers expanded their seasonal catalogs during the same five years.",
      "The publisher redesigned its website to highlight upcoming author interviews.",
      "Bookstore chains reduced shelf space devoted to debut fiction titles."
    ],
    "explanation": "Surging demand for existing backlist titles explains how total sales and profits rose despite fewer new releases."
  },
  {
    "id": "r090",
    "task": "STRENGTHEN THIS",
    "passage": "Cities where a major daily newspaper closed experienced a sharp rise in municipal borrowing costs within three years. Media economists argue that losing local reporters weakened oversight of city budgets, making municipal bonds riskier to investors.",
    "foldedClaim": "Newspaper closures raised city borrowing costs by weakening budget oversight.",
    "choices": [
      "Borrowing costs did not rise in economically struggling cities whose papers stayed open.",
      "National news networks rarely cover city council budget hearings in midsize towns.",
      "Print advertising revenue declined steadily across almost all metropolitan newspapers.",
      "Several cities refinanced existing school construction bonds when interest rates fell.",
      "Municipal bond investors typically review audited financial statements before purchasing debt."
    ],
    "explanation": "Ruling out local economic distress as a shared cause strengthens the direct link between paper closures and bond risk."
  },
  {
    "id": "r091",
    "task": "FIND THE FLAW",
    "passage": "Every genuine oil painting by seventeenth-century master Henrik Voss uses a distinctive lead-tin yellow pigment unavailable after 1710. Because this newly discovered portrait contains that exact lead-tin yellow pigment, the gallery claims it must be an authentic Voss.",
    "foldedClaim": "Matching Voss's pigment proves the newly discovered portrait is authentic.",
    "choices": [
      "Treats a necessary feature of Voss's paintings as sufficient proof.",
      "Assumes seventeenth-century pigments remain chemically stable over three centuries.",
      "Relies on chemical testing rather than visual brush-stroke analysis.",
      "Ignores the possibility that Voss painted works in other media.",
      "Fails to confirm where the newly discovered portrait was stored."
    ],
    "explanation": "Other seventeenth-century artists or clever forgers using old pigments could paint with lead-tin yellow too."
  },
  {
    "id": "r092",
    "task": "WEAKEN THIS",
    "passage": "Six months after a metropolitan news site restricted article comments to paying subscribers, moderator flags for abusive remarks fell by seventy percent. Editors concluded that requiring payment makes commenters substantially more civil.",
    "foldedClaim": "Paywalling comments made commenters substantially more civil.",
    "choices": [
      "Total daily comment volume on the site fell by seventy-five percent afterward.",
      "Paying subscribers tend to read longer investigative stories than casual visitors do.",
      "Several competing news websites disabled reader comment sections altogether that year.",
      "The site hired two additional moderators to work weekend evening shifts.",
      "Annual subscription renewals remained stable during the six-month trial period."
    ],
    "explanation": "A 75% drop in total comments means abusive remarks actually became a slightly larger share of all comments."
  },
  {
    "id": "r093",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Over the last decade, literary fiction reviews in major newspapers shrank by forty percent while book-club podcasts grew rapidly. Publishing analysts conclude that readers today rely less on professional literary critics than they did ten years ago.",
    "foldedClaim": "Fewer newspaper reviews and more podcasts prove readers rely less on critics.",
    "choices": [
      "The growing book-club podcasts are not largely hosted by professional literary critics.",
      "Newspaper circulation declined faster than podcast listenership increased over the decade.",
      "Literary fiction outsold nonfiction genres in most independent bookstores last year.",
      "Podcast listeners buy more literary novels each year than newspaper subscribers do.",
      "Major newspapers cut film and theater reviews at the same rate."
    ],
    "explanation": "If professional critics moved into podcasting, readers could still rely on them just as heavily through a new medium."
  },
  {
    "id": "r094",
    "task": "RESOLVE THE PARADOX",
    "passage": "When an emerging painter doubled the asking prices of her unsold canvases ahead of a solo exhibition, art dealers expected sales to stall. Instead, every painting sold on opening night, including pieces that had sat unsold for months at half the price.",
    "foldedClaim": "Doubling prices sold paintings that previously sat unsold at half price.",
    "choices": [
      "Collectors treated higher prices as a quality signal for unfamiliar art.",
      "The gallery spent slightly less on printed exhibition catalogs than usual.",
      "The painter switched from linen to cotton canvas for her newest works.",
      "Art critics praised the gallery's new lighting system in a weekend column.",
      "Auction prices for twentieth-century sculptures remained flat throughout the season."
    ],
    "explanation": "When artistic merit is hard to judge, higher prices themselves signal prestige and attract hesitant buyers."
  },
  {
    "id": "r095",
    "task": "STRENGTHEN THIS",
    "passage": "A national magazine began placing prominent correction boxes at the top of updated articles rather than burying them at the bottom. Reader surveys soon showed higher trust ratings, leading editors to credit the visible corrections for boosting credibility.",
    "foldedClaim": "Top-of-article correction boxes boosted the magazine's reader trust.",
    "choices": [
      "Trust rose specifically among readers who encountered at least one corrected article.",
      "The magazine's total factual error rate declined slightly during the previous year.",
      "Most competing magazines still place their corrections at the end of articles.",
      "Subscribers generally reported higher trust in the magazine than non-subscribers did.",
      "The magazine launched a popular daily newsletter during the same survey window."
    ],
    "explanation": "Showing the trust gain occurred among readers who actually saw the boxes links the change to the effect."
  },
  {
    "id": "r096",
    "task": "FIND THE FLAW",
    "passage": "Every single essay in this year's investigative journalism anthology won a prestigious national award for originality and depth. The anthology itself must therefore be the most cohesive and well-structured book of reporting published this year.",
    "foldedClaim": "Award-winning essays guarantee the anthology is the most cohesive book.",
    "choices": [
      "Assumes qualities of individual pieces automatically produce a cohesive whole.",
      "Overlooks investigative essays published online rather than in print.",
      "Relies on award committees whose judging criteria shift every year.",
      "Equates a book's structural quality with its commercial sales potential.",
      "Fails to specify how many essays appear in the anthology."
    ],
    "explanation": "Brilliant individual essays can still clash in tone or topic, leaving the compiled volume disjointed."
  },
  {
    "id": "r097",
    "task": "WEAKEN THIS",
    "passage": "Employees who completed TechCorp's voluntary six-week leadership workshop were twice as likely to be promoted within a year as employees who did not attend. Human resources concludes that the workshop substantially accelerates career advancement.",
    "foldedClaim": "Higher promotion rates prove TechCorp's leadership workshop accelerates careers.",
    "choices": [
      "Managers encourage high-potential staff already slated for promotion to enroll.",
      "The workshop curriculum was redesigned three years ago by external consultants.",
      "Some promoted employees transferred to newly opened regional offices afterward.",
      "Workshop participants rated the classroom exercises higher than the reading assignments.",
      "TechCorp offers tuition reimbursement for evening business courses as well."
    ],
    "explanation": "If managers already steer top performers into the workshop, pre-existing excellence explains the higher promotion rate."
  },
  {
    "id": "r098",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Surveys at Ridgeway College show that students who take handwritten notes earn higher exam scores than classmates who type notes on laptops. The provost therefore concludes that switching typists to paper notebooks will raise their exam scores.",
    "foldedClaim": "Higher scores among handwriters mean switching typists to paper will help.",
    "choices": [
      "The score gap is not merely because stronger students prefer handwriting.",
      "Laptops are more expensive for college students to maintain than notebooks.",
      "Typing allows students to record lectures word for word without summarizing.",
      "All Ridgeway College courses evaluate students primarily through written exams.",
      "Students who handwrite notes never transfer them into digital study guides."
    ],
    "explanation": "If academically stronger students simply favor handwriting, forcing typists onto paper will not recreate their higher scores."
  },
  {
    "id": "r099",
    "task": "RESOLVE THE PARADOX",
    "passage": "After a manufacturing plant introduced an intensive workplace-safety training program and upgraded machine guards, the number of officially recorded workplace injuries rose by forty percent over the next six months. Yet plant insurance payouts for severe hospital claims dropped sharply.",
    "foldedClaim": "Safety training raised recorded injuries while severe hospital claims dropped.",
    "choices": [
      "Training taught workers to report minor scrapes that previously went unlogged.",
      "The plant hired a dozen temporary workers during its busy autumn shift.",
      "The upgraded machine guards slowed down assembly-line speeds by five percent.",
      "Plant supervisors received bonuses tied to completing the safety workshops on time.",
      "Hospital billing rates in the county increased modestly during the same period."
    ],
    "explanation": "Better reporting of minor incidents inflated total injury logs even as upgraded guards prevented severe accidents."
  },
  {
    "id": "r100",
    "task": "STRENGTHEN THIS",
    "passage": "Sales trainees who completed ten-minute daily review quizzes over four weeks outperformed trainees who studied the same material in two half-day sessions. Instructional designers claim that spacing practice over time caused the stronger retention.",
    "foldedClaim": "Spacing study into short daily quizzes caused stronger trainee retention.",
    "choices": [
      "Trainees were randomly assigned to groups and spent identical total study time.",
      "Most trainees reported enjoying the short quizzes more than half-day lectures.",
      "The company hired a larger cohort of new sales representatives this spring.",
      "Daily quiz participants received automatic reminder emails every weekday morning.",
      "Senior managers scored higher than new hires on the same retention test."
    ],
    "explanation": "Random assignment and equal total study time rule out ability differences and extra study hours as confounders."
  },
  {
    "id": "r101",
    "task": "FIND THE FLAW",
    "passage": "Westfield University expanded its engineering faculty by fifty percent this year, whereas its humanities faculty grew by only ten percent. The student newspaper concluded that Westfield added five times as many engineering professors as humanities professors.",
    "foldedClaim": "50% vs. 10% growth means five times as many engineering professors added.",
    "choices": [
      "Compares percentage growth without considering each faculty's starting size.",
      "Assumes newly added professors teach the same number of courses.",
      "Ignores student enrollment trends in engineering and humanities courses.",
      "Fails to mention how engineering and humanities salaries compare.",
      "Overlooks whether other universities expanded their faculties at similar rates."
    ],
    "explanation": "If humanities started much larger than engineering, a 10% increase could equal or exceed engineering's 50% gain."
  },
  {
    "id": "r102",
    "task": "WEAKEN THIS",
    "passage": "When Oakridge College allowed first-year students to take one elective pass-fail, average grades in those electives stayed nearly identical to prior years. Administrators concluded that the pass-fail option did not reduce student effort in those classes.",
    "foldedClaim": "Steady elective grades prove pass-fail grading did not reduce student effort.",
    "choices": [
      "Only letter grades, not pass-fail results, were included in calculating course averages.",
      "Most first-year students used the pass-fail option on arts or music electives.",
      "Professors did not know which students had chosen the pass-fail option.",
      "Upper-level students asked the administration to expand the pass-fail policy.",
      "Average class sizes in first-year electives rose slightly the same semester."
    ],
    "explanation": "Excluding pass-fail students from the average leaves out the exact group whose effort might have dropped."
  },
  {
    "id": "r103",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Engineers paired with senior mentors during onboarding commit thirty percent fewer code errors in their first quarter than unmentored hires. To cut firm-wide bug rates, management should pair every incoming engineer with a senior mentor.",
    "foldedClaim": "Lower new-hire errors justify pairing every incoming engineer with a mentor.",
    "choices": [
      "Mentoring duties will not cause senior engineers to make substantially more errors.",
      "Senior engineers enjoy mentoring newcomers more than writing production code.",
      "Unmentored hires never catch up to mentored peers after their first year.",
      "Code errors are the only metric management uses to evaluate engineers.",
      "Every incoming engineer enters the company with identical programming backgrounds."
    ],
    "explanation": "If distracting senior engineers creates more bugs than it prevents among new hires, firm-wide errors would not drop."
  },
  {
    "id": "r104",
    "task": "RESOLVE THE PARADOX",
    "passage": "After a hospital network paid for all its nurses to earn an advanced emergency certification, average patient recovery scores improved at every single hospital in the network. Paradoxically, the network's overall average recovery score slightly declined.",
    "foldedClaim": "Every hospital improved recovery scores, yet the network average fell.",
    "choices": [
      "Hospitals with the lowest baseline scores admitted a much larger share of patients.",
      "Some nurses transferred to administrative roles soon after earning their certification.",
      "The certification exam was updated halfway through the training rollout.",
      "Patient satisfaction surveys were mailed out later than in previous quarters.",
      "Competing clinics in the region did not offer the same certification bonus."
    ],
    "explanation": "Shifting more patients to lower-scoring hospitals drags the combined average down even when every hospital improves."
  },
  {
    "id": "r105",
    "task": "STRENGTHEN THIS",
    "passage": "A specialty jam shop cut its tasting display from twenty-four flavors to six and saw jar purchases double the following month. Consumer psychologists argue that fewer choices prevented shoppers from feeling overwhelmed and walking away empty-handed.",
    "foldedClaim": "Cutting display flavors from 24 to 6 doubled sales by reducing overwhelm.",
    "choices": [
      "The six displayed flavors were chosen purely at random.",
      "Foot traffic inside the shopping mall rose sharply during the holiday month.",
      "The shop lowered prices on gift baskets containing three small jam jars.",
      "Most customers sampled at least two flavors before deciding whether to buy.",
      "Competitors across town continued displaying more than twenty jam varieties."
    ],
    "explanation": "Randomly selecting the six flavors rules out the possibility that sales rose merely from featuring popular favorites."
  },
  {
    "id": "r106",
    "task": "FIND THE FLAW",
    "passage": "A nationwide survey found that adults who own high-end espresso machines sleep an average of forty minutes less per night than people who do not. Health bloggers therefore warn that owning an espresso machine causes chronic sleep deprivation.",
    "foldedClaim": "Shorter sleep among espresso-machine owners proves the machines cause sleep loss.",
    "choices": [
      "Overlooks that chronically tired people may buy espresso machines to cope.",
      "Fails to distinguish espresso from brewed coffee and caffeinated tea.",
      "Relies on a national survey rather than a single city's data.",
      "Assumes forty minutes of lost sleep affects every adult identically.",
      "Ignores the retail cost of maintaining high-end kitchen appliances."
    ],
    "explanation": "The correlation could run in reverse: people who already sleep poorly are more likely to invest in espresso gear."
  },
  {
    "id": "r107",
    "task": "WEAKEN THIS",
    "passage": "After a bakery chain posted calorie counts beside every pastry, average calories purchased per transaction fell by fifteen percent. Behavioral economists concluded that displaying calorie numbers persuaded individual customers to choose lighter treats.",
    "foldedClaim": "Calorie labels persuaded bakery customers to pick lighter pastries.",
    "choices": [
      "The chain simultaneously shrank portion sizes and reformulated recipes across its menu.",
      "Coffee and tea sales accounted for a third of the chain's morning revenue.",
      "Competitor bakeries in the same neighborhoods did not post calorie counts.",
      "Customers bought slightly more pastries on weekends than on weekday mornings.",
      "The chain's pastry prices stayed unchanged throughout the entire study period."
    ],
    "explanation": "If the bakery itself reduced pastry calories, transaction totals fell without customers changing their selections."
  },
  {
    "id": "r108",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Shoppers who pay with cash spend twelve percent less per grocery trip than shoppers who pay with credit cards. Financial coaches therefore advise overspenders to switch to cash to cut their monthly grocery bills.",
    "foldedClaim": "Lower per-trip cash spending means switching to cash cuts monthly bills.",
    "choices": [
      "Switching to cash will not prompt enough extra trips to erase savings.",
      "Grocery stores accept cash at the same checkout lanes as credit cards.",
      "Credit card rewards rarely exceed two percent of total grocery spending.",
      "Cash shoppers buy fewer fresh vegetables than credit card shoppers do.",
      "Overspenders carry enough cash to cover their entire weekly food budget."
    ],
    "explanation": "Spending less per trip cuts monthly bills only if added trips do not cancel out the savings."
  },
  {
    "id": "r109",
    "task": "RESOLVE THE PARADOX",
    "passage": "An online luggage brand extended its free return window from thirty days to one hundred days, expecting return rates to climb. Instead, the share of customers who ever returned their suitcases dropped by a quarter over the following year.",
    "foldedClaim": "Extending free returns from 30 to 100 days lowered return rates.",
    "choices": [
      "Without deadline urgency, buyers postponed returns and grew attached to their suitcases.",
      "The brand introduced two new pastel color options for its carry-on line.",
      "Shipping carriers raised parcel delivery rates for retailers during the same year.",
      "Most returning customers cited broken zippers rather than color dissatisfaction.",
      "Competing luggage brands kept their return windows fixed at thirty days."
    ],
    "explanation": "A longer window removes immediate urgency, so buyers procrastinate and bond with the product instead of returning it."
  },
  {
    "id": "r110",
    "task": "STRENGTHEN THIS",
    "passage": "Loan officers at Meridian Bank approved sixty percent of mortgage applications reviewed before lunch but only thirty-five percent of those reviewed late in the afternoon. Psychologists argue that mental fatigue makes officers default to safer rejections later in the day.",
    "foldedClaim": "Mental fatigue makes loan officers reject more mortgages late in the day.",
    "choices": [
      "Applications are queued in random order regardless of borrower credit strength.",
      "Loan officers take a mandatory forty-five-minute lunch break around noon.",
      "Approval rates varied modestly across different regional branches of the bank.",
      "Borrowers applying online submit the same documents as in-branch applicants.",
      "Complex applications from self-employed borrowers are scheduled for afternoon review."
    ],
    "explanation": "Random queueing rules out the rival explanation that riskier or harder files are simply saved for the afternoon."
  },
  {
    "id": "r111",
    "task": "FIND THE FLAW",
    "passage": "A wellness startup gave its herbal tea to two hundred people during a stressful tax season; a month later, after tax day passed, eighty percent reported lower stress. The startup concluded its tea dramatically reduces anxiety.",
    "foldedClaim": "Post-tax-day stress drops prove the herbal tea reduces anxiety.",
    "choices": [
      "Ignores an obvious event that lowers stress without the tea.",
      "Tests the tea on two hundred people instead of two thousand.",
      "Relies on herbal ingredients rather than prescription anxiety medications.",
      "Fails to measure how many cups of tea participants brewed daily.",
      "Assumes tax season affects every profession with equal intensity."
    ],
    "explanation": "Stress naturally drops after tax day passes, so the trial cannot credit the tea without a control group."
  },
  {
    "id": "r112",
    "task": "WEAKEN THIS",
    "passage": "A bistro played slow classical music on Friday nights and fast pop music on Saturdays, then found that Friday diners spent twenty-five percent more per table. Management concluded that slower music encourages diners to linger and order extra courses.",
    "foldedClaim": "Higher Friday tabs prove slow music makes diners spend more.",
    "choices": [
      "Friday reservations are dominated by corporate expense dinners rather than casual couples.",
      "The bistro offers the exact same dinner menu on Fridays and Saturdays.",
      "Saturday diners waited slightly longer at the bar before being seated.",
      "Most staff members said they preferred working during classical music playlists.",
      "Dessert prices at the bistro increased by one dollar the prior autumn."
    ],
    "explanation": "If corporate expense accounts drive Friday spending, customer mix—not music tempo—explains the higher tabs."
  },
  {
    "id": "r113",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Soccer teams that complete more than five hundred passes per match win seventy percent of their games. Coach Rivera therefore instructed her midfielders to prioritize short, safe passes to push the team's pass total above five hundred.",
    "foldedClaim": "High-passing teams win more, so prioritizing safe passes will boost wins.",
    "choices": [
      "High pass totals help produce wins rather than merely reflecting dominant teams.",
      "Midfielders complete a higher percentage of short passes than forwards do.",
      "Opposing teams cannot adapt their defensive formations during a single season.",
      "Teams winning by multiple goals typically substitute their starting defenders late.",
      "Coach Rivera's players averaged fewer than four hundred passes last season."
    ],
    "explanation": "If stronger teams simply happen to keep the ball longer, artificially padding safe passes will not create victories."
  },
  {
    "id": "r114",
    "task": "RESOLVE THE PARADOX",
    "passage": "Over the last decade, professional basketball players' average three-point shooting accuracy barely changed, hovering near thirty-six percent. Yet league-wide points scored per possession climbed to the highest level in the sport's history.",
    "foldedClaim": "Scoring efficiency hit record highs despite flat three-point shooting accuracy.",
    "choices": [
      "Teams replaced lower-yield two-point jump shots with far more three-point attempts.",
      "Television timeouts were shortened slightly during regular-season broadcasts.",
      "Free-throw accuracy among starting centers stayed roughly steady over the decade.",
      "Referees expanded instant-replay reviews during the final two minutes of games.",
      "Several expansion teams joined the league's developmental minor division."
    ],
    "explanation": "Even at unchanged 36% accuracy, a three-pointer yields more expected points than a typical two-point jump shot."
  },
  {
    "id": "r115",
    "task": "STRENGTHEN THIS",
    "passage": "When professional soccer leagues played matches in empty stadiums during a temporary ban on spectators, home teams' traditional win advantage fell by half. Analysts argue that cheering home crowds—not familiar pitches or avoided travel—account for much of home advantage.",
    "foldedClaim": "Empty stadiums halved home advantage, proving crowd support drives much of it.",
    "choices": [
      "Visiting teams still traveled and home teams kept their usual pitches throughout.",
      "Television viewership for weekend soccer broadcasts rose sharply during the spectator ban.",
      "Teams with the highest payrolls still finished near the top of league standings.",
      "Away teams scored slightly fewer goals during rainy winter matches than in spring.",
      "Leagues allowed coaches two extra player substitutions per match during the ban."
    ],
    "explanation": "With travel and pitch familiarity unchanged, the missing crowds become the likeliest cause of the reduced home advantage."
  },
  {
    "id": "r116",
    "task": "FIND THE FLAW",
    "passage": "Every tennis player who posted a career-best serving percentage in the spring open saw their serving percentage drop at the summer championship. Sports commentators concluded that the sudden fame of a breakout tournament distracts players from practice.",
    "foldedClaim": "Post-peak serving drops prove breakout fame distracts tennis players.",
    "choices": [
      "Overlooks that extreme peak performances naturally tend to revert toward average.",
      "Assumes serving percentage matters more than return-of-serve accuracy.",
      "Fails to compare male and female players in separate statistical groups.",
      "Ignores weather differences between indoor and outdoor practice courts.",
      "Relies on two tournaments from the same calendar year."
    ],
    "explanation": "Career-best stretches partly reflect lucky variance, so subsequent results normally drift back toward a player's true average."
  },
  {
    "id": "r117",
    "task": "WEAKEN THIS",
    "passage": "After MarathonPro released its carbon-plated racing shoe, the top fifty finishers in major city marathons ran an average of two minutes faster than the prior year. The company claims its shoe boosts elite marathoners' speed by two minutes.",
    "foldedClaim": "Faster top-50 finishes prove MarathonPro's shoe adds two minutes of speed.",
    "choices": [
      "Only twelve of those top fifty finishers actually wore MarathonPro's new shoe.",
      "MarathonPro also sells cushioned training shoes designed for recreational joggers.",
      "Some amateur runners reported blisters after wearing carbon-plated shoes on trails.",
      "Several elite runners wore MarathonPro's shoe during pre-race warm-up drills.",
      "Shoe prices across the running industry rose slightly during the same season."
    ],
    "explanation": "If most of the faster finishers wore other brands, MarathonPro's shoe cannot explain the group's two-minute gain."
  },
  {
    "id": "r118",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Track coaches found that sprinters who shorten their stride length during training reduce hamstring injuries by forty percent. To maximize championship medals, the national team should instruct all its sprinters to shorten their strides.",
    "foldedClaim": "Fewer hamstring injuries mean shortening strides will maximize championship medals.",
    "choices": [
      "Shorter strides will not cost more medals than prevented injuries would save.",
      "Hamstring strains are the most painful injuries track athletes experience.",
      "Sprinters who avoid injuries train more hours each week than distance runners.",
      "National team coaches can measure every sprinter's stride length during practice.",
      "No other countries' track teams have adopted shorter stride techniques yet."
    ],
    "explanation": "Preventing injuries raises the medal count only if any lost sprint speed does not cost more medals than it saves."
  },
  {
    "id": "r119",
    "task": "RESOLVE THE PARADOX",
    "passage": "To reduce cautious play, a chess federation raised the reward for a victory from one point to three points while keeping a draw at one point. Surprisingly, top grandmasters drew just as many games under the new scoring system.",
    "foldedClaim": "Tripling victory points failed to reduce draws among top grandmasters.",
    "choices": [
      "Because losing meant giving rivals a three-point swing, players avoided risky attacks.",
      "Tournament organizers shortened the lunch break between morning and afternoon rounds.",
      "Amateur players in lower divisions reported enjoying the new scoring format.",
      "Several grandmasters withdrew from the autumn tournament due to scheduling conflicts.",
      "Prize money for first place remained identical to the prior season."
    ],
    "explanation": "Raising the prize for winning also raised the cost of losing, making cautious draws equally attractive."
  },
  {
    "id": "r120",
    "task": "STRENGTHEN THIS",
    "passage": "Professional hockey teams playing their second game in two nights win far less often than rested opponents. Sports scientists argue that cumulative physical fatigue—rather than less time to study the opponent's video—drives the performance drop.",
    "foldedClaim": "Physical fatigue, not less video prep, causes back-to-back hockey losses.",
    "choices": [
      "Back-to-back teams match opponents in the first period before fading sharply late.",
      "Coaches typically start their backup goaltender in the second consecutive game.",
      "Hockey arenas schedule more back-to-back games during busy winter holiday weeks.",
      "Rested teams score slightly more goals on home ice than on the road.",
      "Ticket sales for back-to-back games roughly match those for other games."
    ],
    "explanation": "Matching opponents early and collapsing late fits accumulating physical fatigue rather than a pre-game preparation deficit."
  },
  {
    "id": "r121",
    "task": "FIND THE FLAW",
    "passage": "Over the past decade, solar power fell from 40 percent to 25 percent of Pinevale's renewable electricity mix. Meanwhile, overall electricity demand in the town grew steadily. Clearly, Pinevale's solar panels are generating less electricity today than they did ten years ago.",
    "foldedClaim": "A smaller share of renewable output proves solar generation declined.",
    "choices": [
      "It mistakes a smaller percentage share for a lower absolute amount.",
      "It assumes rising electricity demand is caused by renewable installations.",
      "It relies on data from a single decade to predict future output.",
      "It ignores the financial cost of replacing aging solar panels.",
      "It generalizes from Pinevale's grid to national renewable trends."
    ],
    "explanation": "If wind or hydro grew rapidly, solar's share could shrink even while its total output rose."
  },
  {
    "id": "r122",
    "task": "WEAKEN THIS",
    "passage": "After Midstate Power introduced dynamic pricing that charges double during evening peaks, residential electricity use dropped 14 percent between 5 p.m. and 8 p.m. compared with the previous summer. Utility executives concluded that higher evening rates effectively curb household power demand.",
    "foldedClaim": "Higher evening rates caused the 14% drop in summer peak usage.",
    "choices": [
      "This summer's evening temperatures were unusually mild, slashing air-conditioning demand.",
      "Commercial offices in Midstate did not participate in the evening pricing program.",
      "Some households complained on social media about the complexity of dynamic billing.",
      "Midstate Power plans to expand dynamic pricing to weekend afternoons next year.",
      "Electricity use between midnight and dawn rose slightly during the same period."
    ],
    "explanation": "Milder evening weather provides a direct alternative explanation for the lower summer power consumption."
  },
  {
    "id": "r123",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Solid-state vehicle batteries last twice as many charging cycles as conventional lithium-ion packs before losing significant capacity. Because motorists will replace battery packs half as often, switching the national fleet to solid-state batteries will sharply cut total battery-manufacturing emissions.",
    "foldedClaim": "Longer-lasting solid-state batteries will cut total battery-manufacturing emissions.",
    "choices": [
      "Producing one solid-state pack emits less than double a lithium-ion pack.",
      "Solid-state batteries can be charged faster at highway stations than lithium-ion packs.",
      "Most drivers prefer longer driving range over lower vehicle sticker prices.",
      "Lithium-ion recycling plants will close once solid-state batteries reach mass production.",
      "Governments will subsidize automakers that adopt solid-state packs over the next decade."
    ],
    "explanation": "If manufacturing each solid-state pack emits at least twice as much, halving replacements yields no savings."
  },
  {
    "id": "r124",
    "task": "RESOLVE THE PARADOX",
    "passage": "Over three years, Redrock Utility quadrupled its grid-scale battery capacity to store surplus daytime solar power for evening peaks. Yet the number of neighborhood blackouts in Redrock's service territory remained virtually identical to the prior three-year average.",
    "foldedClaim": "Quadrupling grid battery storage failed to reduce neighborhood blackout counts.",
    "choices": [
      "Almost all Redrock blackouts are caused by storm-damaged local power lines.",
      "The new grid batteries charge primarily during sunny afternoon hours.",
      "Redrock Utility funded the battery expansion through state clean-energy grants.",
      "Residential rooftop solar installations declined slightly during the same three years.",
      "Neighboring utilities reported similar battery construction costs per megawatt-hour."
    ],
    "explanation": "Central batteries prevent supply shortages, not local outages caused by downed distribution lines."
  },
  {
    "id": "r125",
    "task": "STRENGTHEN THIS",
    "passage": "Wind turbines in the coastal Northbelt array suffered 30 percent fewer gearbox failures after operators switched to synthetic lubricant. Engineers argue that the synthetic oil's superior stability under salt-laden humidity, rather than routine maintenance upgrades, accounts for the improvement.",
    "foldedClaim": "Synthetic lubricant, not maintenance upgrades, cut coastal turbine gearbox failures.",
    "choices": [
      "Nearby coastal turbines given only the maintenance upgrades saw no drop in failures.",
      "Synthetic lubricant costs nearly twice as much per liter as mineral oil.",
      "Coastal Northbelt turbines generate more electricity in winter than in summer.",
      "The turbine manufacturer recommends inspecting every gearbox seal every six months.",
      "Several nearby offshore farms have ordered the same synthetic oil for trials."
    ],
    "explanation": "If similar coastal turbines got the upgrades without the oil and saw no improvement, the lubricant is the likelier cause."
  },
  {
    "id": "r126",
    "task": "FIND THE FLAW",
    "passage": "Every home heat pump still running in Oakridge after twenty years was installed by Apex Heating. Based on this record, a local consumer guide concludes that Apex Heating installs more durable heat pumps than any competing contractor in Oakridge.",
    "foldedClaim": "All 20-year-old running heat pumps are Apex's, so Apex installs best.",
    "choices": [
      "It ignores each contractor's share of installations twenty years ago.",
      "It assumes homeowners remember which contractor serviced their furnace decades ago.",
      "It confuses a heat pump's energy efficiency with its mechanical lifespan.",
      "It relies on consumer surveys rather than independent laboratory stress tests.",
      "It draws a conclusion about heating systems using air-conditioning repair records."
    ],
    "explanation": "If Apex installed nearly all units back then, having all survivors does not prove superior durability."
  },
  {
    "id": "r127",
    "task": "WEAKEN THIS",
    "passage": "Replacing streetlamps with smart LED fixtures that dim automatically when roads are empty cut Harbor City's lighting electricity bill by 45 percent. City planners expect the same percentage savings across the municipal power budget once every public building adopts smart sensors.",
    "foldedClaim": "Smart building sensors will cut Harbor City's total power budget 45%.",
    "choices": [
      "Lighting accounts for under one-fifth of electricity used inside municipal buildings.",
      "Streetlamps require sturdier waterproof housings than indoor ceiling light fixtures.",
      "Some pedestrians initially objected that dimmed streetlamps made sidewalks feel less safe.",
      "Installing smart sensors in municipal buildings will take eighteen months to complete.",
      "LED streetlamps also reduced Harbor City's annual bulb-replacement labor expenses."
    ],
    "explanation": "Even a 45 percent lighting cut barely dents a budget dominated by heating, cooling, and equipment."
  },
  {
    "id": "r128",
    "task": "HIDDEN ASSUMPTION",
    "passage": "A proposed hydroelectric dam on the Cedar River can generate enough electricity at spring snowmelt to supply the entire county's peak demand. Therefore, building the dam will allow the county to retire its backup natural-gas generators permanently.",
    "foldedClaim": "Peak spring dam output lets the county retire backup gas generators.",
    "choices": [
      "The county can meet demand without gas generators when river flow is lowest.",
      "Natural-gas prices will keep rising faster than hydroelectric maintenance costs.",
      "Spring snowmelt in the Cedar basin has increased over the past decade.",
      "Local residents prefer river-powered electricity over fossil-fuel generation.",
      "The county's existing transmission lines can export surplus spring power."
    ],
    "explanation": "Retiring backup plants permanently requires adequate power during dry seasons, not only during spring snowmelt."
  },
  {
    "id": "r129",
    "task": "RESOLVE THE PARADOX",
    "passage": "Two years after Metro Rail installed automatic warning gates and laser obstacle detectors at every street crossing, formal safety logs showed a 60 percent jump in recorded near-miss incidents. Nevertheless, actual collisions between trains and vehicles fell to zero.",
    "foldedClaim": "Crossing upgrades ended collisions yet sharply raised logged near-misses.",
    "choices": [
      "The new laser detectors automatically log close calls drivers previously never reported.",
      "Train conductors received extra overtime pay for completing longer route shifts.",
      "Vehicle traffic across Metro Rail tracks declined slightly during winter storms.",
      "Automatic warning gates close five seconds earlier than older manual barriers.",
      "Metro Rail expanded weekend passenger service shortly before installing the gates."
    ],
    "explanation": "Automated detection records near-misses that used to go unreported, even while gates prevent actual collisions."
  },
  {
    "id": "r130",
    "task": "STRENGTHEN THIS",
    "passage": "Ship groundings in the rocky North Channel fell by half after the coast guard mandated dual electronic chart displays on every vessel's bridge. Maritime officials credit the dual-display mandate for cutting navigational errors.",
    "foldedClaim": "Mandating dual chart displays halved ship groundings in North Channel.",
    "choices": [
      "Vessels granted temporary exemptions from the mandate continued grounding at prior rates.",
      "Electronic chart displays require periodic software updates to show shifting sandbars.",
      "Cargo insurance premiums in the region remained unchanged throughout the year.",
      "Several neighboring ports plan to adopt similar chart mandates next autumn.",
      "The coast guard purchased the chart displays from two competing marine vendors."
    ],
    "explanation": "Unchanged grounding rates among exempt ships rule out broader channel changes as the explanation."
  },
  {
    "id": "r131",
    "task": "FIND THE FLAW",
    "passage": "No commercial aircraft can pass preflight clearance unless its cockpit instruments pass automated self-diagnostics. Because Flight 412's cockpit instruments just passed automated self-diagnostics, the aircraft is guaranteed to receive preflight clearance without delay.",
    "foldedClaim": "Passing cockpit diagnostics guarantees Flight 412 gets preflight clearance.",
    "choices": [
      "It mistakes a necessary requirement for a guarantee of full approval.",
      "It assumes automated diagnostics are less accurate than manual mechanic inspections.",
      "It relies on a single flight's record to judge fleetwide reliability.",
      "It confuses preflight safety clearance with on-time departure scheduling.",
      "It appeals to technical authority without explaining how diagnostics operate."
    ],
    "explanation": "Passing instrument checks is required for clearance, but other defects could still block approval."
  },
  {
    "id": "r132",
    "task": "WEAKEN THIS",
    "passage": "Regional commuter trains on the Blue Line experience three times as many brake-pad replacements per mile as long-distance express trains on the Silver Line. Transit critics argue that Blue Line maintenance crews are installing substandard brake components.",
    "foldedClaim": "Higher Blue Line brake wear proves crews install substandard parts.",
    "choices": [
      "Blue Line trains stop every mile, while express trains rarely stop.",
      "Silver Line express trains carry slightly fewer passengers during weekday afternoons.",
      "Both rail lines purchase spare axles from the same domestic supplier.",
      "Blue Line stations underwent platform resurfacing twice during the past decade.",
      "Maintenance crews on both lines complete the same annual safety certification."
    ],
    "explanation": "Far more frequent stops naturally wear out brakes faster per mile without any defect in parts."
  },
  {
    "id": "r133",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Pilots who trained in high-motion cockpit simulators responded 22 percent faster to simulated engine-flameout alerts than pilots trained only on flat-screen panels. Therefore, airlines that adopt high-motion simulators will significantly lower real-world engine-failure accident rates.",
    "foldedClaim": "Faster simulator responses will reduce real-world engine-failure accidents.",
    "choices": [
      "Faster response speeds in simulators translate into safer real-flight outcomes.",
      "High-motion simulators cost less to operate than training in actual jets.",
      "Engine flameouts occur more frequently during takeoff than during cruising altitude.",
      "Flat-screen panels will soon be banned by international aviation regulators.",
      "Experienced captains dislike retraining on unfamiliar cockpit software interfaces."
    ],
    "explanation": "The conclusion requires that faster simulated reactions genuinely carry over to preventing actual accidents."
  },
  {
    "id": "r134",
    "task": "RESOLVE THE PARADOX",
    "passage": "Port Veridian dredged its shipping channel three meters deeper so fully loaded tankers could enter safely even at low tide. Yet over the following year, the average time ships waited outside the harbor actually increased by four hours.",
    "foldedClaim": "Deepening the harbor channel increased average ship wait times outside.",
    "choices": [
      "The deeper channel attracted far more large vessels than berths could handle.",
      "Dredging crews completed the excavation two weeks ahead of their schedule.",
      "Low tide in Port Veridian occurs twice every twenty-four hours.",
      "Smaller fishing boats continued using a separate shallow marina nearby.",
      "Fuel prices for container ships fluctuated sharply throughout the summer."
    ],
    "explanation": "Drawing many additional deep-draft ships overwhelmed limited dock space, lengthening queues despite easier channel access."
  },
  {
    "id": "r135",
    "task": "STRENGTHEN THIS",
    "passage": "Freight signal failures along the Valley Corridor spike every October, even though train traffic stays constant all year. Rail engineers suspect that damp fallen leaves coat the tracks and insulate train wheels from the track's electrical detection circuit.",
    "foldedClaim": "Damp autumn leaves insulate wheels, causing October rail signal failures.",
    "choices": [
      "Treeless desert stretches of the same corridor show no October failure spike.",
      "Freight tonnage across the region rises slightly during winter holiday shipping.",
      "Track-cleaning crews currently sweep rail switches once every three months.",
      "Valley Corridor locomotives use heavier steel wheels than commuter passenger trains.",
      "Signal housings along the corridor were painted reflective yellow last spring."
    ],
    "explanation": "The absence of an October spike where trees are absent directly supports fallen leaves as the cause."
  },
  {
    "id": "r136",
    "task": "FIND THE FLAW",
    "passage": "Every individual cargo container loaded onto the freighter Mariner weighs well within the structural limit of its securing latches. Consequently, the combined weight of all containers aboard the Mariner cannot exceed the ship's safe buoyancy limit.",
    "foldedClaim": "Safe individual container weights guarantee a safe total ship load.",
    "choices": [
      "It infers the whole load is safe because each container is safe.",
      "It confuses a container's empty weight with its packed cargo volume.",
      "It relies on latch tests conducted in calm rather than stormy seas.",
      "It generalizes from one freighter's capacity to all maritime vessels.",
      "It treats a safety recommendation as a binding legal requirement."
    ],
    "explanation": "Many individually acceptable containers can still sum to a total weight exceeding the ship's buoyancy limit."
  },
  {
    "id": "r137",
    "task": "WEAKEN THIS",
    "passage": "A furniture maker let 200 office workers choose between its new kneeling chair and a standard desk chair. Six months later, kneeling-chair users reported 40 percent less lower-back pain than standard-chair users, proving the design relieves chronic back strain.",
    "foldedClaim": "Lower pain among kneeling-chair users proves the chair relieves back strain.",
    "choices": [
      "Workers who already had chronic back pain avoided choosing the kneeling chair.",
      "The kneeling chair comes in fewer fabric colors than the standard model.",
      "Several participants worked from home two days each week during the study.",
      "The furniture maker also sells adjustable standing desks to corporate offices.",
      "Manufacturing the kneeling chair requires specialized steam-bent hardwood frames."
    ],
    "explanation": "If pain-prone workers opted out, the lower pain rate reflects self-selection rather than the chair's benefit."
  },
  {
    "id": "r138",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Lumen's new wireless earbuds feature snap-open casings and standardized batteries that owners can swap in two minutes with a small screwdriver. Therefore, Lumen's earbuds will stay in active use far longer than sealed rival models.",
    "foldedClaim": "Easy battery swaps ensure Lumen earbuds stay in use far longer.",
    "choices": [
      "Owners do not discard earbuds mainly for reasons other than battery wear.",
      "Snap-open casings make the earbuds slightly heavier than sealed rival models.",
      "Most rival manufacturers glue their earbud shells to improve water resistance.",
      "Lumen includes a tiny screwdriver inside every retail earbud box.",
      "Standardized coin batteries are manufactured in several Asian factories."
    ],
    "explanation": "If users mostly replace earbuds after losing them or upgrading features, swappable batteries will not extend lifespan."
  },
  {
    "id": "r139",
    "task": "RESOLVE THE PARADOX",
    "passage": "When Kestrel redesigned its flagship smartphone with shatter-resistant ceramic glass, drop tests showed a 50 percent reduction in cracked screens. Yet Kestrel's warranty centers received more screen-replacement claims in the first year than for the previous model.",
    "foldedClaim": "Tougher smartphone glass led to more warranty screen-replacement claims.",
    "choices": [
      "Kestrel sold three times as many units of the redesigned flagship phone.",
      "Ceramic glass transmits slightly more screen brightness in direct outdoor sunlight.",
      "Kestrel opened two new retail showrooms in suburban malls that year.",
      "Third-party cases for the redesigned phone came in a wider price range.",
      "Drop tests were conducted onto concrete surfaces from waist height."
    ],
    "explanation": "Tripling total unit sales easily produces more absolute claims even when each phone breaks half as often."
  },
  {
    "id": "r140",
    "task": "STRENGTHEN THIS",
    "passage": "Drivers using dashboards with physical rotary climate knobs keep their eyes off the road for half as long as drivers adjusting touchscreen sliders. Ergonomists conclude that touch feedback, not merely simpler menu layouts, explains the faster adjustment times.",
    "foldedClaim": "Tactile feedback, not simpler layouts, makes physical knobs faster to use.",
    "choices": [
      "Even with single-tap touchscreen icons matching knob positions, drivers still looked longer.",
      "Physical rotary knobs generally outlast capacitive touch panels in freezing climates.",
      "Most surveyed drivers said they preferred the look of minimalist glass screens.",
      "Automakers save wiring weight by consolidating cabin controls onto one display.",
      "Voice-activated climate commands took longer than both knobs and touch sliders."
    ],
    "explanation": "Holding layout simplicity constant eliminates menu complexity, isolating physical touch feedback as the reason."
  },
  {
    "id": "r141",
    "task": "FIND THE FLAW",
    "passage": "A survey of graphic designers found that those using ultra-wide curved monitors earned 35 percent more on average than colleagues using standard laptops. The study's sponsor argues that buying a curved monitor boosts a designer's earning power.",
    "foldedClaim": "Higher pay among curved-monitor users shows the monitor raises earnings.",
    "choices": [
      "It overlooks that higher-earning designers can simply afford pricier monitors.",
      "It excludes software engineers who also rely on wide computer displays.",
      "It fails to measure how curved screens affect long-term eye strain.",
      "It compares freelancers' hourly billing rates against salaried office benefits.",
      "It relies on monitor prices from a single hardware manufacturer."
    ],
    "explanation": "Higher income likely enables buying expensive monitors rather than the monitor causing higher earnings."
  },
  {
    "id": "r142",
    "task": "WEAKEN THIS",
    "passage": "To reduce wrist fatigue among warehouse packers, ForgeTech replaced standard 900-gram barcode scanners with an ultralight 450-gram model. Because workers now lift half the weight per scan, ForgeTech projects a steep drop in repetitive-strain wrist injuries.",
    "foldedClaim": "Halving barcode scanner weight will sharply cut packer wrist injuries.",
    "choices": [
      "The ultralight scanner's weaker sensor forces workers to flick their wrists repeatedly.",
      "The new scanners cost 15 percent more per unit than older models.",
      "Warehouse packers also wear insulated gloves when sorting chilled grocery crates.",
      "ForgeTech tested the ultralight model's battery life over ten-hour warehouse shifts.",
      "Some senior packers took two days to adjust to the smaller grip."
    ],
    "explanation": "Requiring extra wrist flicks per package can offset or worsen strain despite the lighter scanner."
  },
  {
    "id": "r143",
    "task": "HIDDEN ASSUMPTION",
    "passage": "The AeroBook laptop scored 20 percent higher than its rivals in five-minute processor benchmarks. Tech reviewers concluded that video editors who render two-hour documentary films will finish their projects significantly faster on the AeroBook.",
    "foldedClaim": "Higher five-minute benchmarks mean faster two-hour film rendering.",
    "choices": [
      "The AeroBook sustains its high processor speed over multi-hour workloads.",
      "Video editors rarely run external monitors while rendering long films.",
      "Five-minute benchmarks are published by independent hardware magazines.",
      "The AeroBook weighs less than competing workstations in its price tier.",
      "Most documentary editors export finished projects in uncompressed formats."
    ],
    "explanation": "If the AeroBook overheats and slows down after five minutes, short benchmarks will not predict two-hour speeds."
  },
  {
    "id": "r144",
    "task": "RESOLVE THE PARADOX",
    "passage": "BreezeHome engineered a vacuum cleaner with 30 percent stronger suction and half the noise of its predecessor. In blind home trials, however, testers rated the new model as noticeably weaker at picking up carpet dust than the older, louder unit.",
    "foldedClaim": "Testers rated a stronger, quieter vacuum as weaker than the older model.",
    "choices": [
      "Testers subconsciously equate loud motor noise with stronger cleaning power.",
      "The new vacuum's dust canister holds twenty percent more debris.",
      "BreezeHome priced the redesigned vacuum higher than competing upright models.",
      "Most testers vacuumed hardwood floors more frequently than thick carpets.",
      "The older model used disposable paper bags instead of washable filters."
    ],
    "explanation": "Because users treat loudness as a cue for suction strength, halving the noise made it seem weaker."
  },
  {
    "id": "r145",
    "task": "STRENGTHEN THIS",
    "passage": "Bistro Marais cut its dinner menu from 42 dishes to 18, and average spending per table climbed 16 percent the next month. The owner believes fewer options reduced decision fatigue, encouraging diners to order appetizers and desserts.",
    "foldedClaim": "Shorter menus raised table spending by reducing diner decision fatigue.",
    "choices": [
      "The added spending came from appetizers and desserts, not higher menu prices.",
      "Kitchen staff reported lower food waste after trimming the ingredient list.",
      "Bistro Marais kept the same dining-room seating capacity throughout the year.",
      "Several neighboring bistros still offer more than forty dinner entrees.",
      "The owner printed the shorter menu on heavier linen-textured cardstock."
    ],
    "explanation": "Confirming that extra spending came from add-on courses rather than price increases supports the proposed mechanism."
  },
  {
    "id": "r146",
    "task": "FIND THE FLAW",
    "passage": "Seventy percent of online reviews posted for Harborview Hotel last month gave the property one star and complained about noisy elevators. The hotel's board concluded that most guests staying at Harborview last month were dissatisfied with their stay.",
    "foldedClaim": "Mostly one-star online reviews mean most hotel guests were dissatisfied.",
    "choices": [
      "It treats self-selected online reviewers as representative of all hotel guests.",
      "It assumes noisy elevators bother business travelers more than vacationing families.",
      "It relies on last month's ratings without checking seasonal room rates.",
      "It confuses complaints about building maintenance with complaints about staff courtesy.",
      "It draws a conclusion about hotel quality from competitor websites."
    ],
    "explanation": "Angry guests are far more likely to post reviews than satisfied ones, skewing the sample."
  },
  {
    "id": "r147",
    "task": "WEAKEN THIS",
    "passage": "After Sunmart Grocery placed artisanal olive oil beside the fresh bakery counter, weekly olive-oil sales tripled. Store managers concluded that cross-merchandising specialty groceries near the bakery significantly boosts Sunmart's overall weekly profit.",
    "foldedClaim": "Moving olive oil near the bakery boosts Sunmart's overall weekly profit.",
    "choices": [
      "The oil display displaced high-margin pastries whose sales fell even more sharply.",
      "Some shoppers still asked clerks where the cooking-oil aisle was located.",
      "Sunmart buys its artisanal olive oil from three Mediterranean cooperatives.",
      "Bakery foot traffic peaks on Saturday mornings and weekday evenings.",
      "Sales of standard vegetable oil stayed flat during the same week."
    ],
    "explanation": "Losing more profit on displaced pastries than gained on olive oil directly undercuts higher overall profit."
  },
  {
    "id": "r148",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Towns that abolish admission fees at municipal museums see a 50 percent jump in museum visitors. Therefore, eliminating the twelve-dollar ticket at Riverport's History Museum will raise the tax revenue Riverport collects from restaurants and hotels.",
    "foldedClaim": "Dropping museum fees will boost Riverport restaurant and hotel tax revenue.",
    "choices": [
      "Enough extra museum visitors will spend money at local restaurants or hotels.",
      "Riverport's History Museum currently spends half its budget on ticket staff.",
      "Hotel occupancy in Riverport peaks during the annual summer river festival.",
      "Local restaurant owners favor extending museum hours into Friday evenings.",
      "Nearby cities charge more than twelve dollars for similar history exhibits."
    ],
    "explanation": "If free tickets mainly attract residents who eat and sleep at home, hospitality tax revenue will not rise."
  },
  {
    "id": "r149",
    "task": "RESOLVE THE PARADOX",
    "passage": "Last spring, Alpine Lodge raised its nightly room rates by 25 percent without renovating its rooms or adding amenities. Surprisingly, average occupancy during the following summer season climbed from 68 percent to 86 percent.",
    "foldedClaim": "Raising hotel rates 25% without upgrades coincided with much higher occupancy.",
    "choices": [
      "Two competing lodges in the valley closed for storm repairs that summer.",
      "Alpine Lodge upgraded its back-office accounting software earlier that spring.",
      "Guests at Alpine Lodge typically book their mountain stays three weeks ahead.",
      "Hiking trail maps in the valley were reprinted with clearer trail markers.",
      "Alpine Lodge's breakfast menu retained the same local suppliers as before."
    ],
    "explanation": "A sharp drop in competing rooms pushed displaced travelers to Alpine Lodge despite its higher rates."
  },
  {
    "id": "r150",
    "task": "STRENGTHEN THIS",
    "passage": "Shoppers enrolled in Copper Roasters' mobile loyalty app visit the cafe twice as often as non-members. Marketing directors insist that the app's free-drink rewards actively drive extra visits rather than merely attracting people who already bought coffee daily.",
    "foldedClaim": "The loyalty app creates extra cafe visits rather than signing up regulars.",
    "choices": [
      "New app members increased their weekly visits 40 percent right after enrolling.",
      "Copper Roasters' app also lets customers pay with saved credit cards.",
      "Competitor coffee chains offer similar punch-card rewards for frequent buyers.",
      "Most loyalty members order iced lattes more often than plain drip coffee.",
      "The cafe opened a second downtown location shortly before launching the app."
    ],
    "explanation": "A sharp post-enrollment jump in the same customers' visit rate rules out mere selection of existing regulars."
  },
  {
    "id": "r151",
    "task": "FIND THE FLAW",
    "passage": "Either Coastal Airways keeps serving complimentary hot meals on two-hour flights, or passenger satisfaction scores will collapse. Since food costs have made complimentary hot meals unaffordable, Coastal Airways must accept collapsing passenger satisfaction.",
    "foldedClaim": "Dropping hot meals leaves Coastal Airways with collapsing satisfaction.",
    "choices": [
      "It assumes only two extreme options exist when middle grounds are possible.",
      "It relies on outdated catering prices from before recent inflation.",
      "It confuses short two-hour flights with long international routes.",
      "It appeals to passenger emotions instead of airline revenue data.",
      "It generalizes from one airline's catering budget to the whole industry."
    ],
    "explanation": "The airline could preserve satisfaction through cheaper snacks, better service, or lower fares instead."
  },
  {
    "id": "r152",
    "task": "WEAKEN THIS",
    "passage": "Six months after Island Board of Tourism launched glossy magazine ads targeting wealthy retirees, average tourist spending on the island rose 18 percent. Officials declared the magazine campaign a decisive success and doubled its budget.",
    "foldedClaim": "Retiree magazine ads drove an 18% jump in average tourist spending.",
    "choices": [
      "A new cruise-port surcharge drove away budget day-trippers, lifting the remaining average.",
      "Several island resorts hired bilingual concierges before the winter high season.",
      "The magazine ads featured photographs of secluded beaches and historic lighthouses.",
      "Print circulation of luxury travel magazines held steady during the six months.",
      "Retiree visitors spent slightly more time at museums than younger travelers."
    ],
    "explanation": "Losing low-spending day-trippers mechanically raises average spending without the ad campaign attracting any new wealth."
  },
  {
    "id": "r153",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Telescopes have spotted water vapor in the atmospheres of only three percent of newly cataloged rocky exoplanets. Astronomers therefore conclude that atmospheric water vapor is exceedingly rare among rocky worlds in our galaxy.",
    "foldedClaim": "Detecting water on 3% of cataloged exoplanets means water is rare.",
    "choices": [
      "Current telescopes usually detect water vapor whenever rocky exoplanets actually have it.",
      "Rocky exoplanets are easier to discover than larger gas-giant worlds.",
      "Water vapor is the sole chemical indicator of habitability on distant planets.",
      "Future space observatories will catalog twice as many exoplanets next decade.",
      "Planets orbiting dim red stars lose their atmospheres rapidly over time."
    ],
    "explanation": "If current instruments miss water vapor on most worlds that contain it, low detection does not imply rarity."
  },
  {
    "id": "r154",
    "task": "RESOLVE THE PARADOX",
    "passage": "Average summer temperatures around Mount Kora have risen two degrees Celsius over the past thirty years. Yet glaciologists measuring Mount Kora's summit icefield found that the glacier actually grew thicker over the same three decades.",
    "foldedClaim": "Mount Kora's summit glacier thickened despite two degrees of summer warming.",
    "choices": [
      "Warmer regional air carried heavier winter snowfall that outweighed summer melting.",
      "Glaciologists visited the summit icefield twice each year to take measurements.",
      "Lower-elevation valleys around Mount Kora experienced earlier spring wildflowers.",
      "Mount Kora's summit stays windy throughout both winter and summer months.",
      "Nearby coastal weather stations recorded steady ocean salinity over thirty years."
    ],
    "explanation": "Extra winter snow accumulation can exceed added summer melt, thickening the glacier even in a warmer climate."
  },
  {
    "id": "r155",
    "task": "STRENGTHEN THIS",
    "passage": "Chemists detected complex organic molecules inside a freshly recovered Antarctic meteorite. Because the rock was retrieved within hours of falling onto sterile ice, the team argues that those compounds formed in deep space rather than coming from Earthly microbes.",
    "foldedClaim": "Organic molecules in the Antarctic meteorite formed in deep space.",
    "choices": [
      "The meteorite's molecules contain isotopic ratios never produced by Earthly life.",
      "Antarctica's dark meteorites are easier to spot against bright white snow.",
      "Several previous meteorites recovered in deserts showed traces of soil bacteria.",
      "The chemical analysis took six months using two separate mass spectrometers.",
      "The recovered rock weighed slightly less than two kilograms upon arrival."
    ],
    "explanation": "Non-terrestrial isotopic ratios directly rule out Earthly microbial contamination and confirm a space origin."
  },
  {
    "id": "r156",
    "task": "FIND THE FLAW",
    "passage": "No geological survey has ever uncovered evidence of an active magma chamber beneath the Redstone Basin. Therefore, geologists can safely conclude that no active magma chamber exists anywhere beneath the Redstone Basin.",
    "foldedClaim": "Lack of survey evidence proves no magma chamber lies beneath Redstone.",
    "choices": [
      "It treats lack of evidence as proof that nothing exists there.",
      "It assumes volcanic magma chambers always produce surface hot springs.",
      "It relies on older seismic tools that cannot penetrate granite bedrock.",
      "It confuses inactive volcanic rock with molten underground magma.",
      "It generalizes from the Redstone Basin to neighboring mountain ranges."
    ],
    "explanation": "Failing to find a magma chamber could reflect incomplete surveys rather than proving none exists."
  },
  {
    "id": "r157",
    "task": "WEAKEN THIS",
    "passage": "Lab tests showed that coating steel rods with Polymer X delayed rust formation by 80 percent in saltwater baths. Materials scientists concluded that Polymer X will sharply extend the lifespan of steel pilings supporting ocean bridges.",
    "foldedClaim": "Saltwater lab results mean Polymer X will extend ocean bridge piling life.",
    "choices": [
      "Polymer X degrades rapidly when exposed to ultraviolet sunlight and wave abrasion.",
      "Steel pilings on inland river bridges rarely encounter saltwater corrosion.",
      "Applying Polymer X requires heating steel rods in an industrial oven.",
      "Polymer X was originally invented to coat underground freshwater pipelines.",
      "Saltwater lab baths maintained a constant salinity matching the North Atlantic."
    ],
    "explanation": "Real ocean bridges face sunlight and waves; if Polymer X fails under them, lab baths mislead."
  },
  {
    "id": "r158",
    "task": "HIDDEN ASSUMPTION",
    "passage": "Fossilized pollen layers from Lake Onda show that spruce trees vanished from the valley exactly 9,000 years ago, right when charcoal deposits spiked. Paleobotanists therefore conclude that massive wildfires wiped out the valley's spruce forests.",
    "foldedClaim": "Coinciding charcoal spikes prove wildfires wiped out Lake Onda's spruce.",
    "choices": [
      "The fires caused the spruce die-off rather than burning already dead trees.",
      "Spruce pollen preserves better in lake sediment than oak or pine pollen.",
      "Wildfires in the Lake Onda region were ignited mainly by summer lightning.",
      "Spruce forests today cover less than half of the surrounding valley.",
      "Modern spruce forests recover slowly after severe high-intensity fires."
    ],
    "explanation": "If trees died first from drought or pests and later burned, charcoal would spike without fire killing them."
  },
  {
    "id": "r159",
    "task": "RESOLVE THE PARADOX",
    "passage": "Summit Observatory replaced its primary mirror with one twice as large so its telescope could detect much fainter objects in deep space. Surprisingly, astronomers discovered fewer new near-Earth asteroids during the next twelve months than in the previous year.",
    "foldedClaim": "Doubling the telescope mirror led to fewer new asteroid discoveries.",
    "choices": [
      "The larger mirror narrowed the field of view, scanning less sky.",
      "Astronomers calibrated the new mirror over two cloudless nights in January.",
      "Most known near-Earth asteroids reflect less than ten percent of sunlight.",
      "Summit Observatory shares its archived star images with university researchers.",
      "The older mirror was donated to a regional science museum after removal."
    ],
    "explanation": "Seeing fainter objects over a much smaller patch of sky can miss wide-spread asteroids."
  },
  {
    "id": "r160",
    "task": "STRENGTHEN THIS",
    "passage": "A lab team reported that adding tiny traces of cobalt doubled the speed of a hydrogen-producing chemical reaction. Skeptics suspected an unknown impurity in the cobalt powder caused the boost, but the team maintains that pure cobalt itself drives the reaction.",
    "foldedClaim": "Pure cobalt itself, not an impurity, doubles the hydrogen reaction speed.",
    "choices": [
      "Ultra-purified cobalt from three independent labs produced the exact same doubling.",
      "Cobalt is currently cheaper per gram than platinum-based industrial catalysts.",
      "The hydrogen reaction proceeds slightly faster when the solution is warmed.",
      "Several industrial fuel makers expressed interest in licensing the team's catalyst.",
      "Repeating the experiment with the original powder bottle gave consistent results."
    ],
    "explanation": "Matching results with ultra-purified cobalt from separate sources rules out a batch-specific impurity."
  }
];
