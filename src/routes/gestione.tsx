import { createFileRoute } from "@tanstack/react-router";
import { PersonalSpace } from "@/features/personal/space";
export const Route = createFileRoute("/gestione")({ component: PersonalSpace });
