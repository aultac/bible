# Tabernacle materials and colors

Materials reference for the Three.js Tabernacle and priestly garments. Base text: ESV; unqualified verse references are to Exodus. Hebrew forms were checked against the Masoretic text on [Sefaria, Exodus 25](https://www.sefaria.org/api/texts/Exodus.25?context=0&commentary=0), [Exodus 26](https://www.sefaria.org/api/texts/Exodus.26?context=0&commentary=0) and [Exodus 28](https://www.sefaria.org/api/texts/Exodus.28.17-20?context=0&commentary=0).

**Labels.** [T] = stated in the biblical text. [I] = strong inference. [R] = scholarly or traditional reconstruction, source named. **[A]** = art-direction value chosen for this project. All PBR numbers and hex colors are [A] starting values unless a source is given. The biblical text gives no modern color codes, thread counts, overlay thicknesses or surface-finish measurements. Scale: common cubit 18 in / 45.72 cm; optional royal cubit 20.6 in / 52.324 cm.

## General rendering guidance [A]

- Show the objects as **newly made and carefully finished**. Israel is instructed to make these things, and the priestly garments are "for glory and for beauty" [T 28:2]. Use subtle handmade variation; avoid antique dirt, heavy corrosion, fraying and torn cloth by default.
- Use MeshStandardMaterial or [MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html). Set metals to metalness 1 and nonmetals to 0; use intermediate values only across texture transitions if needed. For metals, base color defines the tint of reflected light, so a good environment map is essential.
- MeshPhysicalMaterial offers sheen for cloth. Where "subsurface" or translucency is suggested below, approximate it with sheen, a little transmission, or a custom back-light term; standard Three.js materials do not provide general subsurface scattering.
- Keep weave at real-world scale and fade fine detail with mipmaps and anisotropic filtering to prevent shimmering. Use double-sided cloth or actual thin geometry for curtains.
- Reference metal colors below come from Google's [Filament material properties](https://google.github.io/filament/notes/material_properties.html). Those are idealized reflective colors.

## Quick reference [A]

| Material | Base color range | Roughness | Metalness | Sheen / other |
|---|---|---|---|---|
| Acacia wood | #CDB58C sapwood; #A9784F–#7A4A30 heartwood | 0.50–0.72 | 0 | none |
| Gold overlay | #FFDC9D–#F2CF86 | 0.25–0.40 | 1 | none |
| Pure / hammered gold | #FFDC9D–#F5D491 | 0.16–0.28, varying with hammer marks | 1 | none |
| Bronze | #D9A477–#C68B5E | 0.30–0.48 | 1 | none |
| Copper alternative | #FBD8B8–#E8B08E | 0.25–0.42 | 1 | none |
| Silver | #FAF9F5–#DEDDD6 | 0.22–0.38 | 1 | none |
| Fine twined linen | #E8DFC8–#D8CCB0 | 0.72–0.88 | 0 | sheen 0.35–0.55; slight backlight |
| Blue, tekhelet | #1F3F78–#234E9A | 0.75–0.90 | 0 | sheen 0.4–0.6 |
| Purple, argaman | #5E2346–#71305C | 0.75–0.90 | 0 | sheen 0.4–0.6 |
| Scarlet, tola'at shani | #A62B2B–#B83A32 | 0.75–0.90 | 0 | sheen 0.4–0.6 |
| Goat hair | #24211E–#3E3026 | 0.85–1.0 | 0 | sheen 0.3–0.5 |
| Red rams' skins | #8E2F24–#A5402E | 0.48–0.68 | 0 | low sheen 0.1 |
| Tachash | #8C806F–#A39680 | 0.55–0.72 | 0 | low sheen 0.1 |
| Stones | see section 14 | 0.08–0.30 | 0 | clearcoat 0.3–1.0 |

## 1. Acacia wood

**Hebrew:** עֲצֵי שִׁטִּים (*atsei shittim*), "wood of the acacia"; singular שִׁטָּה (*shittah*). KJV uses "shittim wood".

- **Text:** Acacia wood is among the contributed materials [T 25:5]. It is used for the ark [T 25:10], the table [T 25:23], the carrying poles [T 25:13, 25:28, 27:6, 30:5], the frames and bars [T 26:15, 26:26–28], pillars [T 26:32, 26:37], the bronze altar [T 27:1] and the incense altar [T 30:1].
- **Species [R]:** The biblical text does not specify a species. BDB identifies *shittah* as acacia and mentions proposals including acacia Nilotica and acacia seyal ([BDB via Bible Hub](https://www.biblehub.com/hebrew/7848.htm)). *Acacia tortilis* and its subspecies *raddiana* (*Vachellia tortilis* in current nomenclature) are plausible South Sinai candidates (see the scene brief). A Purdue-hosted entry notes that no one can be certain which acacia is meant ([Duke, Acacia seyal](https://hort.purdue.edu/newcrop/duke_energy/Acacia_seyal.html)).
- **Appearance [R]:** PFAF describes *Vachellia tortilis* sapwood and heartwood as white and lustrous, with the heartwood aging to reddish-brown and distinct growth rings marked by brown lines ([PFAF](https://pfaf.org/user/Plant.aspx?LatinName=Vachellia+tortilis)). Other sources disagree on how hard or strong the wood is; the species used visually is itself uncertain.
- **Rendering [A]:** Freshly cut wood: pale cream-tan #D2BC94 to light golden brown #B89568. Slightly aged heartwood: #A9784F to #7A4A30, with darker fine lines #5E3B29. Run the grain along the length of each frame, bar and pole; use mostly straight to mildly wavy or interlocked grain, with occasional small knots. Smoothed, hand-worked surface; end grain visible only on exposed ends. Roughness 0.50–0.72, metalness 0, no subsurface, shallow longitudinal normal detail.
- **Uncertainty:** Most acacia in the finished Tabernacle is covered by gold or bronze [T 25:11, 26:29, 27:2, 30:3]. Show bare wood while the wooden item is first revealed, then cover it when the overlay is read. Do not leave exposed wood on a finished overlaid object unless a cutaway is clearly labeled. The core material of the court pillars is not explicitly stated in 27:10–17.

## 2. Gold: overlay and pure or hammered gold

**Hebrew:** זָהָב (*zahav*), gold; זָהָב טָהוֹר (*zahav tahor*), pure gold; וְצִפִּיתָ (*vetsippita*), "and you shall overlay"; מִקְשָׁה (*miqshah*), hammered work [Masoretic text, 25:3, 25:11, 25:18].

- **Overlay:** The ark is overlaid inside and outside with pure gold [T 25:11]. Also overlaid: the table [T 25:24], poles [T 25:13, 25:28, 30:5], frames and bars [T 26:29], pillars [T 26:32, 26:37], and the incense altar [T 30:3].
- **Other gold:** The mercy seat is pure gold; its two cherubim are hammered gold, one piece with it [T 25:17–19]. The lampstand is one piece of hammered pure gold [T 25:31, 25:36]. The ark's rings are cast gold [T 25:12]. The priestly cloth includes threads cut from hammered gold leaf [T 39:3].
- **Inference:** Overlay and solid gold should look like the same metal, because the ark's overlay is itself specified as pure gold [I, 25:11]. Differentiate them by subtle surface character, not by making overlay a duller or different color.
- **Comparison [R]:** Ancient Egyptian craftsmen applied gold sheet and foil to wood mechanically or with adhesive ([article on gold technology in ancient Egypt](https://discoveringegypt.com/wp-content/uploads/2017/09/Gold-technology-in-ancient-Egypt.pdf)). The thickness and attachment method of the Tabernacle overlay are not stated.
- **Rendering [A]:** Filament gives gold as **#FFDC9D**. Use that to a slightly deeper yellow-gold around #F2CF86. Keep the hue yellow: red and green channels high, blue distinctly lower. Avoid orange (#E89A3C) and brass-green tones. Vary color by only a few percent across a surface, and put most variation into roughness.
  - Overlay: roughness 0.25–0.40; very shallow undulations; optionally extremely fine, discreet sheet joins. Do not invent decorative seams as prominent features.
  - Hammered gold: roughness 0.16–0.28 on polished high areas, up to about 0.32 in shallow facets; use a very subtle normal map of broad, irregular hammer facets, not a dented or crumpled look.
  - Cast rings and chains: smooth, polished, roughness around 0.20–0.30.
  - Gold threads: small metallic flecks or fine metallic stripes following the weave; at a distance, a slightly rough metallic thread prevents sparkle noise.
  - All gold: metalness 1, sheen 0, no subsurface. No tarnish by default; gold does not develop the patina of copper or silver. Check under warm interior light so it does not turn orange.

## 3. Bronze

**Hebrew:** נְחֹשֶׁת (*nechoshet*).

- **Text:** Bronze is contributed [T 25:3]. The outer altar and its poles are overlaid with bronze [T 27:2, 27:6]; its utensils and grating are bronze [T 27:3–4]. Also bronze: the 50 clasps of the goat-hair tent [T 26:11], the five cast bases of the entrance screen [T 26:37], court bases and pegs [T 27:10–19], and the washing basin and its stand [T 30:18]. The basin was later described as made from bronze mirrors [T 38:8].
- **Meaning [R]:** BDB defines *nechoshet* as "copper, bronze" ([BDB 5178](https://biblehub.com/bdb/5178.htm)). The Revised JPS on Sefaria translates 25:3 as "copper". The Hebrew does not distinguish copper from a copper-tin alloy here, and no alloy ratio is given.
- **Recommendation [A]:** Default to a fresh copper-tin bronze, following the ESV word "bronze", and offer a copper variant labeled as possible. The visual choice should not be presented as a determination of alloy.
- **Rendering [A]:** Bronze #D9A477–#C68B5E, between the gold and copper colors; copper reference #FBD8B8 (Filament). Metalness 1, roughness 0.30–0.48 for overlay and cast bases, around 0.20–0.30 for a polished basin. Slight casting unevenness and fine hand-finishing marks.
- **Patina:** Copper surfaces first darken toward brown and may eventually develop green corrosion products ([The chemistry of copper patination](https://www.sciencedirect.com/science/article/abs/pii/S0010938X98000936)). For new objects, use **no green patina** [A]. In an optional later-use state, add only brownish darkening and soot inside the altar and on fire pans, since the altar received ashes [T 27:3]. Keep that separate from the initial reveal.

## 4. Silver

**Hebrew:** כֶּסֶף (*kesef*); אַדְנֵי־כֶסֶף (*adnei-kesef*), bases of silver [Masoretic text, 26:19].

- **Text:** Forty silver bases under the twenty southern frames and forty under the northern frames [T 26:19–21]; sixteen under the rear frames [T 26:25]; four under the veil pillars [T 26:32]. Total 100 [I]. Hooks and fillets of the court pillars are silver [T 27:10–11, 27:17].
- **Later detail:** The silver bases were cast, one talent of silver per base [T 38:27]. The ESV footnote on 25:39 gives a talent as about 75 pounds or 34 kilograms. The text does not give the bases' shape or dimensions.
- **Rendering [A]:** Near-neutral white silver, #FAF9F5 (Filament) to #DEDDD6. Metalness 1, roughness 0.22–0.38; cast bases slightly less mirror-like than the smaller hooks. Subtle casting texture and tiny surface irregularities; no filigree or ornament not mentioned in the text. No black tarnish by default. Keep silver clearly cooler and whiter than gold. A little contact shading where bases meet the ground is enough.

## 5. Fine twined linen

**Hebrew:** שֵׁשׁ מָשְׁזָר (*shesh moshzar*), fine linen, twisted/plied [Masoretic text, 26:1].

- **Text:** Used for the ten inner curtains [T 26:1], the veil [T 26:31], the entrance screen [T 26:36], court hangings [T 27:9, 27:18], the court gate [T 27:16], and the ephod and breastpiece [T 28:6, 28:15]. The coat is woven of fine linen, and the turban is fine linen [T 28:39]. Note that the Hebrew of the supply list in 25:4 has only שֵׁשׁ (*shesh*), although the ESV reads "fine twined linen" there; the full phrase appears in 26:1.
- **Twining [R]:** *Moshzar* refers to threads twisted together from several strands ([BiblicalTraining, Twined Linen](https://www.biblicaltraining.org/library/twined-linen)). The biblical text does not state the number of strands. The Talmud gives traditional strand counts, differing by object ([Yoma 71b](https://www.sefaria.org/Yoma.71b)); treat those as [R].
- **Egyptian comparison [R]:** UCL's Petrie Museum textile pages illustrate Egyptian linen in plain (tabby) weave: about 24 × 15 threads per cm for a typical warp-faced First Dynasty garment, and about 38 × 35 per cm for an exceptionally fine royal linen ([UCL Digital Egypt, linen](https://www.ucl.ac.uk/museums-static/digitalegypt/textil/wovenlinen.htm)). UCL also describes Egyptian flax strips spliced and plied into yarn ([UCL, technology and tools](https://www.ucl.ac.uk/museums-static/digitalegypt/textil/tools.html)). Natural flax linen was commonly left off-white or bleached ([BiblicalTraining, Dye](https://www.biblicaltraining.org/library/dye)). These are comparative examples, not measurements of the Tabernacle.
- **Rendering [A]:** Warm off-white #E8DFC8–#D8CCB0, or a lighter bleached #EEE7D6; avoid pure #FFFFFF. Plain weave, default about 24 warp × 16–20 weft threads per cm (roughly 0.4–0.6 mm per thread), with finer variants for priestly garments. In close-up, each thread shows two or more fine plies twisted together. Roughness 0.72–0.88, metalness 0, sheen 0.35–0.55 with a warm white sheen color. Allow a little light through linen when backlit, especially court hangings. Shallow, regular normal map; soft folds and neat hems. No stains or fraying.

## 6. Blue: tekhelet

**Hebrew:** תְּכֵלֶת (*tekhelet*).

- **Text:** Blue yarn is contributed with purple and scarlet [T 25:4]. It appears in the curtains, veil and screens [T 26:1, 26:31, 26:36, 27:16], the fifty pairs of loops [T 26:4–5], priestly garments [T 28:5–6, 28:15, 28:33], the lace binding the breastpiece [T 28:28] and the cord for the gold plate [T 28:37]. The robe of the ephod is **all of blue** [T 28:31].
- **Dye research [R]:** *Hexaplex trunculus* (formerly *Murex trunculus*) can produce violet, purple or blue shades. [Ptil Tekhelet](https://www.tekhelet.com/he/tekhelet/introduction-to-tekhelet/) describes Otto Elsner's observation that exposing the dye to sunlight at a certain stage yields a brilliant blue, whereas cloudy conditions tend toward purple. See also Baruch and Judy Taubes Sterman's overview, [The Great Tekhelet Debate—Blue or Purple?](https://www.tekhelet.com/pdf/BAR-Tekhelet.pdf), which cites Maimonides' description of tekhelet as the color of the clear sky.
- **Debate [R]:** Irving Ziderman argues that tekhelet was a violet-blue "hyacinth" purple, distinct from reddish Tyrian purple ([IUPAC 2013 slides](https://thelibrary.tekhelet.com/uploads/IUPAC2013istanbul3.pdf)). The Septuagint translates tekhelet with hyacinth terminology ([TheTorah.com](https://www.thetorah.com/article/what-was-the-tachash-covering-the-tabernacle)). Exodus does not name the source of any of the three dyes.
- **Rendering [A]:** Default to a deep, rich blue, #1F3F78–#234E9A, consistent with the ESV "blue". Make violet-blue #343C88–#45408C an optional variant. Keep blue visibly distinct from purple in either case. Dye shading should vary slightly along the yarn. Roughness 0.75–0.90, metalness 0, sheen 0.4–0.6.
- **Fiber [R]:** Many interpreters take the three colored yarns to be wool, because ancient dyes generally took poorly to linen ([BiblicalTraining, Dye](https://www.biblicaltraining.org/library/dye)). Exodus 26:1 lists the colors alongside fine linen without naming the colored fiber [T]. Render the colored yarns as slightly softer, fuzzier wool, or use the same weave for all; either is acceptable if the uncertainty is noted.

## 7. Purple: argaman

**Hebrew:** אַרְגָּמָן (*argaman*).

- **Text:** Purple yarn is combined with blue, scarlet and fine linen [T 25:4; 26:1, 26:31, 26:36; 27:16; 28:6, 28:8, 28:15]. The robe's pomegranates use blue, purple and scarlet [T 28:33].
- **Dye [R]:** Ziderman associates argaman with Tyrian purple, a reddish purple made from *Bolinus brandaris*, often mixed with *Stramonita haemastoma*; *Hexaplex trunculus* tends to give bluer purples ([IUPAC 2013](https://thelibrary.tekhelet.com/uploads/IUPAC2013istanbul3.pdf)). Archaeological wool dyed with murex purple was found at Timna, dated to the late 11th–early 10th centuries BCE; this is later than the Exodus setting and serves only as a regional comparison ([Sukenik et al., PLOS ONE 2021](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0245897)).
- **Rendering [A]:** Deep reddish purple #5E2346–#71305C. Avoid neon violet or bright magenta. Same cloth parameters as blue. Keep it dark enough to read as rich dye but light enough that folds remain visible inside the Tabernacle.

## 8. Scarlet: tola'at shani

**Hebrew:** תּוֹלַעַת שָׁנִי (*tola'at shani*); literally, the worm/grub of scarlet [Masoretic text, 25:4].

- **Text:** Scarlet yarn appears with the other colors throughout [T 25:4; 26:1, 26:31, 26:36; 27:16; 28:5–8, 28:15, 28:33].
- **Dye [R]:** The usual identification is kermes, a red dye from scale insects living on oaks. Zohar Amar identifies it with *Kermes echinatus* ([Toraland](https://www.toraland.org.il/en/beit-midrash/articles/place-and-parasha/shemot/parashat-pekudei-the-biblical-scarlet-worm-tolaat-hashani/); [study abstract, The Scarlet Dye of the Holy Land](https://www.researchgate.net/publication/240297565_The_Scarlet_Dye_of_the_Holy_Land)). Kermes dye has been identified archaeologically in textiles from the Cave of Skulls, Israel ([Journal of Archaeological Science: Reports](https://www.sciencedirect.com/science/article/pii/S2352409X24003018)). The shade varies with dyeing and mordanting, from crimson to brighter red.
- **Rendering [A]:** Natural crimson-scarlet #A62B2B–#B83A32. Keep it brighter and redder than the purple, and distinct from the darker red of the ram skins. Avoid fluorescent orange-red. Same cloth parameters as blue.

## 9. Cherubim "skillfully worked" into the curtains

**Hebrew:** כְּרֻבִים מַעֲשֵׂה חֹשֵׁב (*keruvim ma'aseh choshev*), cherubim, the work of a skilled designer [Masoretic text, 26:1]. The entrance screen uses a different phrase, מַעֲשֵׂה רֹקֵם (*ma'aseh rokem*), which ESV renders "embroidered with needlework" [T 26:36; Masoretic text].

- **Text:** The ten inner curtains and the veil have cherubim skillfully worked into them [T 26:1, 26:31; also 36:8]. The term for skilled work also describes the ephod [T 28:6]. No cherubim are mentioned for the entrance screen [T 26:36] or the court gate [T 27:16].
- **Technique [R]:** The Talmud records more than one view. Rabbi Elazar describes embroidery over a marked design; Rabbi Nehemiah distinguishes needlework from woven designer work, the latter producing two different faces (Yoma 72b; [text](https://intertextual.bible/read/yoma/146)). Rashi on 26:1 says the cherubim were formed during weaving, not added afterward by embroidery ([Rashi](https://www.sefaria.org/Rashi_on_Exodus.26.1.3)). Keil and Delitzsch likewise take *ma'aseh choshev* as artistic weaving ([Keil and Delitzsch](https://en.wikisource.org/wiki/Page:Keil_and_Delitzsch,Biblical_commentary_the_old_testament_the_pentateuch,_trad_James_Martin,_volume_1,_1885.djvu/693)).
- **Inference:** Because 26:1 and 26:36 use different Hebrew terms, and the ESV reserves "embroidered with needlework" for 26:36, the two techniques should remain visually distinguishable [I].
- **Rendering [A]:** Default to motifs integrated into the weave, flat and flush with the cloth, using the same weave normal map across motif and background. For the embroidered entrance screen and gate, use a colored design with slightly raised stitches; do not add cherubim there as though the text required them. An optional embroidered version of the inner curtains can represent the other view.
- **Uncertainties:** Exodus 26 gives neither the number, size, spacing nor arrangement of the curtain cherubim, nor their appearance. The mercy-seat cherubim have faces and spread wings [T 25:18–20], but that description does not specify the textile motifs. The text also does not say whether the cloth had an off-white linen ground with colored motifs, or another distribution of colors. Keil and Delitzsch describe the colored yarn worked into white linen ([Keil and Delitzsch via SermonIndex](https://sermonindex.net/commentary/keildelitzsch/EXO/26/)). A default of an off-white ground with evenly repeated, modest winged figures is reasonable but must be labeled [R]/[A].
- Each inner curtain is 28 × 4 cubits [T 26:2]: 12.80 × 1.83 m, or 14.65 × 2.09 m with the royal cubit. Scale motifs consistently in real-world units.

## 10. Goat-hair curtains

**Hebrew:** עִזִּים (*izzim*), goats; יְרִיעֹת עִזִּים (*yeri'ot izzim*), curtains of goats' hair [Masoretic text, 25:4, 26:7].

- **Text:** Goats' hair is a contributed material [T 25:4], and women spun it [T 35:26]. Eleven curtains of goats' hair form a tent over the Tabernacle [T 26:7]. Each is 30 × 4 cubits [T 26:8] (13.72 × 1.83 m; royal 15.70 × 2.09 m). They are joined with bronze clasps [T 26:11].
- **Color [R]:** Exodus does **not** state the color. Dark goat hair is inferred by analogy with traditional Bedouin tents, whose woven coverings are commonly black or very dark brown ([Smithsonian Learning Lab, Bedouin tent notes](https://learninglab.si.edu/resources/view/120751); see also [BME Habitatio](https://habitatio.epitesz.bme.hu/en/portfolio/bedouin-black-tent/)). Song of Solomon 1:5 compares darkness with the tents of Kedar [T Song 1:5], but does not say those tents were goat hair.
- **Rendering [A]:** Near-black brown #24211E to dark brown #3E3026, with individual hairs catching light in lighter brown. Use a coarser weave than the linen, roughly 4–8 threads per cm, with irregular thick yarns and a fuzzy halo of stray fibers along edges. Roughness 0.85–1.0, metalness 0, sheen 0.3–0.5 in muted brown. Heavier, broader folds than linen. Keep enough detail that the cloth does not render as a flat black hole. An optional lighter natural-brown variant would convey that the color is uncertain.

## 11. Rams' skins dyed red

**Hebrew:** עֹרֹת אֵילִם מְאׇדָּמִים (*orot elim me'oddamim*), skins of rams made red [Masoretic text, 25:5, 26:14].

- **Text:** Contributed materials [T 25:5]. A covering of these skins is made for the tent [T 26:14]. The ESV main text says **"tanned rams' skins"**, with the footnote on 26:14: **"Or of rams' skins dyed red."**
- **Meaning [R]:** The Hebrew word *me'oddamim* comes from the root meaning "to be red" ([adam, H119](https://biblemaximum.com/lexicon/H119)). Rashi explains that the skins were dyed red after tanning ([Rashi on Exodus 25:5](https://www.sefaria.org/Rashi_on_Exodus.25.5.2)). KJV has "rams' skins dyed red". Following the more literal Hebrew, render the skins **red**, and note the ESV wording difference in the teaching notes.
- **Rendering [A]:** Deep red leather, #8E2F24–#A5402E, slightly darker and less vivid than the scarlet yarn. Fine leather pores, soft creases and gentle variation between individual hides. Join a number of irregular hides with neat seams; the size and number of hides are not stated. Render as dehaired leather by default [A]; the text does not explicitly say whether wool remained. Roughness 0.48–0.68, metalness 0, low sheen about 0.1, no subsurface. No dimensions are given for this covering [T 26:14].

## 12. Tachash covering

**Hebrew:** עֹרֹת תְּחָשִׁים (*orot techashim*), skins of *tachash* (singular תַּחַשׁ) [Masoretic text, 25:5, 26:14].

- **Text:** The covering of *tachash* skins goes **on top** [T 26:14; also Numbers 4:25]. ESV translates **"goatskins"** and footnotes 25:5: **"Uncertain; possibly dolphin skins, or dugong skins."** KJV: **"badgers' skins."** These skins are also used as transport coverings [T Numbers 4:6] and, in Ezekiel's imagery, for sandals [T Ezekiel 16:10].
- **Interpretations [R]:**
  - Dugong or sea cow: BDB considers it probably the dugong, comparing an Arabic word for dolphin ([BDB 8476](https://www.studybible.info/BDB/BDB9136)).
  - Dolphin: one of the possibilities in the ESV footnote; the Revised JPS uses "dolphin" and notes the uncertainty ([Sefaria](https://www.sefaria.org/Exodus.25.5)).
  - Color: the Septuagint renders the word as hyacinth-colored skins, and Josephus likewise refers to blue-dyed skins ([Norman Solomon, TheTorah.com](https://www.thetorah.com/article/what-was-the-tachash-covering-the-tabernacle)). The JPS footnote also mentions the possibility of a certain hue of dyed cowhide leather.
  - Other views: Rashi reports a tradition of a multicolored animal that existed only at that time ([Rashi](https://www.sefaria.org/Rashi_on_Exodus.25.5.2)). Stephanie Dalley (2000) proposed a connection with decorated or beaded leather, as summarized by Solomon.
- **Recommendation [A]:** Render a neutral, plain hide: muted grey-brown to taupe #8C806F–#A39680, matte to softly burnished, with fine, nondescript grain. Roughness 0.55–0.72, metalness 0, low sheen 0.1. Distinguish it from the red rams' skins by color and a slightly firmer, thicker appearance.
- Avoid distinctive dolphin or dugong texture, badger fur, long goat hair, bright blue dye and beads in the default model, because each would assert an uncertain identification. Label the item in teaching annotations as "Tachash covering (ESV: goatskins; identity uncertain)". Optional alternative materials can be offered. No dimensions are given [T 26:14].

## 13. Onyx / shoham

**Hebrew:** שֹׁהַם (*shoham*).

- **Text:** Onyx stones and other stones for setting are contributed for the ephod and breastpiece [T 25:7]. Two onyx stones are engraved with the names of the sons of Israel, six names on each, in birth order, like signet engravings [T 28:9–11]. They are enclosed in gold filigree settings and placed on the ephod's shoulder pieces [T 28:11–12]. The same Hebrew word occurs as the second stone of the fourth breastpiece row [T 28:20].
- **Uncertainty [R]:** The identity is disputed. Susan Meschel notes proposals including beryl and onyx, and ancient descriptions differ on its color ([Jewish Bible Quarterly](https://www.jewishbible.org/articles/gems-in-the-high-priests-breastplate/)). A Brill study discusses links made by HALOT and Klein to an Akkadian word for carnelian ([Identifying the Stones of Classical Hebrew](https://brill.com/display/book/9789004678002/BP000013.xml)). The Revised JPS translates the word as lapis lazuli ([Sefaria, Exodus 25](https://www.sefaria.org/Exodus.25)).
- **Rendering [A]:** Use the same stone appearance for both shoulder stones and the breastpiece onyx, since the Hebrew term is the same [I]. Default: polished dark onyx with restrained parallel bands, #2B2928 and #CFC5B2, or brown-and-cream sardonyx. Smooth, low cabochon or flat polished plaque; roughness 0.12–0.22, clearcoat 0.6–0.8. Engrave the names as shallow incisions. The shapes and sizes of the shoulder stones are not specified.
- The text calls the engraving like a signet [T 28:11, 28:21]. It does not specify the script form. Use legible Hebrew lettering and label the script style as a reconstruction [A].

## 14. Breastpiece stones

**Hebrew context:** four rows of stones [T 28:17–20], set in gold filigree [T 28:20], twelve stones in all, each engraved like a signet with a name for one of the twelve tribes [T 28:21]. The breastpiece is square and doubled, one span each way [T 28:16]: about 22.9 cm at the common cubit (a span is half a cubit), or 26.2 cm at the royal cubit.

The ESV footnote on 28:17 says: **"The identity of some of these stones is uncertain."** Even where an identification is widely accepted, it remains [R]. The comparison column below is from Susan V. Meschel, "The Gems in the High Priest's Breastplate," *Jewish Bible Quarterly* ([article](https://www.jewishbible.org/articles/gems-in-the-high-priests-breastplate/)); she presents her own identifications as uncertain.

| Row, verse | ESV name | Hebrew | Identification notes [R] | Suggested default rendering [A] |
|---|---|---|---|---|
| 1, 28:17 | sardius | אֹדֶם *odem* | Name implies a red mineral; Meschel favors carnelian | Red-orange carnelian #B5482E–#C9623A, slightly translucent |
| 1, 28:17 | topaz | פִּטְדָה *pitdah* | Meschel favors peridot; yellow, green and other stones have been proposed | Golden yellow #D8B04A, translucent to transparent |
| 1, 28:17 | carbuncle | בָּרֶקֶת *bareqet* | Greek smaragdus; Meschel favors green feldspar | Green #3F7D5A–#5C9A78, polished; note that modern English 'carbuncle' often suggests a red stone |
| 2, 28:18 | emerald | נֹפֶךְ *nophek* | Especially disputed: ancient sources describe red or green stones; Meschel suggests turquoise or malachite | Green #2E7A4E, slightly translucent |
| 2, 28:18 | sapphire | סַפִּיר *sappir* | Commonly identified with lapis lazuli, a deep blue stone with gold-colored flecks | Deep blue #21458F; optional fine gold flecks for lapis |
| 2, 28:18 | diamond | יָהֲלֹם *yahalom* | Very uncertain; Meschel doubts a modern diamond and suggests onyx | Pale, clear-to-milky stone #D9D6CC; avoid modern brilliant-cut diamond sparkle |
| 3, 28:19 | jacinth | לֶשֶׁם *leshem* | Uncertain; amber, jacinth/zircon and agate have been proposed | Amber-orange #C77A32, translucent |
| 3, 28:19 | agate | שְׁבוֹ *shevo* | Widely associated with agate; Meschel says ancient and modern authorities agree it belongs to the agate family | Banded grey-brown and cream #8C8172 / #D6CDBB |
| 3, 28:19 | amethyst | אַחְלָמָה *achlamah* | Widely associated with purple; purple fluorite is another possibility | Purple #7B4E96, translucent |
| 4, 28:20 | beryl | תַּרְשִׁישׁ *tarshish* | Disputed: topaz, chrysolite, aquamarine and beryl | Pale blue-green #7FB3AE, translucent |
| 4, 28:20 | onyx | שֹׁהַם *shoham* | Same term as the shoulder stones; uncertain (section 13) | Match the shoulder stones |
| 4, 28:20 | jasper | יָשְׁפֵה *yashpheh* | Generally jasper; Meschel also mentions nephrite or jadeite | Opaque brick red or red-brown #9A4B39, lightly mottled |

**Order:** List stones in the order the ESV reads them within each row. The text does not specify whether the viewer should see each row from left to right or right to left, nor which tribe's name goes on which breastpiece stone; Meschel's assignment of tribal names is traditional [R].

**Rendering [A]:** Use low, polished cabochons or slightly domed plaques with a flat enough area for engraved names. This is an art choice consistent with signet engraving; avoid modern multi-faceted jewelry cuts. Metalness 0, roughness 0.08–0.30, clearcoat 0.3–1.0. Use partial transmission only for the translucent stones, and keep opaque stones such as lapis and jasper non-transmissive. Settings are gold filigree [T 28:20]; the exact filigree pattern is not described. If the UI shows stone names, use the ESV names and add the uncertainty note.

## Open uncertainties for the teaching team

- The exact acacia species, and whether *nechoshet* here means copper or tin bronze.
- The exact shades and dye sources; blue versus violet-blue tekhelet is the main color debate.
- Whether the colored yarns were wool.
- Woven versus embroidered cherubim, and the appearance and arrangement of those cherubim.
- The color of the goat-hair curtains.
- The identity and color of *tachash*.
- The identity of several of the breastpiece stones and of *shoham*.
