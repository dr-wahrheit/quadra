import { createFileRoute } from "@tanstack/react-router";
import { PersonalSpace } from "@/features/personal/space";
export const Route = createFileRoute("/spazio")({
  head: () => ({ meta: [{ title: "Quadra · Il mio spazio" }] }),
  component: PersonalSpace,
});
