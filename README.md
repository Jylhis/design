DESIGN(7) - Miscellaneous Information Manual

# NAME

**design** - the Jylhis design system: tokens, rules and the targets made from them

# DESCRIPTION

This repository is one design system for sites, tools, terminals, editors and the desktop.
It has one theme,
**Jylhis**,
with two modes:
**Paper**
(light, ink on warm paper) and
**Amber**
(dark, amber on black, paper-white text).
The mode ids are
'`light`'
and
'`dark`'
in every file, attribute and tool.
Paper and Amber are display names only.
Every surface ships both modes.
Desktop, terminal and editor themes have one file per mode.
Print is always Paper.

On the web, a page follows '`prefers-color-scheme`'
until '`data-mode="light|dark"`'
on '`<html>`'
fixes the mode.
A toggle writes that attribute.
On another element, the attribute sets the mode for that subtree.
A scope takes its own ink and ground
('`color`'
and
'`background-color`'
in
'`:where([data-mode])`',
so any rule overrides them)
,
its own '`--focus-ring`'
and its own '`caret-color`'.
The scope rule is in the cascade layer '`ds.base`',
which *tokens.css*
declares first, so it is the lowest layer.
Unlayered rules and utility classes in a later layer override it.
Import the design sheets before a framework that declares its own layers, such as Tailwind.
Each mode sets '`color-scheme`'
for native controls and scrollbars.

The look is warm paper with one signal.
Paper has a warm paper ground and near-black ink.
Amber has a black ground, an amber frame (labels and rules) and paper-white text.
The
**primary**
signal marks the single most important thing on a page: SBB red in Paper, an amber fill in Amber.
In Amber the signal is a fill and amber lines are frame.
Headlines are Jost, text is Fira Sans, data is IBM Plex Mono and reading pages are Newsreader.
All four are self-hosted.
Corners are 2px.
A control that you press has a hybrid bevel.
A page has at most one halftone area.
Links are blue in both modes.
Density can be compact, default or comfortable.
This page is the contract.
The Design System artifact shows it as specimens
(see *Changing a token*).
The reasoning behind the rules is in
design-philosophy(7).
The translation to the desktop is in
design-desktop(7).

## Values

Five values decide a conflict.
They rank in this order.

1.	One source.
	Every value lives in
	*tokens/*
	and nowhere else.
2.	Measured accessibility.
	A role below its contrast floor does not ship.
3.	Grayscale first.
	Every distinction survives desaturation.
4.	Both modes.
	Nothing ships in one mode only.
5.	Small surface.
	Add a token only when no token covers the use.

## Sources

The tokens are DTCG 2025.10 files in *tokens/*.
*jylhis.resolver.json*
names one set, *base.tokens.json*
(type styles, spacing, radius, border widths, layout, texture, density, motion, z-index,
foreground pairs), and one modifier,
'`theme`',
with four contexts:
'`light, dark, light-contrast`'
and
'`dark-contrast`'.
A contrast context lists its mode file and then a sparse override,
*light-contrast.tokens.json*
or
*dark-contrast.tokens.json*.
'`resolutionOrder`'
reads the set first and the modifier second.

Each mode file starts with the
'`palette`'
group, the primitives: the inks of that mode, named by hue family and OKLCH lightness, for example
'`palette.warm-24`'.
A primitive names an ink and never a role.
Every colour role, chart colour and ANSI slot is a DTCG alias of a primitive or of another role.
'`scrim`'
is the one exception: a translucent literal that the primitive checks skip.
The mode files also hold the syntax, status and chart colours, the ANSI slots, the float shadow
and the halftone ink.
The Paper file carries the role descriptions.
Each mode file carries the contrast claims of its own roles.
Other data is under '`$extensions["com.jylhis"]`'.
The token files are written in the '`JSON.stringify`'
form, two-space indent and a final newline, so write
'`1`'
and not
'`1.0`';
*scripts/validate-tokens.mjs*
fails on any other form.

*scripts/generate.mjs*
reads the sources through *scripts/lib/tokens.mjs*
and writes *tokens.css*, *density.css*, *tokens-data.js*
and the platform files.
It also rewrites the blocks between
'`.\" BEGIN GENERATED`'
and
'`.\" END GENERATED`'
markers in the manual pages: the aliases, the type, space and z
scales, the icon list, the ANSI table and mapping, and the base16 mapping.
Never edit between the markers; run
'`just generate`'.
Generated files are not committed, except the manual pages that hold generated blocks
(*design.7* and *design-terminal.7*),
*fonts.css*,
*platforms/charm/jylhis/palette.go*,
the shadcn sheet, the GTK sheets and their template
*platforms/gtk/jylhis.css.in*,
the Plymouth themes,
*platforms/quickshell/Tokens.qml*
and
*qmldir*,
*platforms/mako/config*
and
*platforms/waybar/style.css*,
which consumers fetch from git.
*scripts/validate.mjs*
checks them against fresh output.
The version is in both *package.json* and *project.nix*;
*scripts/validate.mjs*
fails when they differ.

The stable public surface is the CSS variables, the data attributes
('`data-mode, data-contrast, data-density`'),
the '`data-autofocus`'
marker that
'`Popover`'
reads, the
'`.ds-*`'
classes, the
'`Jylhis.*`'
global (the runtime '`mode, contrast`'
and
'`density`',
and every export of
*components/**
that *scripts/make-bundle.mjs*
copies onto it), the package exports in
*package.json*
and the Nix interface in
*nix/exports.nix*.
A removal or rename there is a breaking change.

## Aliases and ownership

A token value can be a DTCG alias, for example '`{color.text}`'.
The resolver in
*scripts/lib/resolve.mjs*
and in *nix/palette.nix*
follows chains and rejects cycles.

One hex has one primitive per context.
A role holds no hex.
A role that is an ink aliases its primitive, and a role that means the same colour as another role
aliases that role.
Two primitives in use in one context never hold one hex, and two that sit closer than OKLab 0.04 are
a defect.
The steps of a ramp (the grounds and the body inks) are the exception: they need 0.012 and a
lightness step of at least 0.01.
A primitive names its ramp in
'`$extensions["com.jylhis"].ramp`'.
This rule keeps the roles linked: a change to the primitive moves every alias.

Roles that alias another role in one mode or both.
The target is a role, or a primitive when it is a palette name:

	**Role**                **Paper**           **Amber**  
	'`on-primary`'          '`palette.gray-100`' '`bg`'  
	'`link-underline-hover`' '`label`'           '`primary-hi`'  
	'`focus-ring`'          '`palette.warm-24`' '`status-warn`'  
	'`accent`'              '`link`'            '`link`'  
	'`accent-hover`'        '`text-heading`'    '`text-heading`'  
	'`accent-subtle`'       '`selection-bg`'    '`selection-bg`'  
	'`cursor`'              '`primary`'         '`primary`'  
	'`border`'              '`text-faint`'      '`text-faint`'  
	'`border-strong`'       '`text-muted`'      '`palette.warm-60`'  
	'`bevel-face`'          '`palette.warm-92`' '`surface`'  
	'`bevel-hi`'            '`surface-raised`'  '`border`'  
	'`bevel-lo`'            '`border`'          '`palette.gray-0`'  
	'`destructive`'         '`palette.warm-24`' '`status-err`'  
	'`destructive-face`'    '`destructive`'     '`bevel-face`'  
	'`syn-comment`'         '`text-muted`'      '`text-muted`'  
	'`chart-ink`'           '`text`'            '`text`'

An ANSI slot follows the same rule: it aliases a role or a primitive.
design-terminal(7)
lists the slots.
Do not copy a hex from one role to another.
Write an alias.
*scripts/validate-tokens.mjs*
fails on a broken alias, a role that does not end at a primitive and a duplicate or near-duplicate
primitive.

## Constraints

Breaking 1 to 7 is a defect.
Breaking 8 to 12 is drift to catch in review.

1.	A role below its measured contrast floor does not ship: body text AAA, meta AA, both modes.

2.	Every distinction survives desaturation.
	No meaning rests on hue alone.

3.	Status and destructive signals always carry a glyph and a word.

4.	Every fill that carries text declares its foreground,
	`--color-`*role*`-foreground`.

5.	Nothing ships in one mode only.

6.	No value outside the tokens: no hex literal, no ad-hoc size or ratio.

7.	Interactive is '`link`',
	irreversible is '`destructive`'
	and the one signal is
	'`primary`'.
	No role takes another role's meaning.

8.	Touch targets are 40px at the default density and 44px on a coarse pointer.
	They are never below 32px.
	Adjacent pressable controls keep at least 4px between their boxes, and at least 8px on a coarse
	pointer.
	A joined group such as Segmented counts as one control.

9.	Elevation is tone and line first.
	Only objects that leave the flow take
	'`--shadow-float`'.

10.	Numeric, tabular or machine-shaped text uses the mono face.

11.	Corners, spacing and border widths come from their tokens.
	The reading measure is 65ch.

12.	Use no emoji, icon font, sprite, gradient, glass,
	'`backdrop-filter`',
	illustration or full-bleed hero.

## Colour roles

The palette is a lightness skeleton with hue on top.
Pick roles that differ in lightness.
Both modes follow the same split.
Paper has ochre labels and ink content, Amber has amber labels and paper-white content.
In Paper the signal is red.
In Amber the signal is a fill and amber lines are frame.

**Grounds**

	'`bg`'
	(page), '`bg-subtle`'
	(code, chips), '`surface`'
	(card or panel, with a hairline), '`surface-raised`'
	(modal, dropdown, framed panel).
	These four steps are the elevation system.

**Ink**

	'`text-heading`',
	'`text`'
	(body), '`text-muted`'
	(meta, captions, help, placeholders).
	'`text`'
	holds 7:1 and
	'`text-muted`'
	holds 4.5:1 on all four grounds.
	'`text-faint`'
	is decoration and disabled state only.
	It holds 3:1 on every ground.
	'`text`'
	is ink by day and paper-white by night.

**Label**

	'`label`'
	is the mono field name beside a value.
	Ochre by day, amber by night.

**Line**

	'`border`'
	is the 1px hairline, 3:1 on every ground.
	'`border-strong`'
	is a field edge or table head, one step darker, still 3:1.
	'`rule`'
	is the 2px ink line under the header, over tables and over the footer: ink by day, amber by night.

**Primary**

	'`primary`'
	(SBB red #eb0000 in Paper, amber #ffa028 in Amber) is the one signal.
	Use it for the one primary action on a page, the chevron of the mark and the
	'`rec`'
	dot.
	'`on-primary`'
	(emitted as
	'`--color-primary-foreground`')
	is the text on a primary fill and holds 4.5:1.
	'`primary-hi, primary-lo`'
	and
	'`primary-edge`'
	are the bevel faces of a primary control.
	'`primary`'
	holds 3:1 as a non-text colour.
	It is never text in Paper.
	In Amber,
	'`primary`'
	is an amber fill.
	'`label`'
	and
	'`rule`'
	are the same amber as frame, and
	'`text`'
	stays paper-white.

**Link**

	'`link`'
	is blue in both modes, with an underline of
	'`--border-focus`'
	(2px, 3px in more contrast) drawn without ink skipping.
	'`link-underline-hover`'
	turns the underline to
	'`label`'
	(ochre) in Paper and to lit amber
	('`primary-hi`')
	in Amber, never to the signal.
	Links are wayfinding and do not compete with the one signal.
	Underline marks a link, and emphasis uses weight 600 or italic.
	Inserted text and abbreviations are the only other underlines.

**Accent**

	'`accent, accent-hover`'
	and
	'`accent-subtle`'
	are aliases for the desktop, editor and terminal-library targets and the shadcn sheet.
	The shadcn sheet reads them as
	'`--primary`',
	'`--primary-hover`'
	and
	'`--accent`'.
	*tokens.css*
	has no
	'`--color-accent*`'
	variables since 7.0.
	On the web, use
	'`link`'
	for interaction,
	'`primary`'
	for the signal and
	'`text`'
	for ink.

**Selection**

	'`selection-bg`'
	is the ground of selected text and rows.
	Text on it holds 7:1 in both modes.
	'`cursor`'
	follows
	'`primary`'.

**Consequence**

	'`destructive`'
	is for irreversible actions only.
	It is not status red.
	Ink fill by day, so it never reads as the primary; red by night, where red means trouble.
	That red in Amber is deliberate: the signal is amber there, so red stays free for the consequence.
	'`destructive-face`'
	is the ground of the destructive key.
	It is the destructive ink in Paper.
	In Amber it is the plain key face and the label carries the red, so the primary stays the one
	loud fill.
	A reversible action runs at once and may offer undo, for example a
	'`Toast`'
	with an Undo action.
	Only an irreversible action asks first, in a
	'`Modal`'
	with a danger
	'`Button`'
	labelled by its verb and a Cancel beside it.
	The Modal names the object and says what is lost in one errno style sentence, for example
	'`E31: draft Notes is deleted and cannot be undone`',
	instead of asking whether the reader is sure.

**Status**

	'`status-err, status-warn, status-ok, status-info`'
	say what happened, and only that.
	Each holds 4.5:1 on
	'`bg`',
	'`bg-subtle`',
	'`surface`'
	and
	'`surface-raised`',
	and on its own 10% tint over
	'`surface`'
	and
	'`surface-raised`'
	(the Alert fill), in both modes.
	*scripts/validate-tokens.mjs*
	keeps
	'`primary`'
	and
	'`status-err`'
	apart (OKLab distance at least 0.08).
	In Amber,
	'`status-warn`'
	is a lemon yellow, apart from the amber of the frame.
	Glyphs: '`<?> error`',
	'`! warning`',
	'`\/ ok`',
	'`i info`'.

**Focus**

	'`focus-ring`'
	holds 3:1 on every ground.
	It is ink in Paper and the lemon yellow of
	'`status-warn`'
	in Amber.
	The lemon ring is deliberate: it stays apart from the amber frame.
	Never remove it without a replacement.

**Bevel**

	'`bevel-face, bevel-hi, bevel-lo, bevel-edge`'
	are the four faces of the hybrid bevel.
	See
	*Controls and the bevel*.

**Syntax and code**

	'`syntax-*`'
	roles are for code only.
	Read
	`--syntax-`*role*`-weight` and '`-style`'
	with the colour.
	Keywords and function names are bold.
	Comments and docstrings are italic.
	Each role holds a measured floor on the code ground
	('`bg-subtle`')
	in both modes: 6.5:1 for keyword, function and builtin, 5.5:1 for string and number,
	5.3:1 for type, variable, comment and docstring.
	Each also holds 4.5:1 on
	'`selection-bg`'.
	'`--color-syntax-tag`'
	colours markup tags and follows the type colour.
	'`code-bg, code-text, code-border`'
	follow
	'`bg-subtle, text, border`',
	so a code block sits on any ground.
	The signal colour never appears inside code.

**Chart**

	'`chart-1`'
	to
	'`chart-5`'
	are the Du Bois chart colours: crimson, blue, gold, green and tan.
	'`chart-1, chart-2`'
	and
	'`chart-4`'
	hold 3:1 on the page.
	'`chart-ink`'
	is the text of axes and labels.
	These colours stay in charts only.
	A chart colour never appears in interface chrome.
	Every bar is labelled directly, colour is never the only cue.

**Texture**

	'`halftone-dot`'
	(a translucent ink) and
	'`--halftone-pitch`'
	and
	'`--halftone-dot-radius`'
	draw the halftone.
	See
	*Halftone*.

**Reading overlays**

	'`highlight`'
	and
	'`highlight-strong`'
	are translucent amber inks for the band under a phrase that points at a figure
	('`.ds-hl`');
	the strong one marks hover, focus and the active phrase.
	'`hairline`'
	is the text ink at low opacity for the soft rule between header columns and under a
	section head.
	Only the web reads them.

**Spectrum**

	16 ANSI slots for terminals.
	Each slot aliases a role or a primitive, so a hex has one owner per context.
	Slot 11 is
	'`primary`'
	in Amber and a true dark yellow in Paper.
	Slot 15 ('`bright-white`')
	is '`text-heading`'
	and holds 7:1 on
	'`bg`'.
	In the Paper contrast variant, slot 15 keeps the base heading ink
	('`palette.warm-21`')
	while
	'`text-heading`'
	darkens.
	The base16 '`base07`'
	is the same ink, because consumers paint it as slot 15.
	See the Terminal section of
	design-terminal(7).

## Type

Four families, self-hosted in *fonts/* and declared in *fonts.css*:

Jost ('`--font-display`')

	Headlines, page titles and pull quotes.
	Variable weight 100 to 900.
	Headings at weight 500, never bold.

Fira Sans ('`--font-body`')

	Prose, navigation, controls and sub-headings.
	Weights 400, 400 italic, 500, 600.

IBM Plex Mono ('`--font-mono, --font-numeric`')

	Labels, data, code, dates and tabular figures.
	Weights 400, 400 italic, 500, 600.
	'`--font-numeric`'
	is an alias of
	'`--font-mono`'.

Newsreader ('`--font-prose`')

	Running text and headings on a reading page
	('`.ds-prose`').
	Never controls, tables or data.
	Variable optical size 12 to 40 and weight 300 to 500, normal and italic: the range the tokens use.

The rule is serif for reading and sans for interface.
An article, an index or a home page sets
'`.ds-prose`'
on its text container: text and headings are Newsreader with old-style figures.
Controls, tables, code and a resume inside it keep their own face and lining tabular figures.
Newsreader comes from @fontsource-variable/newsreader, pinned in
*nix/webfonts.nix*
like Jost.
'`--font-heading`'
is an alias of
'`--font-display`':
the headings
'`h1`'
to
'`h4`'
set it at weight 500.
Inside '`.ds-prose`',
'`h1`'
to
'`h3`'
are the exception: they take the
'`prose-h1`'
to
'`prose-h3`'
styles in Newsreader.

All fonts are self-hosted and subset to latin.
Fira Sans and IBM Plex Mono come from nixpkgs.
The variable Jost comes from @fontsource-variable/jost; it covers Finnish, Swedish and German, and
other scripts fall back.
Jost and Newsreader also have a
'`latin-ext`'
slice for the four letters of U+0160-0161 and U+017D-017E.
Each family also has a metric-matched fallback face
('`Jost Fallback`')
that
*fonts.css*
declares with
'`size-adjust`'
and the ascent, descent and line-gap overrides, and every
'`--font-*`'
stack lists it after the web font, so a late font moves the layout less.
The shift is smaller, not gone.
*fonts/jost-latin-500-normal.woff2*
is a static Jost 500 from nixpkgs for renderers that ignore variation axes, such as a
build-time image renderer; it is not in the manifest and
*fonts.css*
never declares it.
*nix/webfonts.nix*
builds and writes
*fonts/manifest.json*
and the SIL Open Font License texts.
'`just fonts`'
rebuilds and copies them.
'`checks.fonts`'
fails when
*fonts/*
differs from the build.
*fonts.css*
is generated from the manifest and includes every
'`@font-face`'
rule.

Type is a set of named styles.
The reading page has its own heading styles,
'`prose-h1`'
to
'`prose-h3`'
in Newsreader, beside the Jost
'`h1`'
to
'`h4`'.
Each style is a DTCG typography token and emits
'`--type-*name*'`-size`'`',
'`-line-height`',
'`-weight`'
and a shorthand
'`--type-*name*`'.
The styles are:

	**Style**   **Family**      **Weight** **Size**             **Line height**  
	'`display`' Jost            500      3.625rem             1.05  
	'`statement`' Jost            300      1.7rem to 3.2rem     1.08  
	'`h1`'      Jost            500      2.125rem             1.15  
	'`h2`'      Jost            500      1.5rem               1.25  
	'`h3`'      Jost            500      1.1875rem            1.3  
	'`h4`'      Jost            500      1.0625rem            1.35  
	'`lead`'    Fira Sans       400      1.25rem              1.6  
	'`body`'    Fira Sans       400      1.125rem             1.6  
	'`prose`'   Newsreader      400      1.125rem to 1.2rem   1.6  
	'`lede`'    Newsreader      300      1.2rem to 1.45rem    1.45  
	'`prose-h1`' Newsreader      300      2.125rem             1.15  
	'`prose-h2`' Newsreader      400      1.5rem               1.25  
	'`prose-h3`' Newsreader      500      1.1875rem            1.3  
	'`ui`'      Fira Sans       400      1rem                 1.4  
	'`ui-strong`' Fira Sans       600      1rem                 1.4  
	'`small`'   Fira Sans       400      0.875rem             1.45  
	'`data`'    IBM Plex Mono   400      0.875rem             1.3  
	'`label`'   IBM Plex Mono   500      0.8125rem            1.3  
	'`code`'    IBM Plex Mono   400      0.875rem             1.55

'`.ds-statement`'
sets the statement style in capitals: one opening sentence on a page.
'`.ds-lede`'
sets the lede style in italic.

A fluid style holds its smallest size as the token value and the rest in
'`$extensions["com.jylhis"].fluid`'
(preferred and max).
The web emits
'`clamp()`';
every other target reads the smallest size.

The numbered
'`--type-scale-0`'
to
'`--type-scale-9`'
variables are removed in 7.0.
Use the named style.

Readable text is at least
'`--type-readable-min`'
(0.875rem).
Glanceable chrome is at least
'`--type-floor`'
(0.8125rem).
Floor relative sizes with
'`max(0.85em, var(--type-floor))`'.
Fluid sizes keep a rem term, for example
'`clamp(2rem, 1.25rem + 4vw, 3.25rem)`'.
The system never sets
'`html { font-size }`'.
Running text is start-aligned with a ragged end and never justified.
Text of several lines is never centred.

An amount is a readout.
It uses tabular figures, is right-aligned, and has a smaller currency mark and decimals in
'`text-muted`'
('`.ds-amount`').
It takes the size, weight and line height (1.15) of the
'`h1`'
style.

Labels are lowercase.
Use lowercase for navigation, breadcrumbs, tags, labels and subpage titles.
Use sentence case for headings and buttons.
Keep the canonical case of proper nouns (NixOS, Emacs).
A man-page label is lowercase too, with its section
('`notes(7)`').

## Density

'`data-density="comfortable|compact|default"`'
on '`<html>`'
sets '`--cell-h`'
and '`--control-h`'
to 48, 32, or 40px (default) and remaps the spacing steps below
'`lg`'.
Type size never changes.
A coarse pointer gets a 44px touch floor at the default and compact density, in every token file.
'`Jylhis.density.set("compact" | default | comfortable`')
writes
'`data-density`'.

## More contrast

Each mode has a contrast variant for readers whose OS asks for more contrast.
It is a separate axis from the mode:
'`data-contrast="more"`'
on
'`<html>`',
and without that attribute
'`@media (prefers-contrast: more)`'.
The variants raise text, muted text, labels, links and the status inks to AAA (7:1 or more) on
every ground, borders to 4.5:1 or more, and use pure black and white in Amber.
Some roles keep a lower floor, stated in their contrast claims.
In Paper,
'`on-primary`'
holds 6:1 on the primary fill.
The string and number syntax colours hold 6:1 on the code ground, and type, variable and
docstring hold 5.5:1.
'`text-faint`'
has no claim in either variant.
In Amber,
'`status-err`'
holds 7:1 on
'`bg`',
and about 6.6:1 on its 10% tint over
'`surface-raised`',
the Alert fill.
The structural part is in
*tokens.css*
under the same selectors, and no component restates it:
'`--border-hairline, --border-rule`'
and
'`--border-bevel`'
become 2px,
'`--border-focus`'
and
'`--focus-ring-width`'
become 3px, links take a 3px underline and the halftone drops.
Never ship the colours without the structure: colour alone is not enough contrast.
A variant overrides the roles whose ink must move, the contrast claims that change with them
and some overlay inks
('`hairline`',
and
'`highlight-strong`'
in Amber)
.
It also overrides ANSI slots.
Most of them keep their base ink while the role they alias moves: white in both modes and
bright white in Paper are among them.
design-terminal(7)
lists them.
Under
'`@media (forced-colors: active)`'
the component sheet restates the bevel borders, focus ring, selected markers and switch track in
system colours, and
*elements.css*
restores the native radio.

## Mode and density helpers

The bundle sets
'`<html data-mode>`'
to
'`light`'
or
'`dark`'
from a stored choice, then
'`prefers-color-scheme`',
and
'`data-contrast`'
from a stored choice, then
'`prefers-contrast`',
and follows the OS when it changes.
A page that writes its own attribute keeps it until the matching
**set**()
call.

*	'`Jylhis.mode.get()`'
	returns
	'`light`'
	or
	'`dark`'.

*	'`Jylhis.mode.set("light" | dark | system`')
	sets and remembers the mode;
	'`system`'
	forgets the choice.

*	'`Jylhis.mode.toggle()`'
	flips between light and dark and remembers it.

*	'`Jylhis.contrast.set("more" | system`')
	writes or removes
	'`data-contrast="more"`'.

*	'`Jylhis.density.set("compact" | default | comfortable`')
	writes
	'`data-density`',
	which changes control heights and table padding, never type size.

## Space and shape

Spacing

	4px grid with a 2px micro-step:

		**Token**      **Size**    **Pixels at 16px**  
		'`--space-2xs`' 0.125rem    2px  
		'`--space-xs`' 0.25rem     4px  
		'`--space-sm`' 0.5rem      8px  
		'`--space-md`' 1rem        16px  
		'`--space-lg`' 1.5rem      24px  
		'`--space-xl`' 2rem        32px  
		'`--space-2xl`' 3rem        48px  
		'`--space-3xl`' 4rem        64px

	Use no value between steps.
	Change the layout instead.

Layout

	'`--layout-max`'
	is 1120px.
	'`--layout-measure`'
	is 65ch.
	'`--layout-rail`'
	is 16rem and holds sidenotes.
	The rail collapses at
	'`md`'.
	'`--layout-rail-collapsed`'
	is 3.5rem: the rail track of a reading page and the resting width of the
	**Rail**.
	'`--layout-header-height`'
	is 4rem and
	'`--layout-header-height-compact`'
	is 2.75rem, for the columns header and its scrolled state.
	Breakpoints: '`sm, md`'
	are 40em and 53.75em.
	Media queries repeat them literally.

Corner

	There is one corner: 2px
	('`--radius`').
	'`--radius-none`'
	is 0, for rings and framed panels.
	There is no other radius variable: the
	'`--radius-xs`'
	to
	'`--radius-pill`'
	steps are removed in 7.0.
	No shape is round, except a dot.
	A radio is a dot: it is round, so an empty radio and an empty checkbox differ by outline.

Border widths

	'`--border-hairline`'
	is 1px.
	'`--border-rule`'
	is 2px.
	'`--border-bevel`'
	is 2px.
	'`--border-bevel-edge`'
	is 3px.
	'`--border-focus`'
	is 2px.
	'`--border-marker`'
	is 3px and marks a selected item only.
	There are no decorative side stripes.

Elevation

	Step up one ground and draw the hairline.
	'`--shadow-float`'
	is for modals, sheets, popovers, toasts and dropdowns.
	Each mode has its own value.
	It is the only shadow.

Layers

		**Token**     **Value**  
		'`--z-base`'  0  
		'`--z-sticky`' 10  
		'`--z-scrim`' 40  
		'`--z-modal`' 50  
		'`--z-toast`' 60  
		'`--z-skip`'  100

	Never write a raw
	'`z-index`'.
	The values order the layers of the page.
	They do not order the top layer: a popover, a dialog and the toast stack (a manual popover) sit
	above every
	'`z-index`'.

Frames

	'`.ds-frame`'
	holds the page in a centred column between two rules.
	'`.ds-rule`'
	crosses it edge to edge between sections.

Grouping

	Spacing and
	'`.ds-rule`'
	are the default way to group content.
	The auto-fit '`Grid`'
	is for a uniform collection of like items, such as project cards.
	Do not put a box around each group, and do not nest a bordered panel inside another.

## Controls and the bevel

A control that you press has the hybrid bevel.
A panel that is not a control is flat.
Squint at the screen: everything raised is clickable, and everything clickable is raised or
underlined.

The bevel has a face (a slightly darker ground), a light top-left edge, a dark bottom-right edge
and a 3px bottom edge in
'`bevel-edge`'.
A press sinks the control by 1px in 80ms
('`--transition-press`')
and flattens the edge.
A disabled control is flat.
A control that is unavailable for now stays visible and flat, with the reason in help text beside
it, linked to the control with
'`aria-describedby`',
because a disabled control takes no focus and a Tooltip is not reachable by touch.
A disabled control marks a state that will end.
A control that can never apply in the current context is not rendered, and this is the only case
that omits a control.
Menu items follow the same rules.
A primary control uses the
'`primary`'
family for the same four faces.

The bevel belongs to buttons, keys, segmented items, tabs and pagination.
A selected segment and the current page are held down.
They take the sunk bevel (the pressed edge colours), the
'`selection-bg`'
ground and weight 600.
Fields are the opposite: recessed, with an inner edge, and they take the bevel colours in
reverse.
Cards, plates, callouts and code blocks are flat.
*scripts/validate-a11y-css.mjs*
checks that the bevel variables appear only in the pressable and field rules.

Only a
'`Button`'
with
'`aria-pressed`'
is a toggle, and it shows the held-down bevel.
Any other Button shows no on or off state, and form state uses a Checkbox or Switch.
The held-down key stays as a tool idiom.

## Halftone

The halftone is a field of ink dots,
'`.ds-halftone`',
drawn by a
'`radial-gradient`'
at
'`--halftone-pitch`'
(6px) with dots of
'`--halftone-dot-radius`'
(1.1px) in
'`halftone-dot`'.
A page has at most one halftone area.
The halftone is never behind text.
If you notice the texture before the content, it is too strong.
This is the only place that a gradient is allowed.

## Motion

Surfaces extend or read out.
They never fade or bounce.
'`--transition-fast, base, slow, long`'
are 150, 250, 360 and 480ms, all ease-out curves.
'`--transition-press`'
is 80ms and is for the bevel.
Animate colour and translate only, plus the idioms in *motion.css*:
'`.ds-line-extend`'
(scaleX), '`.ds-readout`'
(stepped width) and '`.ds-caret`'
(stepped opacity, once per surface at most).
The caret marks a real prompt or a load in flight, never a decoration.
'`.ds-line-extend`'
and '`.ds-readout`'
are for a rule or a value that really arrives late, such as a fetched result.
They are never a scroll or page-load decoration: content already on the page is static.
Under '`prefers-reduced-motion`'
they land in the final state.
The guard in
*colors_and_type.css*
covers every helper.
Nothing flashes more than 3 times per second.

**Surface motion**.
A surface is anything that opens over the work: a panel, menu, popover, sheet, toast, OSD or
launcher.

*	A surface extends from its anchor, the edge or control that opened it.
	A clip edge travels out from the anchor.
	The content translates the last 8px
	('`space-sm`')
	into place.

*	Enter takes
	'`motion.surface-enter`'
	(250ms, base curve).
	Exit takes
	'`motion.surface-exit`'
	(150ms, fast curve).
	Exit is always shorter than enter.

*	An interrupted open or close retargets from its current state.
	It never restarts and never jumps to an end.

*	A surface never fades, scales or bounces.
	Its opacity stays 1 for the whole motion.

*	A surface that the keyboard calls many times an hour opens at once.
	Examples are a launcher, a menu and the value change in an OSD.

*	A tooltip appears at once and leaves at once.

*	A surface takes input on the first frame after the open command, also while it moves.
	Motion never delays typing.

*	Under reduced motion, a surface lands in its final state at once.

## What the system never does

*	Gradients, glass, blur, shadows on flat panels, emoji, icon fonts, illustrations.
*	More than one primary action, one halftone or one red mark on a page.
*	Red text.
*	A second corner radius.
*	A bevel on a panel, or a flat pressable.
*	Meaning by hue alone.
*	A hex value outside the tokens, or an alias written as a copy.
*	A chart colour in interface chrome.
*	Bright black text, except decoration.
*	Marketing adjectives and exclamation marks.

## Icons and the mark

Icons are one stroked set in
*icons/*:
SVG files on a 24px grid, 1.75px stroke,
'`currentColor`',
square caps and miter joins.
No icon draws thinner than 1.5px: below 21px the
'`Icon`'
component widens the stroke to hold it.
Icons sized by CSS hold the same 1.5px stroke.
One icon keeps one meaning wherever it appears.
The same action or object always gets the same icon.
The set has 35 icons:
`archive`, `arrow-right`, `arrow-up-right`, `battery`, `bell`,
`bluetooth`, `briefcase`, `check`, `chevron-right`, `clock`,
`close`, `cloud`, `code`, `copy`, `cpu`,
`download`, `drive-restore`, `error`, `file-text`, `gauge`,
`grid`, `info`, `mail`, `menu`, `message-question`,
`moon`, `mute`, `rss`, `search`, `sliders`,
`sun`, `terminal`, `volume`, `warning`, `wifi`.
The
'`Icon`'
component draws one inline.
It is
'`aria-hidden`'
unless it has a label.
An icon-only button needs an
'`aria-label`'.
When no icon fits, draw a new one in the same grid.
Plain text glyphs such as
'`$`'
and
'`//`'
stay text.

The mark is
'`jy <?>`',
rendered by
'`.ds-mark`'
and the
'`Mark`'
component.
`jy`
is IBM Plex Mono.
IBM Plex Mono has no U+276F, so the web chevron is the
`chevron-right`
icon in
'`primary`'.
Terminals and CLIs keep the Unicode glyph.
Use the mark once per surface (footer sign-off, contact line, man-page footer, 404).
Never use it above 56px and never in a code block.
The mark is static and never carries the blinking caret.
There is no logo file.

## Accessibility

WCAG 2 floors: body and heading text AAA, meta AA, every pair measured in both modes and claimed
in the tokens.
Text resizes to 200% and reflows at 320px without two-dimensional scrolling.
Long strings use '`overflow-wrap: anywhere`';
grids use '`repeat(auto-fit, minmax(min(15rem, 100%), 1fr))`'.
'`.sr-only`'
hides text visually only.

There are no colour-vision variants.
Lightness carries meaning, and the status colours, the only red and green set, carry a glyph and
a word.
Check a change desaturated, then in a CVD simulator.
Live updates go in an '`aria-live="polite"`'
region; a loading control takes '`aria-busy="true"`'
and a trailing mono ellipsis.
An icon-only button has an
'`aria-label`'
that starts with a verb naming the action, such as close or copy.
It leaves out the role, the state and the input device: a close button is labelled
'`close`',
not
'`close button`'.
A bar chart labels each bar with its value.
A password field allows paste and copy and turns spellcheck off.

Every
'`img`'
has an
'`alt`'
that carries its meaning, and a decorative image has
'`alt=""`'.
A
'`Figure`'
caption does not replace the alt.
A chart has the hidden table of
'`BarChart`'
or a written summary.

Tab order follows the document order; see the Keyboard section of
design-components(7).
Headings follow one order with no skipped levels: an
'`h3`'
never follows an
'`h1`'
directly.
'`Navbar, Breadcrumb, Pagination`'
and
'`Rail`'
are labelled
'`nav`'
landmarks.
A page has one
'`main`'
that the skip link targets, and a second
'`nav`'
of the same kind gets its own label.
A basic function never depends on double-click, drag, a modifier key or one input device, and
every drag has a single-pointer alternative.
For example, a list that reorders by drag also offers move up and move down buttons.

## Token guard

A consumer must not use a token the system does not define.
*scripts/check-tokens.ts*
scans CSS, Astro, HTML and JSX files and fails on each
'`var(--color-*)`',
'`var(--font-*)`',
'`var(--type-scale-*)`'
(removed, so always a failure) or
'`var(--space-*)`'
use that no definition provides.

	bun path/to/design/scripts/check-tokens.ts [--defs css] [--allow name=reason] dir ...

A use is defined when one of these is true:

*	The generated
	*tokens.css*
	or
	*density.css*
	defines it.
*	A stylesheet that the file imports or links defines it.
*	The same file defines it earlier.
	A definition in a top-level rule or in markup holds to the end of the file.
	A definition in a nested block holds in that block only.
	A use before every definition is a failure.

**--defs**
adds a stylesheet of app-level aliases to the global set. **--allow**
accepts one token everywhere and needs a reason.
A consumer site runs the guard over its source directories as part of its own check.
'`just test`'
in this repository runs the guard's own tests.

## Changing a token

Edit
*tokens/*
and nothing else.
Obey the alias rule: a role holds no hex, so it aliases a primitive, or another role when it
means the same colour.
A new ink is a new primitive in the mode file; its name carries its family and lightness, so a
value that moves lightness renames the primitive and every alias of it.
Write the token files in the
'`JSON.stringify`'
form.
Generated files are never edited by hand.

1.	For the whole palette, edit the primitives in *tokens/*
	and run '`bun scripts/solve-palette.mjs`'.
	The solver keeps the hue of the roles listed in its claim table and moves the lightness of
	their primitive until the named ink on them reaches the contrast target.
	It keeps the chroma too, unless that lightness is out of the sRGB gamut: then it lowers the
	chroma until the colour fits.
	Amber
	'`selection-bg`'
	is solved this way.
	The solver follows the alias chain to the primitive.
	It refuses a chain with a role-to-role hop.
	It refuses a change to a primitive that another role also ends at; a primitive that already holds
	the target is not a change, so it passes.

2.	To apply edits from the artifact, run '`just tokens-import *tokens.json*`'
	on its *project/tokens.json*.
	(Add
	**--dry-run**
	to
	*scripts/tokens-import.mjs*
	to check without writing.)
	The importer accepts the theme ids
	'`light,dark`'
	or
	'`paper,amber`',
	each optionally followed by their contrast ids, and token names with or without the
	'`color-`'
	prefix.
	It writes colours, spacing, radius, border widths, layout, the control box, the halftone field,
	z-index, float shadow and type styles.
	It never creates a role.
	A changed colour takes the first case that fits:  
	*	A token that holds a literal, such as an overlay ink, takes the new value.
	*	A role that aliases another role is reported, never written: change the role it follows.
	*	When a primitive of the context already holds the colour, the role is rebound to it.
	*	When the role is the only one that ends at its primitive, the primitive takes the colour.
		If the same role in the sibling context
		(the mode or its contrast variant)
		also ends there, it must import the same colour.
		When the primitive's name no longer fits the colour, the importer reports the new name; rename
		the primitive by hand.
	*	Otherwise the primitive is shared: the change is reported and left for a hand edit.  
	Derived tokens (the foregrounds,
	'`code-*`',
	'`syntax-tag`'
	and
	'`scrim`')
	are compared with the tree and reported, never written.
	'`--dry-run`'
	reports the changes and writes nothing.

3.	The templates in *platforms/_reference/*
	name roles as '`{{token:role}}`'
	placeholders with the filters
	'`|bare`'
	(rrggbb) and
	'`|gpl`'
	(decimal RGB).
	The GTK template
	*platforms/gtk/jylhis.css.in*
	also uses
	'`{{shade}}`'.
	A palette change needs no retune.
	*scripts/validate-tokens.mjs*
	fails on a literal hex, an unknown role or a malformed placeholder.

4.	Run '`just generate`'.

5.	Run '`just validate`'.
	It fails on a broken contrast claim, a broken alias, a stale tracked target or a stale
	*fonts/*.
	Fix the value or the claim, knowingly.

6.	Run '`just artifact`'
	and publish the folder it prints.
	The export names the themes Paper and Amber and replaces its own files.
	It keeps
	*project/design-system.json*,
	the index that the artifact owns.

Add a token only when no existing one covers the use, in both modes.
Say why in the commit.

# ENVIRONMENT

`DESIGN_SKIP_MANDOC`

	Set to
	'`1`'
	to let
	*scripts/validate-artifact-export.mjs*
	skip the full artifact export and the README heading and table checks when
	mandoc(1)
	is not on
	`PATH`.
	The script prints a
	'`SKIPPED`'
	line and exits 0.
	Without the variable a missing mandoc is an error.
	Inside a Nix build
	(`NIX_BUILD_TOP` is set)
	the variable is ignored and a missing mandoc is always an error.

# FILES

*tokens/*

	the DTCG sources; see
	*Sources*.

*fonts/*

	the committed woff2 subsets, the manifest and the licences; see
	*Type*.

*icons/*

	the SVG icons; see
	*Icons and the mark*.

*styles.css*

	one-import entry: type, elements, density, motion, components.

*colors_and_type.css*

	type helpers; imports *tokens.css* and *fonts.css*.

*elements.css*

	bare HTML elements at zero specificity; see the Elements section of
	design-components(7).

*motion.css*, *density.css*

	motion idioms and the density axis.

*components/*

	CSS, JSX, types and previews.

*platforms/*

	terminal, editor and desktop targets:
	*ghostty*, *console*, *base16*, *shell/fzf-** from *scripts/lib/terminal.mjs*;
	*shadcn/tokens.css* from *scripts/lib/shadcn.mjs*;
	*quickshell/Tokens.qml* and *quickshell/qmldir* from *scripts/lib/quickshell.mjs*;
	*gtk*, *charm*, *plymouth*
	from the theme; the rest
	(*bat*, *emacs*, *rofi*, *hyprland*, *waybar*, *mako*, *kvantum*, *gimp*)
	from the role templates in *platforms/_reference/*.
	*mako/config*
	and
	*waybar/style.css*
	are the light files under the names those tools read by default; they are tracked and validated.
	Kvantum reads *kvantum/JylhisLight/JylhisLight.kvconfig*
	and its dark twin, a '`[GeneralColors]`'
	section over the default Kvantum SVG; copy the directory to *~/.config/Kvantum/*.
	*shell/starship.toml*
	and the dircolors use ANSI names and are hand-written.
	*hyprland/jylhis-light.lua*,
	*jylhis-dark.lua*,
	*jylhis-light-contrast.lua*
	and
	*jylhis-dark-contrast.lua*
	hold the colours of each context, generated;
	*hyprland/jylhis.lua*
	(the window visuals) and
	*hyprland/jylhis-keys.lua*
	(keybinds and window rules) are hand-written Lua for Hyprland 0.57 and later.
	*kvantum/qt5ct.conf.fragment*
	is the hand-written qt5ct and qt6ct fragment that selects the Kvantum style.
	*adobe/*.ase*
	(swatches) and
	*hyperos/*.mtz*
	(HyperOS themes) are hand-tuned binaries, one per mode, and are not generated.

*platforms/shadcn/tokens.css*

	the shadcn sheet.
	'`--primary`'
	is the link blue in both modes, through
	'`accent`'.
	'`--signal`'
	and
	'`--signal-foreground`'
	are the opt-in red, and
	*platforms/shadcn/tailwind-preset.js*
	adds the
	'`signal`'
	colour.
	The preset's
	'`dark:`'
	variant follows the sheet: a
	'`.dark`'
	or
	'`data-mode="dark"`'
	ancestor, or the OS preference when no
	'`.light`'
	or
	'`data-mode="light"`'
	ancestor is present.
	It never applies in print.

*platforms/starlight/*

	the Starlight theme.
	*theme.css*
	maps the
	'`--sl-*`'
	variables onto the tokens.
	*head.mjs*
	exports
	*designHead*,
	the script that mirrors Starlight's
	'`data-theme`'
	onto
	'`data-mode`'.
	Import them as
	'`@jylhis/design/starlight/theme.css`'
	and
	'`@jylhis/design/starlight/head.mjs`'.

*nix/exports.nix*

	the Nix interface: overlay
	('`pkgs.jylhis-themes`'),
	per-target packages, Home Manager and Stylix modules,
	'`lib.mkPalette`'
	and
	'`lib.fonts`'.

*nix/palette.nix*

	the one Nix token reader, used by desktop, terminal multiplexer and Plymouth themes.
	It resolves aliases.

*nix/fonts.nix*

	the family names and the nixpkgs packages of the three fonts.

*nix/webfonts.nix*

	the woff2 build.

*scripts/*

	generator, palette solver, importer, artifact exporter, validators, token guard.
	'`just previews [*Component ...*]`'
	runs
	*scripts/render-previews.sh*,
	which renders
	*components/*/preview.html*
	to PNGs cropped to the content height, desktop and phone side by side.
	It needs Bun, Chrome and
	magick(1).
	**-m**
	picks the contexts
	('`light, dark, light-contrast, dark-contrast`'),
	**-O**
	the image directory; lowercase
	**-o**
	is reserved for a format flag.

# EXAMPLES

Consume the system from CSS.
The page follows the reader's colour scheme with no script:

	@import "@jylhis/design/colors_and_type.css";
	@import "@jylhis/design/elements.css";
	html { background: var(--color-bg); color: var(--color-text); }
	a { color: var(--color-link); }

Let the reader override it, and keep the choice:

	const pick = (mode) => {
	  document.documentElement.dataset.mode = mode;   // "light" or "dark"
	  localStorage.setItem("mode", mode);
	};

Use the Tailwind preset in an ES module config.
The preset carries no plugins, so add the ones you need:

	import designPreset from "@jylhis/design/tailwind-preset";
	import tailwindcssAnimate from "tailwindcss-animate";
	
	export default {
	  content: ["./index.html", "./src/**/*.{ts,tsx}"],
	  presets: [designPreset],
	  plugins: [tailwindcssAnimate],
	};

Read the palette in Nix:

	p = import "${jylhis-design}/nix/palette.nix" { inherit lib; mode = "dark"; };
	p.hex.primary           # "#ffa028"
	p.theme.palette.bg.light

Check an artifact export against the tree, then refresh the artifact:

	bun scripts/tokens-import.mjs ~/Downloads/tokens.json --dry-run
	just artifact

Render two component previews in the light and the dark contrast context:

	just previews -m light-contrast,dark-contrast -O "$TMPDIR/previews" Button Alert

# SEE ALSO

design-components(7),
design-desktop(7),
design-philosophy(7),
design-terminal(7),
design-voice(7)

Nixpkgs - December 16, 2026
