// Ready: content. Plain data in a UMD module so tests can check it directly.
// Written to agree with American Red Cross, CDC, FEMA / ready.gov, USGS,
// Cal OES, Earthquake Country Alliance and American Heart Association guidance.
// Where sources differ or we were unsure, the text picks the safer action.
// Inline **bold** is rendered by app.js. Block types: p, h, steps, list, dont,
// warn, tip, check (tickable), table, go (buttons), tool (embedded widget).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReadyContent = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ------------------------------------------------------------ sections
  var SECTIONS = [
    // 1 ---------------------------------------------------------------------
    {
      id: "now", title: "Right now", short: "Drop, Cover, Hold On. First 10 minutes. Tsunami.", tone: "red",
      kw: ["earthquake", "shaking", "quake", "aftershock"],
      intro: "If the ground is shaking, protect yourself first. Read the rest when it stops.",
      articles: [
        {
          id: "dch", title: "During shaking: Drop, Cover, Hold On", kw: ["drop", "cover", "hold on", "table", "shaking"],
          blocks: [
            { steps: [
              "**DROP** to your hands and knees before the shaking knocks you down.",
              "**COVER** your head and neck with one arm. Crawl under a sturdy table or desk if one is close. If not, get down next to an inside wall, away from windows, mirrors and tall furniture.",
              "**HOLD ON** to your shelter (or to your head and neck) until the shaking stops. Be ready to move with the table.",
            ] },
            { tip: "Stay where you are until the shaking stops. Most injuries happen when people try to move during shaking." },
          ],
        },
        {
          id: "where", title: "If you are in bed, in a car, outside ...", kw: ["bed", "car", "driving", "outdoors", "wheelchair", "walker", "beach", "store", "kitchen"],
          blocks: [
            { h: "In bed" },
            { p: "Stay in bed. Lie face down and cover your head and neck with a pillow. Hold on. Getting up in the dark means broken glass and falling objects. Keep shoes and a flashlight by the bed." },
            { h: "Driving" },
            { p: "Pull over to a clear spot as soon as it is safe, away from buildings, trees, overpasses, bridges and power lines. Stop, set the parking brake and stay inside with your seat belt on until the shaking stops. Then drive slowly and watch for cracks, fallen lines and damaged bridges or ramps. If a power line falls on the car, stay inside and wait for help." },
            { h: "Outdoors" },
            { p: "Stay outside. If you can do it safely, move a few steps away from buildings, walls, poles, power lines and trees, then Drop, Cover, Hold On. The danger outside is falling glass, bricks and signs near buildings." },
            { h: "Wheelchair or walker" },
            { p: "**Lock, Cover, Hold On.** Lock your wheels, bend forward and cover your head and neck with your arms, a pillow or a book. With a walker or cane, sit down in a sturdy chair or get low next to an inside wall, and cover your head and neck." },
            { h: "At the beach or near the water" },
            { p: "Drop, Cover, Hold On during the shaking, away from cliffs and bluffs. **As soon as the shaking stops, walk to high ground or inland right away.** Do not wait for a siren or a phone alert. See Tsunami below." },
            { h: "In a store, kitchen or crowded place" },
            { p: "Move away from shelves, heavy objects and the stove if you can do it in a step or two. Drop, Cover, Hold On. In a theater or stadium, stay in your seat, get low and cover your head and neck." },
            { h: "In a tall building" },
            { p: "Drop, Cover, Hold On. Expect fire alarms and sprinklers to go off. Do not use elevators. Use the stairs only after the shaking stops." },
          ],
        },
        {
          id: "first10", title: "The first 10 minutes after shaking", kw: ["after", "checklist", "first", "minutes", "gas", "fire", "shoes", "glass", "power lines", "water heater", "neighbors", "text"],
          blocks: [
            { p: "Tick each step as you go. The list is saved on this phone." },
            { check: "first10", items: [
              ["self", "**Check yourself** for injuries. Then check the people around you. Give first aid for serious bleeding or not breathing first."],
              ["shoes", "**Put on sturdy shoes** (and gloves if you have them). Broken glass is everywhere after a quake."],
              ["fire", "**Check for fire** and small fires. Put out a small fire with an extinguisher if it is safe. If it is spreading, get everyone out."],
              ["gas", "**Gas:** if you smell gas (rotten eggs) or hear hissing, **get everyone out now.** Do not use light switches, phones, lighters or anything that could spark inside. Once outside, shut off the gas at the meter only then, if you can do it safely. Only the gas company turns it back on."],
              ["lines", "**Power lines:** stay at least 30 feet away from any fallen or damaged line and anything touching it. Treat every line as live."],
              ["power", "**Electrical damage:** if you see sparks or frayed wires or smell hot insulation, turn off the main breaker if you can reach it without standing in water."],
              ["heater", "**Water heater:** check that it is still strapped and upright and that the gas line or vent is not broken. If it has fallen or the vent is loose, turn off its gas or power."],
              ["aftershocks", "**Expect aftershocks.** Drop, Cover, Hold On each time. Stay out of damaged buildings."],
              ["tsunami", "**Near the beach?** If the shaking was strong or long, walk inland or uphill now. Do not wait for a warning."],
              ["neighbors", "**Check on neighbors**, especially older people, people living alone and families with babies."],
              ["text", "**Text your out-of-area contact** one short message: who is with you, that you are OK, and where you are. Texts get through when calls do not."],
              ["radio", "**Turn on a battery or car radio:** KNX 1070 AM or KFI 640 AM for official news."],
            ] },
            { go: [["#firstaid", "First aid"], ["#home/gas", "Gas shutoff"], ["#comms/radio", "Radio stations"], ["map.html?near=hospital", "Map: hospitals"]] },
          ],
        },
        {
          id: "tsunami", title: "Tsunami: El Segundo is on the coast", kw: ["tsunami", "wave", "beach", "ocean", "sea", "high ground", "inland", "evacuate", "coast"],
          blocks: [
            { warn: "If you are near the coast and the shaking is **strong or lasts a long time** (20 seconds or more), or you see the sea **suddenly pull back** or hear a loud roar from the ocean, **go now.** Do not wait for an official warning. A nearby quake can send waves in minutes." },
            { steps: [
              "**Go on foot.** Roads jam, crack and flood. Walking is faster and safer.",
              "**Go inland and uphill.** Aim for ground at least 100 feet above sea level or about 2 miles inland, or as high and as far as you can get.",
              "**If you cannot get out in time**, go to the third floor or higher of a sturdy concrete building, or as a last resort climb something high and strong.",
              "**Stay away** until officials say it is safe. Tsunami waves come in a series for **hours**, and the first wave is often not the biggest.",
              "Do not go to the shore to watch. Stay out of low areas, river channels and flood control channels.",
            ] },
            { h: "El Segundo specifics" },
            { p: "The beach, Dockweiler, Vista del Mar and the low ground right next to the ocean are the danger zone. Much of El Segundo sits higher, east of the bluffs above the beach. **If in doubt, keep walking inland and uphill.** A distant quake (Alaska, Chile, Japan) gives hours of warning: then follow official instructions on the radio." },
            { h: "Refinery or chemical smell" },
            { p: "If you are told to **shelter in place** or smell a strong chemical or smoke odor, go inside, close windows and doors, turn off fans, heating and air conditioning, and listen to KNX 1070 AM or KFI 640 AM. Leave only if told to." },
            { go: [["map.html?pins=1", "Open the map"]] },
          ],
        },
        {
          id: "dont", title: "What NOT to do", kw: ["doorway", "run", "elevator", "matches", "myth", "triangle"],
          blocks: [
            { dont: [
              "**Do not stand in a doorway.** In modern houses doorways are no stronger than other parts of the house, and the door can swing and hit you.",
              "**Do not run outside during shaking.** Falling glass, bricks and facades kill people next to buildings.",
              "**Do not use elevators.** Use stairs, and only after the shaking stops.",
              "**Do not light matches, lighters or candles** until you are sure there is no gas leak.",
              "**Do not use light switches or phones** if you smell gas. Get out first.",
              "**Do not use the \"triangle of life\".** Experts recommend Drop, Cover, Hold On.",
              "**Do not drive** unless you must. Keep roads clear for emergency vehicles.",
              "**Do not call 911** unless someone's life is in danger. Text family instead.",
            ] },
          ],
        },
      ],
    },
    // 2 ---------------------------------------------------------------------
    {
      id: "firstaid", title: "First aid", short: "CPR with metronome, bleeding, burns, breaks and more.", tone: "red",
      kw: ["injury", "hurt", "medical", "first aid", "cpr"],
      intro: "This is a quick reference, not training. Take a Red Cross first aid and CPR class.",
    },
    // 3 ---------------------------------------------------------------------
    {
      id: "water", title: "Water and food", short: "How much, hidden water, bleach calculator, food safety.", tone: "blue",
      kw: ["water", "drink", "food", "purify", "bleach", "boil"],
      intro: "People can survive weeks without food but only days without water. Save every drop.",
      articles: [
        {
          id: "amounts", title: "How much water you need", kw: ["gallon", "amount", "store", "per person", "pets"],
          blocks: [
            { list: [
              "**1 gallon per person per day** (half for drinking, half for cooking and washing).",
              "Store **at least 3 days**. **2 weeks is better** after a big quake.",
              "More for children, nursing mothers, sick people, and in hot weather.",
              "**Pets too:** about 1 ounce per pound of body weight a day. A 50 pound dog needs about a third of a gallon a day.",
            ] },
            { go: [["#kits/home", "Amounts for my household"]] },
          ],
        },
        {
          id: "hidden", title: "Hidden water in your home", kw: ["water heater", "toilet tank", "ice", "pipes", "canned", "hidden"],
          blocks: [
            { p: "If the taps stop or the city says the water is unsafe, you still have water inside the house." },
            { h: "Water heater tank (30 to 80 gallons)" },
            { steps: [
              "**Turn off the power or gas** to the water heater first (gas valve to OFF or PILOT, or switch off its breaker).",
              "Close the cold water inlet valve at the top so dirty water does not flow in.",
              "Open a hot water tap somewhere in the house to let air in.",
              "Open the **drain valve at the bottom** and catch the water in a clean container. The first water may have sediment: let it settle.",
              "Do not turn the heater back on until the tank is full again.",
            ] },
            { warn: "The water may be hot. Let it cool before you drain it." },
            { h: "Other sources" },
            { list: [
              "**Toilet TANK** (the back part, not the bowl) if no chemical cleaner is in it. Treat it before drinking.",
              "**Ice cubes** in the freezer.",
              "**Liquid in canned fruit and vegetables.**",
              "**Pipes:** shut off the main water valve first so dirty water cannot come in. Then open the highest faucet in the house to let air in and drain water from the lowest faucet.",
            ] },
            { dont: [
              "**Never drink** water from the toilet bowl, water beds, swimming pools, hot tubs or radiators.",
              "**Our hot tub:** use it only for flushing toilets and washing (not hands before food). The chemicals make it unsafe to drink, even after boiling.",
            ] },
          ],
        },
        {
          id: "purify", title: "Make water safe: boil or bleach", kw: ["boil", "bleach", "purify", "disinfect", "treat", "cloudy", "filter", "chlorine"],
          blocks: [
            { p: "If in doubt, treat it. Bottled water you stored is fine to drink as is." },
            { h: "Boiling is best" },
            { steps: [
              "If cloudy, let it settle, then **filter it through a clean cloth**, paper towel or coffee filter.",
              "Bring to a **rolling boil for 1 minute** (3 minutes above 6,500 feet; El Segundo is near sea level).",
              "Let it cool. Store it in clean, covered containers.",
            ] },
            { h: "Unscented household bleach" },
            { p: "Use regular **unscented** chlorine bleach (sodium hypochlorite 6% or 8.25%, check the label). No scented, splash-less or color-safe bleach." },
            { tool: "bleach" },
            { table: { head: ["Bleach", "Clear water", "Cloudy water"], rows: [["6%", "8 drops per gallon", "16 drops per gallon"], ["8.25%", "6 drops per gallon", "12 drops per gallon"]] } },
            { steps: [
              "Stir and **let stand 30 minutes.**",
              "It should have a **slight chlorine smell.** If not, add the same dose again and wait another 15 minutes.",
              "If it still has no smell, throw it out and find other water.",
            ] },
            { tip: "Bleach loses strength over time. Bleach more than a year old may be weak: use the cloudy dose or find fresher bleach." },
            { dont: ["Bleach and boiling do not remove chemicals or fuel. Do not drink water that smells of fuel or chemicals, even after treating."] },
          ],
        },
        {
          id: "foodsafety", title: "Food safety without power", kw: ["fridge", "refrigerator", "freezer", "spoil", "food", "40", "throw out"],
          blocks: [
            { list: [
              "**Keep the fridge and freezer doors shut.** A closed fridge keeps food safe for about **4 hours.**",
              "A **full freezer** stays cold about **48 hours**, a **half full** one about **24 hours.**",
              "**Throw out** meat, fish, eggs, milk, leftovers and other perishable food that has been **above 40 F for more than 2 hours.**",
              "Food in the freezer that still has ice crystals or is at 40 F or below can be refrozen or cooked.",
              "Never taste food to check it. **When in doubt, throw it out.**",
            ] },
            { h: "Eat in this order" },
            { steps: ["Fridge food first (it spoils fastest).", "Then freezer food.", "Then pantry and kit food."] },
            { h: "Cook safely" },
            { warn: "**Cook outside only.** Never use a grill, camp stove, charcoal or generator indoors, in the garage, or near open windows. Carbon monoxide kills without warning." },
            { list: ["Keep a fire extinguisher close when cooking outside.", "Wash hands or use hand sanitizer before preparing food.", "Use safe water for cooking, washing dishes and making baby formula."] },
          ],
        },
      ],
    },
    // 4 ---------------------------------------------------------------------
    {
      id: "home", title: "Home and utilities", short: "Gas, water and power shutoffs. Damage. Toilets. Fire.", tone: "gold",
      kw: ["house", "utilities", "shutoff", "gas", "electric", "power"],
      intro: "Know where your shutoffs are before you need them. Write them in Our plan.",
      articles: [
        {
          id: "gas", title: "Gas meter shutoff", kw: ["gas", "meter", "shut off", "leak", "smell", "hissing", "wrench", "valve"],
          blocks: [
            { warn: "Shut off the gas **ONLY** if you smell gas, hear hissing or blowing, or see damage to the gas line or meter. **Only the gas company (SoCalGas) can turn it back on**, and after a big quake that can take days or weeks." },
            { steps: [
              "**Get everyone out of the house first.** Do not use switches, phones or anything that could spark inside.",
              "Find the meter (usually outside, at the side or front of the house).",
              "On the pipe coming out of the ground, find the valve with a flat rectangular tab.",
              "With a **12 to 15 inch adjustable wrench**, turn the tab a **quarter turn** so it is **crosswise to the pipe** (across it, not in line with it). That is OFF.",
              "Move away from the house. Call SoCalGas or 911 from a safe distance.",
            ] },
            { tip: "Keep the wrench tied to the meter or by the door. Many homes have an automatic earthquake shutoff valve; it still needs the gas company to restore service safely." },
            { go: [["#plan", "Save where our meter and wrench are"]] },
          ],
        },
        {
          id: "water-main", title: "Water main shutoff", kw: ["water", "main", "shut off", "valve", "leak", "pipe", "flood"],
          blocks: [
            { list: [
              "Shut off the water main if pipes are broken and leaking, or to keep the water in your pipes and water heater clean when the city warns of contamination.",
              "The main valve is often where the water line enters the house, in the garage, or near the street meter box. Turn it clockwise (a wheel valve) or a quarter turn crosswise (a lever valve).",
              "Label it now and make sure everyone can find and turn it.",
            ] },
          ],
        },
        {
          id: "electric", title: "Electricity and generators", kw: ["electric", "breaker", "power", "sparks", "generator", "outage", "edison"],
          blocks: [
            { h: "Main breaker" },
            { list: [
              "**Turn off the main breaker** if you see sparks or frayed wires, or smell burning or hot insulation.",
              "Never touch the panel while standing in water. If in doubt, stay away and call for help.",
              "During a long outage, switch off or unplug appliances that were on, and leave one lamp switched on so you know when power returns. Turn things back on one at a time.",
              "Report outages to Southern California Edison at 1-800-611-1911.",
            ] },
            { h: "Generators" },
            { warn: "Run generators **outdoors only, at least 20 feet from doors, windows and vents.** Never in the house, garage, carport or a porch. Use a battery carbon monoxide alarm inside." },
            { list: ["**Never backfeed** (plug a generator into a wall outlet). It can kill utility workers and neighbors. Use heavy outdoor extension cords, or a transfer switch installed by an electrician.", "Let it cool before refueling. Store fuel outside the house."] },
            { h: "Light" },
            { p: "Use **flashlights and battery lanterns**, not candles. Candles start many fires after earthquakes, especially with gas leaks and aftershocks. If you must use a candle, use a sturdy holder, never leave it, and keep it away from anything that can burn." },
          ],
        },
        {
          id: "damage", title: "Is the house safe? When to leave", kw: ["damage", "inspect", "cracks", "foundation", "chimney", "leave", "unsafe", "collapse"],
          blocks: [
            { p: "Walk around the outside first, then inside with a flashlight. Wear shoes and gloves." },
            { h: "Get out and stay out if you see" },
            { list: [
              "Large cracks in the foundation, or the house has **shifted off its foundation.**",
              "Walls leaning, floors sloping, doors that suddenly will not open or close.",
              "A **chimney that is cracked, leaning or has fallen.** Do not use the fireplace.",
              "A **strong gas smell** that does not go away.",
              "Fire, or water near electrical panels.",
            ] },
            { p: "If in doubt, stay out and wait for a building inspector. Take photos of damage before cleaning up (for insurance)." },
          ],
        },
        {
          id: "sanitation", title: "When toilets do not work", kw: ["toilet", "sanitation", "bucket", "sewer", "poop", "kitty litter", "sawdust", "hygiene", "handwashing"],
          blocks: [
            { p: "After a big quake, sewer lines can be broken. **Do not flush** until the city says sewers are working, or sewage can back up into homes." },
            { h: "Two-bucket method" },
            { steps: [
              "One bucket for **pee**, one for **poop**. Line the poop bucket with a heavy trash bag.",
              "After each use, cover poop with **sawdust, kitty litter, dry leaves or shredded paper** to cut smell and flies.",
              "Pee can be diluted with water and poured on soil away from gardens and water sources, or stored in a sealed container.",
              "Tie the bags tightly, double-bag them and store in a covered can **away from living space** and kids until collection.",
            ] },
            { p: "Or line the toilet bowl with a bag (turn off the water and empty the bowl first) and use the same cover material." },
            { warn: "**Wash hands** with soap and clean water after using the toilet and before eating. Use hand sanitizer if water is short. Hot tub water is fine for flushing if sewers work." },
          ],
        },
        {
          id: "fire", title: "Fire extinguisher: PASS", kw: ["fire", "extinguisher", "pass", "smoke"],
          blocks: [
            { p: "Only fight a small fire, with your back to an exit. If it spreads or the room fills with smoke, get out and stay out." },
            { steps: ["**P**ull the pin.", "**A**im low, at the base of the fire.", "**S**queeze the handle.", "**S**weep side to side."] },
            { list: ["Never use water on a grease or electrical fire.", "Grease fire in a pan: turn off the heat and cover it with a lid.", "Stay low under smoke. Feel doors with the back of your hand before opening."] },
          ],
        },
      ],
    },
    // 5 ---------------------------------------------------------------------
    {
      id: "comms", title: "Communicate", short: "Texting, radio stations, walkie-talkies, signals.", tone: "green",
      kw: ["phone", "call", "text", "radio", "contact", "signal"],
      intro: "Networks will be jammed or down. Text, keep calls short, and listen to the radio.",
      articles: [
        {
          id: "phones", title: "Phones and messages", kw: ["text", "call", "911", "voicemail", "out of area", "contact"],
          blocks: [
            { list: [
              "**Text instead of calling.** Texts use less of the network and keep trying in the background.",
              "**Keep calls short.** Others need the line.",
              "**Call 911 only for life-threatening emergencies.** If 911 is busy, keep trying; do not hang up when it rings.",
              "**Out-of-area contact:** long distance often works when local calls do not. Everyone in the family texts one person who lives far away.",
              "Update your voicemail greeting or post one status message so people know you are OK.",
              "Save battery: low power mode, lower brightness, close apps, airplane mode when you do not need the phone.",
              "If phones are down and someone needs help, send a runner to the nearest fire station.",
            ] },
            { go: [["map.html?near=fire_station", "Map: fire stations"], ["#plan", "Our contacts"]] },
          ],
        },
        {
          id: "radio", title: "Radio stations", kw: ["radio", "am", "knx", "kfi", "noaa", "weather radio", "news", "emergency alert"],
          blocks: [
            { table: { head: ["Station", "What"], rows: [
              ["**KFI 640 AM**", "Los Angeles primary emergency alert station"],
              ["**KNX 1070 AM**", "All-news radio for Los Angeles"],
              ["**NOAA Weather Radio 162.550 MHz**", "Los Angeles weather and hazard alerts (needs a weather band radio)"],
            ] } },
            { p: "A car radio works too: run the engine for a few minutes now and then so you do not drain the battery, and only outdoors with the garage door open (or outside). Keep a hand-crank or battery radio in your kit." },
          ],
        },
        {
          id: "frs", title: "Walkie-talkies (FRS channels)", kw: ["walkie talkie", "frs", "gmrs", "channel", "radio", "ham", "amateur", "146.520"],
          blocks: [
            { p: "Family Radio Service (FRS) radios need no license. Range is usually under a mile in town. By common convention, **channel 1 and channel 3** are often used for neighborhood emergency nets. Set the privacy code to **0 (off)** so everyone can hear you." },
            { table: { head: ["Channel", "MHz", "Note"], rows: [
              ["1", "462.5625", "Often used for neighborhood nets"], ["2", "462.5875", ""], ["3", "462.6125", "Often used for neighborhood nets"], ["4", "462.6375", ""],
              ["5", "462.6625", ""], ["6", "462.6875", ""], ["7", "462.7125", ""], ["8", "467.5625", "Low power"],
              ["9", "467.5875", "Low power"], ["10", "467.6125", "Low power"], ["11", "467.6375", "Low power"], ["12", "467.6625", "Low power"],
              ["13", "467.6875", "Low power"], ["14", "467.7125", "Low power"], ["15", "462.5500", ""], ["16", "462.5750", ""],
              ["17", "462.6000", ""], ["18", "462.6250", ""], ["19", "462.6500", ""], ["20", "462.6750", ""],
              ["21", "462.7000", ""], ["22", "462.7250", ""],
            ] } },
            { h: "Amateur (ham) radio" },
            { p: "The 2 meter national calling frequency is **146.520 MHz**. Transmitting normally requires an amateur license, but anyone may transmit in a true emergency when life is at risk and no other way works." },
            { h: "How to talk" },
            { list: ["Listen first. Press, wait one second, then talk. Release to listen.", "Say who you are calling, then who you are: \"Net control, this is the Smith house on Main.\"", "Give your location and what you need. Keep it short."] },
          ],
        },
        {
          id: "signals", title: "Signals for help", kw: ["whistle", "sos", "morse", "ground to air", "signal", "trapped", "three", "mirror"],
          blocks: [
            { list: [
              "**Three of anything means help:** 3 whistle blasts, 3 flashes, 3 shouts, 3 fires, 3 rocks. Repeat after a pause.",
              "If trapped, **tap on a pipe or wall** or use a whistle instead of shouting (shouting tires you and makes you breathe dust). Cover your mouth with cloth.",
              "**SOS in Morse:** ... --- ... (3 short, 3 long, 3 short).",
            ] },
            { go: [["#tools/whistle", "Whistle"], ["#tools/sos", "SOS strobe"], ["#tools/morse", "Morse"]] },
            { h: "Ground to air signals (make them big, 10 feet or more)" },
            { table: { head: ["Symbol", "Meaning"], rows: [["V", "Need help"], ["X", "Need medical help"], ["Arrow", "We went this way"], ["N", "No"], ["Y", "Yes"]] } },
          ],
        },
        {
          id: "note", title: "Leave a note on the door", kw: ["note", "door", "message", "where we went"],
          blocks: [
            { p: "If you leave, tape a note inside a window or on the door (where only searchers will see it, not passers-by):" },
            { tip: "\"We are OK. Gone to ______ at ______ (time, date). Contact: ______.\"" },
            { p: "Search teams may spray-paint marks on houses. Do not remove them." },
          ],
        },
      ],
    },
    // 6 ---------------------------------------------------------------------
    {
      id: "tools", title: "Tools", short: "Flashlight, whistle, compass, location, timers.", tone: "green",
      kw: ["tool", "flashlight", "torch", "compass", "gps"],
      intro: "All tools work without internet. Some need sensors your phone may not have.",
    },
    // 7 ---------------------------------------------------------------------
    {
      id: "plan", title: "Our plan", short: "Family details, contacts, meeting places, numbers.", tone: "gold",
      kw: ["plan", "family", "contacts", "numbers", "meeting place", "insurance", "medications"],
      intro: "Stored only on this phone. Never sent anywhere.",
    },
    // 8 ---------------------------------------------------------------------
    {
      id: "kits", title: "Kits and checklists", short: "Home kit, go bags, car, pets, documents.", tone: "gold",
      kw: ["kit", "checklist", "supplies", "go bag", "emergency kit"],
      intro: "Tick what you have. Ticks are saved on this phone.",
    },
    // 9 ---------------------------------------------------------------------
    {
      id: "phone", title: "Prepare your phone now", short: "Offline maps, MyShake, alerts, Medical ID.", tone: "blue",
      kw: ["phone", "app", "offline", "maps", "alerts", "battery"],
      intro: "Do these today while you have power and internet. Tick each one.",
      articles: [
        {
          id: "steps", title: "Phone checklist", kw: ["offline maps", "myshake", "alerts", "medical id", "emergency sos", "satellite", "find my", "power bank", "kiwix", "wikipedia", "ice"],
          blocks: [
            { check: "phone", items: [
              ["maps-apple", "**Offline maps, iPhone:** Apple Maps > tap your profile picture > Offline Maps > Download New Map. Choose the whole Los Angeles area."],
              ["maps-google", "**Offline maps, Google Maps:** tap your profile picture > Offline maps > Select your own map. Cover Los Angeles. They update on Wi-Fi and expire if not updated."],
              ["myshake", "**Install MyShake**, California's free earthquake early warning app (from Cal OES). Allow notifications and location."],
              ["wea", "**Turn on emergency alerts:** iPhone: Settings > Notifications > Emergency Alerts and Public Safety Alerts on. Android: Settings > Safety and emergency > Wireless emergency alerts on, plus Earthquake alerts."],
              ["alertla", "**Sign up for Alert LA County** and your city's emergency alerts (search \"Alert LA County\")."],
              ["medid", "**Medical ID:** iPhone Health app > Medical ID (turn on Show When Locked). Android: Settings > Safety and emergency > Medical information. Add allergies, medications and blood type."],
              ["sos", "**Emergency SOS:** learn how to trigger it (iPhone: hold the side button and a volume button; Android: press the power button 5 times). Add emergency contacts."],
              ["satellite", "**Satellite SOS:** iPhone 14 and later can text 911 by satellite with no cell service (Settings > Emergency SOS > Try Demo). Some newer Android phones have it too; check Safety and emergency settings."],
              ["findmy", "**Share location with family** in Find My (iPhone) or Google Find Hub / Family Link."],
              ["ice", "**Save ICE (In Case of Emergency) contacts** and your out-of-area contact in every family phone."],
              ["power", "**Keep a power bank charged** and a car charger in each car. Know where Low Power Mode is."],
              ["kiwix", "**Optional offline encyclopedia:** install Kiwix and download an offline Wikipedia or WikiMed (medical) library (kiwix.org)."],
              ["ready", "**Keep this Ready app current:** open it on Wi-Fi now and then. The games hub shows \"Ready offline\" when everything is saved."],
              ["homescreen", "**Add this site to your home screen** (Share > Add to Home Screen) so you can open it with one tap offline."],
            ] },
          ],
        },
      ],
    },
    // 10 --------------------------------------------------------------------
    {
      id: "after", title: "After the shaking stops", short: "Days 1 to 14: shelters, aftershocks, insurance, kids.", tone: "green",
      kw: ["after", "recovery", "days", "shelter", "evacuate"],
      intro: "The first days are about safety, water and staying together. Then recovery.",
      articles: [
        {
          id: "stay", title: "Stay put or evacuate?", kw: ["evacuate", "stay", "leave", "shelter in place", "shelter", "red cross"],
          blocks: [
            { list: [
              "**Stay home** if it is safe (no major damage, no gas leak, no fire, not in a tsunami zone). Home has your supplies.",
              "**Leave** if the house is badly damaged, you smell gas, there is a fire, officials order it, or there is a tsunami risk.",
              "**Shelters:** Los Angeles County, cities and the Red Cross open shelters. Listen to KFI 640 AM or KNX 1070 AM for locations.",
              "Take your go bags, medications, documents, phone chargers and pets. Leave a note on the door.",
            ] },
            { go: [["map.html?near=shelter", "Map: shelters"], ["map.html?near=hospital", "Map: hospitals"], ["map.html?near=drinking_water", "Map: drinking water"]] },
          ],
        },
        {
          id: "neighbors", title: "Check on neighbors", kw: ["neighbors", "elderly", "community", "help", "disabled"],
          blocks: [
            { list: ["Check on older neighbors, people with disabilities, people living alone and families with babies.", "Share water, food and information. Pool generators and tools.", "Do not enter badly damaged buildings to rescue people: call out, listen, mark the spot and tell fire crews."] },
          ],
        },
        {
          id: "aftershocks", title: "Aftershocks", kw: ["aftershock", "magnitude", "usgs"],
          blocks: [
            { list: [
              "Aftershocks are normal. The **largest is usually about 1 magnitude smaller** than the main quake.",
              "Most come in the first hours and days, but strong ones can come weeks or months later.",
              "Occasionally a quake is followed by a larger one. Drop, Cover, Hold On every time.",
              "Stay out of damaged buildings; aftershocks can bring them down.",
            ] },
          ],
        },
        {
          id: "insurance", title: "Insurance, FEMA and scams", kw: ["insurance", "fema", "claim", "photos", "scam", "price gouging", "contractor", "documents"],
          blocks: [
            { steps: [
              "**Photograph and video all damage before cleanup**, room by room, with dates.",
              "Keep receipts for repairs, hotels and supplies.",
              "Call your insurance company and file a claim (earthquake damage is usually covered only by a separate earthquake policy).",
              "Apply for FEMA disaster assistance when it is declared: disasterassistance.gov or 1-800-621-3362.",
            ] },
            { h: "Scams" },
            { list: [
              "Use only **licensed contractors** (check with the Contractors State License Board, cslb.ca.gov). Get written estimates. Do not pay in full upfront.",
              "FEMA and insurance inspectors never charge a fee. Ask for ID.",
              "Price gouging is illegal in California after an emergency is declared (generally more than a 10% increase). Report it to the California Attorney General.",
            ] },
          ],
        },
        {
          id: "heat", title: "Heat, smoke and air", kw: ["heat", "smoke", "air quality", "mask", "dust", "fire"],
          blocks: [
            { list: [
              "Dust from collapsed buildings can contain asbestos and silica. Wear an **N95 mask** when cleaning up.",
              "In smoke, stay inside with windows and doors closed. Use an N95 outdoors.",
              "In heat, drink water often, rest in the shade, check on older people and never leave anyone or pets in a parked car.",
            ] },
          ],
        },
        {
          id: "looting", title: "Rumors and looting myths", kw: ["looting", "rumor", "crime", "security"],
          blocks: [
            { p: "After disasters, most people help each other. Large scale looting is rarer than rumors suggest. Trust official radio news, not unverified social posts. Lock doors when you leave, keep valuables out of sight, and look out for neighbors." },
          ],
        },
        {
          id: "mental", title: "Mental health and helping kids cope", kw: ["mental health", "stress", "kids", "children", "anxiety", "fear", "cope", "988"],
          blocks: [
            { list: [
              "Use **simple, honest words.** \"The earthquake is over. Aftershocks may happen. We have a plan and we will keep you safe.\"",
              "Keep **routines**: meals, bedtime, stories.",
              "**Let kids help** with small jobs (carry water, check the flashlight). It gives a sense of control.",
              "**Limit news** and adult conversations in front of kids.",
              "Expect clinginess, nightmares and regression. Be patient. Ask for help if it lasts more than a few weeks.",
              "Adults: rest, eat, talk with others. Call or text **988** if you or someone else is in crisis.",
            ] },
            { p: "The Road Trip and other family games in this app work offline and can help pass the time." },
            { go: [["#kids", "Kids page"], ["/play/road-trip/", "Road Trip games"]] },
          ],
        },
      ],
    },
    // 11 --------------------------------------------------------------------
    {
      id: "library", title: "Knowledge library", short: "Knots, fire, finding north, car help, Spanish.", tone: "blue",
      kw: ["knowledge", "how to", "skills", "reference"],
      intro: "Reference cards for when the internet is gone.",
      articles: [
        {
          id: "firestart", title: "Starting a fire safely", kw: ["fire", "campfire", "tinder", "kindling", "warmth"],
          blocks: [
            { warn: "Do not light any fire until you are sure there is no gas leak. Never indoors except in an undamaged fireplace and chimney. Check for burn bans." },
            { steps: ["Clear a 10 foot circle down to bare dirt, away from buildings, fences and overhanging branches.", "Gather **tinder** (dry paper, cardboard, dry grass), **kindling** (pencil-thin sticks) and **fuel** (wrist-thick wood).", "Make a small teepee of kindling over tinder. Light the tinder from the upwind side.", "Add bigger wood slowly. Keep it small.", "Keep water and a shovel ready. Drown, stir and drown again until cold before leaving."] },
          ],
        },
        {
          id: "north", title: "Finding north without a compass", kw: ["north", "direction", "sun", "shadow", "stick", "watch", "north star", "navigation"],
          blocks: [
            { h: "Shadow stick (works on any sunny day)" },
            { steps: ["Push a stick upright into flat ground. Mark the tip of its shadow with a stone.", "Wait 15 minutes. Mark the new shadow tip.", "A line from the first mark to the second points roughly **east**. West is the first mark. Stand with the first mark on your left: you face north."] },
            { h: "Watch method (Northern Hemisphere)" },
            { p: "Hold an analog watch flat. Point the hour hand at the sun. Halfway between the hour hand and 12 is roughly **south**. In daylight saving time, use 1 o'clock instead of 12." },
            { h: "North Star" },
            { p: "Find the Big Dipper. The two stars at the end of its cup point to **Polaris**, the North Star, about five times the distance between them. Polaris is almost exactly north." },
            { p: "Also: the sun rises roughly in the east and sets roughly in the west. In El Segundo, the ocean is to the **west.**" },
          ],
        },
        {
          id: "daylight", title: "How much daylight is left", kw: ["daylight", "sunset", "hand", "fingers", "dark"],
          blocks: [
            { p: "Stretch your arm out, hand flat and sideways, fingers together, with your little finger on the horizon. Count finger widths up to the bottom of the sun. **Each finger is about 15 minutes** of sunlight before sunset. A full hand (4 fingers) is about an hour. Never look straight at the sun." },
          ],
        },
        {
          id: "tarp", title: "Tarp shelter basics", kw: ["tarp", "shelter", "tent", "camp", "rain"],
          blocks: [
            { steps: ["Pick flat, high ground away from damaged buildings, power lines and trees with broken limbs.", "Tie a line tight between two trees, posts or a fence and a car (taut-line hitch or trucker's hitch).", "Drape the tarp over it to make an A-frame. Stake or weight the corners with rocks.", "Angle the low side into the wind. Put a second tarp or blankets underneath to stay dry.", "Never use a stove or heater inside a tent or tarp shelter."] },
          ],
        },
        {
          id: "jump", title: "Jump starting a car", kw: ["car", "battery", "jump", "jumper cables", "dead"],
          blocks: [
            { steps: ["Park the cars close, engines off, parking brakes on.", "**Red** clamp to the **dead** battery's + terminal.", "Other **red** clamp to the **good** battery's +.", "**Black** clamp to the **good** battery's -.", "Last **black** clamp to bare unpainted metal on the dead car, away from the battery.", "Start the good car, wait a few minutes, then start the dead car.", "Remove clamps in reverse order. Drive 20 minutes or more to recharge."] },
            { p: "Use the car's manual if it has special jump points. A portable jump pack works the same way." },
          ],
        },
        {
          id: "tire", title: "Changing a tire", kw: ["car", "tire", "flat", "spare", "jack"],
          blocks: [
            { steps: ["Get well off the road on flat, solid ground. Hazard lights on, parking brake on, wheel chocks or rocks behind the opposite tire.", "Loosen the lug nuts half a turn while the tire is on the ground.", "Jack the car at the jack point in the manual until the tire is off the ground. Never put any part of your body under the car.", "Remove the nuts and the tire. Put on the spare.", "Hand-tighten the nuts, lower the car, then tighten in a star pattern.", "Drive slowly on a small spare (usually 50 mph or less) and fix the tire soon."] },
          ],
        },
        {
          id: "siphon", title: "Do not siphon fuel by mouth", kw: ["siphon", "gasoline", "fuel", "gas", "petrol", "poison"],
          blocks: [
            { warn: "**Never siphon gasoline with your mouth.** Swallowing or breathing in even a little can cause severe lung damage (chemical pneumonia) and death. Gasoline vapor is also explosive. Use a hand pump siphon made for fuel, outdoors, away from flames. If someone swallows fuel, do not make them vomit: call Poison Control at 1-800-222-1222 or 911." },
          ],
        },
        {
          id: "warm", title: "Keeping warm without power", kw: ["cold", "warm", "heat", "blankets", "winter", "hypothermia"],
          blocks: [
            { list: ["Gather everyone in one small room, close doors and cover windows with blankets.", "Wear layers, a hat and dry socks. Wool and fleece stay warm when damp.", "Share sleeping bags and body heat. Put a pad or blankets under you, not just on top.", "Eat and drink: your body makes heat from food.", "Never use a gas oven, grill, camp stove or generator for heat indoors."] },
          ],
        },
        {
          id: "glass", title: "Cleaning up glass and spills", kw: ["glass", "cleanup", "spill", "chemicals", "broken"],
          blocks: [
            { list: ["Wear shoes, long sleeves, gloves and eye protection.", "Pick up big pieces by hand (gloved), then sweep. Use a damp paper towel or bread slice for tiny slivers.", "Put glass in a box or several bags and label it \"broken glass\".", "Spilled bleach, ammonia, cleaners or medicines: ventilate, keep kids and pets away, and never mix chemicals (bleach plus ammonia or acids makes toxic gas). Soak up with kitty litter.", "Spilled fuel or paint thinner: no flames or sparks, ventilate, soak up with litter, store outside."] },
          ],
        },
        {
          id: "mold", title: "Mold after water damage", kw: ["mold", "water damage", "flood", "leak", "cleanup"],
          blocks: [
            { list: ["Dry everything within 24 to 48 hours if you can: open windows, use fans outdoors-vented.", "Throw out soaked carpet, drywall, insulation and anything that cannot be cleaned and dried.", "Clean hard surfaces with soap and water. If using bleach, no more than 1 cup per gallon of water, with ventilation, and never mixed with ammonia.", "Wear an N95, gloves and goggles. People with asthma or weak immune systems should stay away from moldy areas."] },
          ],
        },
        { id: "spanish", title: "Spanish emergency phrases", kw: ["spanish", "espanol", "translate", "phrases"], blocks: [{ tool: "phrases" }] },
        { id: "metric", title: "Metric conversions", kw: ["metric", "convert", "liters", "kilograms", "celsius"], blocks: [
          { table: { head: ["From", "To"], rows: [
            ["1 gallon", "3.8 litres"], ["1 litre", "about 1 quart (34 fl oz)"], ["1 teaspoon", "5 ml"], ["1 tablespoon", "15 ml (3 teaspoons)"], ["1 cup", "about 240 ml"],
            ["1 pound", "0.45 kg"], ["1 kg", "2.2 pounds"], ["1 mile", "1.6 km"], ["1 km", "0.62 miles"], ["1 foot", "30 cm"], ["1 inch", "2.5 cm"],
            ["0 C", "32 F (freezing)"], ["37 C", "98.6 F (body)"], ["4 C", "40 F (fridge limit)"], ["100 C", "212 F (boiling)"],
          ] } },
          { go: [["#tools/units", "Unit converter"]] },
        ] },
      ],
    },
    // 12 --------------------------------------------------------------------
    {
      id: "kids", title: "Kids", short: "What is an earthquake, calm breathing, Help me card.", tone: "green",
      kw: ["kids", "children", "child", "breathing", "calm"],
      intro: "For ages 5 to 10. Read it together.",
    },
  ];

  // ------------------------------------------------------------ first aid
  // f(id, title, kw, steps, call, extra)
  function f(id, title, kw, steps, call, extra) {
    var t = { id: id, title: title, kw: kw, steps: steps, call: call };
    if (extra) for (var k in extra) t[k] = extra[k];
    return t;
  }
  var FIRST_AID = [
    f("cpr", "CPR (adult, child, infant)", ["cpr", "not breathing", "unresponsive", "cardiac arrest", "heart stopped", "compressions", "resuscitation", "chest"],
      [
        "Check the scene is safe. Tap the person and shout \"Are you OK?\"",
        "If no response and not breathing normally (gasping is not normal), **call 911** (speaker on) and send someone for an **AED**.",
        "Put the person on their back on a firm surface.",
        "**Adult:** heel of one hand in the center of the chest, other hand on top. Push **hard and fast: about 2 inches deep, 100 to 120 per minute.** Let the chest come all the way back up.",
        "**Untrained or unsure? Do hands-only CPR:** keep pushing without stopping until help or an AED arrives.",
        "**Trained:** 30 compressions then 2 breaths (head tilt, chin lift, watch the chest rise).",
        "**Child (1 year to puberty):** one or two hands, about 2 inches deep (a third of the chest). Breaths matter more for children: give 30:2 if you can.",
        "**Infant (under 1):** two fingers (or two thumbs, hands around the chest) just below the nipple line, about 1.5 inches deep, 100 to 120 per minute, 30:2 if trained.",
        "If you are alone with a child or infant and have no phone, do **2 minutes of CPR first**, then go for help.",
        "**Swap with another rescuer every 2 minutes** to stay strong. Do not stop until the person starts breathing, an AED is ready, help takes over, or you are too exhausted to go on.",
      ],
      "Always call 911 for anyone unresponsive and not breathing normally. If phones do not work, send a runner to the nearest fire station.",
      { tool: "metronome", go: [["map.html?near=fire_station", "Map: fire stations"]] }),
    f("aed", "AED (defibrillator)", ["aed", "defibrillator", "shock", "heart", "cardiac arrest"],
      [
        "Turn the AED on and **follow the voice prompts.**",
        "Bare the chest. Wipe it dry. Remove medication patches (with gloves).",
        "Stick the pads where the pictures show: upper right chest, lower left side. Avoid a pacemaker bump.",
        "**Child under 8 or under 55 lb:** use child pads if there are any. If not, use adult pads; if they would touch, put one on the front of the chest and one on the back.",
        "Say \"**Clear!**\" Nobody touches the person while it analyzes or shocks.",
        "Right after the shock (or if no shock is advised) **restart CPR immediately.** The AED will check again every 2 minutes.",
      ],
      "Call 911 for anyone who needs an AED. Keep the pads on even if they wake up.",
      { dont: ["Do not use it in standing water. Move the person to a dry spot first."] }),
    f("choking", "Choking (adult and child)", ["choking", "cannot breathe", "heimlich", "abdominal thrusts", "back blows", "food stuck"],
      [
        "Ask \"Are you choking?\" If they can cough forcefully or talk, **let them keep coughing.**",
        "If they cannot breathe, cough or speak: stand behind them, one foot between theirs.",
        "Give **5 back blows** between the shoulder blades with the heel of your hand (Red Cross method).",
        "Then **5 abdominal thrusts:** fist just above the belly button, other hand over it, quick inward and upward thrusts.",
        "Repeat back blows and thrusts until the object comes out or they become unresponsive. (Abdominal thrusts alone are also correct per AHA.)",
        "**Pregnant or too large to reach around:** chest thrusts on the center of the breastbone instead.",
        "If they become **unresponsive:** lower them to the floor, call 911, start **CPR.** Before breaths, look in the mouth and remove an object only if you can see it.",
      ],
      "Call 911 if they cannot breathe, become unresponsive, or after any choking that needed thrusts (they should be checked).",
      { dont: ["No blind finger sweeps in the mouth."] }),
    f("choking-infant", "Choking (infant under 1)", ["choking", "baby", "infant", "back blows", "chest thrusts"],
      [
        "If the baby can cough or cry, let them cough and watch closely.",
        "If not: hold the baby face down along your forearm, head lower than the chest, supporting the jaw. Rest your arm on your thigh.",
        "Give **5 firm back blows** between the shoulder blades with the heel of your hand.",
        "Turn the baby face up on your other forearm, head lower than chest.",
        "Give **5 chest thrusts** with two fingers in the center of the chest just below the nipple line, about 1.5 inches deep.",
        "Repeat until the object comes out or the baby becomes unresponsive. Then call 911 and start infant **CPR.**",
      ],
      "Call 911 if the baby cannot breathe, turns blue or becomes unresponsive, and have the baby checked after any choking episode.",
      { dont: ["No abdominal thrusts for infants.", "No blind finger sweeps."] }),
    f("bleeding", "Severe bleeding", ["bleeding", "blood", "tourniquet", "pressure", "wound packing", "hemorrhage", "cut", "amputation", "stop the bleed"],
      [
        "Protect yourself with gloves or a plastic bag if you can. Do not delay to find them.",
        "**Press hard directly on the wound** with a clean cloth, gauze or your hand. Push with both hands and your body weight. Do not lift to check.",
        "If blood soaks through, **add more cloth on top** and keep pressing.",
        "**Deep wound in the thigh, armpit, neck or groin:** pack it. Stuff gauze or clean cloth tightly into the wound until full, then press hard for at least 3 minutes.",
        "**Arm or leg bleeding that will not stop with pressure:** put on a **tourniquet 2 to 3 inches above the wound** (between the wound and the heart), **not on a joint.** If the wound is on or near a joint, go above the joint.",
        "Tighten the tourniquet until the bleeding stops. It will hurt. If bleeding continues, add a second tourniquet above the first.",
        "**Note the time** the tourniquet went on (write it on the person's skin or the tourniquet). Do not loosen or remove it.",
        "Keep the person warm and lying down. Watch for shock.",
      ],
      "Call 911 for any bleeding that will not stop, spurting blood, a tourniquet, or signs of shock.",
      { dont: ["Do not remove an embedded object; pad around it and press around it.", "Improvised tourniquets (belts) work poorly; a commercial tourniquet in your kit is much better. Use one only if pressure fails."] }),
    f("shock", "Shock", ["shock", "pale", "clammy", "weak pulse", "faint", "blood loss"],
      [
        "Signs: pale or gray, cold and clammy skin, fast weak pulse, fast breathing, confusion, thirst, nausea.",
        "Call 911. Treat the cause (stop bleeding).",
        "**Lay the person down on their back.** If there is no injury to the head, neck, back or legs, you may raise the legs about 12 inches.",
        "**Keep them warm** with a blanket under and over them.",
        "Reassure them. Keep them still.",
        "Give **nothing to eat or drink**, even if thirsty.",
        "If they vomit or become unresponsive but are breathing, roll them onto their side.",
      ],
      "Shock is life threatening: call 911 right away."),
    f("crush", "Crush injuries (pinned under debris)", ["crush", "trapped", "pinned", "debris", "collapse", "crush syndrome", "rubble"],
      [
        "Make sure the area is safe. Do not enter a damaged building that may collapse.",
        "Call 911 or send for professional rescuers. Reassure the person.",
        "**Short crush (minutes) and you can move the weight safely:** remove it, control any bleeding, treat for shock.",
        "**Long crush (more than about 15 minutes):** if professional help is coming, **do not release it yourself if it can be avoided.** Keep the person still, warm and calm, and keep talking to them.",
        "**Why:** muscles crushed for a long time build up toxins. When the weight comes off, the toxins rush into the blood and can suddenly stop the heart (crush syndrome). Rescuers give fluids and heart monitoring first.",
        "**If there is immediate danger** (fire, gas, collapse, rising water) or no help will come, release them anyway, treat bleeding and shock, and get them to medical care as fast as possible.",
        "Note the time they were trapped and the time they were freed.",
      ],
      "Anyone who was trapped or crushed for more than a few minutes needs a hospital, even if they look fine.",
      { dont: ["Do not put a tourniquet on a crushed limb unless it is bleeding severely."] }),
    f("fracture", "Broken bones and splinting", ["broken bone", "fracture", "splint", "sprain", "arm", "leg", "wrist", "ankle", "sling"],
      [
        "Signs: pain, swelling, deformity, cannot use or put weight on it, a snap or grinding.",
        "**Do not straighten it.** Support it in the position you found it.",
        "**Splint** to keep it still: use a rolled newspaper, magazine, board, pillow or a stick, padded with cloth. It should cover the joint above and below the break.",
        "Tie it loosely with strips of cloth above and below (not on top of) the injury.",
        "Arm: make a sling with a triangle of cloth or a shirt.",
        "Check fingers or toes beyond the splint: if they turn pale, blue, cold or numb, loosen the ties.",
        "Cold pack wrapped in cloth for 20 minutes at a time to reduce swelling.",
        "**Bone through the skin:** cover with a clean dressing, control bleeding around it, do not push it back.",
      ],
      "Call 911 for a bone through the skin, a broken thigh or hip, back or neck injury, heavy bleeding, or a cold, blue or numb limb."),
    f("head", "Head and neck injury", ["head injury", "neck", "spine", "concussion", "back injury", "unconscious", "fall"],
      [
        "**Do not move the person** unless they are in danger (fire, collapse, water).",
        "Keep the head and neck still: kneel at their head and hold it in line with the body with both hands.",
        "If they must be moved, keep head, neck and body in a straight line, ideally with several people.",
        "If they vomit, roll them onto their side as a unit, keeping the head in line.",
        "Control bleeding from the scalp with gentle pressure (not if the skull seems broken: press around the edges).",
        "Watch them closely and note any change.",
      ],
      "Call 911 for: loss of consciousness, confusion, vomiting, seizure, unequal pupils, clear fluid or blood from ears or nose, worsening headache, weakness or numbness, or neck or back pain after a fall or crush.",
      { dont: ["Do not remove a helmet unless you must to do CPR."] }),
    f("burns", "Burns", ["burn", "scald", "fire", "hot water", "blister", "chemical burn", "electrical burn"],
      [
        "Stop the burning: get away from the heat. Remove rings, watches and tight clothing near the burn (not anything stuck to it).",
        "**Cool with cool running water for 20 minutes.** Clean, cool (not cold) tap or bottled water. Start as soon as possible.",
        "**Cover loosely** with clean plastic wrap or a clean, dry, non-fluffy cloth.",
        "Keep the person warm (especially children) while cooling a large burn.",
        "Pain relief as directed on the package if they can take it.",
        "**Chemical burn:** brush off dry powder, then rinse with lots of water for at least 20 minutes.",
        "**Electrical burn:** make sure the power is off before touching. These can hide deep damage and affect the heart.",
      ],
      "Call 911 or get medical help for burns larger than the person's palm, deep burns, burns on the face, hands, feet, genitals or joints, electrical or chemical burns, trouble breathing (smoke), or burns in babies, small children and older adults.",
      { dont: ["No ice, no butter, no oil, no toothpaste.", "Do not pop blisters."] }),
    f("cuts", "Cuts, wound cleaning and infection", ["cut", "scrape", "wound", "clean", "infection", "tetanus", "laceration"],
      [
        "Wash your hands. Wear gloves if you have them.",
        "Stop the bleeding with firm pressure for several minutes.",
        "**Rinse the wound** well with clean drinking water (or treated water) to wash out dirt. Soap around it, not in it.",
        "Remove small surface dirt with tweezers cleaned with alcohol.",
        "Put on a thin layer of antibiotic ointment or petroleum jelly and cover with a clean bandage.",
        "Change the dressing daily or when wet or dirty.",
        "**Signs of infection:** spreading redness, warmth, swelling, pus, red streaks, fever, worse pain after a day or two.",
        "Ask about a tetanus shot if it has been more than 5 years since the last one and the wound is dirty or deep.",
      ],
      "Get medical care for deep or gaping cuts, cuts that will not stop bleeding, wounds from rusty or dirty objects, animal or human bites, or any sign of infection.",
      { dont: ["Do not use hydrogen peroxide or alcohol inside the wound; it damages tissue."] }),
    f("eye", "Eye injuries and dust", ["eye", "dust", "chemical in eye", "object in eye", "vision"],
      [
        "**Dust or grit:** do not rub. Blink and let tears wash it. Rinse with clean water or saline, pouring from the inside corner outward.",
        "**Chemical in the eye:** rinse right away with lots of clean water for at least 15 to 20 minutes, holding the eye open. Remove contact lenses.",
        "**Object stuck in the eye:** do not remove it or press on the eye. Cover it with a paper cup taped over it, and cover the other eye too so they move less.",
        "**Blow to the eye:** cold pack wrapped in cloth, no pressure.",
      ],
      "Get emergency care for an object stuck in the eye, chemicals, cuts to the eye or lid, vision changes, or severe pain.",
      { dont: ["Do not rub, and do not try to remove anything stuck in the eye."] }),
    f("heart", "Heart attack", ["heart attack", "chest pain", "aspirin", "cardiac", "pressure in chest"],
      [
        "Signs: chest pain, pressure or squeezing (may spread to arm, back, neck or jaw), shortness of breath, cold sweat, nausea, lightheadedness. Women, older people and diabetics may have milder or unusual signs.",
        "**Call 911 right away.** Do not drive yourself.",
        "Have them sit and rest in a comfortable position. Loosen tight clothing.",
        "If they are not allergic to aspirin, have no bleeding problems and have not been told by a doctor not to take it, have them **chew one regular 325 mg aspirin** (or 2 to 4 low dose 81 mg aspirins), per American Heart Association guidance and as 911 advises.",
        "If they have prescribed nitroglycerin, help them take it as directed.",
        "If they become unresponsive and are not breathing normally, start **CPR** and use an AED.",
      ],
      "Call 911 for any suspected heart attack, even if symptoms go away.",
      { tool: "metronome-link", dont: ["Do not give aspirin for suspected stroke (it could be bleeding in the brain)."] }),
    f("stroke", "Stroke: BE FAST", ["stroke", "be fast", "face drooping", "slurred speech", "weakness", "numbness"],
      [
        "**B**alance: sudden loss of balance or coordination?",
        "**E**yes: sudden vision loss or double vision?",
        "**F**ace: ask them to smile. Does one side droop?",
        "**A**rms: raise both arms. Does one drift down?",
        "**S**peech: slurred, strange or unable to speak?",
        "**T**ime: **call 911 now** and **note the time the symptoms started.** Treatment depends on it.",
        "Keep them comfortable. If they vomit or become drowsy, lay them on their side.",
      ],
      "Call 911 immediately for any sign of stroke, even if it goes away.",
      { dont: ["Do not give aspirin, food or drink."] }),
    f("seizure", "Seizure", ["seizure", "convulsion", "epilepsy", "fit", "shaking"],
      [
        "Stay calm. **Time the seizure.**",
        "Move hard or sharp things away. Put something soft under the head.",
        "Loosen anything tight around the neck. Remove glasses.",
        "When the jerking stops, **roll them onto their side** to keep the airway clear.",
        "Stay with them until fully awake. Speak calmly; they may be confused.",
      ],
      "Call 911 if the seizure lasts more than 5 minutes, it is their first seizure, another one follows, they are injured, pregnant, diabetic, in water, or do not wake up or breathe normally after.",
      { dont: ["Do not hold them down.", "Do not put anything in their mouth."] }),
    f("asthma", "Asthma attack", ["asthma", "inhaler", "wheezing", "breathing", "short of breath"],
      [
        "Help them **sit upright** and lean slightly forward. Stay calm and reassuring.",
        "Help them use their **quick-relief (rescue) inhaler** as prescribed, with a spacer if they have one.",
        "If not better after a few minutes, they can repeat doses as directed in their asthma action plan.",
        "Move away from smoke, dust or the trigger.",
      ],
      "Call 911 if they cannot speak in full sentences, lips or nails turn blue or gray, the inhaler does not help, they have no inhaler, or they are getting worse."),
    f("allergy", "Severe allergic reaction (anaphylaxis)", ["allergy", "allergic", "anaphylaxis", "epipen", "epinephrine", "swelling", "hives", "bee sting", "peanut"],
      [
        "Signs: trouble breathing, wheezing, swelling of lips, tongue or throat, hives all over, dizziness, vomiting, feeling of doom.",
        "**Use the epinephrine auto-injector right away** (EpiPen or similar): press it firmly into the **outer thigh** (through clothing is OK) and hold as the label says (usually 3 to 10 seconds).",
        "**Call 911.**",
        "Have them lie down with legs raised, or sit up if breathing is easier. Do not let them stand or walk.",
        "If there is **no improvement after 5 to 15 minutes** and a second injector is available, give a **second dose.**",
        "If they become unresponsive and are not breathing normally, start **CPR.**",
      ],
      "Call 911 for any severe allergic reaction, even if epinephrine works. Symptoms can come back.",
      { dont: ["Do not wait to see if it gets better. Antihistamines alone are not enough for a severe reaction."] }),
    f("diabetic", "Diabetic emergency (low blood sugar)", ["diabetes", "diabetic", "low blood sugar", "hypoglycemia", "sugar", "insulin", "glucose"],
      [
        "Signs of low blood sugar: shaky, sweaty, pale, confused, irritable, hungry, acting drunk.",
        "If they are awake and **can swallow safely**, give **15 grams of fast sugar:** 4 ounces (half a cup) of juice or regular soda, 3 to 4 glucose tablets, or 1 tablespoon of sugar or honey.",
        "Wait **15 minutes**, then check again (with a meter if they have one). If still low or no better, give another 15 grams.",
        "Once better, give a snack with protein or starch.",
        "If they are unresponsive or cannot swallow: call 911, put them on their side, nothing by mouth. Use prescribed glucagon if available and you know how.",
      ],
      "Call 911 if they are unresponsive, cannot swallow, have a seizure, or do not improve after two rounds of sugar.",
      { note: "If in doubt whether blood sugar is high or low, give sugar: it helps low sugar quickly and does little harm if it is high." }),
    f("heat", "Heat exhaustion and heat stroke", ["heat", "heat stroke", "heat exhaustion", "hot", "dehydration", "sun"],
      [
        "**Heat exhaustion:** heavy sweating, weakness, dizziness, headache, nausea, cool clammy skin.",
        "Move them to shade or a cool place. Loosen clothing. Cool with wet cloths and fanning. Give sips of water.",
        "**Heat stroke:** very high body temperature, hot red skin (may be dry or sweaty), confusion, slurred speech, fainting or seizures. **This is life threatening.**",
        "**Call 911** and **cool them fast:** move to shade, remove extra clothing, soak with cool water, fan them, ice packs on neck, armpits and groin.",
        "Do not give fluids to someone confused or unable to swallow.",
      ],
      "Call 911 for any sign of heat stroke, or if heat exhaustion gets worse or lasts more than an hour."),
    f("cold", "Hypothermia", ["hypothermia", "cold", "shivering", "freezing", "wet", "frostbite"],
      [
        "Signs: shivering, numbness, slurred speech, clumsiness, confusion, drowsiness. Shivering may stop when it gets severe.",
        "Get them out of wind and wet. **Remove wet clothing** and replace with dry layers, blankets, a hat.",
        "Warm the **center of the body first** (chest, neck, head, groin) with skin to skin contact or warm (not hot) packs wrapped in cloth.",
        "If alert and able to swallow, give warm sweet drinks (no alcohol or caffeine).",
        "Handle them gently and keep them lying down.",
      ],
      "Call 911 for confusion, drowsiness, no shivering in a cold person, or unresponsiveness.",
      { dont: ["Do not rub the arms and legs.", "No hot baths or direct heat on the skin."] }),
    f("co", "Carbon monoxide poisoning", ["carbon monoxide", "co", "generator", "headache", "fumes", "gas", "grill"],
      [
        "Carbon monoxide has no smell or color. Generators, grills, camp stoves and cars in garages cause most poisonings after disasters.",
        "Signs: headache, dizziness, weakness, nausea, vomiting, chest pain, confusion. Several people or pets sick at once is a warning.",
        "**Get everyone into fresh air right away.** Do not go back in.",
        "Call 911. Turn off the source only if it is safe.",
        "If someone is unresponsive and not breathing normally, start **CPR** in fresh air.",
      ],
      "Call 911 for any suspected carbon monoxide poisoning, even if people feel better outside."),
    f("bites", "Dog and animal bites", ["dog bite", "bite", "animal", "rabies", "cat bite"],
      [
        "Get away from the animal safely.",
        "Stop bleeding with pressure.",
        "**Wash the wound well with soap and running water for several minutes.**",
        "Put on antibiotic ointment and a clean bandage.",
        "Find out if the animal is vaccinated against rabies and who owns it.",
      ],
      "See a doctor for deep bites, bites to the face, hands, feet or genitals, cat bites, bites from a stray or wild animal (rabies risk), signs of infection, or if tetanus is not up to date. Call 911 for severe bleeding."),
    f("panic", "Panic attacks and shock in children", ["panic", "anxiety", "fear", "scared", "children", "kids", "calm", "breathing", "trauma"],
      [
        "Stay with them. Speak slowly and calmly: \"You are safe. I am here. This feeling will pass.\"",
        "**Slow breathing:** in through the nose for 4, hold for 4, out through the mouth for 4, hold for 4. Repeat.",
        "**Grounding (5-4-3-2-1):** name 5 things you see, 4 you can touch, 3 you hear, 2 you smell, 1 you taste.",
        "For children: get down to their level, hold them, use simple words, keep them with family, give them a small job.",
        "Panic can feel like a heart attack. If in doubt (chest pain, older adult, heart disease), treat it as a heart attack and call 911.",
      ],
      "Call 911 for chest pain, trouble breathing that does not settle, fainting, or if someone talks about harming themselves (or call or text 988).",
      { go: [["#kids/breathe", "Box breathing"]] }),
  ];

  // ------------------------------------------------------------ tools
  var TOOLS = [
    { id: "flashlight", title: "Flashlight", short: "Full screen white light. Keeps the screen awake.", kw: ["flashlight", "torch", "light", "dark"] },
    { id: "sos", title: "SOS strobe", short: "Flashes ... --- ... in Morse.", kw: ["sos", "strobe", "signal", "flash", "morse"] },
    { id: "whistle", title: "Whistle", short: "Loud 3 kHz tone in 3-blast help pattern.", kw: ["whistle", "siren", "sound", "trapped", "signal", "alarm"] },
    { id: "compass", title: "Compass", short: "Heading in degrees and direction.", kw: ["compass", "north", "heading", "direction"] },
    { id: "location", title: "My location", short: "GPS coordinates to read to a dispatcher.", kw: ["location", "gps", "coordinates", "latitude", "longitude", "where am i", "dispatcher"] },
    { id: "metronome", title: "CPR metronome", short: "110 beats a minute with a 2 minute swap reminder.", kw: ["cpr", "metronome", "compressions", "beat"] },
    { id: "bleach", title: "Bleach calculator", short: "Drops of bleach for safe drinking water.", kw: ["bleach", "water", "purify", "drops", "calculator"] },
    { id: "morse", title: "Morse translator", short: "Text to blinks and beeps.", kw: ["morse", "code", "translate", "beep"] },
    { id: "timer", title: "Timers and stopwatch", short: "Water 30 min, CPR 2 min, medicine reminders.", kw: ["timer", "stopwatch", "countdown", "medication", "reminder", "clock"] },
    { id: "level", title: "Level", short: "Check if something is flat or tilted.", kw: ["level", "tilt", "flat", "angle", "bubble"] },
    { id: "battery", title: "Battery", short: "Battery level and saving tips.", kw: ["battery", "power", "charge", "save"] },
    { id: "units", title: "Unit converter", short: "Temperature, weight, volume, distance, drops.", kw: ["convert", "units", "metric", "celsius", "liters", "drops", "teaspoon"] },
  ];

  // ------------------------------------------------------------ kits
  // Quantities in {braces} are filled in by app.js from the household size.
  function kit(id, title, intro, items, kw) {
    return { id: id, title: title, intro: intro, kw: kw || [], items: items.map(function (it) { return { id: id + "-" + it[0], t: it[1] }; }) };
  }
  var KITS = [
    kit("home", "Home kit (stay at home)", "For the whole household. Store in a closet or garage cabinet you can reach after a quake (not under heavy shelves).", [
      ["water3", "Water: **{water3} gallons** for 3 days ({water14} gallons for 2 weeks)"],
      ["food", "Food that needs no cooking: **{meals3} meals** for 3 days ({meals14} for 2 weeks). Canned goods, peanut butter, crackers, dried fruit, nuts, cereal"],
      ["opener", "Manual can opener"],
      ["radio", "Battery or hand-crank radio (with NOAA weather band)"],
      ["lights", "Flashlights or headlamps: **{lights}** (one per person) and spare batteries"],
      ["firstaid", "First aid kit with a tourniquet, gauze, tape, gloves, scissors"],
      ["meds", "Medications for 7 days or more, and copies of prescriptions"],
      ["whistle", "Whistle for each person"],
      ["masks", "N95 masks: **{masks}**"],
      ["sanitation", "Two buckets, heavy trash bags, ties, kitty litter or sawdust, toilet paper"],
      ["hygiene", "Hand sanitizer, wet wipes, soap, feminine supplies, diapers"],
      ["bleach", "Unscented bleach and a medicine dropper"],
      ["wrench", "12 to 15 inch adjustable wrench for the gas meter"],
      ["extinguisher", "Fire extinguisher (ABC type)"],
      ["tools", "Work gloves, sturdy shoes, duct tape, plastic sheeting, multi-tool, crowbar"],
      ["power", "Power banks, charging cables, solar charger"],
      ["cash", "Cash in small bills"],
      ["blankets", "Blankets or sleeping bags, warm clothes"],
      ["stove", "Camp stove or grill with fuel (outdoor use only), matches in a waterproof container"],
      ["tarp", "Tarp, rope, tent"],
      ["dishes", "Paper plates, cups, utensils, foil, trash bags"],
      ["games", "Books, cards, games for kids"],
    ], ["food", "water", "supplies"]),
    kit("gobag", "Go bag (one per person)", "A backpack each person can carry if you must leave fast. Keep it by the door or in the car.", [
      ["water", "Water: at least 1 liter bottle, ideally 3 days for one person"],
      ["food", "High-energy snacks and bars"],
      ["light", "Flashlight or headlamp, spare batteries"],
      ["whistle", "Whistle"],
      ["mask", "N95 masks"],
      ["firstaid", "Small first aid kit and personal medications"],
      ["clothes", "Change of clothes, sturdy shoes, rain jacket, hat"],
      ["blanket", "Emergency blanket (mylar)"],
      ["charger", "Phone charger and small power bank"],
      ["cash", "Cash in small bills"],
      ["copies", "Copy of ID and emergency contact card"],
      ["glasses", "Spare glasses or contact lenses"],
      ["hygiene", "Toothbrush, hand sanitizer, wipes"],
      ["radio", "Small radio (one per family)"],
    ], ["go bag", "evacuation", "backpack"]),
    kit("car", "Car kit", "Keep the tank at least half full.", [
      ["water", "Water bottles"], ["food", "Snack bars"], ["firstaid", "First aid kit"], ["blanket", "Blankets"],
      ["shoes", "Sturdy shoes and gloves"], ["light", "Flashlight"], ["cables", "Jumper cables or jump pack"],
      ["charger", "Phone car charger"], ["flares", "Flares or reflective triangles"], ["map", "Paper map of Los Angeles"],
      ["tools", "Tire gauge, tow strap, small shovel"], ["extinguisher", "Small fire extinguisher"], ["meds", "Spare medications"],
    ], ["car", "vehicle"]),
    kit("kids", "Kids comfort bag", "Small things that make a scary night easier.", [
      ["toy", "Favorite small toy or stuffed animal"], ["books", "Books, coloring book and crayons"], ["games", "Cards or travel games"],
      ["snacks", "Favorite snacks"], ["photo", "Family photo"], ["card", "Help me card with names and phone numbers"],
      ["light", "Small flashlight or glow sticks"], ["clothes", "Pajamas, change of clothes"], ["baby", "Diapers, wipes, formula, bottles (if needed)"],
    ], ["children", "toys"]),
    kit("pets", "Pet kit", "Pets are not always allowed in shelters; service animals are.", [
      ["food", "Food for 2 weeks and bowls"], ["water", "Water: about 1 ounce per pound per day"], ["leash", "Leash, harness, carrier or crate"],
      ["meds", "Medications and copies of vet records and vaccinations"], ["photo", "Recent photo of you with your pet"],
      ["chip", "Microchip number and registration up to date"], ["litter", "Litter and litter box, poop bags"], ["comfort", "Blanket or toy"],
    ], ["pets", "dog", "cat"]),
    kit("docs", "Documents and money", "Keep copies in a waterproof bag in the go bag, and photos of them on your phone.", [
      ["ids", "Copies of IDs, passports, birth certificates"], ["insurance", "Insurance policies (home, earthquake, car, health)"],
      ["deeds", "Deed or lease, car titles"], ["medical", "Medical records, prescriptions, immunization records"],
      ["bank", "Bank account and credit card numbers"], ["contacts", "Printed contact list and family plan"],
      ["cash", "Cash in small bills (ATMs and cards may not work)"], ["photos", "Photos of the house and belongings for insurance"],
      ["usb", "Encrypted USB drive with scans"],
    ], ["documents", "papers", "cash", "money"]),
    kit("meds", "Medications", "Pharmacies may be closed for days.", [
      ["supply", "At least a 7 day supply of every prescription"], ["list", "Written list of medications, doses and prescribers"],
      ["otc", "Pain relievers, fever reducer (for kids too), antihistamines, anti-diarrhea"], ["aspirin", "Regular 325 mg aspirin (for heart attack use)"],
      ["epi", "Epinephrine auto-injectors (2) if anyone has severe allergies"], ["inhaler", "Spare inhaler and spacer"],
      ["cooler", "Cooler and ice packs for medicines that need cold"], ["glasses", "Spare glasses, hearing aid batteries"],
    ], ["medicine", "prescription", "pharmacy"]),
    kit("work", "Work kit", "You may have to stay at work or walk home.", [
      ["shoes", "Walking shoes and socks"], ["water", "Water and snacks"], ["light", "Flashlight"], ["meds", "Medications for 3 days"],
      ["charger", "Phone charger and power bank"], ["cash", "Cash"], ["mask", "N95 mask"], ["map", "Paper map with the route home"],
    ], ["office", "work"]),
  ];

  // ------------------------------------------------------------ knots
  var KNOTS = [
    { id: "bowline", title: "Bowline", use: "A fixed loop that will not slip or jam. Rescue loop, tying to a ring or post.", steps: [
      "Make a small loop in the standing part, with the working end on top (the rabbit hole).",
      "Pass the working end up through the loop (the rabbit comes out of the hole).",
      "Take it around behind the standing part (around the tree).",
      "Bring it back down through the small loop (back down the hole).",
      "Hold the working end and the loop side and pull the standing part to tighten.",
    ] },
    { id: "clove", title: "Clove hitch", use: "Quick hitch to a post or pole. Good for starting lashings; can slip if not under steady load.", steps: [
      "Wrap the rope around the post.",
      "Cross over the first wrap and go around the post again.",
      "Tuck the end under the second wrap so both ends leave in opposite directions.",
      "Pull both ends to tighten.",
    ] },
    { id: "square", title: "Square knot (reef knot)", use: "Ties two ends of the same rope together, for bandages and bundles. Not for joining ropes that carry a load.", steps: [
      "Right over left and under.",
      "Left over right and under.",
      "Check it lies flat with two loops locking each other. If it looks twisted it is a granny knot: retie.",
    ] },
    { id: "tautline", title: "Taut-line hitch", use: "An adjustable loop for tent and tarp lines. Slide it to tighten.", steps: [
      "Pass the rope around the stake or tree.",
      "Wrap the working end twice around the standing part, inside the loop, working toward the stake.",
      "Make one more wrap around the standing part outside the loop (away from the stake).",
      "Tuck the end under that last wrap and pull tight. Slide the knot to adjust tension.",
    ] },
    { id: "trucker", title: "Trucker's hitch", use: "Pulls a line very tight to tie down loads or tarps.", steps: [
      "Tie one end to a fixed point.",
      "Partway along, make a fixed loop in the line (a slip loop or a small loop knot).",
      "Pass the free end around the second anchor, then back up through the loop.",
      "Pull down on the free end to tighten (the loop works like a pulley).",
      "Pinch it and finish with two half hitches around the line below the loop.",
    ] },
  ];

  // ------------------------------------------------------------ spanish
  var PHRASES = [
    { en: "Help!", es: "¡Ayuda!", say: "ah-YOO-dah" },
    { en: "I am hurt.", es: "Estoy herido. (woman: herida)", say: "ehs-TOY eh-REE-doh (eh-REE-dah)" },
    { en: "Call 911.", es: "Llame al nueve uno uno.", say: "YAH-meh ahl NWEH-veh OO-noh OO-noh" },
    { en: "Where is the hospital?", es: "¿Dónde está el hospital?", say: "DOHN-deh ehs-TAH ehl ohs-pee-TAHL" },
    { en: "Is anyone trapped?", es: "¿Hay alguien atrapado?", say: "AI AHL-gyen ah-trah-PAH-doh" },
    { en: "Are you hurt?", es: "¿Está herido?", say: "ehs-TAH eh-REE-doh" },
    { en: "Do you need water?", es: "¿Necesita agua?", say: "neh-seh-SEE-tah AH-gwah" },
    { en: "Do you need a doctor?", es: "¿Necesita un médico?", say: "neh-seh-SEE-tah oon MEH-dee-koh" },
    { en: "Where does it hurt?", es: "¿Dónde le duele?", say: "DOHN-deh leh DWEH-leh" },
    { en: "Can you breathe?", es: "¿Puede respirar?", say: "PWEH-deh rehs-pee-RAHR" },
    { en: "Do not move.", es: "No se mueva.", say: "noh seh MWEH-vah" },
    { en: "Stay calm.", es: "Mantenga la calma.", say: "mahn-TEHN-gah lah KAHL-mah" },
    { en: "Get out! Gas!", es: "¡Salga! ¡Gas!", say: "SAHL-gah GAHS" },
    { en: "Fire!", es: "¡Fuego!", say: "FWEH-goh" },
    { en: "Go to high ground. Tsunami!", es: "Vaya a un lugar alto. ¡Tsunami!", say: "VAH-yah ah oon loo-GAHR AHL-toh, tsoo-NAH-mee" },
    { en: "Are you allergic to anything?", es: "¿Es alérgico a algo?", say: "ehs ah-LEHR-hee-koh ah AHL-goh" },
    { en: "We have food and water.", es: "Tenemos comida y agua.", say: "teh-NEH-mohs koh-MEE-dah ee AH-gwah" },
    { en: "Where is the shelter?", es: "¿Dónde está el refugio?", say: "DOHN-deh ehs-TAH ehl reh-FOO-hyoh" },
    { en: "I need help for my child.", es: "Necesito ayuda para mi hijo. (girl: hija)", say: "neh-seh-SEE-toh ah-YOO-dah PAH-rah mee EE-hoh (EE-hah)" },
    { en: "Thank you.", es: "Gracias.", say: "GRAH-syahs" },
    { en: "Yes / No", es: "Sí / No", say: "see / noh" },
  ];

  // ------------------------------------------------------------ kids page
  var KIDS = {
    story: [
      { h: "What is an earthquake?", p: "The ground under us is made of giant pieces of rock, like puzzle pieces. Sometimes they slip and bump. That makes the ground shake. It is called an earthquake." },
      { h: "Is it my fault?", p: "No. Earthquakes are nature. Nobody makes them happen. Grown-ups have a plan to keep you safe." },
      { h: "What do I do?", p: "Be a turtle! **Drop** down on your hands and knees. **Cover** your head and neck with your arm, or crawl under a strong table. **Hold on** until the shaking stops." },
      { h: "After the shaking", p: "Stay where you are and wait for a grown-up. Put on shoes. There might be little shakes later, called aftershocks. If you feel one, be a turtle again." },
      { h: "If you are scared", p: "That is OK. Everyone feels scared sometimes. Hold a grown-up's hand, hug your stuffed animal, and try the breathing square." },
    ],
  };


  // ------------------------------------------------------------ extra sections
  // Ten more sections. Same shape as SECTIONS (title, short, intro, kw, articles
  // of blocks) so search, Ask and the section renderer treat them alike. The
  // interactive parts (trackers, calculators, quiz) live in extras.js; data that
  // stays on the phone uses its own localStorage key or IndexedDB.
  var EXTRAS = [
    {
      id: "hazards", title: "Other disasters", short: "Smoke, wildfire, heat, outages, refinery, floods, tsunami alerts.", tone: "red",
      kw: ["hazard", "disaster", "emergency", "smoke", "fire", "heat", "refinery", "flood", "storm", "outage"],
      intro: "Earthquakes are not the only risk in El Segundo. Short steps for the others. When unsure, take the safer action.",
      articles: [
        {
          id: "refinery", title: "Refinery or chemical release: SHELTER IN PLACE", kw: ["refinery", "chevron", "chemical", "shelter in place", "fumes", "odor", "smell", "gas cloud", "hazmat", "flaring", "toxic"],
          blocks: [
            { warn: "If officials say **shelter in place**, or you smell strong chemical fumes, see a thick cloud, or your eyes and throat burn: **go inside now and stay inside.** Do not go outside to look." },
            { steps: [
              "**Go inside** the nearest building. Bring children and pets in.",
              "**Close and lock all windows and doors.** Close the fireplace damper.",
              "**Turn off the heating, air conditioning and all fans** (bathroom and kitchen fans too). Close vents.",
              "Go to a room with **few or no windows**, above ground level if you can (some chemicals are heavier than air).",
              "**Seal gaps** around doors, windows and vents with wet towels, plastic sheeting and tape.",
              "**Listen to KNX 1070 AM or KFI 640 AM** or watch official alerts. Stay put until officials say it is safe.",
              "When the all clear is given, open windows and doors and turn the air back on to air the house out.",
            ] },
            { dont: [
              "**Do not go outside to look** or to take photos.",
              "**Do not drive to pick up children** from school. Schools shelter in place too and keep children safe inside.",
              "**Do not call 911** unless someone is hurt or in danger. Keep lines free.",
            ] },
            { h: "If you are in a car" },
            { p: "Close the windows and vents and set the fan to off or recirculate. Drive out of the area if you can do it safely and you are not told otherwise, or go into the nearest building." },
            { h: "If you were exposed" },
            { list: [
              "Burning eyes or skin: rinse with lots of clean water for 15 minutes.",
              "Take off clothes that may have chemicals on them and put them in a sealed bag.",
              "**Trouble breathing, chest pain or confusion: call 911.** For questions about a swallowed or breathed in chemical, call Poison Control at 1-800-222-1222.",
            ] },
            { tip: "A flare or smoke you can see at the refinery is not always dangerous, but do not guess. If you smell strong fumes, feel irritation, or are told to shelter, shelter in place right away." },
          ],
        },
        {
          id: "lax", title: "LAX incidents (airport fire, crash, fuel spill)", kw: ["lax", "airport", "plane", "aircraft", "crash", "jet fuel", "fuel spill"],
          blocks: [
            { p: "An incident at LAX next door follows the **same shelter-in-place steps** as a refinery release: go inside, close windows and doors, turn off the air and fans, listen to KNX 1070 AM or KFI 640 AM." },
            { list: ["Stay away from the scene and keep roads clear for fire trucks and ambulances.", "Follow official instructions. Leave only if told to, by the route they give."] },
          ],
        },
        {
          id: "smoke", title: "Wildfire smoke and air quality (AQI)", kw: ["smoke", "aqi", "air quality", "n95", "mask", "air filter", "box fan", "clean room", "airnow", "asthma", "haze", "ash"],
          blocks: [
            { p: "Check the Air Quality Index (AQI) on the AirNow app or airnow.gov, or the fire and smoke map at fire.airnow.gov. Smoke can be bad even when you cannot see or smell much." },
            { table: { head: ["AQI", "Level", "What to do"], rows: [
              ["0 to 50", "Good (green)", "Normal activity."],
              ["51 to 100", "Moderate (yellow)", "Very sensitive people: take it easy outside."],
              ["101 to 150", "Unhealthy for sensitive groups (orange)", "Children, older adults, pregnant people and people with heart or lung disease: stay inside, cut outdoor activity."],
              ["151 to 200", "Unhealthy (red)", "Everyone: limit time outside. Sensitive groups stay inside."],
              ["201 to 300", "Very unhealthy (purple)", "Everyone: stay inside with windows closed. Run a clean room."],
              ["301 and up", "Hazardous (maroon)", "Everyone: stay inside. Consider leaving the area if you cannot keep indoor air clean."],
            ] } },
            { h: "Masks" },
            { list: [
              "Use a well fitted **N95** (or KN95) respirator outdoors. It must seal around the nose and mouth.",
              "**Cloth masks, paper dust masks and surgical masks do not protect** you from smoke.",
              "N95s are not made to fit small children. Keep kids inside instead.",
            ] },
            { h: "Make a clean room" },
            { steps: [
              "Pick one room everyone can fit in, with few windows and doors. Close them.",
              "Run a **portable HEPA air cleaner** sized for the room. If you have none, make a **box fan filter**: tape a 20 by 20 inch **MERV 13** furnace filter to the back (air intake side) of a box fan, arrow pointing toward the fan.",
              "Set central air to **recirculate** and close the fresh air intake. Use the best filter it takes.",
              "Do not add indoor smoke: no candles, frying, broiling, smoking or gas stove use, and no vacuuming unless it has a HEPA filter.",
            ] },
            { warn: "Never leave a box fan filter running unattended or while you sleep. Watch for anyone with **trouble breathing, chest pain or wheezing that does not stop**: call 911. Asthma: see First aid." },
            { go: [["#firstaid/asthma", "Asthma attack"], ["#kits/gobag", "Go bag"]] },
          ],
        },
        {
          id: "wildfire", title: "Wildfire evacuation: Ready, Set, Go!", kw: ["wildfire", "fire", "evacuation", "evacuate", "ready set go", "evacuation order", "evacuation warning", "brush fire", "leave early"],
          blocks: [
            { h: "Ready (now)" },
            { list: ["Pack a **go bag** for each person and pet. Know two ways out of your area.", "Clear dry leaves and anything that burns from around the house, gutters and roof.", "Sign up for alerts and keep the car at least half full."] },
            { h: "Set (fire nearby, or high wind and fire weather)" },
            { list: ["Put go bags, medicines, documents and pets' carriers in the car. **Park facing out.**", "Wear long sleeves, long pants, sturdy shoes; have an N95 ready.", "Keep phones charged and the radio on (KNX 1070 AM, KFI 640 AM)."] },
            { h: "Go (leave early)" },
            { steps: [
              "**Evacuation Order: leave now.** Danger is immediate.",
              "**Evacuation Warning: get ready, and leave now** if you need extra time (older people, pets, horses, people with disabilities).",
              "**Do not wait for an order if you feel unsafe.** Leaving early keeps roads clear for fire crews.",
              "Close all windows and doors, leave them unlocked, turn off the gas at the meter only if officials tell you to, and leave lights on so the house is visible in smoke.",
              "Follow the routes officials give. Never drive through flames or heavy smoke.",
            ] },
            { warn: "**Trapped in a car:** park away from plants and brush, keep the engine running, close windows and vents, lie on the floor and cover up with a wool or cotton blanket. Call 911. **Trapped at home:** stay inside, away from outside walls and windows, with doors closed and water filled sinks and tubs." },
          ],
        },
        {
          id: "heat", title: "Extreme heat", kw: ["heat", "heat wave", "hot", "heat stroke", "heat exhaustion", "cooling center", "elderly", "car", "dehydration", "air conditioning"],
          blocks: [
            { list: [
              "**Stay in air conditioning** during the hottest hours. No AC at home? Go to a **cooling center** (Los Angeles County and cities open them in heat waves; listen to the radio or check Alert LA County), a library or a mall.",
              "A fan alone does not prevent heat illness when it is in the high 90s or hotter. Take cool showers instead.",
              "**Drink water often**, before you feel thirsty. Avoid alcohol and very sugary drinks.",
              "Wear light, loose clothes and a hat. Do outdoor jobs early in the morning.",
              "**Check on older people, people living alone and people with health problems at least twice a day.**",
            ] },
            { warn: "**Never leave children, older people or pets in a parked car**, not even for a minute with the windows cracked. A car can get about 20 F hotter in 10 minutes." },
            { h: "Heat stroke: call 911" },
            { p: "Body temperature **103 F or higher**, hot red skin (dry or damp), fast strong pulse, headache, dizziness, nausea, **confusion** or passing out. Call 911, move the person somewhere cooler and cool them fast with cool wet cloths or a cool bath. Do not give drinks to someone who is confused or not fully awake." },
            { h: "Heat exhaustion" },
            { p: "Heavy sweating, cold pale clammy skin, fast weak pulse, nausea or vomiting, muscle cramps, tiredness, dizziness, headache, fainting. Move to a cool place, loosen clothes, put cool wet cloths on the body and sip water. **Get medical help** if they are throwing up, it gets worse, or it lasts more than 1 hour." },
            { go: [["#firstaid/heat", "First aid: heat"]] },
          ],
        },
        {
          id: "outage", title: "Power outages and Public Safety Power Shutoffs", kw: ["power outage", "blackout", "psps", "public safety power shutoff", "edison", "sce", "electricity", "medical device", "medical baseline", "traffic lights"],
          blocks: [
            { p: "In very dry, windy fire weather, Southern California Edison may turn power off on purpose (a **Public Safety Power Shutoff**) to prevent fires. They try to warn customers a day or more ahead. Outages after storms or quakes can come with no warning." },
            { list: [
              "Keep the **fridge and freezer closed**: about 4 hours safe in the fridge, about 48 hours in a full freezer (24 if half full).",
              "**Medical devices** (oxygen, CPAP, powered wheelchairs, medicines that need cold): have a backup battery or plan, and ask SCE about the Medical Baseline program and outage alerts.",
              "Unplug computers and appliances to protect them from a surge; leave one lamp switched on so you know when power is back.",
              "Use flashlights, not candles. Charge phones and power banks before a planned shutoff.",
              "Traffic lights out: treat the intersection as an **all-way stop.**",
              "Report outages to Southern California Edison at 1-800-611-1911.",
            ] },
            { warn: "Generators, grills and camp stoves **outdoors only**, at least 20 feet from doors, windows and vents. Never use a gas oven or stove to heat the home. Stay 30 feet from any downed power line." },
            { go: [["#power", "Power planner"], ["#home/electric", "Electricity and generators"]] },
          ],
        },
        {
          id: "flood", title: "Floods and storms", kw: ["flood", "flooding", "storm", "rain", "turn around dont drown", "mudslide", "debris flow", "sandbags", "atmospheric river", "flash flood"],
          blocks: [
            { warn: "**Turn around, don't drown.** Just **6 inches of moving water** can knock you down, about **12 inches** can carry away most cars, and **2 feet** can carry away SUVs and trucks." },
            { list: [
              "**Never walk, swim or drive through flood water.** You cannot see how deep it is or whether the road under it is gone.",
              "Stay out of **flood control channels**, storm drains and creeks. They fill in minutes.",
              "Near hillsides or burn areas, watch for **mud and debris flows**: leave early if told to.",
              "Move valuables and documents up high. Many fire stations give out sandbags before big storms: ask.",
              "Stay away from downed power lines and anything touching them.",
              "If water comes into the house, turn off the main breaker only if you can reach it without standing in water.",
            ] },
            { go: [["#library/mold", "Mold after water damage"]] },
          ],
        },
        {
          id: "tsunami-alerts", title: "Tsunami Warning, Advisory, Watch", kw: ["warning", "advisory", "watch", "alert", "beach", "natural warning", "wave"],
          blocks: [
            { table: { head: ["Alert", "What it means", "What to do"], rows: [
              ["**Tsunami Warning**", "A dangerous tsunami with flooding is expected or happening.", "**Go to high ground or inland now**, on foot if you can. Stay away until officials say it is safe."],
              ["**Tsunami Advisory**", "Strong currents and dangerous waves for people in or very near the water.", "**Get out of the water and off the beach.** Stay away from harbors and marinas."],
              ["**Tsunami Watch**", "A distant quake may cause a tsunami.", "Stay tuned to the radio and alerts and **be ready to act.**"],
              ["Information Statement", "A quake happened, but there is no threat or it is very far away.", "No action, unless more alerts follow."],
            ] } },
            { warn: "**Natural warnings beat any alert.** If you are near the coast and feel **strong or long shaking**, see the sea **suddenly pull back**, or hear a loud roar from the ocean: **go now.** Do not wait for an official warning." },
            { go: [["#now/tsunami", "Tsunami: El Segundo"]] },
          ],
        },
        {
          id: "pandemic", title: "Pandemic or quarantine at home", kw: ["pandemic", "quarantine", "isolation", "flu", "covid", "sick", "virus", "outbreak", "public health", "infection"],
          blocks: [
            { list: [
              "Follow **Los Angeles County Public Health** instructions on the radio and official alerts.",
              "Keep **2 weeks** of food, water, medicines, a thermometer, fever reducers and soap at home.",
              "**Stay home when sick.** Keep the sick person in their own room, with their own bathroom if possible. One healthy caregiver.",
              "Wear a well fitted mask around the sick person. Open windows when weather allows for fresh air.",
              "**Wash hands** with soap for 20 seconds. Clean door handles, taps, phones and switches every day.",
              "Check on neighbors by phone or text. Drop supplies at the door.",
            ] },
            { warn: "**Call 911** for trouble breathing, chest pain or pressure that does not go away, new confusion, cannot stay awake, or blue or gray lips or face. Tell the dispatcher the person may be contagious." },
          ],
        },
      ],
    },
    {
      id: "ok", title: "I'm OK messages", short: "One tap: text the family where you are and if you need help.", tone: "green",
      kw: ["im ok", "i am ok", "safe", "text", "message", "sms", "status", "door sign", "we are ok", "need help", "check in", "family"],
      intro: "Build a short text, then send it with your phone's Messages app. Names, numbers and meeting places come from Our plan.",
      articles: [
        {
          id: "why", title: "Why text, and texting by satellite", kw: ["text", "satellite", "messages", "network", "cell service", "iphone"],
          blocks: [
            { list: [
              "**Texts get through when calls do not.** A text needs very little of the network and the phone keeps trying in the background.",
              "Send **one short message to your out-of-area contact.** Long distance often works when local lines are jammed.",
              "**iPhone 14 and later** can send Messages by **satellite** with no cell or Wi-Fi service (iOS 18 or later; go outside with a clear view of the sky and follow the prompts). Emergency SOS via satellite can reach 911. Some newer Android phones can text by satellite too.",
              "If the Messages app shows the text failed, try again later. Keep the screen dim and the phone in low power mode.",
            ] },
            { go: [["#comms/phones", "Phones and messages"], ["#plan", "Our contacts"]] },
          ],
        },
        {
          id: "door", title: "Door sign: where we went", kw: ["door", "note", "sign", "where we went", "searchers"],
          blocks: [
            { p: "If you leave the house, put a sign **inside a window or on the inside of the door**, where searchers will see it but passers-by will not see that the house is empty. Search teams may spray-paint marks on houses: do not remove them." },
          ],
        },
      ],
    },
    {
      id: "rollcall", title: "Household roll call", short: "Who is safe, hurt, missing. Last seen where and when.", tone: "gold",
      kw: ["roll call", "headcount", "who is safe", "missing", "accounted", "family", "status", "injured", "pets", "last seen"],
      intro: "Tap a status for each person and pet. Every change is time stamped and kept on this phone.",
      articles: [
        {
          id: "how", title: "Using roll call", kw: ["missing", "reunite", "red cross", "safe and well"],
          blocks: [
            { list: [
              "Do a roll call right after the shaking stops, and again each time the family splits up.",
              "Write **where and when** you last saw anyone who is missing. Tell fire crews or police at the scene.",
              "Do not go into a damaged building to search. Call out, listen, mark the spot and tell rescuers.",
              "Pets often hide after a quake. Check closets, under beds and nearby yards. Bring a leash or carrier.",
            ] },
          ],
        },
      ],
    },
    {
      id: "supplies", title: "Water and food tracker", short: "What we have, what we use, how many days it lasts.", tone: "blue",
      kw: ["water", "food", "supplies", "inventory", "tracker", "how long", "days left", "gallons", "calories", "expiry", "expiration", "rotate", "rationing"],
      intro: "Enter stored water and food. Ready works out the daily need for your household and how many days it lasts.",
      articles: [
        {
          id: "estimates", title: "About these numbers", kw: ["planning", "estimate", "gallon", "calories", "ration"],
          blocks: [
            { list: [
              "These are **planning estimates**, not medical advice.",
              "**Water:** 1 gallon per person per day (half to drink, half for cooking and washing). More for children, nursing mothers, sick people and in hot weather. Pets: about a quarter gallon a day for a cat or small dog and three quarters for a large dog.",
              "**Food:** about 2,000 calories a day per adult and about 1,600 per child, the same planning figures as the Kits page. Small children need less, teenagers and active adults more.",
              "**Never ration water.** Drink what you need today and look for more tomorrow. You can cut food more safely than water.",
              "Rotate stored tap water every 6 months. Eat and replace kit food before it expires.",
            ] },
            { go: [["#water/hidden", "Hidden water in the home"], ["#kits/home", "Home kit"]] },
          ],
        },
      ],
    },
    {
      id: "power", title: "Power planner", short: "Phone battery, power banks, car charging, generator run time.", tone: "green",
      kw: ["power", "battery", "power bank", "charge", "charging", "phone", "generator", "watts", "fuel", "run time", "mah", "low power mode", "car charger", "cpap"],
      intro: "Make phones last, work out how many charges a power bank gives, and how long a generator tank runs.",
      articles: [
        {
          id: "phone", title: "Make the phone battery last", kw: ["low power mode", "battery saver", "airplane mode", "brightness", "battery"],
          blocks: [
            { list: [
              "Turn on **Low Power Mode** (iPhone) or **Battery Saver** (Android).",
              "Use **airplane mode** between checks. Turn it off on the hour, check messages, then turn it back on. Searching for a weak signal drains the battery fast.",
              "**Dim the screen** and use Night mode here. Close apps you do not need. Turn off Bluetooth and Wi-Fi when not in use.",
              "**Text, do not call.** Do not stream video.",
              "**Keep it warm but not hot.** Cold drains batteries; keep the phone in an inside pocket. Never leave it in a hot car or in the sun.",
            ] },
          ],
        },
        {
          id: "car", title: "Charging from a car", kw: ["car", "car charger", "engine", "garage", "carbon monoxide"],
          blocks: [
            { list: [
              "**Run the engine while charging** so the car battery does not go flat.",
              "A full phone charge from a car can take **an hour or more.**",
              "Charge phones and power banks together, then turn the engine off.",
            ] },
            { warn: "**Never run a car in a garage**, even with the door open, or near open windows. Carbon monoxide kills without warning. Park outside in the open." },
          ],
        },
        {
          id: "generator", title: "Generator safety", kw: ["generator", "carbon monoxide", "co", "backfeed", "extension cord", "fuel"],
          blocks: [
            { warn: "Run generators **outdoors only, at least 20 feet from doors, windows and vents.** Never in the house, garage, carport, crawl space or on a porch. Put a battery **carbon monoxide alarm** inside. Headache, dizziness, nausea or sleepiness: get everyone into fresh air and call 911." },
            { list: [
              "**Never plug a generator into a wall outlet** (backfeeding). It can kill utility workers and neighbors. Use heavy duty outdoor cords or a transfer switch installed by an electrician.",
              "Turn it off and **let it cool before refueling.** Store fuel outside the house in approved cans.",
              "Start the fridge first, alone: motors need 2 to 3 times their running watts for a moment when they start.",
            ] },
            { go: [["#firstaid/co", "Carbon monoxide poisoning"], ["#home/electric", "Electricity and generators"]] },
          ],
        },
      ],
    },
    {
      id: "damage", title: "Damage and claims log", short: "Photos and notes of damage for insurance and FEMA.", tone: "gold",
      kw: ["damage", "insurance", "claim", "photos", "fema", "inventory", "adjuster", "receipts", "disaster assistance", "documentation"],
      intro: "Photograph damage room by room before you clean up. Photos and notes stay on this phone. Export a backup or print a report.",
      articles: [
        {
          id: "tips", title: "Tips for a smooth claim", kw: ["insurance", "claim", "fema", "receipts", "adjuster", "photos", "before cleanup"],
          blocks: [
            { steps: [
              "**Photograph and video all damage before cleanup**, wide shots of each room first, then close ups. Include the outside, roof, foundation and chimney.",
              "**List every room**, even if it looks fine. Hidden damage shows up later.",
              "**Keep receipts** for repairs, hotels, meals, supplies and anything you buy because of the disaster.",
              "**Call your insurance company** as soon as you can and write down the claim number and who you spoke to. Earthquake damage is usually covered only by a separate earthquake policy.",
              "Make only the repairs needed to prevent more damage (cover a hole with a tarp). Keep damaged items until the adjuster sees them, if it is safe.",
              "Apply for **FEMA** disaster assistance when it is declared: disasterassistance.gov or 1-800-621-3362.",
            ] },
            { dont: ["Do not pay a contractor in full upfront. FEMA and insurance inspectors never charge a fee."] },
            { go: [["#after/insurance", "Insurance, FEMA and scams"], ["#home/damage", "Is the house safe?"]] },
          ],
        },
      ],
    },
    {
      id: "log", title: "Event and aftershock log", short: "One tap to note an aftershock, outages and what happened.", tone: "blue",
      kw: ["log", "aftershock", "timeline", "diary", "journal", "events", "record", "power out", "water off", "road closed", "help arrived"],
      intro: "Tap when you feel an aftershock or something changes. The times help you, rescuers and insurance later.",
      articles: [
        {
          id: "aftershocks", title: "What to expect from aftershocks", kw: ["aftershock", "magnitude", "usgs"],
          blocks: [
            { list: [
              "Aftershocks are normal. The **largest is usually about 1 magnitude smaller** than the main quake.",
              "Most come in the first hours and days, but strong ones can come weeks or months later.",
              "Occasionally a quake is followed by a larger one. **Drop, Cover, Hold On every time.**",
              "Stay out of damaged buildings; aftershocks can bring them down.",
            ] },
            { go: [["#now/dch", "Drop, Cover, Hold On"]] },
          ],
        },
      ],
    },
    {
      id: "neighbors", title: "Neighbor network", short: "Who can help, who to check on first. Skills and tools nearby.", tone: "green",
      kw: ["neighbor", "neighbors", "neighborhood", "block", "community", "cert", "skills", "check on", "elderly", "ham radio", "generator", "help"],
      intro: "Know your neighbors before a disaster. List who has skills and tools, and who will need a check first.",
      articles: [
        {
          id: "organize", title: "Organize your block and get CERT training", kw: ["cert", "community emergency response team", "block meeting", "training", "organize"],
          blocks: [
            { steps: [
              "**Hold a short block meeting** (a driveway or a park is fine). Share names, phone numbers and who lives alone or needs help.",
              "Agree on **a meeting spot** for the block and a way to signal \"we are OK\" (for example a sign in the window).",
              "List skills and tools: medical training, ham radio, building trades, languages; generators, chainsaws, ladders, water storage.",
              "Agree who checks on whom, starting with older people, people with disabilities, infants and anyone on medical devices.",
              "**Take CERT training.** Community Emergency Response Team classes are free and teach basic first aid, light search and rescue, fire safety and how to organize helpers. Ask the El Segundo Fire Department or Los Angeles County about the next class.",
            ] },
            { tip: "Keep this list private. It is on this phone only. Ask each neighbor before you write down their needs." },
          ],
        },
      ],
    },
    {
      id: "drills", title: "Family drills and quiz", short: "Practice Drop, Cover, Hold On and more. A quiz for kids and adults.", tone: "gold",
      kw: ["drill", "practice", "quiz", "test", "game", "exercise", "rehearse", "great shakeout", "shakeout"],
      intro: "Practice makes it automatic. Run a drill with a timer, then try the quiz together.",
      articles: [
        {
          id: "dcho", title: "Drill: Drop, Cover, Hold On", kw: ["drop cover hold on", "earthquake drill", "shakeout"], minutes: 3, times: [0, 10, 0, 60, 0],
          blocks: [{ steps: [
            "Everyone goes to a different room. A grown-up shouts **\"Earthquake!\"**",
            "**Drop** to hands and knees right where you are.",
            "**Cover** head and neck. Crawl under a sturdy table or next to an inside wall, away from windows.",
            "**Hold on** for 60 seconds, as if the shaking is still going.",
            "Talk it over: was there a safe spot in every room? What could fall on you? Fix it this week.",
          ] }],
        },
        {
          id: "evac", title: "Drill: get out and go to the meeting place", kw: ["evacuation", "meeting place", "fire drill", "two ways out"], minutes: 10, times: [0, 0, 0, 0, 0],
          blocks: [{ steps: [
            "Start the timer and call **\"Everybody out!\"**",
            "Each person grabs shoes and their go bag if it is on the way. Do not stop for anything else.",
            "Use the nearest safe exit. Find a **second way out** of each bedroom.",
            "Meet at the **meeting place near the house** (see Our plan). Count everyone, pets too.",
            "Stop the timer. Talk about what slowed you down.",
          ] }],
        },
        {
          id: "shutoffs", title: "Drill: shutoff walk-through (do not turn anything)", kw: ["shutoff", "meter", "wrench", "walk through", "water main", "breaker"], minutes: 5, times: [0, 0, 0, 0, 0],
          blocks: [{ steps: [
            "Walk to the gas meter with the wrench. **Do not turn the valve.** Only the gas company turns it back on.",
            "Point to the valve with the flat tab on the pipe coming out of the ground.",
            "Show how a **quarter turn crosswise to the pipe** would close it. Check the wrench fits.",
            "Say the rule out loud: **shut it off only if you smell gas or hear hissing**, after everyone is outside.",
            "Also find the water main and the main breaker. Write all three in Our plan.",
          ] }],
        },
        {
          id: "kit", title: "Drill: flashlight and kit check", kw: ["flashlight", "kit check", "batteries", "go bag"], minutes: 15, times: [0, 0, 0, 0, 0],
          blocks: [{ steps: [
            "Turn the lights off. Each person finds their flashlight in the dark (by the bed is best).",
            "Test every flashlight and radio. Replace weak batteries.",
            "Open the kit. Check water dates, food dates and medicines.",
            "Charge power banks. Update the cash and copies of documents.",
            "Tick the Kits page and press Checked today.",
          ] }],
        },
        {
          id: "sdr", title: "Drill for kids: Stop, Drop and Roll", kw: ["stop drop roll", "clothes on fire", "kids fire safety"], minutes: 3, times: [0, 0, 0, 10, 0],
          blocks: [{ steps: [
            "Explain: if your clothes ever catch fire, do not run. Running makes the fire bigger.",
            "**Stop** right where you are.",
            "**Drop** to the ground and **cover your face** with your hands.",
            "**Roll** over and over, back and forth, until the fire is out (practice for 10 seconds).",
            "Then cool the burn with cool running water and tell a grown-up.",
          ] }],
        },
      ],
    },
    {
      id: "calm", title: "Calm kit for adults", short: "Grounding, breathing, sleep, helping others, when to get help.", tone: "green",
      kw: ["calm", "stress", "anxiety", "panic", "grounding", "breathing", "sleep", "mental health", "988", "psychological first aid", "coping", "burnout", "journal", "mood"],
      intro: "Stress after a disaster is normal. These steps help you, and help you help others.",
      articles: [
        {
          id: "pfa", title: "Psychological first aid basics", kw: ["psychological first aid", "pfa", "safety", "calm", "connection", "hope", "comfort"],
          blocks: [
            { p: "You do not need training to help. Five things help people recover after a disaster:" },
            { steps: [
              "**Safety:** move people away from danger, meet basic needs (water, food, warmth, a place to rest).",
              "**Calm:** speak slowly and quietly. Listen more than you talk. Do not push people to tell the story.",
              "**Connection:** help people reach family and friends. Keep families together. Do not leave a frightened person alone.",
              "**Help them help themselves:** give clear, true information and small tasks people can do.",
              "**Hope:** remind people that help is coming and most people recover. Do not make promises you cannot keep.",
            ] },
          ],
        },
        {
          id: "grounding", title: "5-4-3-2-1 grounding", kw: ["grounding", "5 4 3 2 1", "senses", "panic", "anxiety", "present"],
          blocks: [
            { p: "When thoughts race, use your senses to come back to right now. Say each one out loud or in your head:" },
            { steps: [
              "**5** things you can **see**.",
              "**4** things you can **touch** (your feet on the floor, your clothes).",
              "**3** things you can **hear**.",
              "**2** things you can **smell** (or two smells you like).",
              "**1** thing you can **taste**, or one kind thing to say to yourself.",
            ] },
          ],
        },
        {
          id: "breathing", title: "Box breathing", kw: ["box breathing", "breathe", "square breathing", "slow breathing"],
          blocks: [
            { p: "Breathe in for 4, hold for 4, breathe out for 4, hold for 4. Repeat for 2 to 5 minutes. Slow breathing out tells the body it is safe. If you feel dizzy, breathe normally." },
          ],
        },
        {
          id: "sleep", title: "Sleep in a crisis", kw: ["sleep", "insomnia", "rest", "nightmares", "tired"],
          blocks: [
            { list: [
              "Take turns: one adult stays awake on watch while others sleep, in shifts.",
              "Keep shoes, a flashlight and glasses by the bed so you can rest knowing you are ready.",
              "Cut caffeine after noon and limit alcohol. Both make sleep worse.",
              "Stop the news and the phone an hour before sleep. Check once on the hour instead of all the time.",
              "Cannot sleep? Rest anyway: lie down, slow your breathing, relax each muscle from feet to head. Short naps help.",
            ] },
          ],
        },
        {
          id: "helpers", title: "Helping others without burning out", kw: ["burnout", "helper", "caregiver", "volunteer", "self care"],
          blocks: [
            { list: [
              "**Put on your own oxygen mask first:** eat, drink, rest, then help.",
              "Work in shifts and with a buddy. Check on each other.",
              "Do what you can, then let it go. You cannot fix everything.",
              "Talk about what you saw with someone you trust.",
              "Watch for warning signs in yourself: snapping at people, numbness, cannot stop working, cannot sleep.",
            ] },
          ],
        },
        {
          id: "seekhelp", title: "Signs to get help (now or later)", kw: ["988", "crisis", "suicide", "depression", "ptsd", "counseling", "help"],
          blocks: [
            { list: [
              "Feeling hopeless, numb or panicky most of the time for **more than 2 to 4 weeks**.",
              "Flashbacks or nightmares that do not ease, or avoiding places and people.",
              "Cannot sleep, eat or do daily tasks. Drinking or using drugs more.",
              "Children: long lasting clinginess, bedwetting, nightmares or acting out.",
            ] },
            { warn: "**Thoughts of suicide or harming yourself or others: call or text 988** (Suicide and Crisis Lifeline), any time. If someone is in immediate danger, call 911." },
            { go: [["#after/mental", "Helping kids cope"], ["#kids", "Kids page"]] },
          ],
        },
      ],
    },
  ];

  // ------------------------------------------------------------ power planner data
  // Typical figures only; the label on the device is better.
  var POWER = {
    phones: [
      { id: "small", label: "Small or older phone (about 3,000 mAh)", mah: 3000 },
      { id: "iphone", label: "Typical iPhone (about 3,400 mAh)", mah: 3400 },
      { id: "iphone-big", label: "Large iPhone, Plus or Pro Max (about 4,400 mAh)", mah: 4400 },
      { id: "android", label: "Typical Android (about 4,500 mAh)", mah: 4500 },
      { id: "android-big", label: "Large Android (about 5,000 mAh)", mah: 5000 },
      { id: "tablet", label: "Tablet (about 8,000 mAh)", mah: 8000 },
    ],
    banks: [5000, 10000, 20000, 26800],
    // running watts; start = extra surge for motors
    appliances: [
      { id: "fridge", label: "Refrigerator", watts: 200, start: 1200 },
      { id: "freezer", label: "Chest freezer", watts: 100, start: 800 },
      { id: "cpap", label: "CPAP (no heated humidifier)", watts: 60 },
      { id: "cpap-h", label: "CPAP with heated humidifier", watts: 100 },
      { id: "phone", label: "Phone charging", watts: 10 },
      { id: "lights", label: "LED light bulb", watts: 10 },
      { id: "router", label: "Wi-Fi router and modem", watts: 25 },
      { id: "laptop", label: "Laptop", watts: 60 },
      { id: "tv", label: "TV (LED)", watts: 100 },
      { id: "fan", label: "Box fan", watts: 75 },
      { id: "microwave", label: "Microwave", watts: 1200 },
      { id: "kettle", label: "Electric kettle", watts: 1500 },
    ],
  };

  // ------------------------------------------------------------ neighbor tags
  var NEIGHBOR_TAGS = {
    skills: [["medical", "Medical"], ["ham", "Ham radio"], ["construction", "Construction"], ["spanish", "Speaks Spanish"], ["languages", "Other languages"], ["childcare", "Childcare"]],
    tools: [["generator", "Generator"], ["chainsaw", "Chainsaw"], ["ladder", "Ladder"], ["water", "Water storage"], ["tools", "Hand tools"], ["firstaid", "First aid kit"]],
    needs: [["elderly", "Older adult"], ["disability", "Disability"], ["infant", "Infant"], ["pets", "Pets"], ["medical", "Medical device"], ["alone", "Lives alone"]],
    status: [["checked", "Checked"], ["ok", "OK"], ["help", "Needs help"], ["away", "Not home"]],
  };

  // ------------------------------------------------------------ family quiz
  // q: question, a: options, c: index of the correct option, why: explanation.
  // Every fact agrees with the guide above.
  function qz(level, q, a, c, why, route) { return { level: level, q: q, a: a, c: c, why: why, route: route || "" }; }
  var QUIZ = [
    qz("kids", "The ground starts shaking. What do you do?", ["Run outside", "Drop, Cover, Hold On", "Stand in a doorway"], 1, "Drop to your hands and knees, cover your head and neck, and hold on until the shaking stops.", "now/dch"),
    qz("kids", "Where is a good place to take cover?", ["Under a strong table", "Next to a window", "On top of the bed"], 0, "A sturdy table keeps falling things off you. Stay away from windows.", "now/dch"),
    qz("kids", "You are in bed when the shaking starts. What do you do?", ["Jump up and run to the hall", "Stay in bed and cover your head with a pillow", "Stand by the window"], 1, "Getting up in the dark means broken glass. Stay in bed, face down, pillow over your head.", "now/where"),
    qz("kids", "The shaking stopped. What should you put on first?", ["Sturdy shoes", "Slippers", "Nothing, bare feet are fine"], 0, "There may be broken glass everywhere. Sturdy shoes protect your feet.", "now/first10"),
    qz("kids", "What are the little shakes after a big earthquake called?", ["Aftershocks", "Thunder", "Echoes"], 0, "Aftershocks can come for days. Drop, Cover, Hold On every time.", "after/aftershocks"),
    qz("kids", "Three whistle blasts mean...", ["Hello", "Help", "Dinner time"], 1, "Three of anything (blasts, flashes, shouts) means help.", "comms/signals"),
    qz("kids", "You smell rotten eggs in the house after a quake. What do you do?", ["Turn on the lights to look", "Hide in a closet", "Tell a grown-up and get outside"], 2, "That smell can be a gas leak. Get out and do not touch light switches.", "home/gas"),
    qz("kids", "You are at the beach and the ground shakes hard. What do you do when it stops?", ["Walk to high ground or inland right away", "Go look at the water", "Wait for a siren"], 0, "A tsunami can come in minutes. Go inland and uphill. Do not wait for a warning.", "now/tsunami"),
    qz("kids", "Someone is badly hurt and not breathing. Who should a grown-up call?", ["911", "A friend", "Nobody"], 0, "911 is for life-threatening emergencies, like someone not breathing.", "firstaid/cpr"),
    qz("kids", "You are trapped under something. What is better than shouting?", ["Tapping on a pipe or blowing a whistle", "Running", "Staying very quiet forever"], 0, "Tapping and whistles carry far and do not tire you out or make you breathe dust.", "comms/signals"),
    qz("kids", "Is an earthquake anybody's fault?", ["Yes, someone made it happen", "No, earthquakes are nature", "Only if you were naughty"], 1, "Earthquakes happen when giant rocks under the ground slip. Nobody makes them happen.", "kids"),
    qz("kids", "Your clothes catch fire. What do you do?", ["Run fast", "Stop, Drop and Roll", "Wave your arms"], 1, "Running makes fire bigger. Stop, drop, cover your face and roll.", "drills/sdr"),
    qz("kids", "What does your Help me card have on it?", ["Your favorite games", "Your name and your grown-ups' phone numbers", "Nothing"], 1, "A helper can use it to call your family if you get separated.", "kids"),
    qz("adults", "How much water should you store per person per day?", ["1 gallon", "1 quart", "2 cups"], 0, "1 gallon per person per day: half to drink, half for cooking and washing.", "water/amounts"),
    qz("adults", "How many days of water and food should you store at minimum?", ["1 day", "3 days (2 weeks is better)", "No need, stores reopen fast"], 1, "Store at least 3 days. After a big quake 2 weeks is better.", "water/amounts"),
    qz("adults", "You smell gas inside after a quake. What comes first?", ["Turn on the lights to find the leak", "Call from inside the house", "Get everyone out, then shut off the meter if it is safe"], 2, "Get out first. No switches or phones inside. Shut the meter off only once outside and only if safe.", "home/gas"),
    qz("adults", "Who turns the gas back on after you shut it off?", ["You, with the wrench", "Only the gas company (SoCalGas)", "Any neighbor"], 1, "Only the gas company relights it safely. After a big quake that can take days or weeks.", "home/gas"),
    qz("adults", "The gas meter valve is OFF when the tab is...", ["Crosswise to the pipe", "In line with the pipe", "Pointing up"], 0, "A quarter turn so the tab is crosswise (across) the pipe is OFF.", "home/gas"),
    qz("adults", "How many drops of 6% unscented bleach treat 1 gallon of clear water?", ["2 drops", "8 drops", "1 tablespoon"], 1, "8 drops per gallon for clear water (16 for cloudy), then wait 30 minutes.", "water/purify"),
    qz("adults", "How long should you boil water to make it safe?", ["Until it steams", "A rolling boil for 1 minute", "10 seconds"], 1, "A rolling boil for 1 minute at El Segundo's elevation.", "water/purify"),
    qz("adults", "Phones are jammed after a disaster. Best way to reach family?", ["Call over and over", "Send a short text", "Call 911 to pass a message"], 1, "Texts get through when calls do not. Text one out-of-area contact.", "comms/phones"),
    qz("adults", "When should you call 911 after a big quake?", ["To report shaking", "To ask about road closures", "Only for life-threatening emergencies"], 2, "Keep 911 free for life-threatening emergencies. Use the radio for news.", "comms/phones"),
    qz("adults", "Is a doorway the safest place in an earthquake?", ["Yes, always", "No, Drop, Cover, Hold On instead", "Only upstairs"], 1, "In modern houses doorways are not stronger and the door can hit you.", "now/dont"),
    qz("adults", "How long does a closed fridge keep food safe without power?", ["About 4 hours", "About 2 days", "About a week"], 0, "About 4 hours closed. A full freezer about 48 hours.", "water/foodsafety"),
    qz("adults", "Where can you run a generator?", ["In the garage with the door open", "Outdoors, at least 20 feet from doors and windows", "On a covered porch"], 1, "Outdoors only, 20 feet or more from openings. Carbon monoxide kills without warning.", "home/electric"),
    qz("adults", "How far should you stay from a downed power line?", ["At least 30 feet", "3 feet", "It is safe if it is not sparking"], 0, "Stay at least 30 feet away and treat every line as live.", "now/first10"),
    qz("adults", "Officials say shelter in place after a refinery release. You should...", ["Open windows to air out the house", "Go outside to see what is happening", "Go inside, close windows, turn off the air and fans"], 2, "Go in, close up, turn off heating, air and fans, seal gaps and listen to KNX 1070 or KFI 640.", "hazards/refinery"),
    qz("adults", "Which mask protects you from wildfire smoke?", ["A cloth mask", "A well fitted N95", "A surgical mask"], 1, "Only a well fitted N95 or KN95 filters smoke particles.", "hazards/smoke"),
    qz("adults", "How much moving water can knock an adult off their feet?", ["About 6 inches", "About 3 feet", "Only waist deep water"], 0, "6 inches of moving water can knock you down. Turn around, don't drown.", "hazards/flood"),
    qz("adults", "A Tsunami Advisory means...", ["A distant quake, just stay tuned", "Strong currents: get out of the water and off the beach", "No threat"], 1, "Advisory: dangerous currents and waves near the water. A Warning means go inland or to high ground.", "hazards/tsunami-alerts"),
    qz("adults", "CPR compressions for an adult should be...", ["About 2 inches deep, 100 to 120 a minute", "Gentle, 60 a minute", "Only breaths, no compressions"], 0, "Push hard and fast, about 2 inches deep, 100 to 120 a minute. Hands-only CPR is fine if untrained.", "firstaid/cpr"),
    qz("adults", "Where does a tourniquet go?", ["On the wound", "2 to 3 inches above the wound, not on a joint", "On the nearest joint"], 1, "2 to 3 inches above the wound (between it and the heart), not on a joint. Note the time.", "firstaid/bleeding"),
    qz("adults", "Hot red skin, confusion and a very high temperature in a heat wave. What is it?", ["Heat stroke: call 911 and cool them fast", "Just tired: let them sleep", "Sunburn"], 0, "Heat stroke is life threatening. Call 911 and cool the person right away.", "hazards/heat"),
    qz("adults", "Someone is thinking about suicide. What number can you call or text any time?", ["988", "A radio station", "Nobody, keep it private"], 0, "988 is the Suicide and Crisis Lifeline, call or text, any time.", "calm/seekhelp"),
  ];

  return { SECTIONS: SECTIONS, FIRST_AID: FIRST_AID, TOOLS: TOOLS, KITS: KITS, KNOTS: KNOTS, PHRASES: PHRASES, KIDS: KIDS, EXTRAS: EXTRAS, POWER: POWER, NEIGHBOR_TAGS: NEIGHBOR_TAGS, QUIZ: QUIZ };
});
