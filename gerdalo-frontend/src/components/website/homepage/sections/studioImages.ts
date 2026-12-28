export const DESIGN_IDS = ["peony", "marble", "sticker", "butterfly"] as const;
export const PRODUCT_IDS = ["mug", "tshirt", "phone", "tote", "sweatshirt"] as const;

export const DESIGN_IMAGES: Record<(typeof DESIGN_IDS)[number], string> = {
  peony: "/images/homepage/Blush Peony and Rose Bouquet.webp",
  marble: "/images/homepage/Cracked Gold Marble Bust Collage.webp",
  sticker: "/images/homepage/Good Things Ahead Sticker.webp",
  butterfly: "/images/homepage/Symmetrical Monarch Butterfly Sticker.webp",
};

export const PRODUCT_IMAGES: Record<(typeof PRODUCT_IDS)[number], string> = {
  phone: "/images/homepage/Minimalist White Smartphone Case Mockup.webp",
  tote: "/images/homepage/White Canvas Tote Bag Mockup.webp",
  mug: "/images/homepage/Glossy White Ceramic Coffee Mug.webp",
  tshirt: "/images/homepage/White crew-neck T-shirt on transparent background.webp",
  sweatshirt: "/images/homepage/White Crewneck Sweatshirt Mockup.webp",
};
