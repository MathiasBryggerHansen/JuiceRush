# Juice Rush artwork

The [glass, cabinet, controls and lighting](cabinet/ARTWORK.md) have a separate asset list with generation prompts.

These [local WebP assets](./) were made with the built-in ImageGen tool and encoded as WebP with FFmpeg. The initial fruit sheet was used as the input to the transparency pass. The finished cutouts supplied the reference for the enchanted variants. The landscape was the reference image for the phone composition.

| Asset | Game use |
| --- | --- |
| [tropic-dusk.webp](tropic-dusk.webp) | Landscape background |
| [tropic-mobile.webp](tropic-mobile.webp) | Portrait background |
| [tropic-dusk-light.webp](tropic-dusk-light.webp) | Landscape foliage lighting and lamp mask |
| [tropic-mobile-light.webp](tropic-mobile-light.webp) | Portrait foliage lighting and lamp mask |
| [starlight.webp](starlight.webp) | Prismatic glint for the sky |
| [marquee.webp](marquee.webp) | Transparent title |
| [marquee-rim.webp](marquee-rim.webp) | Purple rim lighting and spill beneath the title, controlled by the reel lamps |
| [marquee-dark.webp](marquee-dark.webp) | Darker exposure of the title for the two reflections timed to the opening voice. |
| [bulb.webp](bulb.webp) | Full-color 192 × 192 glass marquee bulb with a brass socket. The game recolors only the glass. |
| [press-lives.webp](press-lives.webp) | Fresh and dried strawberry lives for the Juice Press |
| [legendary-win.webp](legendary-win.webp) | Victory marquee above the reels during a successful collection |
| [game-over.webp](game-over.webp) | End-of-run lettering over the dimmed reels |
| [legendary-ring.webp](legendary-ring.webp) | Collection ring for Royal and Overflow |
| [legendary-splash.webp](legendary-splash.webp) | Filled, glowing juice behind secured Legendary fruit |
| [legendary-splash-glow.webp](legendary-splash-glow.webp) | Bright frame of the Legendary juice pulse |
| [fruit-drained.webp](fruit-drained.webp) | Drained tier 0 sprites on the same 3 × 2 grid as the fresh fruit. |
| [juice-lock.webp](juice-lock.webp) | Original 256 px padlock for the Juice button |
| [pressure-gauge.webp](pressure-gauge.webp) | 256 px pressure gauge with integrated arrow for Pump |
| [fruit-cutouts.webp](fruit-cutouts.webp) | Transparent 3 × 2 sprite sheet with 512 px cells shared by PixiJS and the HUD |
| [fruit-upgrades.webp](fruit-upgrades.webp) | Tier 1 symbols with 384 px cells. |
| [fruit-tier2.webp](fruit-tier2.webp) | Tier 2 symbols |
| [fruit-tier3.webp](fruit-tier3.webp) | Tier 3 symbols |
| [fruit-tier4.webp](fruit-tier4.webp) | Tier 4 symbols |
| [fruit-tier5.webp](fruit-tier5.webp) | Tier 5 and higher symbols |
| [fruit-baskets.webp](fruit-baskets.webp) | Upgraded Grape sprites replace the Grape in each power sheet. Five 384 px cells run from Tier 1 to Tier 5. |
| [fruit-cherries.webp](fruit-cherries.webp) | Wild Cherry replaces the Cherry in each power sheet. Five 384 px cells show the cumulative unlocks from Tier 1 to Tier 5. |
| [fruit-oranges.webp](fruit-oranges.webp) | Five Orange Concentrate tiers. |
| [fruit-royal.webp](fruit-royal.webp) | Five Royal Fortune tiers with floating crowns and a separate winged crown effect. |
| [fruit-blueberries.webp](fruit-blueberries.webp) | Original reference for the crown designs. |
| [power-bursts.webp](power-bursts.webp) | Eight power animation frames packed into 256 px cells. |

## Generation prompts

### Fruit activation effects

FFmpeg packed two built-in ImageGen outputs into one 4 × 2 atlas. The first row contains lightning, an orange jet, basket sparks and wild smoke. The second row contains Kiwi splash, sapphire shards, a tintable jet and a diamond ribbon. The renderer extracts opacity from the brightest channel. Only the second sheet supplies the Orange and Royal effects.

> Create a professional 3 by 2 VFX SPRITE ATLAS for a glossy high-end arcade fruit game. Landscape canvas 1536 by 1024, exactly 3 columns of 512 pixels by 2 rows of 512 pixels. Six DISTINCT ISOLATED burst textures, one perfectly centered in each equal square, on a perfectly flat pure pitch BLACK #000000 background ready for additive screen blending. NOT an illustration of fruit. No actual fruit, no writing, no symbols, no grid lines or border, no scene, no UI. EVERY icon is a circular effect, brightest highlights pure white, jewel-like saturated candy colors, beautifully painted sculpted volumetric luminous particles, a generous 10% margin of solid black on all four sides of each cell, no clipping, no glow spill between cells. Top left: electric golden yellow crackling round corona of branching lightning forks with an entirely empty black center. Top middle: vivid molten orange liquid ring erupting into thick curved arcs of shiny citrus juice and round droplets, warm star glints, black center. Top right: purple grape-magenta and honey gold radial shower of tiny jewels, twinkles, little glowing shooting comets flaring outward, empty black center. Bottom left: a dense, magical, intensely violet and pink billowing cloud of curling illusion smoke, centered bright white lavender flash and star sparkles, rich shadows, opaque in the middle. Bottom middle: brilliant apple-green circular splash of luminous translucent kiwi juice with vivid lime edges and fat glossy droplets flying out on all sides, a large empty black center. Bottom right: royal blue and cyan FACETED crystal energy shield, a delicate circular sphere made of crisscrossing vivid blue diamond lattice lines with glints and diamonds at the intersections, fading out at rim. Almost entirely black between the lattice wires. Full front view. Each effect fully enclosed by its own black margin.

> A 2 by 2 square VFX texture atlas on pure pitch-black background, four distinct standalone special effects for a high-end tropical slot game. Exact regular grid of four equal SQUARE cells, no borders. Jet black space all around each effect, 8% margin inside each cell. Designed to be screened additively over vivid dark artwork. No objects other than effects, no fruit, NO CIRCLES, no orbs, no rings, no text. Top LEFT: a short directional, explosive spray of vivid orange tangerine juice bursting FROM THE LEFT towards the RIGHT in a flared fan, many lustrous plump wet drops flying out to the right, high energy, almost red-orange translucent highlights. No yellow gold. Top RIGHT: the same shape of directional splash jet flying left to right, but completely WHITE pearl silver grayscale neutral, for recoloring. Bottom LEFT: a powerful ROYAL BLUE magical energy effect, an angular six-pointed crystalline impact starburst made of thick faceted elongated electric sapphire crystal shards, sharp polygonal silhouette, open dark space at center, flaring out dramatically like a spectacular royal diadem. Brilliant cyan and royal blue reflected highlights, deep indigo shadows, white-hot sparkles, small blue fragments exploding out, striking at icon size. Bottom RIGHT: an ornate, bright flowing wide horizontal band of DIAMOND MESH, made from a diagonal interwoven lattice of tightly connected precious blue sapphire diamonds, high-contrast electric cyan shining edges, alternating bright and deep royal blue translucent facets, glints and little white specular stars, like a band of luxurious enchanted crystal armor, very luminous, spans horizontally left-to-right centered in this cell, 3 times as wide as tall, pointed ends fading out into black. All four effects are polished, premium, hyper saturated realistic hand painted arcade VFX. Nothing touching, total black #000000 between.

### Orange Concentrate and Royal Fortune

Built-in ImageGen used [the original Tier 1 sheet](fruit-upgrades.webp) as a style reference for both new sheets. FFmpeg encoded the transparent 3 × 2 atlases at 384 pixels per cell. PixiJS and the HUD share the first five cells. The Blueberry sheet also supplies the animated crown.

**Orange Concentrate**

> Create a single transparent 3-column x 2-row game sprite atlas, landscape 1536 by 1024, each cell exactly square with generous TRANSPARENT gutters. The provided game artwork is a style reference only. This sheet depicts five upgrade stages of ONE Orange Concentrate power plus a single droplet projectile in the final cell. In each of the first five cells draw a big delicious saturated tangerine orange half, its round juicy orange segmented cut face toward viewer, glossy plump pulp, crisp thin white pith, textured orange peel and a bright green leaf at the top. Slight three-quarter view. Match the reference's hand-painted high contrast 3D slot machine jewel style, rich red shadows, white specular glints. Large simple readable shapes at 65px. Each stage adds more concentrated golden juice energy to the SAME orange, the cut face always dominant and unmistakably orange. Top left: sparkling dew, one golden drop suspended at the center of the cut orange. Top middle: same with a small splash of amber juice curling under it. Top right: orange with golden liquid spiral orbiting it and bright teardrop jewel in the center. Bottom left: more powerful orange, two sweeping gold liquid arcs around the fruit and brilliant diamond-like honey drop. Bottom middle: ultimate orange, blazing bright golden droplet core, spectacular crown-like splash of golden juice shooting upward and swirling around, crisp star highlights. Bottom RIGHT: ONLY ONE perfect glossy gold and tangerine liquid teardrop, point up, white highlight and orange rim, NO fruit. No other objects. Strict 3 by 2 grid. Center every object within its cell with 9 percent clear margin on ALL sides. All icons separated, no touching, no grid lines, no backdrop, no ground, no shadows or glow outside the silhouettes, NO writing, NO numbers, NO price tags, NO percent symbols, NO text. Genuine transparent alpha.

**[Royal Fortune floating crowns](fruit-royal.webp)**

Built-in ImageGen isolated the crowns from [the original sheet](fruit-blueberries.webp). Each of the first five 384 px tiles pairs one crown with the complete Blueberry from [the base sheet](fruit-cutouts.webp). The shader lifts the crown using the transparent gutter at row 144. The sixth tile holds the standalone winged crown.

> Use case: precise-object-edit. Edit target is the attached 3 by 2 game atlas. Make a transparent landscape 3:2 sprite sheet containing ONLY the six gold crowns in the same order. Remove all blueberries entirely. Keep the six crown designs, polished candy gold jewel rendering and colors, with the bottom rim of each crown finished in gold as a gentle shallow arch. Make every crown a complete isolated cutout, straight on, symmetrical. Recenter EACH crown in the middle of its own equal square cell, with at least 10% clear padding all around within each cell. Do not retain the old positions high up in each cell. Uniform width about 75% of each tile. Top left simple 3 ball tipped gold with a blue gem, top center five pearl points and emerald gem, top right sharp golden spikes with ruby and two diamonds. Bottom left imperial purple velvet with amethyst, bottom center impressive gold winged indigo crown with cyan sapphire, bottom right standalone gold winged sapphire crown. Keep low wide silhouettes, rich gold and detailed specular highlights. No text, grid, scenery, fruits, leaves or shadows. True transparent background between and around the six separate objects.

**Royal Fortune original artwork**

> Create a NEW transparent game sprite sheet. The provided game image is only a reference for painting style and grid spacing. Landscape 1536 by 1024 atlas, 3 columns by 2 rows of equal square cells, five variants plus a bonus crown. Draw ONLY blueberry icons. In each of the first five cells, draw a compact pyramid of three plump, ripe BLUE blueberries, two in front and one on top, drenched in glossy white highlights, dew and violet rim light. Distinct dark star-shaped calyx indents, intense saturated cobalt and electric sapphire blues. On top sits a magnificent regal gold crown, snug against the upper berry. NO X anywhere, absolutely NO letters, crosses, diagonal bands, numbers, writing, tags, or multiplication symbols. Instead use a LARGE luminous, clean oval gemstone in the center of the solid band of each crown. Premium hand-painted jewel-like 3D slot illustration matching the reference. Each stage has a MORE IMPRESSIVE crown, easily distinguished at small size. Top left: low three point gold coronet with one oval blue gem. Top middle: taller antique gold crown with five sculpted prongs, pearl finials and bright emerald oval. Top right: brilliant pointed sun-gold crown with ruby cabochon and side diamonds. Bottom left: grand elaborate arched imperial gold crown, purple velvet, diamonds and purple amethyst oval center. Bottom middle: ULTIMATE legendary celestial emperor's high crown with gold wings flaring to the sides, huge luminous cyan oval sapphire center, luminous white gold tips, lush indigo velvet and tiny star sparkles. Make the tier five crown absolutely spectacular. Bottom RIGHT: only a SINGLE small majestic gold winged sapphire crown by itself, no berries. Transparent background. Keep blueberries very large and vivid throughout, no props, no ground, no light bloom outside silhouettes. Strict regular 3 x 2 grid. Center every icon in its own square cell with 9% completely transparent margin all around. No clipping, no borders or grid lines.

**Royal Fortune transparency pass**

> Background extraction for a production transparent sprite atlas. The provided game sprite sheet is the edit target. Keep the 1536 by 1024 landscape 3x2 grid, all six icons, all three berries in each of the five first icons, the gemstones, five different fancy golden crowns WITHOUT X's, leaves absent, and the standalone crown in the sixth cell. Precisely isolate each of these six silhouettes onto pure TRANSPARENT alpha. The old background has unwanted pale cloudy white color. Eliminate ALL fog, all cast shadows, white, haze, glow and any other backdrop OUTSIDE the hard silhouette edges. Fully clear alpha zero between all icons. Give each cell a thin clear margin, including above crown tips. Preserve original saturated colors, specular highlights, and polished shading inside the shapes. No changes to the designs. No text.

### [Wild Cherry](fruit-cherries.webp)

The built-in ImageGen tool used [the Tier 1 sheet](fruit-upgrades.webp) as a style reference. Tiers 2–5 each used the new Tier 1 Cherry as the edit target. FFmpeg scaled each transparent sprite to 360 × 360 and placed it at (12, 2) in its 384 px cell to leave room for the tier badge.

**Tier 1**

> Create ONE square game sprite on a fully transparent background for Juice Rush. The attached sheet is a style reference. Redesign ONLY the bottom left cherry icon as a standalone sprite. Match the gorgeous glossy jewel colors, bold sculpted premium 3D slot illustration, white specular glints, saturated red fruit with a few crystal dew drops and slight purple edge light. Front view. Two huge touching ruby red cherries side by side fill the bottom half. They wear one wide magnificent court jester hat pulled down snug OVER the tops of both cherries, the curved gold hat band touches and overlaps both red cherries, absolutely NO visible stems, no gap, no leaves on the cherries. Small red diamond on center of band.
> Crucial silhouette: exactly FOUR distinct, plump, curling jester hat arms, alternating scarlet and amethyst purple satin with gold piping, visibly separated by transparent space. Two tall arms arch up and curl outwards at upper left and upper right, two shorter arms splay sideways and curl down far left and far right. Each arm ends with one prominent hanging ornament, four large ornaments total, well separated, all clearly visible. The FAR LEFT low ornament is a bright sunshine-yellow whole pointed lemon with one tiny green leaf in place of its bell. The other three ornaments (high left, high right, far right) are simple round polished gold jingle bells with dark keyhole slits. Make all four ornaments large about one fifth of sprite width each. Balance the composition like a fan. Compact almost square silhouette, fill the frame with a slim transparent margin, no clipping. Should read vividly at 90px on a dark reel. No words, faces, additional fruits, extra bells or points, shadows on ground, scenery, background or glow outside the silhouette.

**Tiers 2–5**

Begin with this instruction.

> Edit this single transparent Juice Rush sprite in place. Keep the two red cherries, absolutely hidden stems, exact same shape, size, framing, colors, shading, four distinct curling hat arms and the yellow lemon at lower left. Change ONLY these ornaments, make the new fruits vivid and unmistakable at 90px, each as big as the lemon.

Include the following changes in order up through the target tier.

2. Replace the LOWER RIGHT gold bell with a bright orange HALF, its round juicy segmented orange cut face with thin rind facing us, hanging from that same tip.
3. Replace the UPPER LEFT gold bell with a small tapered bunch of plump glossy deep PURPLE GRAPES with a tiny leaf, hanging from that same tip.
4. Replace the UPPER RIGHT gold bell with a sliced KIWI half, its vivid lime green cut face with black seeds, cream center and thin brown skin facing us, hanging from that same tip.
5. Replace the central red diamond with ONE very prominent, round, glossy electric sapphire BLUE BLUEBERRY with a distinct dark star-shaped calyx facing us and a bright white glint, set like a large precious jewel in a raised circular polished GOLD bezel in the center of the hat band, fully as big as the orange.

Append the line for the target tier only.

2. Keep both upper gold bells and center red diamond.
3. Keep upper right gold bell and center red diamond.
4. Keep center red diamond. All four tips now end in fruit, no gold bells.
5. All four tips now end in fruit, no gold bells.

Finish each prompt with this instruction.

> Keep the entire silhouette inside the square canvas, no clipping. Fully transparent background, no text, no glow outside, no ground shadow, no other fruit or ornaments.

### [Fruit Basket](fruit-baskets.webp)

The built-in ImageGen tool generated Tier 1 using the original upgrade sheet as a style reference. Tiers 2–5 each used Tier 1 as the reference. FFmpeg packed all five transparent sprites into one WebP.

**Tier 1**

> Create a single square game sprite on a fully transparent background for Juice Rush. Reference image is the existing art style sheet ONLY. Draw ONE icon, not a sheet. Match its delicious glossy hyper-saturated painterly 3D slot-machine style, crisp bold silhouette, jewel colors, white specular glints and a few dew drops. Subject: a small shallow honey-gold woven wicker harvest basket WITHOUT handle, full of an enormous bunch of bright purple grapes spilling forward over the rim at the center left, green grape leaf and short curved vine on top. Nestled in the basket to the right of the grapes is ONE clearly recognizable smaller bright yellow whole pointed lemon. Only grapes and that lemon. Grapes are dominant and fill two thirds of the icon. Front view slightly from above, compact round silhouette, minimal margin around the whole sprite, no clipping. Make it readable at 80px. No arrows, symbols, text, letters, badges, other fruits, faces, shadows on ground, scenery, background or glow outside the silhouette.

**Tiers 2–5**

The four prompts share this opening and ending. Insert the corresponding fruit list between them.

> Edit the reference basket sprite for the next upgrade of this game icon. Preserve the same honey gold woven basket, glossy jewel slot illustration style, square framing, big bright PURPLE grape bunch spilling over the LEFT half and bright yellow pointed lemon at RIGHT. Keep grapes dominant. Shrink the leaf and rearrange to fit these additional fruits IN the basket, each clearly recognizable at small size:

2. a bright orange half with segmented juicy pulp behind the lemon
3. a bright orange half with segmented juicy pulp behind the lemon and a pair of bright RED cherries with stems in front center
4. a bright orange half with segmented juicy pulp behind the lemon, a pair of bright RED cherries with stems in front center, and a sliced green kiwi half with black seeds facing the viewer on top
5. a bright orange half with segmented juicy pulp behind the lemon, a pair of bright RED cherries with stems in front center, a sliced green kiwi half with black seeds facing viewer on top, and a cluster of three clearly BLUE blueberries at the front right hanging over the rim. Ensure all six fruit types are visible

> . No other fruit. No lettering, symbols, backdrop, handle or ground shadow. Keep full silhouette inside frame with small transparent margin. Fully transparent background.

### [Title rim lighting](marquee-rim.webp)

Generated with the built-in ImageGen tool using [marquee.webp](marquee.webp) as the edit target. The game removes black from the lighting pass at load time and varies the exposure across it using the top two rows of bulbs.

> Use case: lighting-weather. Image 1 is the edit target. Produce an additive lighting pass for this exact JUICE RUSH game title on a pure black background. This is a separate compositing layer, a realistic rim-light render. Retain the exact 3:1 canvas, registration, margins, silhouette, camera, scale and letter shapes from image 1. Do not recenter or zoom. Turn off ALL front lighting. Render the yellow and cyan letter faces, leaf and droplets almost entirely BLACK. Reveal the sculpted purple extruded sides, inset edges, the bevels under every letter, and the backplate beyond the lettering using brilliant reflected light shining UP from a row of arcade lights BELOW the logo. Focus light on the wide dark purple bottom thickness and the curved indigo edges between letters. Rich glossy purple violet glass with luminous lavender-white caustics, fine magenta glints and glossy reflections wrapping the curved bevels. A thin intense white-lilac rim along the bottom edges, soft rich purple bloom extending outside and BELOW the silhouette, fading smoothly to pitch black. Keep shadow pockets between the lobes to retain sculptural depth. Maximum quality, hand-painted premium arcade art. Only reflected light visible on black. No light fixtures, no physical bulbs, no distracting starbursts, no scenery, no floor, no additional text, no box or frame. Keep the entire shape of the original exactly in place for superposition.

### Palm and foliage lighting

Built-in ImageGen edited each background separately. For the portrait run, `VERTICAL PORTRAIT 9:19.5` replaced `LANDSCAPE 16:9`. The game uses each result as a luminance mask for the moving lamps and blends its original amber highlights into the sunset during Legendary play.

> Use case: lighting-weather. Image 1 is the edit target. Produce a matching LANDSCAPE 16:9 additive lighting pass for this exact game background. Locked camera. Preserve the exact pixel positions, negative space, scale, crop, contours and fine detail of every object. Show ONLY the reflected light from a powerful tangerine-orange and golden glow coming from the middle of the scene toward the two palm trees and bottom corner foliage. Paint dramatic luminous rim light and soft reflected bounce on the inward-facing surfaces of every palm frond and trunk, coconuts, tropical leaves and hibiscus petals, both left and right. Glowing amber edges with richly shaded burnt orange midtones fading to black, glossy finely textured botanical details, same painterly 80s synthwave illustration. Black out everything else completely: sky, stars, clouds, sun, water, mountains, center and gaps between leaves must be pure solid black. The light source itself is invisible. This is a light-only overlay to be screen blended over Image 1. No added objects, stars, flares, beams, particles, outlines, text, borders, or source lights. Keep entire composition exactly registered to input.

### Starlight

Built-in ImageGen generated this sprite. FFmpeg scaled it to 128 × 128 for the game.

> Use case: stylized-concept. A single tiny twinkling star of the night sky as a luminous arcade game VFX sprite. Square image of a single four-point light glint on solid pure black for additive blending, perfectly centered. Dreamy 1980s optical synthwave starlight with prismatic diffraction. Very bright, tiny white-hot pinprick core, needle-thin elongated vertical and horizontal tapered light spikes fading away to black by 15 percent from the edge. Slightly longer vertical than horizontal. Subtle but distinct spectral chromatic aberration split on the spikes with cyan, violet, hot pink, amber and a hint of mint green, very delicate soft electric blue bloom fading smoothly to absolute black. Crisp, elegant and beautifully minimal, readable at a size of 24px, like a bright real star with a slight psychedelic feel. No polygons, star outline, lens flare rings, secondary stars, rays beyond the four spikes, dust, texture, lettering, patterns, watermark or other objects.

### Legendary win marquee

> Use case: logo-brand. A premium arcade game victory marquee cutout for a tropical fruit game. The exact text "LEGENDARY WIN" in ONE LONG horizontal line, both words side by side, all caps, no other writing. Wide landscape canvas, very wide and low wordmark about 5:1. Fill the width edge to edge, fully visible. Bold, chunky, tightly kerned, slightly forward-leaning custom sculpted 3D letters in a subtle arch. LEGENDARY is shimmering polished lemon-gold with tangerine lower bevels and white specular glints, WIN is brilliant icy cyan with electric blue lower bevels. Strong shared deep plum extrusion rimmed with hot pink neon and fine polished gold trim. A small ornate gleaming gold crown with ruby gems tilts over the first L. Symmetric energetic curling golden liquid juice splashes and a couple of teal droplets kick out from the left and right ends. A few crisp four-point diamond glints. Gorgeous tactile hand-painted candy enamel game art designed to pop against dark indigo. Pure transparent PNG, completely transparent outside the wordmark silhouette, open counters. No plate, no background, no haze, no extra words, no second line, no frame, no crop.

### Legendary collection splash

Built-in ImageGen generated the filled splash, then edited that image to create the brighter frame. FFmpeg encoded each transparent sprite as a 384 × 384 WebP. The two sprites rotate together while the upper sprite fades in and out.

> Use case: stylized-concept. A single square transparent 2D game sprite for a legendary fruit match. Paint a splash of luminous golden tropical juice viewed straight down, a round completely FILLED pool of golden liquid with a dynamic swirling splash at its perimeter. The center must be solid luminous golden yellow juice, continuous all the way across, no hole. The outside shape is almost circular with 5 or 6 short, thick, curved, rounded waves folding clockwise outward, a few suspended round juice droplets tucked close. Concentrate detail in the outer 25 percent because a fruit will be placed over the middle later. Delicious translucent honey-orange depths, luminous lemon yellow backlighting, bright white-gold curved wet highlights, glossy bubbles and refracted light inside the ripples. Bold smooth sculpted hand-painted 3D casual arcade game art that reads at 70 pixels on dark indigo. Center exactly in the square, main pool 84 percent canvas width, splash tips and drops within 95 percent, clear transparent margin all around. Transparent outside the liquid. No fruit, no other object, no border, no text, no hole, no metallic coin, no fire, no rays or ground shadow.

### Legendary splash glow

> Use case: lighting-weather. Edit the attached transparent golden juice splash game sprite into the peak glow frame of a seamless two-frame pulse. Lock the canvas, framing, position, size, outer contour, all six curls, droplets, bubbles and their positions EXACTLY to the input. Change lighting only. Make this same juice look lit from within by an intense radiant white-gold light. Along each individual curled wave add luminous curved ivory caustic streaks and a few tiny crisp four-point glints on the wet highlights. Keep rich orange amber shadows between the glowing ridges so the liquid reads at small size. Add a narrow feathered semi-transparent golden bloom hugging the liquid rim and droplets fading to fully transparent at the outside. Keep the entire center filled with brilliant yellow gold juice. No opaque background, rays, smoke or extra splash shapes. No text. Transparent RGBA game asset, same orientation as source.

### Legendary collection ring

> Use case: stylized-concept. A single square sprite of a luminous circular golden juice splash ring for a luxury tropical fruit arcade game, centered, straight-on view. A perfect round hollow wreath of fast swirling molten golden yellow liquid, with a bright white gold thin inner rim catching the light, twisting translucent amber and orange outer ribbons and a few small suspended golden droplets flinging outward. Clean dynamic silhouette almost like a miniature solar corona, with four tiny sharp sparkling diamond star glints at irregular intervals. Glossy sculpted candy enamel, polished hand-painted dimensional game VFX. High contrast and simple shapes readable at 72 px on deep violet. Empty transparent circular opening in the middle measuring 65 percent of the canvas diameter, transparent outside the ring. All details fit entirely within 96 percent of square canvas, even margins. Transparent RGBA PNG. No object in the center, no fruit, no backdrop, no scene, no text, no drop shadow, no coin, no emblem, no outer haze.

### Drained fruit

Built-in ImageGen used the [fresh fruit sheet](fruit-cutouts.webp) as a reference. FFmpeg encoded the 1536 × 1024 result as WebP with alpha.

> Use case: stylized-concept. The attached image is the fresh fruit reference atlas for Juice Rush. Make the corresponding DRAINED tier zero set of six game sprites. Repaint each fruit as a shrivelled, dehydrated, juice-less and deflated version of itself, with deep chunky folds, dry leathery wrinkles, slightly sunken centers, pinched creases and curling wilted brown leaves. Beautiful tactile, polished 3D hand-painted arcade symbols, crisp light on folded edges from upper left and thin cool rim highlights that read on dark violet. Keep the fruit identities, arrangement, proportions, tilt and iconic hues recognizable but dusty, faded and muted with dry brown edges. No water, no droplets, no liquid shine, no rot or mold, no characters, no shadows outside the objects. Top row from left to right: one collapsed golden yellow lemon with a wilted leaf, one dried rusty orange with shriveled sliced half in front, a compact bunch of deep purple raisins on a curled stem. Bottom row from left to right: pair of wrinkled dried red cherries with joined stems, dry olive green kiwi half with indented sliced face and black seeds, exactly three shrunken dusty blue blueberries with star calyxes. Preserve precisely the 3 columns by 2 rows on a 1536 by 1024 landscape transparent canvas. Center each of the six separate objects in its own equal square cell at x=256,768,1280 and y=256,768. Each shrivelled fruit including its leaves and stems should occupy about 72 percent of its cell with generous transparent gutters around all sides. Fully transparent zero alpha outside the six icons. Absolutely no colored background, ground, frames, labels, letters, badges, glow or borders.

### Marquee bulb

> Use case: product-mockup. A single miniature round incandescent carnival marquee lamp, isolated on transparent background. Photorealistic macro product render viewed precisely face-on along its axis, a perfect circle, centered in a square. Convex clear glass dome glowing from inside with a brilliant ivory center fading to warm amber at its edges, strong curved white specular reflections at upper left, rich honey caustics along lower right. Thin concentric polished champagne brass bezel and a dark recessed outer rim. The luminous glass occupies 80 percent of the diameter. Strong contrast and simple legible large highlights for a tiny game sprite. Fills 96 percent of the square, fully visible. Transparent outside its circular outline. No haze or bloom outside the rim, no wires, no screw base visible, no text, no surrounding objects or ground.

### Juice lock

> Use case: stylized-concept. A single cutout power-up emblem for a luxury tropical juice arcade game. Square transparent RGBA PNG. A chunky CLOSED padlock, almost face-on with a playful 10-degree counterclockwise tilt. Thick U-shaped arched shackle made of brightly polished yellow gold, a plump rounded rectangular lock body in golden yellow candy enamel with a deep tangerine beveled edge. Center of its front face has ONE big glossy luminous aqua blue JUICE DROPLET gemstone inlaid like a keyhole. A tiny pair of fresh lime leaves sprouts from the lock's top right, three glossy cyan splash drops kick out to the left and right like juice. Premium dimensional hand-painted 3D game art, delicious glossy surfaces, juicy saturated colors, small crisp star glint at top left, violet rim light underneath. Readable bold silhouette for a 72px icon on a dark purple game cabinet. Single compact emblem fills 94 percent of square canvas, dead center, all details safely within the edges. True zero alpha outside the object and through the opening of the arch. No other fruit, no writing or letters, no background, no framing, no base, no ground, no shadow or haze outside the silhouette.

### Original upgraded fruit reference

> Use case: stylized-concept. The attached six-fruit sprite atlas is the edit target. Create its magical UPGRADED variants. Make them visibly and richly transformed yet immediately recognizable. Beautiful polished premium hand-painted 3D arcade artwork. Keep EXACTLY the same transparent 1536 by 1024 PNG canvas, 3 columns by 2 rows, equal square tiles with centers precisely at (256,256),(768,256),(1280,256),(256,768),(768,768),(1280,768). Keep all six fruits in that same order, matching the original sculpted quality, fresh texture, colors, pose and distinct silhouettes. Each separate finished emblem including its magical accents fits inside the central 86% of its tile. CLEAR TRANSPARENT GUTTERS on all four sides of every icon. Give each fruit ONE distinctive readable upgrade. Top LEFT: Zesty, vivid yellow lemon with a brilliant white-gold LIGHTNING BOLT-shaped glowing fissure down the peel, crisp energetic little forked electric yellow arcs hugging the silhouette and charging the leaves. Top CENTER: Tangy, saturated orange and its sliced half with stylized glossy orange and amber flame tongues curling upward around it like a solar flare, glowing molten citrus slices. Top RIGHT: Intense, vivid dark amethyst grapes with luminous ultraviolet plasma curling around the grape bunch in a thin, bright magenta-violet energy spiral and tiny stars in the grape skins. Bottom LEFT: Sugary, a pair of lush ruby-red cherries with tall joined stems, dipped in thick, dripping pastel pink glazed candy icing with tiny jewel sugar sprinkles and bright diamond-like sugar glints, leave red lower halves glossy and visible. Bottom CENTER: Vibrant, striking green kiwi half transformed into an iridescent emerald jewel, radiant lime green cut face with clear black radial seeds, faceted jade and teal crystal shards and prismatic rainbow glints along the rind. Bottom RIGHT: Royal, deep sapphire blue blueberry trio wearing one highly recognizable, oversized ornamental shiny golden royal crown with red gems above the top berry and fine gold filigree accents on the blue fruit. Preserve silhouettes crisp and sharp, high contrast at small sizes, designed for a dark navy game. Do not surround the fruits with any borders, disks, confetti or blurry halos. NO text, NO boxes, NO shared background, NO cast shadows, NO light haze between icons. Fully transparent zero alpha outside the six shaped icons and their accents.

### Landscape

> Use case: stylized-concept. A finished, beautifully hand-painted panoramic landscape background asset, 16:9 widescreen, full bleed edge to edge, no text or game UI. 1980s tropical synthwave dusk on a quiet lagoon, a world-class arcade game's lush illustrated environment. Deep midnight indigo and ultramarine opening into electric violet, streaks of candy pink clouds with hot peach edges and scattered sharp starlight. A low luminous coral retro sun with horizontal sunset stripes offset by dark violet tropical islands on the distant ocean at center. Luxurious reflected rippling neon pink and blue light on the ocean in the lowest quarter, darken towards bottom center. The real hero is the framing: on BOTH extreme sides, spectacular tall coconut palms with elegant sweeping tapered trunks visibly rooted in foliage at the shoreline below, botanical feathery windblown fronds curving naturally inward from the upper corners, plum silhouettes with subtle cyan and magenta light on the edges. Small layered clusters of vibrant broad tropical leaves and a few deep coral hibiscus blooming in the bottom outside corners. Strongly atmospheric layers, glossy polished 2.5D painted animation background, cinematic depth. Keep middle 65% open, simpler and quieter; central region will be covered by interface, so make the strip at the TOP and outermost EDGES especially beautiful. No people, no graphics, no letters, no buildings, no frames, no grid, avoid mechanical fronds, flat vectors, low-poly art, cut-off or floating trunks. Landscape 16:9.

### Portrait

> Use case: stylized-concept. The attached landscape is the style and scene reference. Recompose this scene into a tall 9:19.5 portrait mobile game background, full bleed. Sky with a handful of glistening stars and streaks of pink glowing clouds, deep rich royal blue to indigo in the top area. Put the crowns of the two painterly large palm trees at the absolute upper left and upper right corners, fronds bending delicately inward at the top. Trunks running right along the outside edges, rooted in spectacular purple coastal foliage. Hibiscus flowers and leaves anchored in the very bottom two corners. Shimmering ocean, pink and turquoise sunset reflections in the lower quarter. Centered low striped coral synthwave sun. Make it clear, atmospheric, vibrant, intricate and as beautiful as the reference. Lower luminance at the bottom center for overlay legibility. The outermost sides and very top are most visible in game. No typography, letters, logos, borders, framing, UI, people or watermarks.

### Title

> Use case: logo-brand. Design a gorgeous high-end professional AAA arcade slot game logo on fully TRANSPARENT background PNG. Exact text in ONE LONG horizontal line, "JUICE RUSH". No other words. Very wide and low, horizontal ultra-wide marquee, across the entire width like a 5:1 wordmark. Bold custom chunky sculpted uppercase lettering, tightly kerned, leaning forward, legible at small size. JUICE in glossy lemon-yellow to tangerine gold 3D bevels, RUSH in bright ice cyan to electric azure 3D bevels, glassy hits of reflected white light. Both words share a continuous deep indigo extrusion edged with a thin hot-pink lit outline. Gorgeous dimensional, tactile, sculpted candy enamel. Very small lush green citrus leaf accent sprouting from the top of the I, a few dynamic sculpted shiny orange and cyan juice splash droplets curling outward from both sides of the wordmark. Two tiny sharp star glints. Fun, high impact and beautifully crafted. No background scene or plate, no fruit in front of letters, no frame, no backdrop, no extra text, no second line, no characters. Full uncut logo all fits. Transparent outside its silhouette. Horizontal panorama.

### Title reflection

Generated from `marquee.webp` at the same 2172 × 724 size. The amber and cobalt gradients tint the reflected light. Screen blending keeps the original title at full brightness, and its luminance masks the sweep so the raised faces catch more light than the shadows.

### Fruit sheet source

> Use case: stylized-concept. A real transparent PNG game sprite atlas, wide landscape exactly 3:2, six stunning premium fruit slot symbols in a precise 3 column by 2 row grid. Six equally sized square cells separated by ample fully transparent gutters, completely alpha transparent background. ONE complete compact emblem centered in each cell occupying about 82 percent of the width and height. Top row from left to right: (1) a single whole vivid sunshine YELLOW lemon tilted diagonally, pointed ends, two fresh curved green leaves, dimpled peel. (2) a whole round saturated ORANGE tangerine with a little green leaf and a single round juicy sliced orange half overlapping its lower right in front, translucent segments. (3) one luscious tapered bunch of rich PURPLE grapes with a curling vine and one green grape leaf. Bottom row from left to right: (4) exactly two glossy brilliant RUBY RED cherries attached together on tall paired curved stems, small green leaf. (5) KIWI cut in half on the diagonal, the large circular cut face fully visible, jewel-like brilliant neon LIME GREEN flesh, tiny black radial seeds, cream center, thin fuzzy brown skin. (6) a tight triangle cluster of three plump deep electric BLUE blueberries with star-shaped calyxes and one small leaf behind. Render each like luxury glossy 3D sculpted candy fruit with beautiful painterly detail, dramatic dimension, rich saturated jewel colors and rich deep colored shadows, subtle violet rim lighting, convex curves, liquid glistening highlights, juicy pulp, condensation droplets lit from top left. Bold clean readable silhouettes for 90 pixel reels, professionally art directed cohesive match across all six, highly polished, delicious, bright. No outlines, no flat vector, no cast shadows behind the fruit, no glows outside shapes, no text, no numbers, no symbols, no coins, no frames, no shelves, no border lines, no background. The image is for cutting up into six textures, absolutely no overlap between cells.

### Fruit sheet transparency pass

> Use case: background-extraction. Edit target is the attached six fruit sprite sheet. Remove the entire background including the off-white haze, shadows and glow. Preserve these six luscious, fully opaque, highly saturated fruit icons and their individual details in the exact same compact positions, colors and scales on the 3 columns by 2 rows sheet. Make the yellow of the lemon very bright canary yellow. All the space outside the silhouettes must be totally clear, zero-alpha transparent pixels, including gaps between stems. Each of the six assets must be a clean, crisp cutout. PNG with genuine RGBA transparency, no shadow at all, no halo, no matte, no checkerboard, no white, no text, no box, no edges or shading outside the fully opaque fruit. Keep landscape 3:2 ratio exactly.

## Fruit powers

The built-in ImageGen tool generated five transparent sheets from the original Tier 1 reference described above. FFmpeg cropped the sprites along the transparent gutters and encoded them in 384 px square cells. All 30 emblems keep the same fruit order. The following shared prompt was combined with each tier prompt.

> Use case: stylized-concept. The attached sheet is a reference for exact poses, arrangement and premium glossy 3D juicy arcade style. Create a replacement 3:2 landscape game sprite atlas, 1536 by 1024, true TRANSPARENT alpha background. Exactly six standalone isolated fruits in an even 3-column 2-row grid. Each emblem centered in its own 512px square, fitting 85% of the tile including effects. Maintain clear empty transparent gutters on all sides, especially through the middle horizontal and both vertical cuts. No backplates, frames, shadows, background, haze, overlapping sprites, numbers or words. Rich sculpted dimensional candy-gloss finish, deep shadows, contrast, glinting highlights and bold clean forms legible on dark navy at small size. Keep each fruit dominant in its signature color. Change the magic accessories to describe the actual abilities:
>
> TOP LEFT streak: vivid yellow elongated lemon with two little leaves and white lightning bolt down the peel.
>
> TOP MIDDLE discount: whole bright orange with leaf and juicy cut orange half, with a large shiny gold price tag stamped with one clear percent sign % hanging off the leaf over the upper left of the orange.
>
> TOP RIGHT boost: tapered bunch of PURPLE grapes with tiny leaf and two bold stacked luminous upward pointing chevrons on its front like a level-up emblem.
>
> BOTTOM LEFT wild: two glossy candy red cherries connected by green stems, wearing ONE playful red, violet and gold jester cap with bells across the stems. The cherry pair must stay fully visible.
>
> BOTTOM MIDDLE splash: bright lime green cut kiwi with cream center and black seeds bursting from a bold vibrant turquoise liquid splash with chunky droplets arcing up both sides.
>
> BOTTOM RIGHT multiplier: three plump sapphire BLUE blueberries with star calyxes, a royal golden crown with bold golden multiplication cross × centered on its front.

### [fruit-upgrades.webp](fruit-upgrades.webp)

> Tier 1. Simple, clean iconic shapes, fresh juicy skin and modest magical accents.

### [fruit-tier2.webp](fruit-tier2.webp)

> Tier 2. Sparkling ice crystal forms, luminous cyan edging, jewel facets and icy trails, frosted details. The six distinctive accessories remain clear and prominent.

### [fruit-tier3.webp](fruit-tier3.webp)

> Tier 3. Celestial magic, starry energy and rings of light. Intense electric flares on the lemon, bright solar corona around the orange, grapes swirling in a violet galaxy, ruby jewel cherries with star-studded jester cap, vivid rainbow-tinted turquoise splash around the kiwi, blueberry crown with small white angel wings. Keep accessories and color identity very readable.

### [fruit-tier4.webp](fruit-tier4.webp)

> Tier 4. Mythic extravagant treasure. Bright, intricate raised gold trim on each of the 6 magical symbols. Gold lightning wings on lemon, flame wings on orange, mystical amethyst grapes with giant gold chevrons, brilliant diamond ruby cherries in a luxurious jeweled jester cap, lime kiwi in a rising golden and turquoise fountain, bright sapphire blueberry galaxy with dazzling giant winged crown. Keep the fruit and power motifs clear.

### [fruit-tier5.webp](fruit-tier5.webp)

> Tier 5 final legendary evolution. Prismatic opalescent rainbow crystal energy trails and a different dramatic chromatic halo of sharp cut gemstone rays directly behind each fruit like a compact six-point star, brilliant white glints, bright gold ornate details. Vivid lemon-yellow lemon with lightning, fiery orange with gold % tag, violet grapes with neon level-up chevrons. Wild Cherry has an especially magnificent true rainbow striped court jester hat with bright gold bells representing all five unlocked fruit colors. Green sliced kiwi in a spectacular turquoise and rainbow liquid splash. Three blue crowned blueberries with a giant gold multiplication cross on the crown front and sapphire wings. The central fruit and accessories stay big, bold and iconic. Shrink the total emblems to 80 percent of cell width with transparent empty gutters.

### [Juice Press lives](press-lives.webp)

Generated with the built-in imagegen tool and encoded as a transparent WebP sprite sheet.

> Create one transparent 2:1 sprite sheet for a colorful, polished 3D arcade fruit game. Two separate single strawberry icons, exactly one centered in each equal square half, with clear transparent padding on all sides and a wide transparent gutter. Left: a plump heart-shaped ripe strawberry, vibrant ruby red with golden seeds, green leafy crown, glossy bright highlights. Right: the same strawberry after drying out, noticeably smaller, shriveled, deeply wrinkled, dull muted brown burgundy with curled dry brown leaves. Both viewed from the front at the same slight tilt, tip down, clean bold silhouettes legible at 36 pixels. No background, frame, text, glow, floor or cast shadow.

### Tank fractures

The built-in ImageGen tool generated two transparent sprites. Each prompt started with the shared text below. FFmpeg encoded the 192 × 192 WebP files with lossless compression.

> Use case: stylized-concept. A single transparent PNG game FX decal of a stress fracture in the surface of clear glass for a colorful polished arcade game. Square canvas. Draw ONLY the fracture itself on true transparent alpha, no actual glass pane, no background, no circular border, no container, no surrounding objects. This tiny sprite will be composited on top of a brightly colored round liquid-filled glass gauge and displayed at 40px wide. Bold readable simple silhouette with very few details. Thick dark aubergine occlusion along one side of each split, bright ivory white reflective beveled chipped glass along the other side, high contrast, like finely painted glossy 3D game artwork. A few clean irregular angular facets in the broken edges. Transparent space between the fissures, all pieces still held in place. No glow, no illumination, no electricity, no rays or speed lines, no floating particles, no detached shards, no text, no shadows outside the cracks.

#### [First crack](tank-crack.webp)

> One continuous tapered Y-shaped glass fracture starting at the upper RIGHT edge and running diagonally inwards to the lower left. A prominent wide split with a small angular chipped notch at the upper right, narrowing as it travels, branching at the center into two unequal tapered cracks with sharp hairline tips to the lower left and towards the bottom. One short side spur towards the left. Fill the canvas with this single isolated crack, minimal clear padding.

#### [Branching split](tank-split.webp)

> A second distinct fracture. An asymmetrical fan of three uneven short splitting glass cracks emanating from one chipped point on the lower LEFT edge. One main tapered split rises upward, a second travels horizontally rightward and forks once like a broken eggshell. One short split points up to the right. Emphasize the chunky dark chipped V-shaped notch at the lower left origin, the bright cut facets on each edge and the sharp dwindling tips. Fill the canvas with this single isolated crack, minimal clear padding.


## Game over lettering

The built-in ImageGen tool used [fruit powers](fruit-powers.webp) and [the victory marquee](legendary-win.webp) as style references. FFmpeg scaled the transparent sprite to 1440 × 480 and encoded it as WebP.

> Use case: stylized-concept. A single isolated, transparent game UI title sprite for a tropical fruit arcade game. Text verbatim "GAME OVER!" in one horizontal line, uppercase, exactly one exclamation mark, unmistakable space between words. Match the references' chunky, forward leaning, glossy 3D candy lettering, beveled edges, bright white reflections, deep indigo dimensional outline and tiny sharp glints. Reference 1 is the style sheet, reference 2 is the layout and scale of the lettering. A shallow arch, huge legible lettering dominates the whole sprite. Both words have warm creamy golden highlights across the top melting to intense strawberry red and crimson towards the bottom, thin hot pink rim. Two small red juice splashes sweep up at the ends, a single small drooping strawberry with a wilted curled leaf tucked up against the left edge, echoing the game's lost strawberry lives. Keep all letters clear and unobstructed. Wide landscape canvas, centered, fill the width, nothing clipped. True transparent background. No crown, no banner panel, no other writing, no buttons, no scene, no confetti.

## Fruit power lettering

`fruit-powers.webp` is a transparent sprite sheet generated with the built-in ImageGen tool. The six stickers were packed into 384 × 256 cells. Values are drawn at runtime.

> Use case: stylized-concept. A single professional transparent UI sprite atlas for a tropical fruit arcade game, containing exactly SIX gorgeous isolated reward lettering stickers. Square canvas divided into a precise invisible 2-column by 3-row grid of equal cells. Every sticker is a wide horizontal word, centered in its cell, approx 85% of cell width, with generous completely transparent gutters between sprites. No borders, no background, no grid lines. Dominant HUGE legible uppercase chunky italic 3D candy lettering with white glossy top highlights, rich colored lower gradient, thick deep indigo dimensional outlines, rim light, handful of bright sparkles and dynamic juicy splash trails, small decorative matching fruit on sides. Designed to read when small. No numbers. Each word exactly once, spelled precisely, no other writing. Top left "ZEST!" electric lemon yellow lightning, lemon wedge. Top right "BOOST!" vibrant tangerine orange with orange slices. Middle left "BASKET!" purple violet with grape clusters and woven basket. Middle right "WILD!" cherry red with hot pink stars and twin cherries. Bottom left "FLAVOR!" neon lime green with juicy green kiwi slices and black seeds. Bottom right "ROYAL!" sapphire blue and cyan with gold crown and blueberries. All six fully inside their own cells, no clipped edges, no overlap, consistent text size and artistic treatment.

## Level environments

The built-in ImageGen tool generated each scene twice, once per orientation. FFmpeg encoded the full paintings as WebP at quality 94 without resizing. Landscape files measure 1672 × 941 pixels. Portrait files measure 851–852 × 1846–1847 pixels.

Each prompt combined the corresponding orientation paragraph with the scene paragraph below.

### Landscape

> Use case: stylized-concept. A single full-bleed ultra high definition 16:9 widescreen environment matte painting in 4K, edge to edge, for a premium tropical fantasy arcade game. One continuous panoramic scene. Glossy hand-painted illustration, breathtaking spatial depth, crisp clean silhouettes, beautifully articulated details, luminous jewel tones, deep rich shadows, brilliant rim lighting, smooth color gradients. Extremely sharp and in focus all the way to the very edges. Art direction for a full screen backdrop behind a game machine: concentrate the most striking recognizable shapes and sharp foreground details at the far left and right outer edges and along the upper quarter of the picture. Continue the landscape naturally through the center, with a large readable skyline near the top that looks beautiful in a central portrait crop. No interface, no lettering or symbols, no logos, no borders, no people, no animals, no buildings, no frames, no panels, no collage. Avoid noise, painterly smudges, lens blur, bokeh and grain.

### Portrait

> Use case: stylized-concept. A single full-bleed very tall, vertical 9:19.5 portrait phone wallpaper for a premium tropical fantasy arcade game. One continuous environment painting. Glossy hand-painted illustration, breathtaking spatial depth, crisp clean silhouettes, beautifully articulated details, luminous jewel tones, deep rich shadows, brilliant rim lighting, smooth color gradients. Extremely sharp and in focus all the way to the very edges. Art direction for a phone wallpaper behind a game machine: concentrate the most striking recognizable shapes and sharp foreground details in the TOP QUARTER of the composition along the skyline and in the two upper corners, the middle and bottom of the painting are largely covered during play. Fill all the way to the very edges. No interface, no lettering or symbols, no logos, no borders, no people, no animals, no buildings, no frames, no panels, no collage. Avoid noise, painterly smudges, lens blur, bokeh and grain.

### Level 2 · Hidden Falls

[Landscape](world-2.webp) · [Portrait](world-phone-2.webp)

> Hidden Falls. An opulent emerald rainforest in radiant morning sunlight. Sheer tiered jungle cliffs at both edges draped with vines and lush, crisply delineated glossy tropical leaves. Incredible bright silky white waterfalls cascading down both outer sides into a teal lagoon, secondary falls on distant jade cliffs. Tropical fronds and orchids rim-lit by golden sunbeams arch in from the upper corners over an opening of turquoise sky with glowing golden cloud edges. Make each leaf beautifully formed with distinct sharp veins. Glittering water reflections and cool mist only at the foot of the falls.

### Level 3 · Ember Coast

[Landscape](world-3.webp) · [Portrait](world-phone-3.webp)

> Ember Coast. A spectacular erupting volcanic island at tropical sunset. Bold dark palms arc into the upper left over a luminous crimson and orange sky. A magnificent active volcano rises along the right edge, incandescent lava fountains and streams cascading over sharp obsidian rocks into the deep indigo ocean. Warm glowing embers, coral red clouds edged with gold across the top and hot pink reflections in rippling waves.

### Level 4 · Midnight Bloom

[Landscape](world-4.webp) · [Portrait](world-phone-4.webp)

> Midnight Bloom. A tropical bioluminescent forest at midnight in sapphire and deep amethyst. Enormous glowing electric cyan translucent mushrooms with clearly defined radiant gills climb the left edge, huge neon pink tropical flowers and arching inky silhouettes of twisted branches on the right, luminous teal cascading vines along the upper edge. Delicate golden fireflies and stars, violet moonlit clearing, a sparkling meandering stream below.

### Level 5 · Sky Islands

[Landscape](world-5.webp) · [Portrait](world-phone-5.webp)

> Sky Islands. A surreal sky of violet floating tropical islands with sharp inverted faceted crystal peaks, dramatic floating islands near the upper corners with silhouetted palm trees, thin luminous waterfalls pouring into endless clouds below. Huge glowing rose sun and prismatic shards in a midnight electric blue, lavender and hot pink vaporwave sky, sculptural sweeping ribbons of cloud bathed in light. A feeling of weightlessness and impossible scale.

### Level 6 · Fracture

[Landscape](world-6.webp) · [Portrait](world-phone-6.webp)

> Fracture. A dreamy jade and radiant golden sky above emerald tropical islands floating in sunlit clouds. Silhouetted windblown palm fronds on the upper left disintegrate into hundreds of precisely formed floating geometric cubes of different sizes. A bright shattered yellow sun in the upper right, fractured islands with waterfalls, golden shards and dark emerald geometric rocks floating along the edges. Nature breaking apart into sharp three-dimensional pixels.

### Level 7 · Static Storm

[Landscape](world-7.webp) · [Portrait](world-phone-7.webp)

> Static Storm. A violent magenta and deep red tropical electrical storm. Black coconut palms torn into clean horizontal digital glitch trails along the side edges. A hot pink split sun visible over a dark island horizon. Brilliant branching pink-white lightning forks all across the scarlet upper sky. Jagged black mountains with glowing neon red laser contour lines. Sharp deliberate graphic scanline fragments only in places, luminous reflections on black ocean water, synthwave atmosphere.

### Level 8 · Prism Rift

[Landscape](world-8.webp) · [Portrait](world-phone-8.webp)

> Prism Rift. A cosmic luminous arctic turquoise and sapphire tunnel of endlessly repeating mirrored crystalline triangular waves and prismatic glass shards folding toward a vanishing point deep in the center. Epic abstract otherworldly ice-blue geometric forms tightly framing all sides, laser-bright cyan refracted highlights and iridescent holographic rainbow edges, delicate pixel shards, the last traces of jagged palm fronds dissolving to crystal in the corners. Near-black navy shadows and tiny touches of electric violet.

### Level 9 · Eclipse

[Landscape](world-9.webp) · [Portrait](world-phone-9.webp)

> Eclipse. Pure abstract cosmic landscape. A mysterious deep black-purple sky devoured by a gargantuan black eclipse with a sharply defined ring of fiery peach gold and swirling plasma, the halo soaring up to the very top of the composition. Sweeping gold and violet glitch ribbons streaming out in all directions right across both outer edges, precise luminous horizontal bands of gorgeous VHS distortion, fractal shards and glittering pixel debris hurtling into a void, epic scale, starlit nebula across the upper corners.

## Hidden Falls droplets

The built-in ImageGen tool generated [falls-drops.webp](falls-drops.webp). FFmpeg packed the artwork into a lossless transparent WebP with eight 64 × 64 cells. The renderer blends the aqua and gold rows using the Legendary lighting.

> Use case: stylized-concept. A production-ready transparent sprite sheet of exactly EIGHT single isolated falling water droplets for a premium tropical arcade game. Landscape canvas, 4 columns by 2 rows, perfectly regular invisible grid. Each drop centered exactly in its own cell, generous TRANSPARENT gutters. Each occupies roughly 66 percent of cell height. Each drop falls vertically straight down, rounded end at bottom, point or tail always straight up. Bright white specular glints, translucent crystal-clear center, saturated jewel-like refractive caustics along bottom edge, thin darker contours for clarity at tiny sizes. Glossy 3D polished arcade illustration. Very clean silhouettes. TOP ROW is luminous pale aqua turquoise water. From left to right: (1) a perfectly ROUND spherical water bead (2) a classic elegant teardrop of water (3) a slim vertical falling rain streak shaped like a very elongated droplet with a thin upward tail (4) a plump oval droplet with a bright four-point sparkle on its upper left rim. BOTTOM ROW duplicates those SAME FOUR shapes in that same order, but all four in warm honey gold with orange edges and bright ivory highlights. Exactly one single object per cell. All silhouettes separated. Real transparent background, no lettering, no floor, no shadows, no splashes, no little satellite droplets, no halos outside the drops, no gridlines or dividers.

## Environment particles

The built-in ImageGen tool generated these transparent sprite sheets. FFmpeg encoded each sheet as lossless WebP at 256 × 128. Four shapes occupy the upper row and the corresponding Legendary gold variants occupy the lower row. The game loads the current scene's sheet on demand. Hidden Falls uses the [droplets above](#hidden-falls-droplets).

Each generation used the following opening paragraph, the scene paragraph for its level, and the closing paragraph.

> Use case: stylized-concept. A production-ready transparent sprite sheet of exactly EIGHT small isolated particle sprites for a polished tropical fantasy arcade game. Wide 2:1 landscape canvas divided into a perfectly regular, invisible grid of 4 columns by 2 rows of SQUARE cells. One image per cell, precisely centered at 12.5%, 37.5%, 62.5%, 87.5% of canvas width and 25% and 75% of canvas height. Every sprite occupies at most 66% of its cell, generous transparent empty space all around. All sprites separated. Glossy 3D candy arcade illustration, saturated color, luminous white highlights and crisp contours. Keep each silhouette simple, bold and recognizable at tiny sizes.

### [Level 1 · Paradise sunset](particles-1.webp)

> Paradise sunset. Four windblown tropical petals and leaves. TOP ROW from left to right: (1) a curved pink hibiscus petal tipped with red (2) a single glossy lime green lance-shaped leaf with a curved vein (3) one white five-petal tropical plumeria blossom with pink and yellow heart (4) a curled coral-pink flower petal viewed side-on.

### [Level 3 · Ember Coast](particles-3.webp)

> Ember Coast. Four rising volcanic embers in scarlet and orange with hot glowing cores. TOP ROW from left to right: (1) a triangular dark cinder split with vivid red magma cracks (2) a tapering orange flame wisp with one delicate curl (3) a slim vertical fiery spark with a tapered crimson tail trailing down from a bright tip (4) a glowing red irregular cooling lava pebble with black edges.

### [Level 4 · Midnight Bloom](particles-4.webp)

> Midnight Bloom. Four bioluminescent forest particles. TOP ROW from left to right: (1) one turquoise glowing firefly with a brilliant mint abdomen and two translucent wings (2) a tiny floating cyan mushroom spore with a jellyfish-like cap and two delicate violet filaments below (3) a tiny neon pink and lavender four-winged moth (4) a glowing blue-green dandelion seed with a delicate tuft of light above.

### [Level 5 · Sky Islands](particles-5.webp)

> Sky Islands. Four enchanted drifting sky particles in pastel pink, azure blue and violet. TOP ROW from left to right: (1) a curved pearly lavender bird feather (2) a puffy pink miniature cloud lit by a glowing rim (3) a single fluffy sky-blue wing shaped feather with a bright white curved shaft (4) a bright four-pointed violet and white star glint, no face.

### [Level 6 · Fracture](particles-6.webp)

> Fracture. Four aerial pixel debris fragments made of cracked jade green and dark emerald marble with bright lime beveled edges. TOP ROW from left to right: (1) a single luminous green isometric cube (2) an L-shaped chunk made of three tiny emerald voxel cubes connected together (3) a broken green cube with a jagged missing corner (4) a chunky rectangular block with a glowing pale green fissure.

### [Level 7 · Static Storm](particles-7.webp)

> Static Storm. Four very graphic electric plasma sparks, synthwave hot pink with bright white cores, vivid crimson and deep purple edges. TOP ROW from left to right: (1) a bright short jagged diagonal lightning bolt (2) a compact horizontal glitch streak of three staggered neon bars (3) a sharp angular forked arc of electricity (4) a vivid pink angular four-point electric spark broken by a thin horizontal glitch offset.

### [Level 8 · Prism Rift](particles-8.webp)

> Prism Rift. Four refractive, icy and brilliantly luminous faceted crystals in turquoise and cyan, with sapphire shadows and rainbow edge reflections. TOP ROW from left to right: (1) a long pointed crystal shard (2) a triangular glass prism (3) an elongated cut diamond with two pointed ends (4) an irregular wedge of fractured blue ice.

### [Level 9 · Eclipse](particles-9.webp)

> Eclipse. Four exotic cosmic particles in neon violet, black and magenta with hot white plasma highlights. TOP ROW from left to right: (1) a miniature black eclipse disk with a thin glowing purple corona (2) a swirling crescent of violet plasma (3) a tiny violet comet with a short curving tail (4) a sharp pink-purple eight-point starburst with a white center. Keep the eclipse center black also in the bottom row.

### Closing paragraph

> The entire BOTTOM ROW duplicates those SAME FOUR silhouettes at identical positions and sizes in that same order, recolored in brilliant warm yellow gold with orange shadows, ivory sparkles and luminous highlights for a special event. True alpha transparency. No background color, no floor or shadow, no extra specks outside objects, no extended halos, no lettering or labels, no UI, no frames, no gridlines or dividers.

## Coins and reel upgrades

Generated using the built-in ImageGen tool. The UI reads the original transparent sheets in row order.

### treasures.png

> Game UI sprite atlas, landscape 3:2, six isolated polished collectible icons in a strict 3 column by 2 row grid of equal square cells, on true transparent background. Center each object precisely in its own cell, each fills 78 percent of cell width and height, generous clear padding on all sides. No text, no letters, no numbers, no grid lines or labels. Professional tropical fruit slot machine art, vivid juicy candy enamel, hand painted dimensional arcade treasure icons, bright metallic bevels, bold dark purple keyline, chunky silhouette, warm highlights, cool violet rim lighting, legible at 32 pixels. TOP ROW from left to right: (1) single front facing round thick gold coin embossed with a simple gold juice droplet in its center and milled rim, (2) a single glossy red droplet with small golden lightning bolt inside, (3) a single green emerald triangular faceted jewel in a gold leafy bezel, two small tropical leaves. BOTTOM ROW from left to right: (4) a single sapphire blue square diamond cut gem in leaf decorated gold setting, (5) a single magnificent violet hexagon faceted amethyst in gold winged setting, (6) a single radiant orange star-shaped jewel in gold with a small gold crown on top. All symbols equal visual weight, no cast shadows outside objects. Six items total.

### reel-prizes-0.png

> Create a square 1:1 video game UI sprite atlas, exactly 3 columns by 3 rows. 9 separate small icons. STRICT GRID, centers at 16.67%, 50%, 83.33% of canvas in both directions. Each object fits comfortably in its own cell with 14% clear padding all sides. Genuine transparent background. No text, letters, labels, numbers, lines, shadows, grid, frames or tiles. Glossy 3D handpainted colorful tropical slot machine upgrades, gold trim, crisp deep purple silhouette outlines, candy enamel, vibrant glossy highlights, arcade treasure icons, small and readable at 36 pixels. Each icon independent, same size. Top row: a gold slot machine reel, a turquoise ticket with a wing, an orange juice squeezer press. Middle row: a wicker basket filled with assorted tropical fruits, an ornate golden pocket watch, a sliced orange with blossoms. Bottom row: a tall glass of lemonade with a straw, a blue stormcloud with raindrops, a juicy green kiwi half with two leaves.

### reel-prizes-1.png

> Create a square 1:1 video game UI sprite atlas, exactly 3 columns by 3 rows. 9 separate small icons. STRICT GRID, centers at 16.67%, 50%, 83.33% of canvas in both directions. Each object fits comfortably in its own cell with 14% clear padding all sides. Genuine transparent background. No text, letters, labels, numbers, lines, shadows, grid, frames or tiles. Glossy 3D handpainted colorful tropical slot machine upgrades, gold trim, crisp deep purple silhouette outlines, candy enamel, vibrant glossy highlights, arcade treasure icons, small and readable at 36 pixels. Each icon independent, same size. Top row: a pink glass jar of sparkling preserved cherries, a turbocharged speedometer, two intertwined green sprouts. Middle row: a pink piggy bank with one gold coin, a tree with glowing branching roots, a silver crown studded with blueberries. Bottom row: a parchment checklist with a green checkmark, a blazing phoenix rising, a pair of shining red cherries under a leafy branch.

### reel-prizes-2.png

> Create a square 1:1 video game UI sprite atlas, exactly 3 columns by 3 rows. 9 separate small icons. STRICT GRID, centers at 16.67%, 50%, 83.33% of canvas in both directions. Each object fits comfortably in its own cell with 14% clear padding all sides. Genuine transparent background. No text, letters, labels, numbers, lines, shadows, grid, frames or tiles. Glossy 3D handpainted colorful tropical slot machine upgrades, gold trim, crisp deep purple silhouette outlines, candy enamel, vibrant glossy highlights, arcade treasure icons, small and readable at 36 pixels. Each icon independent, same size. Top row: a gold anchor with a rope, a glowing green and magenta DNA helix, a gold megaphone. Middle row: a potted plant growing gold coins, two concentric sparkling blue sound waves, a bird made of purple fire. Bottom row: two crossed golden lightning bolts, a black drawstring money pouch spilling coins, a red and silver horseshoe magnet.

### pressure-gauge.webp

The built-in ImageGen tool generated the dial using the cabinet screenshot as a style reference. The second pass added the arrow to the image.

> Create ONE new standalone game UI asset, an ornate glossy round analog PRESSURE GAUGE DIAL WITH NO NEEDLE, on a transparent background. Reference screenshot is only for the rendering style of its glossy arcade game and rich colors. The dial replaces the little flat speedometer to the left of the word PUMP. Generate ONLY the dial asset. Square image, one perfect circle, straight-on orthographic view, perfectly centered, fills 94% of the square, unobstructed. A chunky shiny polished gold bezel with a narrow deep purple outer outline, warm amber shadows at bottom and a shining white glint near upper left. Deep midnight indigo face under domed reflective glass. ONE big bold arc of ONLY 9 fat, slightly separated luminous rectangular wedge segments following the circumference from 7:30 clockwise to 4:30, like an arcade tachometer. Color sequence: electric cyan on left, pale cyan-white near top, then golden yellow at 1 o'clock and hot orange-red redline on right. Thick high-contrast bright segments that read clearly at 48px. Leave the dark center EMPTY for a moving needle that will be added in code. The only marks on the face are the 9 chunky glowing sectors along its outer arc. NO needle, NO pointer, NO central hub, NO letters or numbers, NO small ticks. Perfectly round, no external attachments, no pipe, no external shadow or glow, no other artwork, no button, no frame outside of the circular golden rim, no background. High-end stylized rendered 3D casual slot game art, punchy colors, beautifully sculpted bevels.

> Finish this game icon by painting a bold 3D arrow-shaped gauge needle into the pressure dial. Make the ARROW the star. A single very thick luminous vermilion red enamel pointer with a crisp ivory-white beveled edge and deep purple cast shadow, extending from a large round shiny gold central pivot hub diagonally UP and RIGHT towards 2 o'clock. An unmistakable arrow with a broad chunky triangular spearhead pointing at the HIGH red zone of the scale. Tail extends a little past the hub in the opposite direction. Change the last THREE segments on the right to bright fiery scarlet red so the arrow points at red. Keep the electric cyan and yellow segments. Give the pointer, hub and dial exquisite highlights, dark rim shadows and a cohesive glossy 3D arcade power-up finish. Preserve the perfect circular gold bezel with sparkle and violet glass and the transparent background outside it. Square, front-on, entire round gauge fits inside canvas with narrow margin. No words, no numbers, no text, no decorations outside the dial. Must be instantly legible at 48px.

### cabinet/pump-locked.webp

The built-in ImageGen tool generated the free-spin gauge from the active Pump screenshot.

> Make a single transparent game HUD sprite for the disabled state of the pictured Pump gauge. Use the screenshot as a style and shape reference. Isolate only the segmented 240-degree speedometer arc with a gap at the bottom, facing straight forward. Make it powered off in desaturated slate blue and steel gray, with subtle cool beveled highlights and dark navy inset glass. Replace the bright needle with a bold centered closed silver padlock with a keyhole, legible at 40 pixels. No text, numbers, surrounding UI, frame, background, or other objects. Compact clean arcade artwork, crisp edges, restrained soft blue rim. Center the complete icon in a square with minimal transparent padding.

### reel-prizes-3.png

> Create a square 1:1 video game UI sprite atlas, exactly 3 columns by 3 rows. 9 separate small icons. STRICT GRID, centers at 16.67%, 50%, 83.33% of canvas in both directions. Each object fits comfortably in its own cell with 14% clear padding all sides. Genuine transparent background. No text, letters, labels, numbers, lines, shadows, grid, frames or tiles. Glossy 3D handpainted colorful tropical slot machine upgrades, gold trim, crisp deep purple silhouette outlines, candy enamel, vibrant glossy highlights, arcade treasure icons, small and readable at 36 pixels. Each icon independent, same size. Top row: a wooden crate of tropical fruit, an upright golden hand with a sparkle, an enchanting tree covered in fruit. Middle row: a two-tier fountain of pink juice, a golden jackpot trophy with a star, a luminous infinity loop of emerald glass. Bottom row: a shiny brass pressure valve with red handle, two spiraling fruit-colored comets colliding, an elaborate gold crown studded with blueberry gems.
