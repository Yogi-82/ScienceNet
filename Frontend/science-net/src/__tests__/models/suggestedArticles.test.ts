import { describe, expect, it } from "vitest";
import {
  SUGGESTED_ARTICLES,
  TOPIC_PILLS,
} from "@/src/models/suggestedArticles";

describe("suggestedArticles model data", () => {
  it("defines the 6 cosmic topic pills with exact labels and queries", () => {
    expect(TOPIC_PILLS).toEqual([
      { label: "Mars", query: "mars" },
      { label: "Apollo 11", query: "apollo 11" },
      { label: "Hubble", query: "hubble" },
      { label: "James Webb", query: "james webb" },
      { label: "Saturn", query: "saturn" },
      { label: "Mgławice", query: "nebula" },
    ]);
  });

  it("defines the 6 curated Polish editorial stories with exact metadata and local SVG artworks", () => {
    expect(SUGGESTED_ARTICLES).toEqual([
      {
        id: "mars-perseverance",
        title: "Łazik Perseverance w kraterze Jezero",
        category: "Eksploracja Marsa",
        teaser:
          "Zajrzyj do pradawnej delty rzeki na Czerwonej Planecie, gdzie łazik NASA bada warstwowe skały i poszukuje śladów dawnego życia.",
        query: "mars",
        ctaLabel: "Czytaj artykuły o Marsie →",
        artworkSrc: "/cosmic/artwork-mars.svg",
        pillClassName: "border-amber-500/35 bg-amber-500/15 text-amber-300",
      },
      {
        id: "jwst-deep-field",
        title: "Teleskop Jamesa Webba — głębokie pole kosmosu",
        category: "Teleskopy",
        teaser:
          "Najdalsze galaktyki uchwycone w podczerwieni — światło sprzed ponad trzynastu miliardów lat.",
        query: "james webb",
        ctaLabel: "Odkryj →",
        artworkSrc: "/cosmic/artwork-jwst.svg",
        pillClassName: "border-violet-400/30 bg-violet-400/15 text-violet-200",
      },
      {
        id: "apollo-11-moon",
        title: "Misja Apollo 11 — pierwszy krok na Księżycu",
        category: "Misje załogowe",
        teaser:
          "Historyczne fotografie z Morza Spokoju i kulisy lądowania, które zmieniło historię ludzkości.",
        query: "apollo 11",
        ctaLabel: "Odkryj →",
        artworkSrc: "/cosmic/artwork-apollo.svg",
        pillClassName: "border-blue-400/30 bg-blue-400/15 text-blue-200",
      },
      {
        id: "carina-nebula-hubble",
        title: "Mgławica Carina w obiektywie Hubble’a",
        category: "Astronomia",
        teaser:
          "Kosmiczne klify z gazu i pyłu, w których rodzą się nowe gwiazdy w naszym ramieniu Drogi Mlecznej.",
        query: "nebula",
        ctaLabel: "Odkryj →",
        artworkSrc: "/cosmic/artwork-carina.svg",
        pillClassName: "border-pink-400/30 bg-pink-400/15 text-pink-200",
      },
      {
        id: "saturn-rings-titan",
        title: "Pierścienie Saturna i księżyc Tytan",
        category: "Układ Słoneczny",
        teaser:
          "Fotografie z misji Cassini ukazujące lodowe pierścienie gazowego olbrzyma oraz gęstą, pomarańczową atmosferę Tytana.",
        query: "saturn",
        ctaLabel: "Odkryj →",
        artworkSrc: "/cosmic/artwork-saturn.svg",
        pillClassName: "border-amber-400/30 bg-amber-400/15 text-amber-200",
      },
      {
        id: "iss-earth-orbit",
        title: "Międzynarodowa Stacja Kosmiczna (ISS)",
        category: "Orbita Ziemi",
        teaser:
          "Ziemia widziana z wysokości 400 kilometrów — zorze polarne, burze i codzienna praca astronautów na orbicie.",
        query: "space station",
        ctaLabel: "Odkryj →",
        artworkSrc: "/cosmic/artwork-iss.svg",
        pillClassName: "border-cyan-400/30 bg-cyan-400/15 text-cyan-200",
      },
    ]);
  });
});
