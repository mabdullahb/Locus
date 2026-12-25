import { describe, expect, it } from "vitest";
import { filterByRelevance, topCategories, type SearchResultItem } from "@/lib/search-utils";
import { categoriesOf } from "@/lib/search/serper";

// Fixtures are real Serper /maps results (Dec 2026), trimmed to name + categories.
function r(title: string, ...categories: string[]): SearchResultItem {
  return {
    title, address: "Ambajogai", phone: null, website: null, rating: null, reviews: null,
    lat: null, lng: null, placeId: null, categories: categories.length ? categories : null,
  };
}

const schoolTop = [
  r("Podar International School", "Education center", "High school"),
  r("Chhatrapati Sambhaji Raje Global School", "CBSE school", "High school"),
  r("Era International School.", "CBSE school"),
  r("St.Anthony's English High School", "High school"),
  r("MAEER MIT Shree Saraswati Public School", "CBSE school"),
  r("Sant Tukaram Public school", "School center"),
  r("Swami Vivekanand Bal vidyamandir", "General education school"),
  r("C.B.SCHOOL", "CBSE school"),
  r("Dr. Mohd. Iqbal High School", "Educational institution"),
  r("Synergy National School", "CBSE school"),
];

describe("filterByRelevance", () => {
  it("drops the loose matches Google pads later school pages with", () => {
    const later = [
      r("Sanjivan National School", "High school"),
      r("SIP ABACUS -AMBEJOGAI", "Education center"),
      r("EuroKids Preschool", "Preschool", "Kindergarten"),
      r("Kale academy", "High school"),
      r("Vandana mobile store", "Cell phone store", "Cell phone accessory store"),
      r("Ambajogai Bus Stand", "Bus company"),
      r("Samruddhi Beauty & Hair Saloon", "Beauty salon"),
      r("Thyrocare Diagnostic Lab", "Medical laboratory"),
    ];
    const kept = filterByRelevance([...schoolTop, ...later], "school", topCategories(schoolTop));
    const keptTitles = kept.map((x) => x.title);

    expect(keptTitles).toEqual([...schoolTop, ...later.slice(0, 4)].map((x) => x.title));
  });

  it("keeps every real dentist even though most are categorized 'Dental clinic'", () => {
    const dentists = [
      r("Aashirwad Dental Clinic", "Dental clinic", "Orthodontist"),
      r("Disha dental clinic", "Dentist", "Dental clinic"),
      r("Rohit Dental Clinic", "Dental clinic"),
      r("Satyarekha dental and general Hospital", "Hospital"),
      r("Dr. Kale's Speciality Dental Clinic", "Dentist", "Hospital"),
      r("Sai Dental Clinic", "Dental clinic"),
    ];
    expect(filterByRelevance(dentists, "dentists", topCategories(dentists))).toEqual(dentists);
  });

  it("matches plural searches against singular categories (pharmacies -> Pharmacy)", () => {
    const seed = ["dental clinic"]; // seed that doesn't cover it, so only the word can match
    expect(filterByRelevance([r("shri medical", "Pharmacy")], "pharmacies", seed)).toHaveLength(1);
    expect(filterByRelevance([r("Kholeshwar college", "College")], "colleges", seed)).toHaveLength(1);
  });

  it("drops a category-less locality unless its name has the search word", () => {
    // Live: "Anand Nagar" (a neighbourhood) and "Ambajogai" (the town) came
    // back with no category for "school ambajogai".
    const items = [r("Anand Nagar"), r("Ambajogai"), r("zp school ambajogai")];
    expect(filterByRelevance(items, "school", ["cbse school"]).map((x) => x.title)).toEqual(["zp school ambajogai"]);
  });

  it("judges by the primary category only, not loose secondary ones", () => {
    // Live: a beauty salon got through a "school" search on a secondary category.
    const salon = r("Samruddhi Beauty & Hair Saloon", "Beauty salon", "Beauty school", "Education center");
    expect(filterByRelevance([salon], "school", ["education center", "cbse school"])).toHaveLength(0);
  });

  it("does nothing without a seed (older sessions, or a provider with no categories)", () => {
    const items = [r("Anand Nagar"), r("Vandana mobile store", "Cell phone store")];
    expect(filterByRelevance(items, "school", null)).toEqual(items);
    expect(filterByRelevance(items, "school", [])).toEqual(items);
  });

  it("ignores filler words so 'best school near' doesn't match a 'best' beauty parlour", () => {
    const kept = filterByRelevance(
      [r("Best Hair Saloon in Ambajogai", "Beauty salon")], "best school near", ["cbse school"],
    );
    expect(kept).toHaveLength(0);
  });
});

describe("topCategories", () => {
  it("takes the primary category of the top 10 results only", () => {
    const eleventh = r("Vandana mobile store", "Cell phone store");
    const seed = topCategories([...schoolTop, eleventh]);
    expect(seed).toContain("cbse school");
    expect(seed).not.toContain("cell phone store");
  });

  it("returns nothing when the provider sends no categories", () => {
    expect(topCategories([r("A"), r("B")])).toEqual([]);
  });
});

describe("categoriesOf", () => {
  it("puts the primary type first without repeating it", () => {
    expect(categoriesOf("Pharmacy", ["Pharmacy", "Drug store"])).toEqual(["Pharmacy", "Drug store"]);
    expect(categoriesOf(undefined, undefined)).toBeNull();
    expect(categoriesOf("", [" "])).toBeNull();
  });
});
