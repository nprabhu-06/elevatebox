import { redirect } from "next/navigation";

// After login, users land here — send them straight to the document list.
export default function AppIndexPage() {
  redirect("/documents");
}
