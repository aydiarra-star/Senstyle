export const categories = [
  {
    name: "Femme",
    tags: [
      "Robes",
      "Ensembles",
      "Jupes",
      "Tops",
      "Pantalons",
      "Voiles",
      "Lingerie",
      "Boubous",
    ],
    story:
      "Une épaule dégagée, un drapé safran et des bijoux dorés. Pour une silhouette de fête, associez ces volumes à un pantalon fluide.",
  },
  {
    name: "Homme",
    tags: [
      "Chemises",
      "T-shirts",
      "Polos",
      "Pantalons",
      "Jeans",
      "Costumes",
      "Boubous",
      "Sous-vêtements",
    ],
    story:
      "La surchemise olive se porte ouverte sur un t-shirt blanc. Pour un look léger, privilégiez les textures naturelles et une coupe droite.",
  },
  {
    name: "Enfant",
    tags: [
      "Fille",
      "Garçon",
      "Uniformes",
      "Vestes",
      "Tenues de fête",
      "Robes",
      "T-shirts",
    ],
    story:
      "Une veste en jean accompagne les couleurs vives du quotidien. Une coupe souple laisse toute la liberté de bouger.",
  },
  {
    name: "Bébé",
    tags: ["Bodies", "Pyjamas", "Ensembles", "Chaussons", "Bonnets"],
    story:
      "Tons crème et mailles douces : une palette naturelle à décliner en petites pièces faciles à superposer.",
  },
  {
    name: "Accessoires",
    tags: [
      "Sacs",
      "Bijoux",
      "Lunettes",
      "Montres",
      "Ceintures",
      "Casquettes",
      "Chaussettes",
      "Foulards",
    ],
    story:
      "Les tons cognac réveillent les tenues neutres. Nouez un foulard imprimé sur l’anse de votre sac pour une touche de couleur.",
  },
  {
    name: "Chaussures",
    tags: [
      "Baskets",
      "Sneakers",
      "Sandales",
      "Mocassins",
      "Talons",
      "Ballerines",
    ],
    story:
      "La basket écrue équilibre un pantalon ample ou une longue robe colorée. Une semelle contrastée souligne la silhouette.",
  },
  {
    name: "Tenues traditionnelles",
    tags: ["Boubous", "Grands boubous", "Kaftans", "Bazin", "Thioub", "Broderies", "Tissus"],
    story:
      "Les étoffes, les broderies et les coupes de cérémonie célèbrent les savoir-faire et les silhouettes du Sénégal.",
  },
  {
    name: "Beauté",
    tags: ["Maquillage", "Soins du visage", "Parfums", "Cheveux", "Soins du corps", "Accessoires beauté"],
    story:
      "Une sélection dédiée aux rituels de beauté, aux soins et aux accessoires du quotidien.",
  },
];
export const slides = [
  {
    img: "campagne",
    label: "Nouvelle collection",
    title: "La mode de",
    accent: "toute la famille.",
    cta: "Explorer la collection",
    ids: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  {
    img: "enfance",
    label: "Enfant & bébé",
    title: "La mode des",
    accent: "tout-petits.",
    cta: "Explorer leur univers",
    ids: [2, 3],
  },
  {
    img: "details",
    label: "Les accessoires",
    title: "Le sens",
    accent: "du détail.",
    cta: "Voir les accessoires",
    ids: [4, 5],
  },
];
const ignored = new Set(["de", "des", "du", "les", "la", "le", "pour", "je", "cherche", "une", "un", "et", "en", "au", "a"]);
const aliases: Record<string, string[]> = {
  vetement: ["robe", "chemise", "t-shirt", "pantalon", "jupe"],
  habit: ["robe", "chemise", "t-shirt", "pantalon"],
  habits: ["robe", "chemise", "t-shirt", "pantalon"],
  basket: ["basket", "sneaker"],
  sneaker: ["sneaker", "basket"],
  chaussure: ["chaussure", "basket", "sandal", "mocassin"],
  sac: ["sac"],
  bijou: ["bijou"],
  lunette: ["lunette"],
  montre: ["montre"],
  robe: ["robe"],
  enfant: ["fille", "garcon", "uniforme"],
  bebe: ["body", "pyjama", "chausson", "bonnet"],
  homme: ["chemise", "polo", "costume", "boubou"],
  femme: ["robe", "ensemble", "jupe", "top", "voile", "boubou"],
  traditionnel: ["boubou", "kaftan", "bazin", "thioub", "broderie", "tissu"],
  tradition: ["boubou", "kaftan", "bazin", "thioub", "broderie"],
  beaute: ["maquillage", "soin", "parfum", "cheveu", "cosmetique"],
  maquillage: ["maquillage"],
  parfum: ["parfum"],
};
const broadTerms = new Set(["mode", "vetement", "habit", "shopping", "collection"]);
function tokens(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((x) => x.length > 1 && !ignored.has(x))
    .map((x) => x.replace(/s$/, ""));
}
export function search(text: string) {
  const terms = tokens(text);
  if (!terms.length || (terms.length === 1 && broadTerms.has(terms[0]))) {
    return categories.map((_, i) => i);
  }
  const expanded = terms.flatMap((term) => aliases[term] ?? [term]);
  const names = categories.map((c) => tokens(c.name)[0]);
  const categoryTerms = terms.filter((term) => names.includes(term));
  const productTerms = expanded.filter((term) =>
    categories.some((c) => tokens(c.tags.join(" ")).some((word) => word === term || word.startsWith(term))),
  );
  const effective = productTerms.length ? productTerms : expanded;
  return categories.flatMap((c, i) => {
    const words = tokens([c.name, ...c.tags].join(" "));
    const categoryMatches = !categoryTerms.length || categoryTerms.includes(names[i]);
    const matches = effective.some((term) =>
      words.some((word) => word === term || word.startsWith(term)),
    );
    return categoryMatches && matches ? [i] : [];
  });
}
