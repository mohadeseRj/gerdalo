// The same public artwork and credits used in the homepage showcase.
export const featuredDesigns = {
  slantedSun: "/images/homepage/Geometric Sunset Over Layered Blue Hills.webp",
  goldenWings: "/images/homepage/Retro Coral and Blue Floral Ornament.webp",
  midnightCat: "/images/homepage/Celestial Folk-Art Black Cat.webp",
  restlessGarden: "/images/homepage/art-3.webp",
} as const;

export type FeaturedDesignId = keyof typeof featuredDesigns;
