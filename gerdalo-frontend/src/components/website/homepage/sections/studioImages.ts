import type { HomeContent } from "@/lib/site-content";

const image = (name: string) => `/images/homepage/${name}.webp`;

/** Shown only when the managed content cannot be loaded. */
export function defaultStudio(t: (key: string) => string): HomeContent["studio"] {
  const designs = [["peony", "Blush Peony and Rose Bouquet"], ["marble", "Cracked Gold Marble Bust Collage"],
    ["sticker", "Good Things Ahead Sticker"], ["butterfly", "Symmetrical Monarch Butterfly Sticker"]] as const;
  const products = [["mug", "Glossy White Ceramic Coffee Mug", 37, 48, 38], ["tshirt", "White crew-neck T-shirt on transparent background", 50, 50, 42],
    ["phone", "Minimalist White Smartphone Case Mockup", 50, 52, 36], ["tote", "White Canvas Tote Bag Mockup", 50, 68, 40],
    ["sweatshirt", "White Crewneck Sweatshirt Mockup", 50, 44, 40]] as const;
  return {
    designs: designs.map(([id, file]) => ({ id, image: image(file), name: t(`designs.${id}`) })),
    products: products.map(([id, file, x, y, size]) => ({ id, image: image(file), name: t(`products.${id}`), x, y, size })),
  };
}
