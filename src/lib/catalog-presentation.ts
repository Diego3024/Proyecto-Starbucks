import coffee from "@/assets/products/coffee-reserve.jpg";
import hot from "@/assets/store/espresso.jpg";
import cold from "@/assets/store/frappuccino.jpg";
import pastries from "@/assets/store/muffin.jpg";

/** Category illustrations, not exact photographs of each ERP item. */
export function catalogPresentation(ref: string) {
  if (ref.startsWith("SB-HOT-")) return { image: hot, category: "Café caliente" };
  if (ref.startsWith("SB-COLD-")) return { image: cold, category: "Café frío" };
  if (ref.startsWith("SB-FOOD-")) return { image: pastries, category: "Pastries" };
  return { image: coffee, category: "Catálogo de tienda" };
}
