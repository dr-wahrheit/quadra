import { createFileRoute } from "@tanstack/react-router";
import { PersonalSpace } from "@/features/personal/space";
export const Route = createFileRoute("/conti_/$accountId")({ component: PersonalSpace });
