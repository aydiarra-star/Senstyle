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
];
export const slides = [
  {
    img: "campagne",
    label: "Nouvelle collection",
    title: "La mode de",
    accent: "toute la famille.",
    cta: "Explorer la collection",
    ids: [0, 1, 2, 3, 4, 5],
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
function tokens(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((x) => x.length > 1 && !['de', 'des', 'du', 'les', 'la', 'le', 'pour', 'je', 'cherche', 'une', 'un', 'et', 'en', 'au'].includes(x))
    .map((x) => x.replace(/s$/, ""));
}
export function search(text: string) {
  const terms = tokens(text);
  const names = categories.map((c) => tokens(c.name)[0]);
  const specific = terms.filter(
    (x) =>
      !names.includes(x) &&
      categories.some((c) => tokens(c.tags.join(" ")).includes(x)),
  );
  return categories.flatMap((c, i) => {
    const words = tokens([c.name, ...c.tags].join(" "));
    const match = specific.length
      ? specific.every((x) => words.includes(x)) &&
        (!terms.some((x) => names.includes(x)) ||
          terms.includes(names[i]) ||
          i > 3)
      : terms.some((x) => words.some((w) => w.startsWith(x)));
    return match || !text.trim() ? [i] : [];
  });
}
