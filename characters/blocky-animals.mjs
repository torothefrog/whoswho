// Original cuboids and colors for the lineup. Positive Z is the front.
// Visual references: Minecraft's Mob Menagerie: Chicken and Spring to Life articles.
// No game textures or meshes are used.
export const blockyAnimals = {
  chicken: { name: 'Chicken', detail: 'Square white feathers, a gold beak and a red wattle.', target: 1.09, distance: 6.25 },
  pig: { name: 'Pig', detail: 'Pink block body, short trotters and a square snout.', target: .92, distance: 6.25 },
  'block-sheep': { name: 'Blocky sheep', detail: 'Chunky cream wool, a square face and dark hooves.', target: 1.04, distance: 6.45 },
};

export function blockyModel(id, Group, box) {
  const model = new Group();
  const part = (color, x, y, z, width, height, length) => box(model, color, x, y, z, width, height, length);
  const coal = 0x30262b;

  if (id === 'chicken') {
    const white = 0xf4e8d3, bright = 0xfff5e1, wing = 0xe6d8c2, gold = 0xe7a646;
    part(white, 0, .97, -.18, .76, .67, .99);
    part(bright, 0, 1.62, .29, .60, .68, .57);
    part(white, 0, 1.19, .29, .49, .33, .55);
    part(wing, 0, 1.25, -.70, .53, .31, .27);
    part(bright, 0, 1.43, -.71, .37, .19, .21);
    part(0xb94f42, 0, 1.33, .61, .19, .27, .16);
    part(gold, 0, 1.58, .64, .39, .15, .23);
    part(0xf2c068, 0, 1.64, .64, .39, .048, .23);
    for (const side of [-1, 1]) {
      part(wing, side * .401, 1.01, -.22, .12, .43, .73);
      part(bright, side * .461, 1.02, -.13, .028, .15, .37);
      part(coal, side * .26, 1.71, .581, .085, .096, .018);
      part(coal, side * .306, 1.71, .53, .014, .096, .085);
      part(gold, side * .20, .34, -.11, .115, .67, .115);
      part(gold, side * .20, .055, -.003, .23, .11, .32);
    }
  } else if (id === 'pig') {
    const pink = 0xe69b99, light = 0xf0afab, dark = 0xc6767c, hoof = 0x9f6265;
    part(pink, 0, 1.01, -.22, 1.05, .75, 1.48);
    part(light, 0, 1.13, .66, .82, .72, .66);
    part(0xda8385, 0, 1.04, 1.04, .51, .31, .17);
    part(0xf3b4ad, 0, 1.06, 1.132, .47, .244, .025);
    part(dark, 0, .97, -1.015, .12, .12, .13);
    part(dark, .061, 1.035, -1.045, .12, .12, .10);
    part(pink, .129, 1.087, -1.031, .128, .087, .085);
    for (const side of [-1, 1]) {
      part(pink, side * .32, 1.56, .52, .23, .26, .22);
      part(dark, side * .32, 1.60, .636, .116, .13, .02);
      part(coal, side * .309, 1.25, .994, .083, .085, .016);
      part(0x98595a, side * .113, 1.072, 1.15, .076, .058, .016);
      part(dark, side * .527, 1.02, -.55, .012, .13, .36);
      part(light, side * .527, 1.145, -.42, .012, .12, .28);
      part(light, side * .527, .90, .24, .012, .12, .33);
      for (const z of [-.69, .235]) {
        part(pink, side * .354, .375, z, .25, .68, .25);
        part(hoof, side * .354, .063, z, .25, .126, .25);
      }
    }
  } else {
    const wool = 0xebe1c7, fluff = 0xf8edd3, shade = 0xd6c6aa;
    const face = 0xa48169, muzzle = 0xd6ae91, hoof = 0x58443b;
    part(wool, 0, 1.13, -.22, 1.14, .84, 1.47);
    part(fluff, 0, 1.58, -.28, .87, .135, 1.08);
    part(shade, 0, 1.16, -.994, .28, .275, .12);
    part(face, 0, 1.37, .74, .62, .59, .64);
    part(muzzle, 0, 1.245, 1.085, .52, .27, .105);
    part(0x9b6a66, 0, 1.31, 1.141, .15, .06, .024);
    part(fluff, 0, 1.69, .73, .72, .235, .67);
    part(wool, 0, 1.82, .75, .43, .115, .40);
    for (const side of [-1, 1]) {
      part(face, side * .388, 1.51, .68, .23, .15, .27);
      part(muzzle, side * .42, 1.529, .819, .12, .085, .025);
      part(coal, side * .189, 1.458, 1.064, .084, .09, .018);
      part(fluff, side * .579, 1.27, -.45, .084, .24, .43);
      part(shade, side * .579, .97, .16, .066, .232, .275);
      part(wool, side * .574, 1.41, .192, .061, .13, .44);
      for (const z of [-.65, .245]) {
        part(face, side * .39, .37, z, .231, .69, .235);
        part(hoof, side * .39, .065, z, .233, .13, .237);
        part(wool, side * .39, .654, z, .29, .27, .29);
      }
    }
  }
  return model;
}
