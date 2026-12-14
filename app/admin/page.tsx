import { Admin } from "@/components/Admin";
import { sortByOrder } from "@/lib/order";
import { metas } from "@/registry/index.gen";

export default function AdminPage() {
  const items = sortByOrder(metas).map(({ slug, title, category }) => ({ slug, title, category }));
  return <Admin items={items} />;
}
