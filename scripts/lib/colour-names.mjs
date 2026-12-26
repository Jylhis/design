// The named colours of CSS Color 4. `transparent` and `currentcolor` name no colour of their own.
const NAMES = `
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet
  brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan
  darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta
  darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
  darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
  dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray
  green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush
  lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray
  lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine
  mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen
  mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy
  oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise
  palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
  rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
  slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise
  violet wheat white whitesmoke yellow yellowgreen
`;

const NAME = new RegExp(`(?<![-\\w@.$])(?:${NAMES.trim().split(/\s+/).join("|")})(?![-\\w(])`, "gi");

// A comment may name a colour in words, so each template loses its comments first.
const COMMENT = {
  css: /\/\*[\s\S]*?\*\//g,
  rasi: /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
  tmTheme: /<!--[\s\S]*?-->/g,
  lua: /--.*$/gm,
  el: /;.*$/gm,
};
const HASH = /^\s*#.*$/gm;

// Colours written as words, and the "R G B" rows of a GIMP palette.
export const namedColours = (path, text) => {
  const ext = /\.([a-zA-Z]+)$/.exec(path)?.[1];
  const code = text.replace(COMMENT[ext] ?? HASH, "");
  const rows = ext === "gpl" ? [...code.matchAll(/^[ \t]*\d+[ \t]+\d+[ \t]+\d+/gm)] : [];
  return [...code.matchAll(NAME), ...rows].map(([lit]) => lit.trim());
};
