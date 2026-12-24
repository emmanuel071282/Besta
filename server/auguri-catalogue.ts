/**
 * Auguri range (vendor catalogues of September and Christmas 2026).
 * Added to the shop once with `npx tsx script/add-auguri.ts`, not on every
 * boot, so a product deleted in the admin stays deleted.
 */
export const AUGURI_VENDOR = "Auguri";
export const AUGURI_STOCK: Record<string, number> = { S: 20, M: 40, L: 40, XL: 20, XXL: 20 };
export const AUGURI_SIZES = Object.keys(AUGURI_STOCK);

// Cost is half the selling price.
const GROUPS = {
  top: { price: "599", costPrice: "299.50", subcategory: "Tops" },
  bottom: { price: "799", costPrice: "399.50", subcategory: "Trousers" },
  set: { price: "1299", costPrice: "649.50", subcategory: "Cord Sets" },
  blazer: { price: "1299", costPrice: "649.50", subcategory: "Jackets" },
  jacket: { price: "999", costPrice: "499.50", subcategory: "Jackets" },
  dress: { price: "999", costPrice: "499.50", subcategory: "Dresses" },
  cardigan: { price: "699", costPrice: "349.50", subcategory: "Cardigans" },
} as const;

type Style = { group: keyof typeof GROUPS; name: string; description: string; shades: Record<string, string> };

const vest = "V-neck button-down vest with an abstract line print, matched with wide-leg trousers. Two-piece set.";
const colourblock = "Round-neck sleeveless top with buttons and contrast topstitching, paired with curved colourblock trousers. Two-piece set.";
const skirt = "Sleeveless button-front top and flowing A-line midi skirt with matching botanical embroidery. Two-piece set.";
const belted = "Sleeveless tie-belt vest with a brooch detail, worn over matching straight-leg trousers. Two-piece set.";
const peplum = "Fitted sleeveless peplum top with gold-tone buttons, paired with matching bootcut trousers. Two-piece set.";
const blouse = "Flared, flowy blouse with elbow-length sleeves and a pearl-and-crystal embellished collar.";

// shade -> photo file name in client/public/products/auguri
export const AUGURI_STYLES: Style[] = [
  { group: "top", name: "Abstract Motif Linen Shirt", description: "Relaxed collarless linen shirt with three-quarter sleeves and an abstract embroidered motif at the hem.", shades: { Oatmeal: "motif-shirt-oatmeal" } },
  { group: "set", name: "Abstract Print Vest & Trouser Set", description: vest, shades: { Brown: "abstract-vest-brown", Purple: "abstract-vest-purple" } },
  { group: "top", name: "Berry Vine Embellished Sweater", description: "Round-neck sweater with an embellished berry vine design and statement cuff buttons.", shades: { Green: "berry-vine-sweater" } },
  { group: "blazer", name: "Horse Motif Sleeveless Blazer", description: "Tailored sleeveless blazer with a graphic horse motif and textured panelling at the hem.", shades: { Rust: "horse-blazer-rust", "Ivory White": "horse-blazer-ivory" } },
  { group: "set", name: "Belted Vest & Trouser Suit", description: belted, shades: { Mustard: "belted-vest-mustard", Blue: "belted-vest-blue", Beige: "belted-vest-beige", Black: "belted-vest-black" } },
  { group: "top", name: "Pearl Floral Sweater", description: "Round-neck sweater with raised floral embroidery and pearl-look beads across the front.", shades: { Cream: "pearl-floral-sweater" } },
  { group: "jacket", name: "Faux Fur Jacket", description: "Cropped faux fur jacket with a high collar and front fastening.", shades: { Burgundy: "faux-fur-jacket" } },
  { group: "set", name: "Ruffle Shoulder Top & Trouser Set", description: "Sleeveless V-neck top with a cascading ruffle on one shoulder, paired with matching trousers. Two-piece set.", shades: { Red: "ruffle-top-trouser-set" } },
  { group: "top", name: "Embellished Collar Flow Blouse", description: blouse, shades: { Navy: "collar-blouse-navy", Black: "collar-blouse-black", Camel: "collar-blouse-camel" } },
  { group: "blazer", name: "Palm Embroidered Blazer", description: "Single-button blazer with palm tree embroidery at the hem and roll-tab sleeves.", shades: { Red: "palm-blazer" } },
  { group: "set", name: "Starburst Embellished Sweater & Trouser Set", description: "Round-neck sweater with a beaded starburst floral design, paired with matching wide-leg trousers. Two-piece set.", shades: { Red: "starburst-sweater-set" } },
  { group: "top", name: "Twist-Front Peplum Top", description: "Shimmer-knit peplum top with a twisted sweetheart neckline, long sleeves and a gathered flare hem.", shades: { Champagne: "twist-top-champagne" } },
  { group: "jacket", name: "Zip-Up Pocket Jacket", description: "Zip-up jacket with a wide collar and buttoned chest pockets.", shades: { Cream: "zip-pocket-jacket" } },
  { group: "set", name: "Botanical Embroidered Skirt Set", description: skirt, shades: { Blue: "botanical-skirt-blue", Black: "botanical-skirt-black", Brown: "botanical-skirt-brown" } },
  { group: "top", name: "Pearl Leaf Sleeve Sweater", description: "Round-neck sweater with a pearl-look leaf trim running down both sleeves.", shades: { Red: "pearl-leaf-sleeve-sweater" } },
  { group: "blazer", name: "Leaf Embroidered Blazer", description: "Single-button blazer with a contrast embroidered leaf motif on the front.", shades: { White: "embroidered-blazer" } },
  { group: "set", name: "Flower Appliqué Sweater & Trouser Set", description: "Round-neck sweater with beaded flower appliqués, paired with matching wide-leg trousers. Two-piece set.", shades: { Red: "flower-applique-set" } },
  { group: "top", name: "Sequin Floral Sweater", description: "Round-neck sweater with sequin flowers across the front and sleeves.", shades: { Green: "sequin-floral-sweater" } },
  { group: "jacket", name: "Button-Front Collared Jacket", description: "Relaxed button-front jacket with an open collar and side pockets.", shades: { Cream: "button-jacket" } },
  { group: "set", name: "Leaf Appliqué Sweater & Trouser Set", description: "Round-neck sweater with raised leaf appliqués, paired with wide-leg trousers finished with the same leaves at the hem. Two-piece set.", shades: { Red: "leaf-applique-set" } },
  { group: "top", name: "Crystal High-Neck Sweater", description: "High-neck sweater with crystal-look embellishment around the neck and down the front.", shades: { Cream: "crystal-highneck-sweater" } },
  { group: "blazer", name: "Script Sleeve Double-Breasted Blazer", description: "Double-breasted blazer with embroidered lettering down one sleeve.", shades: { White: "script-sleeve-blazer" } },
  { group: "set", name: "Ruffle Collar Vest Co-ord", description: "Vest with a sculpted double-ruffle collar and contrast topstitching, paired with wide-leg trousers. Two-piece set.", shades: { Brown: "ruffle-vest-brown" } },
  { group: "top", name: "Button-Down Shirt", description: "Classic collared button-down shirt that works tucked in or worn loose.", shades: { Burgundy: "burgundy-shirt" } },
  { group: "set", name: "Colourblock Panel Co-ord", description: colourblock, shades: { "Blue-Beige": "colourblock-blue", "Green-Beige": "colourblock-green" } },
  { group: "top", name: "Crochet Flower Collar Sweater", description: "High-neck sweater with an overlapping collar detail and crochet flowers at the shoulder.", shades: { Red: "crochet-flower-sweater" } },
  { group: "set", name: "Button-Front Peplum Top & Trouser Set", description: peplum, shades: { Olive: "peplum-set-olive", Rust: "peplum-set-rust", Sand: "peplum-set-noah", Brown: "peplum-set-brown", Black: "peplum-set-black" } },
  { group: "bottom", name: "Wide-Leg Linen Trouser", description: "Breathable linen-blend trousers with an elasticated drawstring waist, cut wide through the leg.", shades: { Navy: "linen-trouser-navy" } },
  { group: "dress", name: "Satin V-Neck Dress", description: "Knee-length satin dress with a deep V-neck, gathered bodice, knotted shoulder straps and a flared skirt.", shades: { Red: "satin-dress" } },
  { group: "cardigan", name: "Embellished Collar Cardigan", description: "Knitted button-front cardigan with an embellished collar, square jewelled buttons and two front pockets.", shades: { Burgundy: "embellished-collar-cardigan" } },
];

/** One product per shade, in the order shoppers should see them (first = front of the homepage). */
export const AUGURI_PRODUCTS = AUGURI_STYLES.flatMap((style) =>
  Object.entries(style.shades).map(([shade, photo]) => {
    const imageUrl = `/products/auguri/${photo}.jpg`;
    return {
      ...GROUPS[style.group],
      name: `${style.name} - ${shade}`,
      description: style.description,
      category: "Ladies",
      vendor: AUGURI_VENDOR,
      sizes: AUGURI_SIZES,
      imageUrl,
      images: [imageUrl],
    };
  }),
);
