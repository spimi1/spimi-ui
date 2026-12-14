// Sponsors shown between the cards under the hero and on /sponsors.
// Add one: { name, url, logo: "/sponsors/<file>.svg", tagline? }. Logo goes in public/sponsors/.
export type Sponsor = {
  name: string;
  url: string;
  logo?: string;
  tagline?: string;
  /** Card background; logos are centred on it. */
  background?: string;
};

export const SPONSORS: Sponsor[] = [];

export const SPONSOR_EMAIL = "contact@spimi.me";
